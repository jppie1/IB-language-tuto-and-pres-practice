import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { 
  ArrowLeft, 
  RefreshCw, 
  Loader2, 
  Send, 
  SendHorizontal,
  Mic, 
  MicOff, 
  Book, 
  BookOpen,
  MessageSquare,
  Info,
  Play,
  Square,
  Clock,
  Flag,
  AlertCircle
} from "lucide-react";
import { 
  Alert,
  AlertCircle as AlertCircleIcon,
  AlertTitle,
  AlertDescription
} from "@/components/ui/alert";

type Message = {
  id: string;
  role: 'system' | 'assistant' | 'user';
  content: string;
  timestamp: Date;
};

type LiteraryExtract = {
  id: number;
  title: string;
  author: string;
  content: string;
  bookTitle: string;
};

export default function AIDiscussionPage() {
  const [, params] = useRoute("/ai-discussion/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const discussionId = params?.id ? parseInt(params.id, 10) : null;
  
  // State variables
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [userInput, setUserInput] = useState("");
  const [transcript, setTranscript] = useState("");
  const [preparedSpeechId, setPreparedSpeechId] = useState<number | null>(null);
  const [extractInfo, setExtractInfo] = useState<LiteraryExtract | null>(null);
  const [conversationStarted, setConversationStarted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isWaitingForResponse, setIsWaitingForResponse] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Timer state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerDisplay, setTimerDisplay] = useState('00:00');
  const [timerActive, setTimerActive] = useState(false);
  const [sessionDuration, setSessionDuration] = useState<number | null>(null);
  
  // Audio recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // Voices for speech synthesis
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  
  // Timer interval reference
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // Auto-scroll to bottom when messages are added
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);
  
  // Initialize speech synthesis voices
  useEffect(() => {
    if ('speechSynthesis' in window) {
      // Load voices for speech synthesis
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          console.log("Voices loaded successfully:", voices.length);
          
          // Filter for natural-sounding English voices
          const englishVoices = voices.filter(voice => 
            voice.lang.includes('en') && !voice.name.includes('Google')
          );
          
          setAvailableVoices(englishVoices.length > 0 ? englishVoices : voices);
          setVoicesLoaded(true);
          
          // Set a default voice if none is selected
          if (!selectedVoiceId && englishVoices.length > 0) {
            setSelectedVoiceId(englishVoices[0].voiceURI);
            localStorage.setItem('selected-voice-id', englishVoices[0].voiceURI);
          }
        }
      };
      
      // Try immediate load
      loadVoices();
      
      // Some browsers need to listen for voiceschanged event
      window.speechSynthesis.onvoiceschanged = loadVoices;
      
      return () => {
        window.speechSynthesis.onvoiceschanged = null;
      };
    }
  }, [selectedVoiceId]);
  
  // Load saved voice preference
  useEffect(() => {
    const savedVoiceId = localStorage.getItem('selected-voice-id');
    if (savedVoiceId) {
      setSelectedVoiceId(savedVoiceId);
    }
  }, [voicesLoaded]);
  
  // Load initial data
  useEffect(() => {
    if (!discussionId) return;
    
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/discussion-sessions/${discussionId}`);
        if (response.ok) {
          const data = await response.json();
          console.log("Loaded discussion data:", data);
          
          // Set prepared speech info
          if (data.preparedSpeech) {
            setPreparedSpeechId(data.preparedSpeech.id);
            if (data.preparedSpeech.transcript) {
              setTranscript(data.preparedSpeech.transcript);
            }
          }
          
          // Get extract info
          if (data.extract) {
            setExtractInfo(data.extract);
          }
          
          // Set initial messages
          const initialMessages: Message[] = [
            {
              id: "system-1",
              role: 'system',
              content: "Welcome to your IB English B discussion session. I'll be your AI English teacher today, and we'll discuss your prepared speech about the literary extract.",
              timestamp: new Date()
            }
          ];
          
          setMessages(initialMessages);
        } else {
          toast({
            title: "Error",
            description: "Failed to load discussion data",
            variant: "destructive"
          });
        }
      } catch (error) {
        console.error("Error loading data:", error);
        toast({
          title: "Error",
          description: "Failed to load discussion data",
          variant: "destructive"
        });
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchData();
  }, [discussionId, toast]);
  
  // Start conversation when data is loaded
  useEffect(() => {
    if (!isLoading && transcript && extractInfo && !conversationStarted) {
      startTeacherDiscussion();
    }
  }, [isLoading, transcript, extractInfo, conversationStarted]);
  
  // Speech synthesis function
  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) {
      console.warn("Speech synthesis not supported");
      return;
    }
    
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();
    
    // Create a new utterance
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Set the selected voice if available
    if (selectedVoiceId && availableVoices.length > 0) {
      const voice = availableVoices.find(v => v.voiceURI === selectedVoiceId);
      if (voice) {
        utterance.voice = voice;
      }
    }
    
    // Set speech properties
    utterance.rate = 0.95; // Slightly slower for clarity
    utterance.pitch = 1;
    utterance.volume = 1;
    
    // Event handlers
    utterance.onstart = () => {
      setIsSpeaking(true);
    };
    
    utterance.onend = () => {
      setIsSpeaking(false);
      
      // After the teacher speaks, start recording the student's response automatically
      if (!isRecording) {
        startRecording();
      }
    };
    
    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setIsSpeaking(false);
    };
    
    // Speak the text
    window.speechSynthesis.speak(utterance);
  };
  
  // Format timer display
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };
  
  // Start timer
  const startTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
    
    setTimerActive(true);
    const startTime = Date.now() - (elapsedTime * 1000);
    
    timerIntervalRef.current = setInterval(() => {
      const currentTime = Math.floor((Date.now() - startTime) / 1000);
      setElapsedTime(currentTime);
      setTimerDisplay(formatTime(currentTime));
      
      // Check if we've reached the 3-4 minute mark (180-240 seconds)
      if (currentTime >= 240) { // 4 minutes max
        stopTimer();
        // Stop recording if it's still going
        if (isRecording) {
          stopRecording();
        }
        
        // Show completion message
        toast({
          title: "Discussion Complete",
          description: "You've completed the 4-minute discussion session.",
          variant: "default"
        });
      }
    }, 1000);
  };
  
  // Stop timer
  const stopTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setTimerActive(false);
  };
  
  // Start recording audio
  const startRecording = async () => {
    if (isRecording || isSpeaking) return;
    
    try {
      setErrorMessage(null);
      audioChunksRef.current = [];
      
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // Configure recorder options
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
      
      // Create recorder
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      
      // Handle data
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      // Handle stop event
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        
        // Process recording if we have data
        if (audioChunksRef.current.length > 0) {
          const audioType = mediaRecorderRef.current?.mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: audioType });
          
          // Process the recording
          processRecording(audioBlob, audioType);
        } else {
          setIsRecording(false);
        }
      };
      
      // Start recording with 1-second slices
      recorder.start(1000);
      setIsRecording(true);
      
      // Start the timer if it's not already running
      if (!timerActive) {
        startTimer();
      }
      
    } catch (error) {
      console.error('Failed to start recording:', error);
      toast({
        title: "Microphone Error",
        description: "Failed to access your microphone. Please check your browser permissions.",
        variant: "destructive"
      });
    }
  };
  
  // Stop recording
  const stopRecording = () => {
    if (!isRecording) return;
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        // Request final data before stopping
        if (mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.requestData();
        }
        mediaRecorderRef.current.stop();
        setIsRecording(false);
      } catch (error) {
        console.error('Error stopping recorder:', error);
        setIsRecording(false);
      }
    }
  };
  
  // Process the recorded audio
  const processRecording = async (audioBlob: Blob, audioType: string) => {
    if (!discussionId) return;
    
    setIsWaitingForResponse(true);
    
    try {
      // Create a FormData object to send the audio file
      const formData = new FormData();
      const fileExtension = audioType.includes('mp4') ? 'mp4' : 'webm';
      formData.append('audio', audioBlob, `recording.${fileExtension}`);
      formData.append('sessionId', discussionId.toString());
      
      // Send to server for transcription
      const response = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error('Failed to transcribe audio');
      }
      
      const data = await response.json();
      
      if (data.text) {
        // Add user's transcribed message to the conversation
        const userMessage: Message = {
          id: `user-${Date.now()}`,
          role: 'user',
          content: data.text,
          timestamp: new Date()
        };
        
        setMessages(prevMessages => [...prevMessages, userMessage]);
        
        // Get AI response
        await sendMessage(data.text);
      } else {
        toast({
          title: "No Speech Detected",
          description: "We couldn't detect any speech in your recording. Please try again.",
          variant: "default"
        });
      }
    } catch (error) {
      console.error('Error processing recording:', error);
      toast({
        title: "Error",
        description: "Failed to process your recording. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsWaitingForResponse(false);
    }
  };
  
  // Start discussion with the teacher asking the first question
  const startTeacherDiscussion = async () => {
    if (!transcript || !extractInfo || !discussionId) return;
    
    setIsWaitingForResponse(true);
    
    try {
      // Start the discussion timer
      setElapsedTime(0);
      setTimerDisplay('00:00');
      
      // Create the system prompt for the discussion
      const prompt = `
You are an IB English B teacher having a discussion with a student after they delivered a prepared speech about a literary extract.
The student's speech transcript is: "${transcript}".

The literary extract they spoke about is:
Title: ${extractInfo.title}
Author: ${extractInfo.author}
Content: "${extractInfo.content}"

Based on the student's speech and the extract, start a discussion about literary elements, themes, characters, and the student's analysis.
Ask thought-provoking questions that explore the student's understanding and analysis.
Keep your response focused on one question at a time, and tailor it to what the student said in their speech.
Your response should follow this pattern:
1. A brief acknowledgment of the student's speech
2. A single, focused question about a specific element of their analysis or the extract

Keep your response under 100 words to ensure clear verbal communication.
      `;
      
      // Call the API for a response
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messageType: 'literary-discussion',
          sessionId: discussionId,
          prompt: prompt,
          extractId: extractInfo.id,
          transcript: transcript
        })
      });
      
      if (!response.ok) {
        throw new Error('Failed to get AI response');
      }
      
      const data = await response.json();
      const teacherResponse = data.response || 
        "Thank you for your analysis of the literary extract. I appreciate your insights, especially about the themes you identified. Could you elaborate on how the author's use of language contributes to the overall tone of the extract?";
      
      // Add first teacher message
      const newMessage: Message = {
        id: `teacher-${Date.now()}`,
        role: 'assistant',
        content: teacherResponse,
        timestamp: new Date()
      };
      
      setMessages(prevMessages => [...prevMessages, newMessage]);
      
      // Store the exchange in the discussion session
      try {
        await fetch(`/api/discussion-exchanges/${discussionId}/response`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            question: teacherResponse, // In this case, the teacher is asking the question
            response: null
          })
        });
      } catch (storeError) {
        console.error("Error storing exchange:", storeError);
        // Non-fatal error, we can continue
      }
      
      // Speak the teacher's message
      setTimeout(() => {
        speakText(teacherResponse);
      }, 500);
      
      setConversationStarted(true);
    } catch (error) {
      console.error("Error starting discussion:", error);
      toast({
        title: "Error",
        description: "Failed to start discussion",
        variant: "destructive"
      });
    } finally {
      setIsWaitingForResponse(false);
    }
  };
  
  // Get AI response based on discussion history and context
  const getAIResponse = async (prompt: string): Promise<string> => {
    try {
      // Make an API call to our OpenAI API endpoint
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          prompt: prompt,
          sessionId: discussionId,
          messageType: 'literary-discussion',
          extractId: extractInfo?.id || null,
          transcript: transcript || ''
        })
      });
      
      if (!response.ok) {
        throw new Error('Failed to get AI response');
      }
      
      const data = await response.json();
      return data.response || "I apologize, but I'm having trouble generating a response. Could you please try again?";
    } catch (error) {
      console.error("Error getting AI response:", error);
      return "I apologize, but I'm having trouble generating a response. Could you please try again?";
    }
  };
  
  // Send user message and get teacher response
  const sendMessage = async (transcribedText?: string) => {
    let messageContent = transcribedText || userInput.trim();
    
    if (!messageContent || !discussionId) return;
    
    // If this was manually entered, add it to messages (speech-to-text already adds it)
    if (!transcribedText) {
      const userMessage: Message = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: messageContent,
        timestamp: new Date()
      };
      
      setMessages(prevMessages => [...prevMessages, userMessage]);
    }
    
    setUserInput("");
    setIsSending(true);
    setIsWaitingForResponse(true);
    
    try {
      // Build prompt with message history and context
      const messageHistory = messages
        .filter(msg => msg.role !== 'system')
        .map(msg => ({
          role: msg.role === 'user' ? 'user' : 'assistant', 
          content: msg.content
        }));
      
      // Add the current message if it's not already in the history
      if (!transcribedText) {
        messageHistory.push({
          role: 'user',
          content: messageContent
        });
      }
      
      const promptMessages = messageHistory
        .map(msg => `${msg.role === 'assistant' ? 'Teacher' : 'Student'}: ${msg.content}`)
        .join("\n");
      
      const prompt = `
You are an IB English B teacher having a discussion with a student.
Their prepared speech transcript: "${transcript}"

Literary extract:
Title: ${extractInfo?.title || 'Unknown'}
Author: ${extractInfo?.author || 'Unknown'}
Content: "${extractInfo?.content || 'Content not available'}"

Previous conversation:
${promptMessages}

Based on the student's response, continue the discussion with thoughtful feedback and ask a follow-up question.
Your response should:
1. Acknowledge and respond to what the student just said
2. Provide brief, constructive feedback (1-2 sentences)
3. Ask a specific follow-up question that deepens the analysis
Keep your response under 80 words to ensure clear verbal communication.
      `;
      
      // Call the API for a response
      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messageType: 'literary-discussion',
          sessionId: discussionId,
          prompt: prompt,
          extractId: extractInfo?.id || null,
          transcript: transcript || '',
          messageHistory: messageHistory
        })
      });
      
      if (!response.ok) {
        throw new Error('Failed to get AI response');
      }
      
      const data = await response.json();
      const teacherResponse = data.response || "I apologize, but I'm having trouble generating a response. Could you please try again?";
      
      // Add teacher response
      const teacherMessage: Message = {
        id: `teacher-${Date.now()}`,
        role: 'assistant',
        content: teacherResponse,
        timestamp: new Date()
      };
      
      setMessages(prevMessages => [...prevMessages, teacherMessage]);
      
      // Store the exchange in the discussion session
      try {
        await fetch(`/api/discussion-exchanges/${discussionId}/response`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            question: messageContent,
            response: teacherResponse
          })
        });
      } catch (storeError) {
        console.error("Error storing exchange:", storeError);
        // Non-fatal error, we can continue without storing
      }
      
      // Speak the teacher's response after a short delay
      setTimeout(() => {
        speakText(teacherResponse);
      }, 500);
      
    } catch (error) {
      console.error("Error sending message:", error);
      toast({
        title: "Error",
        description: "Failed to send message",
        variant: "destructive"
      });
      
      // If we had an error, enable manual recording again
      setIsRecording(false);
    } finally {
      setIsSending(false);
      setIsWaitingForResponse(false);
    }
  };
  
  return (
    <div className="container py-6">
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Interactive Discussion</CardTitle>
              <CardDescription>
                {extractInfo ? (
                  <span>
                    Discussing "{extractInfo.title}" by {extractInfo.author}
                  </span>
                ) : (
                  <span>Literary discussion with AI English Teacher</span>
                )}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => discussionId && setLocation(`/discussion/${discussionId}`)}
                size="sm"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Discussion
              </Button>
              <Button
                variant="outline"
                onClick={() => setLocation("/")}
                size="sm"
              >
                Back to Home
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
        {/* Sidebar with context */}
        <div className="md:col-span-1">
          <div className="space-y-4">
            {/* Transcript card */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center">
                  <BookOpen className="mr-2 h-4 w-4" />
                  Your Prepared Speech
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="max-h-[200px] overflow-y-auto text-sm opacity-80">
                  {transcript ? (
                    <div className="whitespace-pre-wrap">{transcript}</div>
                  ) : (
                    <div className="text-muted-foreground italic">No transcript available.</div>
                  )}
                </div>
              </CardContent>
            </Card>
            
            {/* Extract card */}
            {extractInfo && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center">
                    <Book className="mr-2 h-4 w-4" />
                    Literary Extract
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div>
                      <div className="font-medium text-sm">{extractInfo.title}</div>
                      <div className="text-xs text-muted-foreground">by {extractInfo.author}</div>
                    </div>
                    <div className="max-h-[200px] overflow-y-auto text-sm opacity-80">
                      <div className="whitespace-pre-wrap">{extractInfo.content}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {/* Info card */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center">
                  <Info className="mr-2 h-4 w-4" />
                  About This Discussion
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                <p className="mb-2">
                  This is an interactive discussion with an AI English teacher about your analysis of the literary extract.
                </p>
                <p>
                  The teacher will ask you questions based on your prepared speech, and you can respond to deepen the discussion.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
        
        {/* Main chat area */}
        <div className="md:col-span-3">
          <Card className="h-full flex flex-col">
            <CardHeader className="pb-2">
              <div className="flex justify-between items-center">
                <CardTitle className="text-lg flex items-center">
                  <MessageSquare className="mr-2 h-5 w-5" />
                  Discussion with AI Teacher
                </CardTitle>
                <Badge variant="outline">
                  {isWaitingForResponse ? "Teacher is typing..." : "Ready"}
                </Badge>
              </div>
              <Separator className="my-2" />
            </CardHeader>
            
            <CardContent className="flex-grow overflow-hidden">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center h-full">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
                  <p className="text-muted-foreground">Loading discussion...</p>
                </div>
              ) : (
                <div className="h-[calc(65vh-170px)] overflow-y-auto pr-2 space-y-6">
                  {/* Display all messages */}
                  {messages.map((message, index) => (
                    <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] ${message.role === 'system' && 'mx-auto max-w-[90%]'}`}>
                        {message.role === 'system' ? (
                          <div className="bg-muted/40 text-center p-3 rounded-lg text-sm">
                            {message.content}
                          </div>
                        ) : message.role === 'user' ? (
                          <div className="bg-primary text-primary-foreground p-3 rounded-lg shadow-sm">
                            <div className="text-sm">{message.content}</div>
                          </div>
                        ) : (
                          <div className="bg-secondary text-secondary-foreground p-3 rounded-lg shadow-sm">
                            <div className="text-xs text-muted-foreground mb-1 font-medium">English Teacher</div>
                            <div className="text-sm">{message.content}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  
                  {/* Loading animation when teacher is typing */}
                  {isWaitingForResponse && messages.length > 0 && (
                    <div className="flex justify-start">
                      <div className="bg-muted p-3 rounded-lg flex items-center space-x-2">
                        <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:-0.3s]"></div>
                        <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:-0.15s]"></div>
                        <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce"></div>
                      </div>
                    </div>
                  )}
                  
                  {/* Reference for scrolling to bottom */}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </CardContent>
            
            {/* Message input */}
            <CardFooter className="border-t bg-background pt-2">
              <div className="flex w-full items-end gap-2">
                <Textarea
                  placeholder="Type your response here..."
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  className="flex-grow min-h-[60px] max-h-[180px]"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && userInput.trim()) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  disabled={isSending || isWaitingForResponse}
                />
                <div className="flex flex-col gap-2">
                  <Button
                    size="icon"
                    variant={isRecording ? "destructive" : "outline"}
                    onClick={() => setIsRecording(!isRecording)}
                    disabled={isSending || isWaitingForResponse}
                    title={isRecording ? "Stop recording" : "Start recording"}
                  >
                    {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </Button>
                  
                  <Button
                    size="icon"
                    onClick={sendMessage}
                    disabled={!userInput.trim() || isSending || isWaitingForResponse}
                  >
                    {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="w-full text-xs text-muted-foreground mt-2">
                Press Shift+Enter for a new line. Enter to send.
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}