import { useState, useCallback, useRef, useEffect } from 'react';

interface UseSimpleRecorderProps {
  onResult?: (text: string) => void;
  onProcessingStart?: () => void;
  onProcessingEnd?: () => void;
  onError?: (error: Error) => void;
  sessionId?: number;
}

export function useSimpleRecorder({
  onResult,
  onProcessingStart,
  onProcessingEnd,
  onError,
  sessionId
}: UseSimpleRecorderProps = {}) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [microphoneAccessGranted, setMicrophoneAccessGranted] = useState<boolean | null>(null);
  
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  
  // Check if the browser supports the necessary APIs
  const browserSupported = typeof window !== 'undefined' && 
    'MediaRecorder' in window && 
    'navigator' in window && 
    'mediaDevices' in navigator && 
    'getUserMedia' in navigator.mediaDevices;
  
  // Function to request microphone access
  const requestMicrophoneAccess = useCallback(async () => {
    if (!browserSupported) {
      setErrorMessage('Your browser does not support recording.');
      setMicrophoneAccessGranted(false);
      return false;
    }
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop()); // Stop the stream right away
      setMicrophoneAccessGranted(true);
      setErrorMessage(null);
      return true;
    } catch (error) {
      console.error('Microphone access error:', error);
      setErrorMessage('Microphone access denied. Please allow microphone access to use this feature.');
      setMicrophoneAccessGranted(false);
      
      if (onError) {
        onError(error instanceof Error ? error : new Error('Failed to access microphone'));
      }
      return false;
    }
  }, [browserSupported, onError]);
  
  // Check microphone access on mount
  useEffect(() => {
    // Only check if we haven't already determined microphone access
    if (microphoneAccessGranted === null && browserSupported) {
      requestMicrophoneAccess();
    }
  }, [microphoneAccessGranted, browserSupported, requestMicrophoneAccess]);
  
  // Start recording function
  const startRecording = useCallback(async () => {
    if (!browserSupported) {
      setErrorMessage('Your browser does not support recording.');
      if (onError) onError(new Error('Browser does not support recording'));
      return;
    }
    
    // If we haven't checked microphone access yet or it was denied, request it
    if (microphoneAccessGranted !== true) {
      const granted = await requestMicrophoneAccess();
      if (!granted) return;
    }
    
    try {
      setErrorMessage(null);
      audioChunks.current = [];
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Configure MediaRecorder with better audio quality
      let options: MediaRecorderOptions = { 
        audioBitsPerSecond: 128000 // Higher bit rate for better quality
      };
      
      // Try to use better codec if available
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options.mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options.mimeType = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options.mimeType = 'audio/mp4';
      } else {
        console.log('Using default audio format');
      }
      
      mediaRecorder.current = new MediaRecorder(stream, options);
      
      mediaRecorder.current.ondataavailable = (event) => {
        console.log("MediaRecorder ondataavailable:", event.data.size);
        if (event.data.size > 0) {
          audioChunks.current.push(event.data);
        }
      };
      
      mediaRecorder.current.onstop = async () => {
        console.log("MediaRecorder stopped, processing chunks:", audioChunks.current.length);
        
        // Ensure we have the final data chunk
        if (mediaRecorder.current && mediaRecorder.current.state !== 'inactive') {
          mediaRecorder.current.requestData();
        }
        
        // Release the microphone
        stream.getTracks().forEach(track => track.stop());
        
        // Process the recording
        await processRecording();
      };
      
      mediaRecorder.current.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        setErrorMessage('An error occurred while recording.');
        if (onError) onError(new Error('MediaRecorder error'));
      };
      
      // Start recording with a time slice to ensure we get data frequently
      mediaRecorder.current.start(1000); // Get data every second
      console.log("MediaRecorder started with format:", options.mimeType || "default");
      setIsRecording(true);
      
    } catch (error) {
      console.error('Recording error:', error);
      setErrorMessage('Failed to start recording.');
      if (onError) onError(error instanceof Error ? error : new Error('Failed to start recording'));
    }
  }, [browserSupported, microphoneAccessGranted, requestMicrophoneAccess, onError]);
  
  // Stop recording function
  const stopRecording = useCallback(() => {
    if (mediaRecorder.current && isRecording) {
      mediaRecorder.current.stop();
      setIsRecording(false);
    }
  }, [isRecording]);
  
  // Process the recording
  const processRecording = useCallback(async () => {
    if (audioChunks.current.length === 0) {
      setErrorMessage('No audio recorded.');
      return;
    }
    
    try {
      setIsProcessing(true);
      if (onProcessingStart) onProcessingStart();
      
      // Log information about the chunks
      console.log(`Processing ${audioChunks.current.length} audio chunks`);
      
      // Determine the audio format from the MediaRecorder
      const audioType = mediaRecorder.current?.mimeType || 'audio/webm';
      const fileExtension = audioType.includes('mp4') ? 'mp4' : 'webm';
      
      // Create a blob from the audio chunks with the correct mime type
      const audioBlob = new Blob(audioChunks.current, { type: audioType });
      console.log(`Created audio blob of size: ${audioBlob.size} bytes with type: ${audioType}`);
      
      // Create a FormData object to send the file
      const formData = new FormData();
      formData.append('audio', audioBlob, `recording.${fileExtension}`);
      
      // Add sessionId if available
      if (sessionId) {
        formData.append('sessionId', sessionId.toString());
      }
      
      // Send to server for transcription
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error(`Server returned ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      // Call the onResult callback with the transcribed text
      if (onResult) {
        onResult(data.text);
      }
      
    } catch (error) {
      console.error('Processing error:', error);
      setErrorMessage('Failed to process recording.');
      if (onError) onError(error instanceof Error ? error : new Error('Failed to process recording'));
    } finally {
      setIsProcessing(false);
      if (onProcessingEnd) onProcessingEnd();
    }
  }, [onProcessingStart, onProcessingEnd, onResult, onError, sessionId]);
  
  // Reset function to clear any errors and recording state
  const resetRecording = useCallback(() => {
    setErrorMessage(null);
    setIsRecording(false);
    setIsProcessing(false);
    audioChunks.current = [];
    
    if (mediaRecorder.current && isRecording) {
      try {
        mediaRecorder.current.stop();
      } catch (error) {
        console.error('Error stopping recorder during reset:', error);
      }
    }
  }, [isRecording]);
  
  return {
    isRecording,
    isProcessing,
    startRecording,
    stopRecording,
    resetRecording,
    errorMessage,
    browserSupported,
    micPermissionGranted: microphoneAccessGranted,
    requestMicrophoneAccess
  };
}