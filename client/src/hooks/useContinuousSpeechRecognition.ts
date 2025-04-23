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
    
    // Only initialize once
    if (recognitionRef.current) {
      console.log("Speech recognition already initialized, skipping");
      return;
    }
    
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
    
    // Save to our ref to prevent reinitializing
    recognitionRef.current = recognition;
    
    // Configure for optimal continuous recognition
    recognition.continuous = true;        // Keep recognizing until stopped
    recognition.interimResults = true;    // Return interim results for immediate feedback
    recognition.maxAlternatives = 5;      // Get more alternative transcriptions for better accuracy
    recognition.lang = 'en-US';           // Set language to English (you can change this based on user preference)
    
    // Handle recognition results
    recognition.onresult = (event: any) => {
      if (!event || !event.results) return;
      
      let finalTranscript = '';
      let interimTranscript = '';
      
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript;
        
        if (result.isFinal) {
          finalTranscript += transcript + ' ';
        } else {
          interimTranscript += transcript;
        }
      }
      
      const completeTranscript = finalTranscript + interimTranscript;
      setTranscript(completeTranscript);
      
      if (onResult) {
        onResult(completeTranscript);
      }
    };
    
    // Handle recognition ending
    recognition.onend = () => {
      console.log("Speech recognition ended");
      
      // Only auto-restart if listening mode is enabled
      if (isListeningModeEnabledRef.current) {
        console.log("Listening mode still enabled, restarting speech recognition");
        
        // Give a brief pause before restarting to prevent immediate restart loops
        restartTimerRef.current = setTimeout(() => {
          try {
            recognitionRef.current.start();
            console.log("Successfully restarted speech recognition");
          } catch (error) {
            console.error("Failed to restart speech recognition:", error);
            setIsListening(false);
            if (onEnd) onEnd();
          }
        }, 300);
      } else {
        setIsListening(false);
        if (onEnd) onEnd();
      }
    };
    
    // Handle errors
    recognition.onerror = (event: any) => {
      console.error("Speech recognition error:", event.error);
      
      if (onError) {
        onError(event.error);
      }
      
      // Don't auto-restart on these critical errors
      if (event.error === 'not-allowed' || 
          event.error === 'service-not-allowed' || 
          event.error === 'network' ||
          event.error === 'aborted') {
        isListeningModeEnabledRef.current = false;
        setIsListening(false);
      }
    };
    
    // Check initial microphone permission state
    navigator.permissions?.query({ name: 'microphone' as any })
      .then((result) => {
        if (result.state === 'granted') {
          setMicrophoneAccessGranted(true);
          console.log("Current microphone permission state:", result.state);
        } else if (result.state === 'denied') {
          setMicrophoneAccessGranted(false);
          console.log("Current microphone permission state:", result.state);
        } else {
          console.log("Current microphone permission state:", result.state);
        }
      })
      .catch((error) => {
        console.log("Unable to query microphone permission state:", error);
      });
      
    // Cleanup function to stop recognition when component unmounts
    return () => {
      if (recognitionRef.current) {
        try {
          // Cancel any pending auto-restart
          if (restartTimerRef.current) {
            clearTimeout(restartTimerRef.current);
            restartTimerRef.current = null;
          }
          
          // Try to stop recognition gracefully
          isListeningModeEnabledRef.current = false;
          
          if (recognitionRef.current.state === 'running') {
            recognitionRef.current.stop();
          }
        } catch (error) {
          console.error("Error cleaning up speech recognition:", error);
        }
      }
    };
  }, [onEnd, onError, onResult]);
  
  // Start listening function - uses the established recognition instance
  const startListening = useCallback(async () => {
    console.log("Starting listening...");
    
    // Check if speech recognition is available
    if (!browserSupportsSpeechRecognition) {
      console.error("Speech recognition not supported. Try using Chrome browser.");
      return;
    }
    
    // Update UI state immediately
    setIsListening(true);
    
    // Reset transcript state for a fresh start
    setTranscript('');
    
    // If speech recognition instance isn't available, we can't continue
    if (!recognitionRef.current) {
      console.error('No speech recognition instance available');
      setIsListening(false);
      if (onStart) onStart();
      return;
    }
    
    // Request microphone access if needed
    if (microphoneAccessGranted === null || microphoneAccessGranted === false) {
      const granted = await requestMicrophoneAccess();
      if (!granted) {
        console.warn("Microphone permission denied");
        setIsListening(false);
        if (onStart) onStart();
        return;
      }
    }
    
    // Enable listening mode flag for auto-restart logic
    isListeningModeEnabledRef.current = true;
    
    try {
      console.log("Starting continuous speech recognition...");
      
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
              setIsListening(false);
            }
          }, 200);
        } catch (abortError) {
          console.error("Failed to abort existing recognition:", abortError);
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
      
      if (onStart) onStart();
    }
  }, [browserSupportsSpeechRecognition, microphoneAccessGranted, onStart, requestMicrophoneAccess]);
  
  // Stop listening function
  const stopListening = useCallback(() => {
    console.log("Stopping continuous speech recognition...");
    
    // Disable listening mode flag to prevent auto-restart
    isListeningModeEnabledRef.current = false;
    
    // Update UI state
    setIsListening(false);
    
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
  }, [onEnd]);
  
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