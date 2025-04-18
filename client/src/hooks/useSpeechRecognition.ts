import { useState, useEffect, useCallback, useRef } from 'react';

interface UseSpeechRecognitionOptions {
  continuous?: boolean;
  interimResults?: boolean;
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

export function useSpeechRecognition({
  continuous = true,
  interimResults = true,
  onResult,
  onEnd,
  onStart,
  onError,
}: UseSpeechRecognitionOptions = {}): UseSpeechRecognitionReturn {
  const [transcript, setTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [browserSupportsSpeechRecognition, setBrowserSupportsSpeechRecognition] = useState(false);
  const [microphoneAccessGranted, setMicrophoneAccessGranted] = useState<boolean | null>(null);
  
  const recognitionRef = useRef<any>(null);
  
  // Function to check and request microphone permissions
  const requestMicrophoneAccess = useCallback(async (): Promise<boolean> => {
    try {
      console.log("Requesting microphone access...");
      
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.error("getUserMedia not supported in this browser");
        setMicrophoneAccessGranted(false);
        return false;
      }
      
      // Force the browser to show the permission dialog by requesting the microphone
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      console.log("Microphone access granted!");
      setMicrophoneAccessGranted(true);
      
      // Stop all audio tracks we just opened (we don't actually need them,
      // we just needed to trigger the permission dialog)
      stream.getAudioTracks().forEach(track => track.stop());
      
      return true;
    } catch (error) {
      console.error("Microphone access denied:", error);
      setMicrophoneAccessGranted(false);
      return false;
    }
  }, []);
  
  // Initialize speech recognition 
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    // Check for browser support
    // TypeScript doesn't know about SpeechRecognition by default
    const SpeechRecognition = (window as any).SpeechRecognition || 
                             (window as any).webkitSpeechRecognition;
    
    if (!SpeechRecognition) {
      console.error('Speech recognition not supported by your browser.');
      return;
    }
    
    setBrowserSupportsSpeechRecognition(true);
    
    // Initialize recognition
    console.log("Initializing speech recognition");
    const recognition = new SpeechRecognition();
    
    // Important: Chrome requires 'continuous' to be set to true
    // for ongoing speech recognition
    recognition.continuous = true;
    
    // Use interimResults so we can see partial recognition results
    recognition.interimResults = true;
    
    // Set the language to English
    recognition.lang = 'en-US';
    
    // Make sure it keeps going
    recognition.maxAlternatives = 1;
    
    recognition.onresult = (event: any) => {
      console.log("Speech recognition result received", event);
      
      try {
        // Get the most recent results
        const current = event.results[event.results.length - 1];
        
        // Check if this is a final result
        if (current.isFinal) {
          console.log("Final result received:", current[0].transcript);
          // For final results, we add to the accumulated transcript
          const finalTranscript = current[0].transcript;
          
          // Update the overall transcript (concatenate with existing text)
          setTranscript(prev => {
            const newTranscript = prev ? prev + ' ' + finalTranscript : finalTranscript;
            console.log("Updated transcript:", newTranscript);
            
            // Call the onResult callback with the full transcript
            if (onResult) onResult(newTranscript);
            
            return newTranscript;
          });
        } else {
          // For interim results, we just log it but don't update the UI
          console.log("Interim result:", current[0].transcript);
        }
      } catch (error) {
        console.error("Error processing speech recognition results:", error);
        
        // Fallback to the old method if something went wrong
        let currentTranscript = '';
        for (let i = 0; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        console.log("Fallback transcript processing:", currentTranscript);
        setTranscript(currentTranscript);
        if (onResult) onResult(currentTranscript);
      }
    };
    
    recognition.onend = () => {
      console.log("Speech recognition ended");
      
      // This is critical: if recognition ended automatically but we're in listening mode,
      // immediately restart it to maintain continuous listening
      if (isListening) {
        console.log("Recognition ended while still in listening mode, restarting...");
        try {
          // Start it again
          recognition.start();
          console.log("Successfully restarted recognition after automatic end");
          return; // Don't set isListening to false since we restarted
        } catch (error) {
          console.error("Failed to restart recognition after ending:", error);
        }
      }
      
      // Only update the state if we're not restarting
      setIsListening(false);
      if (onEnd) onEnd();
    };
    
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error', event);
      
      // Help the user troubleshoot common issues
      if (event.error === 'not-allowed') {
        console.error("Microphone permission denied");
        setMicrophoneAccessGranted(false);
        alert("Please allow microphone access for speech recognition to work. You may need to click the microphone icon in the browser address bar and enable it.");
      } else if (event.error === 'no-speech') {
        console.log("No speech detected");
      } else if (event.error === 'audio-capture') {
        console.error("No microphone found");
        setMicrophoneAccessGranted(false);
        alert("No microphone found. Please check your microphone is connected and working.");
      }
      
      if (onError) onError(event);
    };
    
    recognition.onaudiostart = () => {
      console.log("Audio capturing started");
    };
    
    recognition.onsoundstart = () => {
      console.log("Sound detected");
    };
    
    recognition.onspeechstart = () => {
      console.log("Speech started");
    };
    
    recognitionRef.current = recognition;
    
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, [continuous, interimResults, onResult, onEnd, onError]);
  
