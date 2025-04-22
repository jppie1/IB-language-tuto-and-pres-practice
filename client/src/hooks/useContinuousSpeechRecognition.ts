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
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;
    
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
        // Build a complete transcript from all results
        const results = event.results;
        
        // Initialize the segments array if it doesn't exist
        if (!(window as any)._fullTranscriptSegments) {
          (window as any)._fullTranscriptSegments = [];
        }
        
        // Get previous segments for building a complete transcript
        const previousSegments = (window as any)._fullTranscriptSegments || [];
        let fullTranscript = '';
        
        // Check for final results
        for (let i = 0; i < results.length; i++) {
          if (results[i].isFinal) {
            const transcript = results[i][0].transcript.trim();
            console.log("Final result received:", transcript);
            
            // Only add new segments to avoid duplication
            // Skip empty segments or segments that match the last one exactly
            if (transcript && 
                (previousSegments.length === 0 || 
                 previousSegments[previousSegments.length - 1] !== transcript)) {
              
              // Check for significant overlap with previous segments to avoid repetition
              let isDuplicate = false;
              for (let j = 0; j < previousSegments.length; j++) {
                // Only consider it a duplicate if one text fully contains the other
                // AND the contained text is at least 20 chars long
                // This keeps more content while still avoiding obvious duplicates
                if ((transcript.includes(previousSegments[j]) && previousSegments[j].length > 20) || 
                    (previousSegments[j].includes(transcript) && transcript.length > 20)) {
                  isDuplicate = true;
                  console.log("Skipping duplicate segment:", transcript);
                  break;
                }
              }
              
              if (!isDuplicate) {
                previousSegments.push(transcript);
                (window as any)._fullTranscriptSegments = previousSegments;
                console.log("Added new transcript segment:", transcript);
              }
            }
          } else {
            console.log("Interim result:", results[i][0].transcript.trim());
          }
        }
        
        // Build the full transcript from all stored segments
        if (previousSegments.length > 0) {
          // Remove any duplicated segments with a post-processing step
          const cleanedSegments = [];
          for (let i = 0; i < previousSegments.length; i++) {
            let currentSegment = previousSegments[i];
            let shouldAdd = true;
            
            // Check this segment against all segments we've already chosen to add
            // Only consider it a duplicate in special cases to preserve more content
            for (let j = 0; j < cleanedSegments.length; j++) {
              // Only filter out:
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
          
          // Join the cleaned segments
          fullTranscript = cleanedSegments.join(' ');
          console.log("Built COMPLETE transcript from deduplicated segments:", fullTranscript);
        } 
        // If no final segments yet, use the last interim result
        else {
          const lastResult = results[results.length - 1];
          if (lastResult) {
            fullTranscript = lastResult[0].transcript.trim();
            console.log("Using last interim result:", fullTranscript);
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
        
        restartTimerRef.current = setTimeout(() => {
          try {
            recognition.start();
            console.log("Successfully restarted speech recognition");
          } catch (error) {
            console.error("Failed to restart speech recognition:", error);
            
            // If we can't restart, stop listening mode
            isListeningModeEnabledRef.current = false;
            setIsListening(false);
            if (onEnd) onEnd();
          }
        }, 300);
      } else {
        // If listening mode is off, update UI state
        console.log("Recognition ended and listening mode is off. Not restarting.");
        setIsListening(false);
        if (onEnd) onEnd();
      }
    };
    
    // Handle recognition errors
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event);
      
      // Help the user troubleshoot common issues
      if (event.error === 'not-allowed') {
        console.error("Microphone permission denied");
        setMicrophoneAccessGranted(false);
      } else if (event.error === 'no-speech') {
        console.log("No speech detected");
      } else if (event.error === 'audio-capture') {
        console.error("No microphone found");
        setMicrophoneAccessGranted(false);
      }
      
      if (onError) onError(event);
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