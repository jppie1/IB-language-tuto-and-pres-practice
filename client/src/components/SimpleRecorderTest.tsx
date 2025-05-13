import { useState, useRef, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Mic, Square, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function SimpleRecorderTest() {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [audioURL, setAudioURL] = useState<string | null>(null);
  const [blobSize, setBlobSize] = useState<number | null>(null);
  const [recorderState, setRecorderState] = useState<string>('inactive');
  const [mimeType, setMimeType] = useState<string>('unknown');
  const [isSupported, setIsSupported] = useState<boolean>(true);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Check browser support
  useEffect(() => {
    const checkSupport = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setIsSupported(false);
          setError('Your browser does not support audio recording');
          return;
        }
        
        // Test supported formats
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          setMimeType('audio/webm;codecs=opus');
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
          setMimeType('audio/webm');
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          setMimeType('audio/mp4');
        } else {
          setMimeType('unknown');
        }
        
        // Don't attempt to access mic here - we'll do that only when the user explicitly requests it
        // This avoids triggering permission prompts on page load
      } catch (error) {
        setIsSupported(false);
        setError(`Browser API error: ${error}`);
      }
    };
    
    checkSupport();
  }, []);
  
  const startRecording = useCallback(async () => {
    try {
      // Reset state
      setError(null);
      audioChunksRef.current = [];
      setAudioURL(null);
      setBlobSize(null);
      
      console.log("Attempting to access microphone...");
      
      // First, make a simple request for microphone access with minimal constraints
      try {
        const constraints = { audio: true };
        console.log("Using simple audio constraints:", JSON.stringify(constraints));
        
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        console.log("Microphone access granted successfully!");
        
        // Log details about available tracks to debug
        const tracks = stream.getTracks();
        console.log(`Obtained ${tracks.length} tracks from getUserMedia`);
        tracks.forEach((track, i) => {
          console.log(`Track ${i}: kind=${track.kind}, enabled=${track.enabled}, readyState=${track.readyState}`);
        });
        
        // Set up audio options - try different formats
        let options: MediaRecorderOptions = { 
          audioBitsPerSecond: 128000
        };
        
        // Determine best supported format
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          console.log("Using audio/webm;codecs=opus format");
          options.mimeType = 'audio/webm;codecs=opus';
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
          console.log("Using audio/webm format");
          options.mimeType = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          console.log("Using audio/mp4 format");
          options.mimeType = 'audio/mp4';
        } else {
          console.log("No specific audio format supported, using browser default");
        }
        
        // Create and set up the MediaRecorder
        try {
          const recorder = new MediaRecorder(stream, options);
          mediaRecorderRef.current = recorder;
          setRecorderState(recorder.state);
          
          // Set up event handlers
          recorder.ondataavailable = (event) => {
            console.log(`Data available: ${event.data.size} bytes`);
            if (event.data.size > 0) {
              audioChunksRef.current.push(event.data);
            }
          };
          
          recorder.onstop = () => {
            console.log(`MediaRecorder stopped with ${audioChunksRef.current.length} chunks`);
            setRecorderState('stopped');
            
            // Stop all tracks to release the microphone
            stream.getTracks().forEach(track => {
              console.log(`Stopping ${track.kind} track`);
              track.stop();
            });
            
            // Create audio blob
            if (audioChunksRef.current.length > 0) {
              const audioType = mediaRecorderRef.current?.mimeType || 'audio/webm';
              const audioBlob = new Blob(audioChunksRef.current, { type: audioType });
              console.log(`Created audio blob: ${audioBlob.size} bytes, type: ${audioType}`);
              
              const url = URL.createObjectURL(audioBlob);
              setAudioURL(url);
              setBlobSize(audioBlob.size);
              
              // Upload and process the recording
              processRecording(audioBlob, audioType);
            } else {
              console.warn("No audio chunks recorded");
              setError('No audio recorded. Please check your microphone and try again.');
            }
          };
          
          recorder.onerror = (event) => {
            console.error('MediaRecorder error:', event);
            setError('Recording error occurred. Please try again.');
            setRecorderState('error');
          };
          
          // Start recording with a time slice for regular updates
          console.log("Starting MediaRecorder with 100ms timeslice");
          recorder.start(100); // Get data more frequently (every 100ms)
          setIsRecording(true);
          setRecorderState(recorder.state);
          console.log(`MediaRecorder started in state: ${recorder.state}`);
          
        } catch (recorderError) {
          console.error('MediaRecorder creation error:', recorderError);
          stream.getTracks().forEach(track => track.stop()); // Clean up
          throw new Error(`Could not create MediaRecorder: ${recorderError.message}`);
        }
        
      } catch (micError) {
        console.error('Microphone access error:', micError);
        
        // Check if the error indicates a permission problem
        if (micError.name === 'NotAllowedError' || 
            micError.name === 'PermissionDeniedError' ||
            micError.message.includes('permission') || 
            micError.message.includes('denied')) {
          throw new Error('Microphone permission denied. Please check your browser settings and allow microphone access.');
        } else {
          throw new Error(`Microphone access error: ${micError.message}`);
        }
      }
      
    } catch (error) {
      console.error('Recording startup failed:', error);
      setError(error instanceof Error ? error.message : 'Failed to start recording');
      setIsRecording(false);
      setRecorderState('inactive');
    }
  }, []);
  
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      console.log("Stopping MediaRecorder...");
      try {
        // Request the final data chunk before stopping
        if (mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.requestData();
        }
        mediaRecorderRef.current.stop();
        setIsRecording(false);
      } catch (error) {
        console.error('Error stopping recorder:', error);
        setError(`Failed to stop recording: ${error}`);
      }
    }
  }, []);
  
  const processRecording = async (audioBlob: Blob, audioType: string) => {
    try {
      setIsProcessing(true);
      
      // Log some debug info
      console.log(`Processing audio blob: ${audioBlob.size} bytes, type: ${audioType}`);
      
      // Create a FormData object to send the file
      const formData = new FormData();
      const fileExtension = audioType.includes('mp4') ? 'mp4' : 'webm';
      formData.append('audio', audioBlob, `recording.${fileExtension}`);
      
      // Send to server for transcription
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Server error: ${errorData.error}`);
      }
      
      const data = await response.json();
      setTranscript(data.text || "No speech detected");
      
    } catch (error) {
      console.error('Processing error:', error);
      setError(`Processing error: ${error}`);
    } finally {
      setIsProcessing(false);
    }
  };
  
  if (!isSupported) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Browser Not Supported</CardTitle>
        </CardHeader>
        <CardContent>
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Audio Recorder Test</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <p><strong>Supported Format:</strong> {mimeType}</p>
            <p><strong>Recorder State:</strong> {recorderState}</p>
            {blobSize !== null && <p><strong>Audio Size:</strong> {(blobSize / 1024).toFixed(2)} KB</p>}
          </div>
          <Button
            variant={isRecording ? "destructive" : "default"}
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isProcessing}
          >
            {isRecording ? (
              <>
                <Square className="mr-2 h-4 w-4" /> Stop Recording
              </>
            ) : (
              <>
                <Mic className="mr-2 h-4 w-4" /> Start Recording
              </>
            )}
          </Button>
        </div>
        
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        
        {isProcessing && (
          <div className="flex items-center justify-center p-4">
            <Loader2 className="h-8 w-8 animate-spin text-primary mr-2" />
            <p>Processing audio...</p>
          </div>
        )}
        
        {audioURL && (
          <div className="mt-4">
            <p className="mb-2 font-medium">Recording Preview:</p>
            <audio src={audioURL} controls className="w-full" />
          </div>
        )}
        
        {transcript && (
          <div className="mt-4 p-4 bg-muted rounded-lg">
            <p className="font-medium mb-2">Transcription:</p>
            <p className="whitespace-pre-wrap">{transcript}</p>
          </div>
        )}
      </CardContent>
      <CardFooter>
        <p className="text-sm text-muted-foreground">
          {isRecording ? "Recording in progress..." : "Click Start Recording to begin"}
        </p>
      </CardFooter>
    </Card>
  );
}