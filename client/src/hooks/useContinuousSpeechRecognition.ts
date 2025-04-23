import { useState, useEffect, useRef, useCallback } from 'react';

interface UseSpeechRecognitionOptions {
  onResult?: (transcript: string) => void;
  onEnd?: () => void;
  onStart?: () => void;
  onError?: (error: any) => void;
}

interface UseSpeechRecognitionReturn {
  transcript: string;
  isListening: boolean;
  startListening: () => void;
  stopListening: () => void;
  resetTranscript: () => void;
  browserSupportsSpeechRecognition: boolean;
  microphoneAccessGranted: boolean | null; // null = unknown, true = granted, false = denied
  requestMicrophoneAccess: () => Promise<boolean>;
}

/**
 * A custom hook for speech recognition that maintains continuous listening
 * by automatically restarting the recognition if it stops
 */
export function useContinuousSpeechRecognition({
  onResult,
  onEnd,
  onStart,
  onError
}: UseSpeechRecognitionOptions = {}): UseSpeechRecognitionReturn {
  // State
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [browserSupportsSpeechRecognition, setBrowserSupportsSpeechRecognition] = useState(false);
  const [microphoneAccessGranted, setMicrophoneAccessGranted] = useState<boolean | null>(null);
  
  // References to persist between renders
  const recognitionRef = useRef<any>(null);
  const isListeningModeEnabledRef = useRef<boolean>(false);
  const restartTimerRef = useRef<NodeJS.Timeout | null>(null);
  
  // Function to request microphone access
  const requestMicrophoneAccess = useCallback(async (): Promise<boolean> => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.error('Media devices API not supported');
        return false;
      }
      
      console.log("Requesting microphone access...");
      await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log("Microphone access granted!");
      setMicrophoneAccessGranted(true);
      return true;
    } catch (error) {
      console.error('Error requesting microphone access:', error);
      setMicrophoneAccessGranted(false);
      return false;
    }
  }, []);
  
  // Initialize speech recognition once on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    console.log("Checking for speech recognition support...");
    
    // Check for browser support - try to be more permissive
    const SpeechRecognition = (window as any).SpeechRecognition || 
                              (window as any).webkitSpeechRecognition ||
                              (window as any).mozSpeechRecognition ||
                              (window as any).msSpeechRecognition;
    
    console.log("Speech recognition available:", !!SpeechRecognition);
    
    if (SpeechRecognition) {
      setBrowserSupportsSpeechRecognition(true);
    } else {
      setBrowserSupportsSpeechRecognition(false);
      console.error('Speech recognition not supported by your browser.');
      // Display a user-friendly message in the browser console
      console.warn('Your browser does not support speech recognition. Please try Chrome for the best experience.');
      return; // Exit early if not available
    }
    
    // Create recognition instance
    console.log("Initializing continuous speech recognition");
    const recognition = new SpeechRecognition();
    
    // Configure for optimal continuous recognition
    // Configure the speech recognition instance for optimal performance
    recognition.continuous = true;        // Keep recognizing until stopped
    recognition.interimResults = true;    // Return interim results for immediate feedback
    recognition.maxAlternatives = 5;      // Get more alternative transcriptions for better accuracy
    recognition.lang = 'en-US';           // Set language to English (you can change this based on user preference)
    
    // Some Speech Recognition implementations expose additional settings
    try {
      // These are non-standard properties that may improve recognition on some browsers
      // @ts-ignore - Silence timeout - how long to wait after speech ends before finalizing
      if (typeof recognition.silenceTimeout !== 'undefined') {
        // @ts-ignore - Make it wait longer before finalizing (5 seconds)
        recognition.silenceTimeout = 5000; // Extended silence timeout for better capture
      }
      
      // @ts-ignore - Continuous mode enhancement
      if (typeof recognition.continuous !== 'undefined') {
        // @ts-ignore - Ensure continuous mode is truly enabled
        recognition.interimInterval = 250; // More frequent interim results
      }
    } catch (e) {
      console.log("Advanced speech settings not supported in this browser");
    }
    
    // Critical settings for better speech capture
    // Lower values make the recognizer more sensitive
    // @ts-ignore - Some implementations support these properties
    if (typeof recognition.audioThreshold !== 'undefined') {
      // @ts-ignore - Lower threshold makes it more sensitive
      recognition.audioThreshold = 0.2; 
    }
    
    // If supported, extend silence detection
    if (typeof SpeechRecognition.prototype.speechRecognitionList !== 'undefined') {
      try {
        // @ts-ignore - Make recognizer wait longer before finalizing speech
        recognition.nonStopContinuous = true;
      } catch (e) {
        console.log("Advanced speech settings not supported");
      }
    }
    
    // Handle recognition results - CONTINUOUS CONVERSATION APPROACH
    recognition.onresult = (event: any) => {
      console.log("Speech recognition result received");
      
      try {
        // Safety check - make sure event and results exist
        if (!event || !event.results || event.results.length === 0) {
          console.error("Empty speech recognition result received");
          return;
        }
        
        // Build a complete transcript from all results
        const results = event.results;
        console.log(`Processing ${results.length} result segments`);
        
        // Initialize the segments array if it doesn't exist
        if (!(window as any)._fullTranscriptSegments) {
          (window as any)._fullTranscriptSegments = [];
          console.log("Initialized transcript segments array");
        }
        
        // Get previous segments for building a complete transcript
        const previousSegments = (window as any)._fullTranscriptSegments || [];
        let fullTranscript = '';
        
        // Check for final results
        let newSegmentsAdded = false;
        for (let i = 0; i < results.length; i++) {
          if (results[i].isFinal) {
            // Get the highest confidence result
            const result = results[i][0];
            if (!result || !result.transcript) {
              console.warn("Empty result at index", i);
              continue;
            }
            
            // Get the transcript and clean it up
            let transcript = result.transcript.trim();
            
            // Filter out common error keywords that might be capturing keyboard events
            const filterWords = [
              'email', 'Escape', 'chance', 'social media percent',
              'escape key', 'capital', 'press space', 'spacebar', 'press enter',
              'voice typing', 'start typing', 'microphone', 'space key',
              'voice recognition', 'dictating', 'dictation', 'typed',
              'press escape', 'press tab', 'press delete', 'press backspace'
            ];
            filterWords.forEach(word => {
              // Replace the words with empty string
              transcript = transcript.replace(new RegExp(word, 'gi'), '');
            });
            
            // Clean up multiple spaces that might be left after filtering
            transcript = transcript.replace(/\s+/g, ' ').trim();
            
            console.log(`Final result ${i} received (after filtering):`, transcript, `(confidence: ${result.confidence})`);
            
            // Skip empty segments or segments that are too short after filtering
            if (!transcript || transcript.length < 2) {
              console.log("Skipping empty or too short segment");
              continue;
            }
            
            // Only add new segments to avoid duplication
            // Skip segments that match the last one exactly
            if (previousSegments.length === 0 || 
                previousSegments[previousSegments.length - 1] !== transcript) {
              
              // Check for significant overlap with previous segments to avoid repetition
              let isDuplicate = false;
              for (let j = 0; j < previousSegments.length; j++) {
                // Skip comparison with empty segments
                if (!previousSegments[j] || previousSegments[j].length < 2) continue;
                
                // Only consider it a duplicate in these cases:
                // 1. If one text fully contains the other AND the contained text is at least 20 chars
                // 2. If they have very similar beginnings (strong indicator of duplication)
                const significantOverlap = 
                  (transcript.includes(previousSegments[j]) && previousSegments[j].length > 20) || 
                  (previousSegments[j].includes(transcript) && transcript.length > 20);
                  
                // Check for identical beginnings (first 10 chars)
                const identicalStart = transcript.length > 15 && previousSegments[j].length > 15 &&
                  transcript.substring(0, 10) === previousSegments[j].substring(0, 10);
                
                if (significantOverlap || identicalStart) {
                  isDuplicate = true;
                  console.log("Skipping duplicate segment:", transcript);
                  break;
                }
              }
              
              if (!isDuplicate) {
                previousSegments.push(transcript);
                (window as any)._fullTranscriptSegments = previousSegments;
                console.log("Added new transcript segment:", transcript);
                newSegmentsAdded = true;
              }
            }
          } else {
            // Process interim results for immediate feedback
            let interimTranscript = results[i][0].transcript.trim();
            
            // Apply the same filtering to interim results
            const filterWords = [
              'email', 'Escape', 'chance', 'social media percent',
              'escape key', 'capital', 'press space', 'spacebar', 'press enter',
              'voice typing', 'start typing', 'microphone', 'space key',
              'voice recognition', 'dictating', 'dictation', 'typed',
              'press escape', 'press tab', 'press delete', 'press backspace'
            ];
            filterWords.forEach(word => {
              interimTranscript = interimTranscript.replace(new RegExp(word, 'gi'), '');
            });
            
            // Clean up multiple spaces
            interimTranscript = interimTranscript.replace(/\s+/g, ' ').trim();
            
            if (interimTranscript && interimTranscript.length > 2) {
              console.log("Interim result (after filtering):", interimTranscript);
            }
          }
        }
        
        // Build the full transcript from all stored segments - only if we need to
        // This is an optimization to avoid reprocessing if nothing changed
        if (previousSegments.length > 0 && (newSegmentsAdded || !fullTranscript)) {
          console.log("Processing transcript segments:", previousSegments);
          
          // Remove any duplicated segments with a post-processing step
          const cleanedSegments: string[] = [];
          for (let i = 0; i < previousSegments.length; i++) {
            let currentSegment = previousSegments[i];
            
            // Skip empty segments
            if (!currentSegment || currentSegment.length < 2) continue;
            
            let shouldAdd = true;
            
            // Check this segment against all segments we've already chosen to add
            for (let j = 0; j < cleanedSegments.length; j++) {
              // Ensure we're not comparing to an empty segment
              if (!cleanedSegments[j] || cleanedSegments[j].length < 2) continue;
              
              // Different deduplication strategies:
              
              // Less aggressive deduplication strategies to capture more of the student's speech
              
              // 1. Only deduplicate if one string completely contains the other and they're very long
              const oneContainsOther = 
                (currentSegment.includes(cleanedSegments[j]) && cleanedSegments[j].length > 25) || 
                (cleanedSegments[j].includes(currentSegment) && currentSegment.length > 25);
              
              // 2. Very similar segments (considering identical only if more characters match)
              const similarBeginning = 
                currentSegment.length > 15 && cleanedSegments[j].length > 15 &&
                currentSegment.substring(0, 15) === cleanedSegments[j].substring(0, 15);
              
              // 3. Check for almost identical content with higher similarity threshold (95%)
              const shorterLength = Math.min(currentSegment.length, cleanedSegments[j].length);
              const longerLength = Math.max(currentSegment.length, cleanedSegments[j].length);
              const substringMatchThreshold = 0.95; // 95% similarity threshold - more permissive
              
              const highSimilarity = shorterLength > 20 && // Only for longer segments
                shorterLength / longerLength > substringMatchThreshold;
              
              if (oneContainsOther || similarBeginning || highSimilarity) {
                shouldAdd = false;
                console.log("Filtered out duplicate content:", currentSegment);
                break;
              }
            }
            
            if (shouldAdd) {
              cleanedSegments.push(currentSegment);
            }
          }
          
          // Join the cleaned segments
          fullTranscript = cleanedSegments.join(' ');
          console.log("Built COMPLETE transcript from deduplicated segments:", fullTranscript);
        } 
        // If no final segments yet, use the last interim result
        else {
          const lastResult = results[results.length - 1];
          if (lastResult) {
            // Get the transcript and filter it
            let interimTranscript = lastResult[0].transcript.trim();
            
            // Apply the same filtering to this interim result
            const filterWords = [
              'email', 'Escape', 'chance', 'social media percent',
              'escape key', 'capital', 'press space', 'spacebar', 'press enter',
              'voice typing', 'start typing', 'microphone', 'space key',
              'voice recognition', 'dictating', 'dictation', 'typed',
              'press escape', 'press tab', 'press delete', 'press backspace'
            ];
            filterWords.forEach(word => {
              interimTranscript = interimTranscript.replace(new RegExp(word, 'gi'), '');
            });
            
            // Clean up multiple spaces
            interimTranscript = interimTranscript.replace(/\s+/g, ' ').trim();
            
            fullTranscript = interimTranscript;
            console.log("Using last interim result (after filtering):", fullTranscript);
          }
        }
        
        // CRITICAL: Store the full transcript in a global variable for accessibility
        if (fullTranscript) {
          console.log("Recognition result updated:", fullTranscript);
          
          // Store the transcript both in state and in a global variable
          setTranscript(fullTranscript);
          (window as any)._lastFullTranscript = fullTranscript;
          
          // Notify parent components of the new full transcript
          if (onResult) onResult(fullTranscript);
        }
      } catch (error) {
        console.error("Error processing speech recognition results:", error);
      }
    };
    
    // Handle recognition end event - critical for continuous operation
    recognition.onend = () => {
      console.log("Speech recognition ended");
      
      // Only auto-restart if we're supposed to be in listening mode
      if (isListeningModeEnabledRef.current) {
        console.log("Recognition stopped but listening mode is still active. Restarting...");
        
        // Set a short delay before restarting to avoid rapid restart loops
        if (restartTimerRef.current) {
          clearTimeout(restartTimerRef.current);
        }
        
        // Track restart attempts to prevent infinite restart loops
        const maxRestartAttempts = 3;
        // Initialize the restart attempt counter if it doesn't exist
        if (typeof (window as any)._speechRecognitionRestartAttempts === 'undefined') {
          (window as any)._speechRecognitionRestartAttempts = 0;
        }
        
        (window as any)._speechRecognitionRestartAttempts++;
        const currentAttempt = (window as any)._speechRecognitionRestartAttempts;
        
        console.log(`Restart attempt ${currentAttempt} of ${maxRestartAttempts}`);
        
        // If we've tried too many times in a row, stop trying
        if (currentAttempt > maxRestartAttempts) {
          console.error(`Exceeded maximum restart attempts (${maxRestartAttempts}). Giving up.`);
          isListeningModeEnabledRef.current = false;
          setIsListening(false);
          
          // Reset the counter after a longer delay
          setTimeout(() => {
            (window as any)._speechRecognitionRestartAttempts = 0;
          }, 5000);
          
          if (onEnd) onEnd();
          return;
        }
        
        // Calculate increasing delay based on attempt number
        const baseDelay = 300;
        const restartDelay = baseDelay * Math.min(currentAttempt, 3); // Progressive backoff
        
        restartTimerRef.current = setTimeout(() => {
          try {
            // Check if we're still supposed to be listening before attempting restart
            if (!isListeningModeEnabledRef.current) {
              console.log("Listening mode turned off during restart delay. Cancelling restart.");
              return;
            }
            
            recognition.start();
            console.log("Successfully restarted speech recognition");
            
            // Reset attempt counter on successful restart
            setTimeout(() => {
              (window as any)._speechRecognitionRestartAttempts = 0;
            }, 2000);
          } catch (error) {
            console.error("Failed to restart speech recognition:", error);
            
            // If we can't restart, try one more approach - recreate the recognition object
            if (currentAttempt === maxRestartAttempts) {
              try {
                console.log("Final attempt: Recreating speech recognition instance");
                const SpeechRecognition = (window as any).SpeechRecognition || 
                                         (window as any).webkitSpeechRecognition;
                
                if (SpeechRecognition) {
                  const newRecognition = new SpeechRecognition();
                  newRecognition.continuous = true;
                  newRecognition.interimResults = true;
                  newRecognition.lang = 'en-US';
                  recognitionRef.current = newRecognition;
                  
                  // Try starting the new instance
                  setTimeout(() => {
                    try {
                      recognitionRef.current.start();
                      console.log("Successfully started new speech recognition instance");
                      return;
                    } catch (e) {
                      console.error("Failed to start new speech recognition instance:", e);
                    }
                  }, 500);
                }
              } catch (e) {
                console.error("Failed to recreate speech recognition:", e);
              }
            }
            
            // If we've exhausted all options, stop listening mode
            if (currentAttempt >= maxRestartAttempts) {
              isListeningModeEnabledRef.current = false;
              setIsListening(false);
              if (onEnd) onEnd();
            }
          }
        }, restartDelay);
      } else {
        // If listening mode is off, update UI state
        console.log("Recognition ended and listening mode is off. Not restarting.");
        setIsListening(false);
        if (onEnd) onEnd();
      }
    };
    
    // Handle recognition errors - provide more detailed information
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      
      // Help the user troubleshoot common issues
      switch (event.error) {
        case 'not-allowed':
          console.error("Microphone permission denied - check browser settings");
          setMicrophoneAccessGranted(false);
          break;
          
        case 'no-speech':
          console.log("No speech detected - the microphone may not be picking up audio");
          // No speech detected is a common, normal event - not a critical error
          // Try re-requesting microphone access 
          requestMicrophoneAccess().catch(e => 
            console.warn("Failed to re-request microphone access:", e)
          );
          break;
          
        case 'audio-capture':
          console.error("No microphone found - check if microphone is connected and enabled");
          setMicrophoneAccessGranted(false);
          break;
          
        case 'network':
          console.error("Network error occurred during speech recognition");
          // This is often temporary - will auto-restart
          break;
          
        case 'aborted':
          console.log("Speech recognition was aborted");
          // This is normal when stopping is requested
          break;
          
        case 'service-not-allowed':
          console.error("Speech recognition service not allowed by the browser");
          // This might be due to HTTPS requirements or browser policies
          break;
          
        case 'bad-grammar':
          console.error("Speech grammar error");
          break;
          
        case 'language-not-supported':
          console.error("The selected language is not supported by this browser");
          // Try using a more common language
          recognition.lang = 'en-US';
          break;
          
        default:
          console.error(`Unknown speech recognition error: ${event.error}`);
      }
      
      // Log additional debugging information
      if (event.message) {
        console.error("Error message:", event.message);
      }
      
      // Notify parent components
      if (onError) onError(event);
      
      // Reset restart attempts counter if this was a network or temporary error
      if (['network', 'no-speech'].includes(event.error)) {
        (window as any)._speechRecognitionRestartAttempts = 0;
      }
    };
    
    // Set up additional event handlers for debugging
    recognition.onaudiostart = () => console.log("Audio capturing started");
    recognition.onsoundstart = () => console.log("Sound detected");
    recognition.onspeechstart = () => console.log("Speech started");
    
    // Store the recognition instance in the ref
    recognitionRef.current = recognition;
    
    // Clean up on unmount
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {
          console.error("Error aborting speech recognition on cleanup:", e);
        }
      }
      
      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
      }
    };
  }, [onResult, onEnd, onError]);
  
  // Check microphone permissions on mount
  useEffect(() => {
    if (browserSupportsSpeechRecognition && 
        navigator.mediaDevices && 
        typeof navigator.mediaDevices.getUserMedia === 'function') {
      
      // Try to query microphone permission state
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        navigator.permissions.query({ name: 'microphone' as PermissionName })
          .then(result => {
            console.log("Current microphone permission state:", result.state);
            
            if (result.state === 'granted') {
              setMicrophoneAccessGranted(true);
            } else if (result.state === 'denied') {
              setMicrophoneAccessGranted(false);
            } else {
              setMicrophoneAccessGranted(null); // 'prompt' state
            }
            
            // Listen for permission changes
            result.addEventListener('change', () => {
              console.log("Microphone permission state changed to:", result.state);
              setMicrophoneAccessGranted(result.state === 'granted');
            });
          })
          .catch(err => {
            console.warn("Could not query microphone permission status:", err);
            // Directly call the function instead of just referencing it
            requestMicrophoneAccess();
          });
      } else {
        // If permissions API is not available, try to request access directly
        // Directly call the function
        requestMicrophoneAccess();
      }
    }
  }, [browserSupportsSpeechRecognition, requestMicrophoneAccess]);
  
  // Start listening function
  const startListening = useCallback(async () => {
    console.log("Starting listening...");
    
    // Check if speech recognition is available
    if (!browserSupportsSpeechRecognition) {
      console.error("Speech recognition not supported. Try using Chrome browser.");
      // Still update UI to show the user we attempted to start
      setIsListening(false); 
      if (onStart) onStart();
      return;
    }
    
    // Update UI state immediately
    setIsListening(true);
    
    // Reset transcript state for a fresh start
    setTranscript('');
    
    // Reset global transcript storage to ensure we capture full sentences
    (window as any)._fullTranscriptSegments = [];
    (window as any)._lastFullTranscript = '';
    
    // Enable listening mode flag for auto-restart logic
    isListeningModeEnabledRef.current = true;
    
    // If speech recognition instance isn't available, try creating it
    if (!recognitionRef.current) {
      console.warn('No speech recognition instance available, trying to recreate');
      
      // Try to recreate the speech recognition instance
      try {
        const SpeechRecognition = (window as any).SpeechRecognition || 
                                  (window as any).webkitSpeechRecognition ||
                                  (window as any).mozSpeechRecognition ||
                                  (window as any).msSpeechRecognition;
                                  
        if (!SpeechRecognition) {
          console.error("Failed to recreate speech recognition");
          setIsListening(false);
          if (onStart) onStart();
          return;
        }
        
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        recognitionRef.current = recognition;
        console.log("Successfully recreated speech recognition instance");
      } catch (e) {
        console.error("Error recreating speech recognition:", e);
        setIsListening(false);
        if (onStart) onStart();
        return;
      }
    }
    
    // Request microphone access if needed
    if (microphoneAccessGranted === null || microphoneAccessGranted === false) {
      const granted = await requestMicrophoneAccess();
      if (!granted) {
        console.warn("Microphone permission denied");
        if (onStart) onStart();
        return;
      }
    }
    
    try {
      console.log("Starting continuous speech recognition...");
      
      // Reset transcript for a clean slate
      setTranscript('');
      
      // Start recognition
      recognitionRef.current.start();
      console.log("Speech recognition started successfully");
      
      if (onStart) onStart();
    } catch (error) {
      console.error('Error starting speech recognition:', error);
      
      // If already started, try aborting and restarting
      if (error instanceof DOMException && error.message.includes('already started')) {
        try {
          console.log("Recognition already started, resetting and trying again");
          recognitionRef.current.abort();
          
          // Wait briefly then try again
          setTimeout(() => {
            try {
              recognitionRef.current.start();
              console.log("Successfully restarted speech recognition after abort");
            } catch (e) {
              console.error("Failed to restart speech recognition after abort:", e);
            }
          }, 200);
        } catch (abortError) {
          console.error("Failed to abort existing recognition:", abortError);
        }
      }
      
      if (onStart) onStart();
    }
  }, [microphoneAccessGranted, onStart, requestMicrophoneAccess]);
  
  // Stop listening function
  const stopListening = useCallback(() => {
    console.log("Stopping continuous speech recognition...");
    
    // Disable listening mode flag to prevent auto-restart
    isListeningModeEnabledRef.current = false;
    
    // Update UI state
    setIsListening(false);
    
    // Before stopping, process any accumulated transcript
    // This ensures we don't lose the last segment
    if ((window as any)._fullTranscriptSegments?.length > 0) {
      // Run the deduplication algorithm
      const segments = (window as any)._fullTranscriptSegments;
      const cleanedSegments = [];
      
      for (let i = 0; i < segments.length; i++) {
        let currentSegment = segments[i];
        let shouldAdd = true;
        
        for (let j = 0; j < cleanedSegments.length; j++) {
          // Only consider it a duplicate in special cases to preserve more content
          // 1. Exact duplicate passages of significant length (>20 chars)
          // 2. One segment completely contains the other (and the contained one is 20+ chars)
          // 3. Very high similarity at the beginning of both segments
          const exactSamePhraseContained = 
            (currentSegment.includes(cleanedSegments[j]) && cleanedSegments[j].length > 20) || 
            (cleanedSegments[j].includes(currentSegment) && currentSegment.length > 20);
          
          // Check for identical beginnings (strong indicator of duplication)
          const minLength = Math.min(currentSegment.length, cleanedSegments[j].length);
          const identicalStart = minLength > 15 && 
            currentSegment.substring(0, 10) === cleanedSegments[j].substring(0, 10);
            
          if (exactSamePhraseContained || identicalStart) {
            shouldAdd = false;
            break;
          }
        }
        
        if (shouldAdd) {
          cleanedSegments.push(currentSegment);
        }
      }
      
      // Create the final transcript
      const finalTranscript = cleanedSegments.join(' ');
      console.log("Final transcript on stop:", finalTranscript);
      
      // Update state and notify listeners
      setTranscript(finalTranscript);
      (window as any)._lastFullTranscript = finalTranscript;
      if (onResult) onResult(finalTranscript);
    }
    
    // Cancel any pending restarts
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    
    // Stop the recognition if it exists
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
        console.log("Successfully stopped speech recognition");
      } catch (error) {
        console.error('Error stopping speech recognition:', error);
        
        // If stopping fails, try to abort
        try {
          recognitionRef.current.abort();
          console.log("Aborted speech recognition");
        } catch (abortError) {
          console.error("Failed to abort speech recognition:", abortError);
        }
      }
    }
    
    if (onEnd) onEnd();
  }, [onEnd, onResult]);
  
  // Reset transcript function
  const resetTranscript = useCallback(() => {
    setTranscript('');
  }, []);
  
  // Return the public API
  return {
    transcript,
    isListening,
    startListening,
    stopListening,
    resetTranscript,
    browserSupportsSpeechRecognition,
    microphoneAccessGranted,
    requestMicrophoneAccess,
  };
}