  // Check microphone permissions on mount
  useEffect(() => {
    // Only check if the browser supports the necessary APIs
    if (browserSupportsSpeechRecognition && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      // Try to query microphone permission state if the browser supports it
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
            // If we can't query permissions, try to request them
            requestMicrophoneAccess().catch(e => {
              console.error("Failed to request microphone access:", e);
            });
          });
      } else {
        // If permissions API is not available, try to request access directly
        requestMicrophoneAccess().catch(e => {
          console.error("Failed to request microphone access:", e);
        });
      }
    }
  }, [browserSupportsSpeechRecognition, requestMicrophoneAccess]);
  
  const startListening = useCallback(async () => {
    if (!recognitionRef.current) {
      console.warn('No speech recognition available - using fallback input mode');
      setIsListening(true);
      if (onStart) onStart();
      return;
    }
    
    // If we don't know if microphone is allowed or it's denied, request it
    if (microphoneAccessGranted === null || microphoneAccessGranted === false) {
      const granted = await requestMicrophoneAccess();
      if (!granted) {
        // Show UI anyway for fallback text input, but warn user
        console.warn("Microphone permission denied, using fallback text input");
        setIsListening(true);
        if (onStart) onStart();
        return;
      }
    }
    
    try {
      console.log("Attempting to start speech recognition...");
      
      // Sometimes there's a DOMException "Failed to execute 'start' on 'SpeechRecognition': recognition has already started."
      // So we'll abort any existing recognitions first
      if (recognitionRef.current.state === 'active') {
        console.log("Recognition was already active, aborting first");
        recognitionRef.current.abort();
      }
      
      // Reset the transcript to ensure we're starting with a clean slate
      resetTranscript();
      
      // Start the recognition
      recognitionRef.current.start();
      console.log("Speech recognition started successfully");
      
      // Update UI state
      setIsListening(true);
      if (onStart) onStart();
    } catch (error) {
      console.error('Error starting speech recognition:', error);
      
      // Log more detailed error information for debugging
      if (error instanceof DOMException) {
        console.error(`DOMException: ${error.name} - ${error.message}`);
      }
      
      // Try reinitializing speech recognition
      console.log("Attempting to reinitialize speech recognition...");
      try {
        // Get a fresh instance
        const SpeechRecognition = (window as any).SpeechRecognition || 
                               (window as any).webkitSpeechRecognition;
        
        if (SpeechRecognition) {
          const newRecognition = new SpeechRecognition();
          newRecognition.continuous = recognitionRef.current.continuous;
          newRecognition.interimResults = recognitionRef.current.interimResults;
          newRecognition.lang = 'en-US';
          
          // Copy over event handlers
          newRecognition.onresult = recognitionRef.current.onresult;
          newRecognition.onend = recognitionRef.current.onend;
          newRecognition.onerror = recognitionRef.current.onerror;
          newRecognition.onaudiostart = recognitionRef.current.onaudiostart;
          newRecognition.onsoundstart = recognitionRef.current.onsoundstart;
          newRecognition.onspeechstart = recognitionRef.current.onspeechstart;
          
          // Replace the old recognition instance
          recognitionRef.current = newRecognition;
          
          // Try starting again
          console.log("Attempting to start with new recognition instance");
          newRecognition.start();
          console.log("Successfully started with new recognition instance");
        }
      } catch (reinitError) {
        console.error("Failed to reinitialize speech recognition:", reinitError);
      }
      
      // Set listening to true anyway, so we can at least show the UI elements
      setIsListening(true);
      if (onStart) onStart();
    }
  }, [onStart, microphoneAccessGranted, requestMicrophoneAccess]);
  
  const stopListening = useCallback(() => {
    if (!recognitionRef.current) {
      console.warn('No speech recognition available - ending fallback input mode');
      setIsListening(false);
      if (onEnd) onEnd();
      return;
    }
    
    try {
      console.log("Attempting to stop speech recognition...");
      
      // Log the current state of the recognition
      console.log("Current recognition state:", recognitionRef.current.state);
      
      // Only call stop if it's actually running
      if (recognitionRef.current.state === 'active') {
        recognitionRef.current.stop();
        console.log("Successfully stopped speech recognition");
      } else {
        console.log("Speech recognition was not active, aborting instead");
        recognitionRef.current.abort();
      }
      
      // Save the final transcript for processing
      console.log("Final transcript on stop:", transcript);
      
      // Sometimes the onEnd event doesn't fire in some browsers, so we'll force it
      setIsListening(false);
    } catch (error) {
      console.error('Error stopping speech recognition:', error);
      
      // Log more detailed error information for debugging
      if (error instanceof DOMException) {
        console.error(`DOMException: ${error.name} - ${error.message}`);
      }
      
      // Try to abort the recognition instead
      try {
        console.log("Attempting to abort recognition as a fallback");
        recognitionRef.current.abort();
      } catch (abortError) {
        console.error("Failed to abort recognition:", abortError);
      }
      
      // Ensure we end the listening state even if there's an error
      setIsListening(false);
      if (onEnd) onEnd();
    }
  }, [onEnd, transcript]);
  
  const resetTranscript = useCallback(() => {
    setTranscript('');
  }, []);
  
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
