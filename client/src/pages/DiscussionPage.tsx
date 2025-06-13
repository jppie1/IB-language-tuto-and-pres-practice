import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Mic, MicOff, Clock, MessageSquare } from "lucide-react";

interface DiscussionExchange {
  id: number;
  question: string;
  response: string | null;
  transcript: string | null;
}

interface DiscussionSession {
  id: number;
  preparedSpeechId: number;
  startTime: string;
  endTime: string | null;
  duration: number | null;
}

interface PreparedSpeech {
  id: number;
  transcript: string;
  extractId: number;
}

interface LiteraryExtract {
  id: number;
  title: string;
  author: string;
  text: string;
}

export default function DiscussionPage() {
  const [, navigate] = useLocation();
  const [, params] = useRoute<{ id: string }>("/discussion/:id");
  const { toast } = useToast();
  const sessionId = params?.id ? parseInt(params.id, 10) : null;

  // State
  const [session, setSession] = useState<DiscussionSession | null>(null);
  const [exchanges, setExchanges] = useState<DiscussionExchange[]>([]);
  const [preparedSpeech, setPreparedSpeech] = useState<PreparedSpeech | null>(null);
  const [extract, setExtract] = useState<LiteraryExtract | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentExchangeIndex, setCurrentExchangeIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [timer, setTimer] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);

  // Recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Load discussion session data
  useEffect(() => {
    if (!sessionId) {
      setIsLoading(false);
      return;
    }

    async function loadDiscussion() {
      try {
        const response = await fetch(`/api/discussion-sessions/${sessionId}`);
        if (!response.ok) {
          throw new Error("Failed to load discussion session");
        }

        const data = await response.json();
        setSession(data.session);
        setExchanges(data.exchanges || []);
        setPreparedSpeech(data.preparedSpeech);
        setExtract(data.extract);
      } catch (error) {
        console.error("Error loading discussion:", error);
        toast({
          title: "Error",
          description: "Failed to load discussion session",
          variant: "destructive",
        });
        navigate("/");
      } finally {
        setIsLoading(false);
      }
    }

    loadDiscussion();
  }, [sessionId, navigate, toast]);

  // Timer effect
  useEffect(() => {
    if (timer > 0) {
      timerRef.current = setTimeout(() => setTimer(timer - 1), 1000);
    } else if (timer === 0 && timerRef.current) {
      clearTimeout(timerRef.current);
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [timer]);

  // Auto-end discussion after 4 minutes
  useEffect(() => {
    if (session && !session.endTime) {
      const startTime = new Date(session.startTime).getTime();
      const now = Date.now();
      const elapsed = Math.floor((now - startTime) / 1000);
      
      if (elapsed >= 240) { // 4 minutes
        endDiscussion();
      } else {
        setTimer(240 - elapsed);
      }
    }
  }, [session]);

  // Start recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await processRecording(audioBlob);
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (error) {
      console.error("Error starting recording:", error);
      toast({
        title: "Recording Error",
        description: "Failed to access microphone",
        variant: "destructive",
      });
    }
  };

  // Stop recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
    setIsRecording(false);
  };

  // Process recording
  const processRecording = async (audioBlob: Blob) => {
    if (!sessionId) return;

    setIsProcessing(true);
    
    try {
      // Transcribe audio
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');
      
      const transcribeResponse = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });

      if (!transcribeResponse.ok) {
        throw new Error('Transcription failed');
      }

      const { text } = await transcribeResponse.json();
      
      // Submit response
      const currentExchange = exchanges[currentExchangeIndex];
      if (currentExchange) {
        const response = await fetch(`/api/discussion-exchanges/${currentExchange.id}/response`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            response: text,
            transcript: text,
          }),
        });

        if (response.ok) {
          const responseData = await response.json();
          
          // Update local state with the response
          const updatedExchanges = [...exchanges];
          updatedExchanges[currentExchangeIndex] = {
            ...currentExchange,
            response: text,
            transcript: text,
          };
          setExchanges(updatedExchanges);
          
          // Check if a new question was generated
          if (responseData.newQuestionCreated && responseData.newQuestion) {
            // Add the new question to the exchanges
            const newExchanges = [...updatedExchanges, responseData.newQuestion];
            setExchanges(newExchanges);
            setCurrentExchangeIndex(currentExchangeIndex + 1);
            
            // Play AI voice response if there's a conversational response
            if (responseData.newQuestion.metadata) {
              try {
                const metadata = JSON.parse(responseData.newQuestion.metadata);
                if (metadata.conversationalResponse) {
                  
                  // Delay slightly to let UI update first
                  setTimeout(() => {
                    const utterance = new SpeechSynthesisUtterance(metadata.conversationalResponse);
                    utterance.rate = 0.9;
                    utterance.pitch = 1.0;
                    utterance.voice = speechSynthesis.getVoices().find(voice => 
                      voice.name.includes('Google') || voice.name.includes('Microsoft')
                    ) || speechSynthesis.getVoices()[0];
                    
                    // Speak the conversational response first
                    speechSynthesis.speak(utterance);
                    
                    // Then speak the question after a brief pause
                    utterance.onend = () => {
                      setTimeout(() => {
                        const questionUtterance = new SpeechSynthesisUtterance(responseData.newQuestion.question);
                        questionUtterance.rate = 0.9;
                        questionUtterance.pitch = 1.0;
                        questionUtterance.voice = utterance.voice;
                        speechSynthesis.speak(questionUtterance);
                      }, 500);
                    };
                  }, 300);
                }
              } catch (e) {
                console.warn("Could not parse metadata for voice response", e);
              }
            }
          } else {
            // No new question generated - continue with existing questions or end
            if (currentExchangeIndex < exchanges.length - 1) {
              setCurrentExchangeIndex(currentExchangeIndex + 1);
            } else if (updatedExchanges.length < 3) {
              // If we have fewer than 3 total exchanges, try to generate one more
              // This is a fallback - the server should have generated a question
              console.warn("No new question generated by server, but we have room for more");
              endDiscussion();
            } else {
              // End after reasonable number of exchanges
              endDiscussion();
            }
          }
        }
      }
    } catch (error) {
      console.error("Error processing recording:", error);
      toast({
        title: "Error",
        description: "Failed to process your response",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // End discussion
  const endDiscussion = async () => {
    if (!sessionId) return;

    try {
      await fetch(`/api/discussion-sessions/${sessionId}/end`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ difficultyLevel: 'b2' }),
      });

      navigate(`/discussion-feedback/${sessionId}`);
    } catch (error) {
      console.error("Error ending discussion:", error);
      toast({
        title: "Error",
        description: "Failed to end discussion session",
        variant: "destructive",
      });
    }
  };

  // Format time display
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };



  if (isLoading) {
    return (
      <div className="container py-10">
        <Card>
          <CardContent className="flex items-center justify-center py-20">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
              <p>Loading discussion session...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session || !exchanges.length) {
    return (
      <div className="container py-10">
        <Card>
          <CardContent className="text-center py-20">
            <h2 className="text-2xl font-bold mb-4">Discussion Not Found</h2>
            <p className="text-muted-foreground mb-6">
              The discussion session could not be loaded.
            </p>
            <Button onClick={() => navigate("/")}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentExchange = exchanges[currentExchangeIndex];
  const progress = ((currentExchangeIndex + 1) / exchanges.length) * 100;

  return (
    <div className="container py-6">
      <div className="mb-6">
        <Button variant="outline" onClick={() => navigate("/")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Home
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Discussion Panel */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" />
                  Discussion Phase
                </CardTitle>
                <div className="flex items-center gap-4">
                  <Badge variant="outline" className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatTime(timer)}
                  </Badge>
                  <Badge variant="secondary">
                    Question {currentExchangeIndex + 1} of {exchanges.length}
                  </Badge>
                </div>
              </div>
              <Progress value={progress} className="h-2" />
            </CardHeader>
            
            <CardContent className="space-y-6">
              {currentExchange && (
                <>
                  <div className="bg-muted p-4 rounded-lg">
                    <h3 className="font-semibold mb-2">Current Question:</h3>
                    <p className="text-lg">{currentExchange.question}</p>
                  </div>

                  <div className="flex flex-col items-center gap-4">
                    {!currentExchange.response ? (
                      <>
                        <Button
                          size="lg"
                          onClick={isRecording ? stopRecording : startRecording}
                          disabled={isProcessing}
                          className={`w-32 h-32 rounded-full ${
                            isRecording ? 'bg-red-500 hover:bg-red-600' : ''
                          }`}
                        >
                          {isRecording ? (
                            <MicOff className="h-8 w-8" />
                          ) : (
                            <Mic className="h-8 w-8" />
                          )}
                        </Button>
                        
                        <p className="text-center text-muted-foreground">
                          {isRecording 
                            ? "Recording... Click to stop"
                            : isProcessing
                            ? "Processing your response..."
                            : "Click to start recording your response"
                          }
                        </p>
                      </>
                    ) : (
                      <div className="w-full">
                        <h4 className="font-semibold mb-2">Your Response:</h4>
                        <div className="bg-green-50 dark:bg-green-900/20 p-4 rounded-lg border border-green-200 dark:border-green-800">
                          <p>{currentExchange.response}</p>
                        </div>
                        
                        {currentExchangeIndex < exchanges.length - 1 ? (
                          <Button 
                            className="mt-4 w-full" 
                            onClick={() => setCurrentExchangeIndex(currentExchangeIndex + 1)}
                          >
                            Next Question
                          </Button>
                        ) : (
                          <Button 
                            className="mt-4 w-full" 
                            onClick={endDiscussion}
                          >
                            Complete Discussion
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Extract Reference */}
          {extract && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Literary Extract</CardTitle>
              </CardHeader>
              <CardContent>
                <h4 className="font-semibold">{extract.title}</h4>
                <p className="text-sm text-muted-foreground mb-3">by {extract.author}</p>
                <div className="text-sm bg-muted p-3 rounded max-h-32 overflow-y-auto">
                  {extract.text && extract.text.length > 200 
                    ? `${extract.text.substring(0, 200)}...`
                    : extract.text || "No extract text available"
                  }
                </div>
              </CardContent>
            </Card>
          )}

          {/* Progress Overview */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Progress</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {exchanges.map((exchange, index) => (
                  <div key={exchange.id} className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${
                      exchange.response 
                        ? 'bg-green-500' 
                        : index === currentExchangeIndex 
                        ? 'bg-blue-500' 
                        : 'bg-gray-300'
                    }`} />
                    <span className={`text-sm ${
                      index === currentExchangeIndex ? 'font-semibold' : ''
                    }`}>
                      Question {index + 1}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}