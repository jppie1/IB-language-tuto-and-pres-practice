import { useCallback, useEffect, useRef, useState } from 'react';

interface UseSimpleRecorderOptions {
  onResult?: (transcript: string) => void;
  onProcessingStart?: () => void;
  onProcessingEnd?: () => void;
  onError?: (error: any) => void;
  sessionId?: number;
}

interface UseSimpleRecorderReturn {
  isRecording: boolean;
  isProcessing: boolean;
  startRecording: () => void;
  stopRecording: () => void;
  resetRecording: () => void;
  errorMessage: string | null;
  browserSupported: boolean;
  micPermissionGranted: boolean | null;
  requestMicrophoneAccess: () => Promise<boolean>;
}

/**
 * A simplified recorder hook that uses the MediaRecorder API to record audio
 * and uploads it as a complete file when finished for more reliable processing.
 */
export function useSimpleRecorder({
  onResult,
  onProcessingStart,
  onProcessingEnd,
  onError,
  sessionId
}: UseSimpleRecorderOptions = {}): UseSimpleRecorderReturn {
  // State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [browserSupported, setBrowserSupported] = useState<boolean>(true);
  const [micPermissionGranted, setMicPermissionGranted] = useState<boolean | null>(null);
  
  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Check browser support on mount
  useEffect(() => {
    const isSupported = !!(
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      window.MediaRecorder
    );
    
    setBrowserSupported(isSupported);
    
    if (!isSupported) {
      setErrorMessage("Your browser doesn't support audio recording. Please try using Chrome or Firefox.");
    }
    
    // Clean up on unmount
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
      mediaRecorderRef.current = null;
      mediaStreamRef.current = null;
    };
  }, []);
  
  // Request microphone access
  const requestMicrophoneAccess = useCallback(async (): Promise<boolean> => {
    if (!browserSupported) {
      return false;
    }
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setMicPermissionGranted(true);
      return true;
    } catch (error) {
      console.error("Error accessing microphone:", error);
      setMicPermissionGranted(false);
      setErrorMessage("Microphone access denied. Please allow microphone access to use this feature.");
      if (onError) onError(error);
      return false;
    }
  }, [browserSupported, onError]);
  
  // Start recording
  const startRecording = useCallback(async () => {
    // Clear previous error state
    setErrorMessage(null);
    
    // Check if already recording
    if (isRecording) {
      console.log("Already recording, ignoring start request");
      return;
    }
    
    // Check browser support
    if (!browserSupported) {
      setErrorMessage("Your browser doesn't support audio recording.");
      return;
    }
    
    // Check if we have microphone access
    if (micPermissionGranted === false) {
      console.log("Microphone permission was previously denied, requesting again");
      const granted = await requestMicrophoneAccess();
      if (!granted) return;
    } else if (micPermissionGranted === null) {
      console.log("No microphone permission state, requesting access");
      const granted = await requestMicrophoneAccess();
      if (!granted) return;
    }
    
    // Ensure we have a media stream
    if (!mediaStreamRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
      } catch (error) {
        console.error("Error accessing microphone:", error);
        setErrorMessage("Could not access microphone. Please check permissions.");
        if (onError) onError(error);
        return;
      }
    }
    
    // Clear previous audio chunks
    audioChunksRef.current = [];
    
    try {
      // Create a new MediaRecorder instance
      const recorder = new MediaRecorder(mediaStreamRef.current, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      // Set up event handlers
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      recorder.onstart = () => {
        console.log("Recording started");
        setIsRecording(true);
      };
      
      recorder.onstop = async () => {
        console.log("Recording stopped, processing audio...");
        setIsRecording(false);
        setIsProcessing(true);
        if (onProcessingStart) onProcessingStart();
        
        try {
          await processAudio();
        } catch (error) {
          console.error("Error processing audio:", error);
          setErrorMessage("Error processing audio. Please try again.");
          if (onError) onError(error);
        } finally {
          setIsProcessing(false);
          if (onProcessingEnd) onProcessingEnd();
        }
      };
      
      recorder.onerror = (event) => {
        console.error("MediaRecorder error:", event);
        setErrorMessage("Recording error. Please try again.");
        if (onError) onError(event);
      };
      
      // Start recording
      recorder.start(1000); // Collect data in 1-second chunks
      mediaRecorderRef.current = recorder;
      
    } catch (error) {
      console.error("Error starting recording:", error);
      setErrorMessage("Could not start recording. Please try again.");
      if (onError) onError(error);
    }
  }, [
    isRecording,
    browserSupported,
    micPermissionGranted,
    requestMicrophoneAccess,
    onError,
    onProcessingStart,
    onProcessingEnd
  ]);
  
  // Stop recording
  const stopRecording = useCallback(() => {
    if (!isRecording || !mediaRecorderRef.current) {
      console.log("Not recording, ignoring stop request");
      return;
    }
    
    try {
      mediaRecorderRef.current.stop();
      console.log("Recording stopped");
    } catch (error) {
      console.error("Error stopping recording:", error);
      setErrorMessage("Error stopping recording. Please try again.");
      if (onError) onError(error);
    }
  }, [isRecording, onError]);
  
  // Reset recording state
  const resetRecording = useCallback(() => {
    setIsRecording(false);
    setIsProcessing(false);
    setErrorMessage(null);
    
    // Clear audio chunks
    audioChunksRef.current = [];
    
    // Stop any active MediaRecorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (error) {
        console.error("Error stopping MediaRecorder:", error);
      }
    }
    
    // Don't stop the media stream as we might reuse it for the next recording
  }, []);
  
  // Process the recorded audio
  const processAudio = async () => {
    if (audioChunksRef.current.length === 0) {
      console.warn("No audio chunks to process");
      return;
    }
    
    try {
      // Create a Blob from the audio chunks
      const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm;codecs=opus' });
      console.log(`Audio recorded (${audioBlob.size} bytes)`);
      
      // Create FormData to send the audio file
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');
      
      // Add session ID if available
      if (sessionId) {
        formData.append('sessionId', sessionId.toString());
      }
      
      // Upload the audio for processing
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Server error: ${errorText}`);
      }
      
      const data = await response.json();
      console.log("Transcription result:", data);
      
      // Call onResult callback with the transcription text
      if (onResult && data.text) {
        onResult(data.text);
      }
      
    } catch (error) {
      console.error("Error processing audio:", error);
      setErrorMessage("Error processing audio. Please try again.");
      if (onError) onError(error);
      throw error; // Re-throw for the caller to handle
    }
  };
  
  return {
    isRecording,
    isProcessing,
    startRecording,
    stopRecording,
    resetRecording,
    errorMessage,
    browserSupported,
    micPermissionGranted,
    requestMicrophoneAccess
  };
}