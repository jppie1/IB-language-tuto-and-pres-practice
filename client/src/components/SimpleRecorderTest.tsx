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
        
        // Test mic access
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
      } catch (error) {
        setIsSupported(false);
        setError(`Microphone access error: ${error}`);
      }
    };
    
    checkSupport();
  }, []);
  
  const startRecording = useCallback(async () => {
    try {
      setError(null);
      audioChunksRef.current = [];
      setAudioURL(null);
      setBlobSize(null);
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      let options: MediaRecorderOptions = { 
        audioBitsPerSecond: 128000
      };
      
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        options.mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/webm')) {
        options.mimeType = 'audio/webm';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        options.mimeType = 'audio/mp4';
      }
      
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      setRecorderState(recorder.state);
      
      recorder.ondataavailable = (event) => {
        console.log("Data available:", event.data.size, "bytes");
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      recorder.onstop = () => {
        console.log("MediaRecorder stopped with", audioChunksRef.current.length, "chunks");
        setRecorderState('stopped');
        stream.getTracks().forEach(track => track.stop());
        
        // Create audio blob
        if (audioChunksRef.current.length > 0) {
          const audioType = mediaRecorderRef.current?.mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: audioType });
          const url = URL.createObjectURL(audioBlob);
          setAudioURL(url);
          setBlobSize(audioBlob.size);
          
          // Upload and process the recording
          processRecording(audioBlob, audioType);
        } else {
          setError('No audio recorded');
        }
      };
      
      recorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        setError('Recording error occurred');
        setRecorderState('error');
      };
      
      // Start recording with a time slice to ensure data chunks come in regularly
      recorder.start(1000);
      setIsRecording(true);
      setRecorderState(recorder.state);
      console.log("Recording started with mime type:", options.mimeType);
      
    } catch (error) {
      console.error('Failed to start recording:', error);
      setError(`Failed to start recording: ${error}`);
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