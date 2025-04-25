import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Loader2, Mic, Square, Info, FileText } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';

interface Message {
  id: number;
  content: string;
  isAI: boolean;
  timestamp: Date;
}

interface Session {
  id: number;
  topic: string;
  startTime: string;
}

export default function SimpleConversation2Page() {
  // State
  const [apiKey, setApiKey] = useState<string>('');
  const [topic, setTopic] = useState<string>('Daily Life');
  const [difficultyLevel, setDifficultyLevel] = useState<string>('intermediate');
  
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showingTranscript, setShowingTranscript] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerDisplay, setTimerDisplay] = useState('00:00');
  
  // Audio recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Effect to check for OpenAI API key on mount
  useEffect(() => {
    const storedApiKey = sessionStorage.getItem('openai-api-key');
    if (storedApiKey) {
      setApiKey(storedApiKey);
      checkApiKey(storedApiKey);
    } else {
      checkEnvironmentApiKey();
    }
  }, []);
  
  // Check environment API key
  const checkEnvironmentApiKey = async () => {
    try {
      const response = await fetch('/api/check-api-key');
      const data = await response.json();
      
      if (data.valid) {
        console.log('Environment API key available');
      }
    } catch (error) {
      console.error('Error checking environment API key:', error);
    }
  };
  
  // Validate API key
  const checkApiKey = async (key: string) => {
    try {
      const response = await apiRequest('POST', '/api/validate-api-key', { apiKey: key });
      const data = await response.json();
      
      if (data.valid) {
        setApiKey(key);
        sessionStorage.setItem('openai-api-key', key);
      } else {
        setErrorMessage('Invalid API key');
      }
    } catch (error) {
      console.error('Error validating API key:', error);
      setErrorMessage('Error validating API key');
    }
  };
  
  // Start session
  const startSession = async () => {
    try {
      // Create a new session
      const response = await apiRequest('POST', '/api/sessions', { 
        topic,
        difficultyLevel
      });
      
      const data = await response.json();
      setSession(data.session);
      setMessages([data.initialMessage]);
      
      // Start the timer
      setElapsedTime(0);
      
      return data.session;
    } catch (error) {
      console.error('Error starting session:', error);
      setErrorMessage('Error starting session. Please try again.');
    }
  };
  
  // Start recording
  const startRecording = async () => {
    if (isRecording || isProcessing) return;
    
    try {
      setErrorMessage(null);
      audioChunksRef.current = [];
      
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
      
      recorder.ondataavailable = (event) => {
        console.log("Data available:", event.data.size, "bytes");
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      recorder.onstop = () => {
        console.log("MediaRecorder stopped with", audioChunksRef.current.length, "chunks");
        stream.getTracks().forEach(track => track.stop());
        
        // Create audio blob
        if (audioChunksRef.current.length > 0) {
          const audioType = mediaRecorderRef.current?.mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: audioType });
          
          // Process recording
          processRecording(audioBlob, audioType);
        } else {
          setErrorMessage('No audio recorded');
          setIsRecording(false);
        }
      };
      
      recorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        setErrorMessage('Recording error occurred');
        setIsRecording(false);
      };
      
      // Start recording with time slices
      recorder.start(1000);
      setIsRecording(true);
      console.log("Recording started with mime type:", options.mimeType);
      
    } catch (error) {
      console.error('Failed to start recording:', error);
      setErrorMessage(`Failed to start recording: ${error}`);
      setIsRecording(false);
    }
  };
  
  // Stop recording
  const stopRecording = () => {
    if (!isRecording) return;
    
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
        setErrorMessage(`Failed to stop recording: ${error}`);
        setIsRecording(false);
      }
    }
  };
  
  // Process recording
  const processRecording = async (audioBlob: Blob, audioType: string) => {
    if (!session) return;
    
    try {
      setIsProcessing(true);
      
      // Log some debug info
      console.log(`Processing audio blob: ${audioBlob.size} bytes, type: ${audioType}`);
      
      // Create a FormData object to send the file
      const formData = new FormData();
      const fileExtension = audioType.includes('mp4') ? 'mp4' : 'webm';
      formData.append('audio', audioBlob, `recording.${fileExtension}`);
      formData.append('sessionId', session.id.toString());
      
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
      
      if (data.text) {
        setTranscript(data.text);
        
        // Get AI response by sending the transcript as a message
        await sendMessage(data.text);
      } else {
        console.log("No speech detected or empty transcription returned");
        setErrorMessage("No speech detected. Please try speaking again.");
      }
      
    } catch (error) {
      console.error('Processing error:', error);
      setErrorMessage(`Processing error: ${error}`);
    } finally {
      setIsProcessing(false);
    }
  };
  
  // Send message to get AI response
  const sendMessage = async (text: string) => {
    if (!session) return;
    
    try {
      const response = await apiRequest('POST', '/api/messages', {
        sessionId: session.id,
        message: text,
        difficultyLevel
      });
      
      const data = await response.json();
      
      // Update messages with both student and AI messages
      setMessages(prevMessages => [
        ...prevMessages, 
        data.studentMessage,
        data.aiMessage
      ]);
      
    } catch (error) {
      console.error('Error sending message:', error);
      setErrorMessage('Failed to get AI response');
    }
  };
  
  // End conversation
  const endConversation = async () => {
    if (!session) return;
    
    try {
      setIsEnding(true);
      
      // Stop any ongoing recording
      if (isRecording && mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
      }
      
      // End the session
      await apiRequest('POST', '/api/sessions/end', { 
        sessionId: session.id 
      });
      
      // Reset session
      setSession(null);
      setMessages([]);
      setTranscript('');
      setElapsedTime(0);
      setTimerDisplay('00:00');
      
    } catch (error) {
      console.error('Error ending conversation:', error);
      setErrorMessage('Failed to end conversation');
    } finally {
      setIsEnding(false);
    }
  };
  
  // Timer effect
  useEffect(() => {
    if (session) {
      const timer = setInterval(() => {
        setElapsedTime(prev => {
          const newTime = prev + 1;
          
          // Format time display
          const minutes = Math.floor(newTime / 60);
          const seconds = newTime % 60;
          setTimerDisplay(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
          
          // Auto-end after 10 minutes (600 seconds)
          if (newTime >= 600) {
            console.log("10 minutes reached, auto-ending session");
            endConversation().catch(error => {
              console.error("End session error:", error);
            });
          }
          
          return newTime;
        });
      }, 1000);
      
      return () => clearInterval(timer);
    }
  }, [session]);
  
  // Toggle transcript visibility
  const toggleTranscript = () => {
    setShowingTranscript(prev => !prev);
  };
  
  // If no session yet
  if (!session) {
    return (
      <div className="container py-8 max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Simple Conversation Mode</h1>
        
        <Card>
          <CardHeader>
            <CardTitle>Start a New Conversation</CardTitle>
            <CardDescription>
              Choose a topic and difficulty level to start practicing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Topic</label>
              <select 
                className="w-full p-2 border rounded-md"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                <option value="Daily Life">Daily Life</option>
                <option value="Environment">Environment</option>
                <option value="Technology">Technology</option>
                <option value="Education">Education</option>
                <option value="Health">Health</option>
                <option value="Culture">Culture</option>
                <option value="Travel">Travel</option>
                <option value="Social Issues">Social Issues</option>
                <option value="Entertainment">Entertainment</option>
                <option value="Sports">Sports</option>
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium mb-1">Difficulty Level</label>
              <select 
                className="w-full p-2 border rounded-md"
                value={difficultyLevel}
                onChange={(e) => setDifficultyLevel(e.target.value)}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter>
            <Button onClick={startSession}>
              Start Conversation
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="container py-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Simple Conversation Mode</h1>
      
      <div className="w-full space-y-4">
        {/* Timer and controls */}
        <div className="flex items-center justify-between">
          <div className="text-2xl font-bold">
            {timerDisplay}
          </div>
          <div className="space-x-2">
            <Button
              variant={isRecording ? "destructive" : "default"}
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing || isEnding}
            >
              {isRecording ? (
                <>
                  <Square className="mr-2 h-4 w-4" /> Stop
                </>
              ) : (
                <>
                  <Mic className="mr-2 h-4 w-4" /> Speak
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={toggleTranscript}
              disabled={!transcript}
            >
              <FileText className="mr-2 h-4 w-4" /> Transcript
            </Button>
            <Button
              variant="secondary"
              onClick={endConversation}
              disabled={isEnding}
            >
              {isEnding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              End Conversation
            </Button>
          </div>
        </div>
        
        {/* Status indicators */}
        {isProcessing && (
          <Alert className="bg-yellow-50 dark:bg-yellow-950">
            <Loader2 className="h-4 w-4 animate-spin" />
            <AlertTitle>Processing your speech...</AlertTitle>
            <AlertDescription>
              Your recording is being analyzed. This may take a moment.
            </AlertDescription>
          </Alert>
        )}
        
        {errorMessage && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}
        
        {/* Conversation display */}
        <Card className="w-full">
          <CardHeader>
            <CardTitle>{session.topic}</CardTitle>
            <CardDescription>
              {isRecording 
                ? "Recording your speech..." 
                : isProcessing 
                  ? "Processing your speech..." 
                  : "Press Speak to start talking"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[400px] pr-4">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-muted-foreground">No messages yet. Start speaking to begin the conversation.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${
                        message.isAI ? "justify-start" : "justify-end"
                      }`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg p-3 ${
                          message.isAI
                            ? "bg-muted text-foreground"
                            : "bg-primary text-primary-foreground"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{message.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </CardContent>
          <CardFooter className="flex justify-between">
            <div className="flex items-center">
              <Info className="mr-2 h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                {isRecording 
                  ? "Click Stop when you've finished speaking" 
                  : "Click Speak to start recording"}
              </span>
            </div>
            <div className="text-sm text-muted-foreground">
              {isProcessing ? "Processing..." : isRecording ? "Recording" : "Ready"}
            </div>
          </CardFooter>
        </Card>
        
        {/* Transcript display */}
        {showingTranscript && transcript && (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Your Speech Transcript</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap">{transcript}</p>
            </CardContent>
            <CardFooter>
              <Button variant="outline" onClick={toggleTranscript}>
                Hide Transcript
              </Button>
            </CardFooter>
          </Card>
        )}
      </div>
    </div>
  );
}