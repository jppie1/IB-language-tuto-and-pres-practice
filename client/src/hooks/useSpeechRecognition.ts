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
  
  const recognitionRef = useRef<any>(null);
  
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
    recognition.continuous = continuous;
    recognition.interimResults = interimResults;
    recognition.lang = 'en-US';
    
    recognition.onresult = (event: any) => {
      console.log("Speech recognition result received");
      let currentTranscript = '';
      for (let i = 0; i < event.results.length; i++) {
        currentTranscript += event.results[i][0].transcript;
      }
      console.log("Transcript:", currentTranscript);
      setTranscript(currentTranscript);
      if (onResult) onResult(currentTranscript);
    };
    
    recognition.onend = () => {
      console.log("Speech recognition ended");
      setIsListening(false);
      if (onEnd) onEnd();
    };
    
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error', event);
      
      // Help the user troubleshoot common issues
      if (event.error === 'not-allowed') {
        console.error("Microphone permission denied");
        alert("Please allow microphone access for speech recognition to work. You may need to click the microphone icon in the browser address bar and enable it.");
      } else if (event.error === 'no-speech') {
        console.log("No speech detected");
      } else if (event.error === 'audio-capture') {
        console.error("No microphone found");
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
  
  const startListening = useCallback(() => {
    if (!recognitionRef.current) {
      console.warn('No speech recognition available - using fallback input mode');
      setIsListening(true);
      if (onStart) onStart();
      return;
    }
    
    try {
      recognitionRef.current.start();
      setIsListening(true);
      if (onStart) onStart();
    } catch (error) {
      console.error('Error starting speech recognition:', error);
      // Set listening to true anyway, so we can at least show the UI elements
      setIsListening(true);
      if (onStart) onStart();
    }
  }, [onStart]);
  
  const stopListening = useCallback(() => {
    if (!recognitionRef.current) {
      console.warn('No speech recognition available - ending fallback input mode');
      setIsListening(false);
      if (onEnd) onEnd();
      return;
    }
    
    try {
      recognitionRef.current.stop();
      // Sometimes the onEnd event doesn't fire in some browsers, so we'll force it
      setIsListening(false);
    } catch (error) {
      console.error('Error stopping speech recognition:', error);
      // Ensure we end the listening state even if there's an error
      setIsListening(false);
      if (onEnd) onEnd();
    }
  }, [onEnd]);
  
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
  };
}
