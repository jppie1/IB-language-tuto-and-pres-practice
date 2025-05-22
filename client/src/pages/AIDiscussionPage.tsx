import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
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
  AlertCircle,
  Check,
  ArrowUpRight,
  Volume2,
  VolumeX
} from "lucide-react";
import {
  Alert,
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
  
  // State for feedback
  const [discussionFeedback, setDiscussionFeedback] = useState<{
    // Criterion C: Interactive Skills - communication (6 marks)
    interactiveFeedback?: string;
    interactiveScore?: number;
    
    // Criterion A: Language (12 marks)
    languageFeedback?: string;
    languageScore?: number;
    
    // Criterion B2: Message - conversation (6 marks)
    messageFeedback?: string;
    messageScore?: number;
    
    // Overall feedback
    overallFeedback?: string;
    improvementSuggestions?: string[];
    strengths?: string[];
  } | null>(null);
  
  // State to control the feedback display
  const [showFeedback, setShowFeedback] = useState(false);
  
  // State for tracking when discussion is ending
  const [endingDiscussion, setEndingDiscussion] = useState(false);
  
  // This function processes the server feedback data
  const processFeedbackData = (feedbackData: any) => {
    // Create a standardized feedback object regardless of server response structure
    return {
      interactiveFeedback: feedbackData.interactiveFeedback || 
                          feedbackData.interactiveSkillsFeedback || 
                          "You maintained interaction throughout the discussion.",
      interactiveScore: feedbackData.interactiveScore || 
                       feedbackData.interactiveSkillsScore || 3,
      languageFeedback: feedbackData.languageFeedback || 
                       feedbackData.naturalFlow || 
                       "You demonstrated language skills appropriate for IB English B.",
      languageScore: feedbackData.languageScore || 6,
      messageFeedback: feedbackData.messageFeedback || 
                      feedbackData.criticalThinking || 
                      "You conveyed your ideas about the text appropriately.",
      messageScore: feedbackData.messageScore || 3,
      overallFeedback: feedbackData.overallFeedback || 
                      "You successfully participated in this discussion practice.",
      improvementSuggestions: feedbackData.improvementSuggestions || 
                             feedbackData.areasForImprovement || 
                             ["Continue practicing your discussion skills for IB English B"],
      strengths: feedbackData.strengths || 
                ["Successfully engaged with the discussion topics"]
    };
  };

  // End the discussion session
  const endDiscussion = async () => {
    try {
      if (!discussionId) {
        toast({
          title: "Error",
          description: "No active discussion session found",
          variant: "destructive"
        });
        return;
      }
      
      // IMPORTANT: Display feedback first to ensure UI updates correctly
      // Start with a basic feedback template
      const initialFeedback = {
        interactiveFeedback: "You participated actively in the discussion about the literary extract.",
        interactiveScore: 4,
        languageFeedback: "You used appropriate language for the IB English B level.",
        languageScore: 8,
        messageFeedback: "You communicated your understanding of the text effectively.",
        messageScore: 4,
        overallFeedback: "Good work participating in this discussion practice session.",
        improvementSuggestions: ["Continue developing your vocabulary and expression"],
        strengths: ["Successfully completed the full discussion session"]
      };
      
      // Update UI state immediately to show feedback
      setDiscussionFeedback(initialFeedback);
      setShowFeedback(true);
      
      // Set flag to indicate we're ending the discussion
      setEndingDiscussion(true);
      
      // Stop timer if running
      stopTimer();
      
      // Stop recording if active
      if (isRecording) {
        stopRecording();
      }
      
      // Stop speaking if active
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }

      // Show loading toast
      toast({
        title: "Analyzing Your Discussion",
        description: "Generating detailed feedback, please wait...",
      });
      
      // Send request to end discussion
      const response = await fetch(`/api/discussion-sessions/${discussionId}/end`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          duration: elapsedTime,
          difficultyLevel: 'b2' // Default to B2 level
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        
        // Check if we have feedback from server
        if (data.feedback) {
          // Process the server feedback data
          const serverFeedback = processFeedbackData(data.feedback);
          
          // Update UI with server feedback (replacing the initial template)
          setDiscussionFeedback(serverFeedback);
          
          toast({
            title: "Feedback Updated",
            description: "Detailed assessment of your discussion is now available.",
          });
        }
      }
    } catch (error) {
      console.error("Error updating feedback:", error);
      toast({
        title: "Note",
        description: "Using basic feedback template. Couldn't retrieve detailed analysis.",
      });
    } finally {
      // Always reset the ending discussion flag
      setEndingDiscussion(false);
    }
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
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="mb-2">AI Teacher Discussion</CardTitle>
              <CardDescription>
                {extractInfo ? (
                  <span>
                    Discussing "{extractInfo.title}" by {extractInfo.author} - Voice Conversation
                  </span>
                ) : (
                  <span>Interactive discussion with AI English Teacher</span>
                )}
              </CardDescription>
            </div>
            <div className="flex items-center gap-4 mt-4 lg:mt-0">
              {/* Timer display */}
              {conversationStarted && (
                <div className="flex items-center gap-1">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className={`font-mono text-lg ${elapsedTime >= 180 ? 'text-green-600 dark:text-green-400' : ''}`}>
                    {timerDisplay}
                  </span>
                </div>
              )}
              
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => discussionId && setLocation(`/discussion/${discussionId}`)}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Discussion
                </Button>
                
                {conversationStarted && (
                  <Button 
                    variant="destructive"
                    size="sm"
                    onClick={endDiscussion}
                  >
                    <Square className="mr-2 h-4 w-4" />
                    End Discussion
                  </Button>
                )}
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        {/* Sidebar with context */}
        <div className="md:col-span-1">
          <Card className="mb-4">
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
            <Card className="mb-4">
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

          {/* Discussion Info */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center">
                <Info className="mr-2 h-4 w-4" />
                About Voice Discussion
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <ul className="space-y-2 list-disc pl-4 text-muted-foreground">
                <li>Listen to the teacher's questions spoken out loud</li>
                <li>Use the microphone button to record your responses</li>
                <li>Continue the conversation for 3-4 minutes</li>
                <li>When you reach the green timer (3+ minutes), you can end the discussion</li>
              </ul>
            </CardContent>
          </Card>
        </div>
        
        {/* Main chat area */}
        <div className="md:col-span-2">
          <Card className="h-full flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-center">
                <CardTitle className="text-lg flex items-center">
                  <MessageSquare className="mr-2 h-5 w-5" />
                  Discussion with AI Teacher
                </CardTitle>
                
                {!conversationStarted ? (
                  <Badge variant="outline">Ready to start</Badge>
                ) : (
                  <Badge variant={isRecording ? "destructive" : (isSpeaking ? "default" : "outline")}>
                    {isRecording ? "Recording..." : (isSpeaking ? "Teacher speaking..." : "Your turn")}
                  </Badge>
                )}
              </div>
            </CardHeader>
            
            <CardContent className="flex-grow overflow-hidden relative">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center h-[400px]">
                  <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
                  <p className="text-muted-foreground">Loading discussion...</p>
                </div>
              ) : !conversationStarted ? (
                <div className="flex flex-col items-center justify-center h-[400px] text-center">
                  <MessageSquare className="h-12 w-12 text-primary mb-4" />
                  <h3 className="text-lg font-semibold mb-2">Start Speaking Discussion</h3>
                  <p className="text-muted-foreground text-center mb-6 max-w-md">
                    Begin a 3-4 minute conversation with the AI teacher about your prepared speech. 
                    Listen to questions and respond using your voice.
                  </p>
                  
                  {errorMessage && (
                    <Alert variant="destructive" className="mb-4 max-w-md">
                      <div className="flex items-center">
                        <AlertCircle className="h-4 w-4 mr-2" />
                        <AlertTitle>Error</AlertTitle>
                      </div>
                      <AlertDescription>{errorMessage}</AlertDescription>
                    </Alert>
                  )}
                  
                  <Button 
                    onClick={() => startTeacherDiscussion()} 
                    disabled={isWaitingForResponse}
                    className="gap-2"
                  >
                    {isWaitingForResponse ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    Start Voice Discussion
                  </Button>
                </div>
              ) : (
                <>
                  <div className="h-[400px] overflow-y-auto pr-2 space-y-4">
                    {/* Display all messages */}
                    {messages.map((message) => (
                      <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] ${message.role === 'system' && 'mx-auto max-w-[90%]'}`}>
                          {message.role === 'system' ? (
                            <div className="bg-muted/40 text-center p-3 rounded-lg text-sm">
                              {message.content}
                            </div>
                          ) : message.role === 'user' ? (
                            <div className="bg-primary text-primary-foreground p-3 rounded-lg shadow-sm">
                              <div className="text-sm">{message.content}</div>
                              <div className="text-xs opacity-70 mt-1 text-right">
                                You
                              </div>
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
                  
                  {/* Microphone status indicator */}
                  <div className="absolute bottom-4 right-4">
                    {isRecording && (
                      <div className="bg-destructive/90 text-destructive-foreground py-1 px-3 rounded-full text-xs animate-pulse flex items-center gap-1">
                        <div className="w-2 h-2 rounded-full bg-white"></div>
                        Recording
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
            
            <CardFooter className="border-t p-4">
              {conversationStarted && (
                <div className="w-full space-y-4">
                  {showFeedback ? (
                    <div className="flex flex-col space-y-6 bg-muted/30 p-6 rounded-lg">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xl font-bold">Your Discussion Feedback</h3>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={
                            discussionFeedback?.languageScore && discussionFeedback.languageScore >= 10 ? "bg-green-100 text-green-800" :
                            discussionFeedback?.languageScore && discussionFeedback.languageScore >= 7 ? "bg-blue-100 text-blue-800" :
                            "bg-orange-100 text-orange-800"
                          }>
                            Criterion A: {discussionFeedback?.languageScore}/12
                          </Badge>
                          
                          <Badge variant="outline" className={
                            discussionFeedback?.messageScore && discussionFeedback.messageScore >= 5 ? "bg-green-100 text-green-800" :
                            discussionFeedback?.messageScore && discussionFeedback.messageScore >= 3 ? "bg-blue-100 text-blue-800" :
                            "bg-orange-100 text-orange-800"
                          }>
                            Criterion B2: {discussionFeedback?.messageScore}/6
                          </Badge>
                          
                          <Badge variant="outline" className={
                            discussionFeedback?.interactiveScore && discussionFeedback.interactiveScore >= 5 ? "bg-green-100 text-green-800" :
                            discussionFeedback?.interactiveScore && discussionFeedback.interactiveScore >= 3 ? "bg-blue-100 text-blue-800" :
                            "bg-orange-100 text-orange-800"
                          }>
                            Criterion C: {discussionFeedback?.interactiveScore}/6
                          </Badge>
                        </div>
                      </div>
                      
                      <Separator />
                      
                      <div className="grid gap-4 md:grid-cols-3">
                        <div>
                          <h4 className="font-semibold mb-2">Criterion A: Language</h4>
                          <p className="text-sm text-muted-foreground">{discussionFeedback?.languageFeedback}</p>
                          <div className="mt-2 text-xs text-muted-foreground">
                            <em>Assesses command of language, vocabulary range, grammar structures, and pronunciation</em>
                          </div>
                        </div>
                        
                        <div>
                          <h4 className="font-semibold mb-2">Criterion B2: Message</h4>
                          <p className="text-sm text-muted-foreground">{discussionFeedback?.messageFeedback}</p>
                          <div className="mt-2 text-xs text-muted-foreground">
                            <em>Evaluates relevance and development of responses, depth, and engagement</em>
                          </div>
                        </div>
                        
                        <div>
                          <h4 className="font-semibold mb-2">Criterion C: Interactive Skills</h4>
                          <p className="text-sm text-muted-foreground">{discussionFeedback?.interactiveFeedback}</p>
                          <div className="mt-2 text-xs text-muted-foreground">
                            <em>Assesses sustained comprehension and interaction in conversation</em>
                          </div>
                        </div>
                      </div>
                      
                      <div>
                        <h4 className="font-semibold mb-2">Overall Assessment</h4>
                        <p className="text-sm text-muted-foreground">{discussionFeedback?.overallFeedback}</p>
                      </div>
                      
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <h4 className="font-semibold mb-2 flex items-center text-green-700">
                            <Check className="mr-1 h-4 w-4" /> Strengths
                          </h4>
                          <ul className="text-sm list-disc pl-4 space-y-1">
                            {discussionFeedback?.strengths?.map((strength, i) => (
                              <li key={i}>{strength}</li>
                            ))}
                          </ul>
                        </div>
                        
                        <div>
                          <h4 className="font-semibold mb-2 flex items-center text-orange-700">
                            <ArrowUpRight className="mr-1 h-4 w-4" /> Areas for Improvement
                          </h4>
                          <ul className="text-sm list-disc pl-4 space-y-1">
                            {discussionFeedback?.improvementSuggestions?.map((suggestion, i) => (
                              <li key={i}>{suggestion}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                      
                      <div className="mt-6 p-4 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800">
                        <h4 className="text-base font-semibold mb-2">Ready for another practice?</h4>
                        <p className="text-sm text-muted-foreground mb-3">
                          Practice makes perfect! Try this discussion again to improve your score or return to the home page.
                        </p>
                        <div className="flex justify-end gap-3 mt-4">
                          <Button 
                            variant="outline"
                            onClick={() => {
                              // Use setLocation instead of direct window.location modification
                              // This works better with the routing in our app
                              setLocation("/");
                            }}
                          >
                            Return Home
                          </Button>
                          
                          <Button 
                            onClick={() => {
                              // Reset the discussion state
                              setShowFeedback(false);
                              setDiscussionFeedback(null);
                              setMessages(messages.filter(m => m.role === 'system'));
                              setUserInput("");
                              setElapsedTime(0);
                              setTimerDisplay("00:00");
                              
                              // Start a new discussion if there's a prepared speech
                              if (preparedSpeechId && extractInfo) {
                                startTeacherDiscussion();
                              }
                              
                              toast({
                                title: "Discussion Reset",
                                description: "Ready for a new attempt. Let's improve your score!"
                              });
                            }}
                          >
                            Try Again
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Microphone controls and status */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className={`w-3 h-3 rounded-full mr-2 ${
                            isRecording ? 'bg-red-500 animate-pulse' : 
                            isSpeaking ? 'bg-green-500' : 'bg-gray-300'
                          }`}></div>
                          <span className="text-sm text-muted-foreground">
                            {isRecording ? 'Recording your response...' : 
                            isSpeaking ? 'Teacher is speaking...' : 
                            'Ready for conversation'}
                          </span>
                        </div>
                        
                        <div className="flex gap-2">
                          {/* Microphone control */}
                          <Button
                            variant={isRecording ? "destructive" : "outline"}
                            size="sm"
                            onClick={() => isRecording ? stopRecording() : startRecording()}
                            disabled={isSpeaking || isWaitingForResponse}
                            className="gap-2"
                          >
                            {isRecording ? (
                              <>
                                <Square className="h-4 w-4" />
                                Stop
                              </>
                            ) : (
                              <>
                                <Mic className="h-4 w-4" />
                                Record Response
                              </>
                            )}
                          </Button>
                          
                          {/* End discussion button - fixed navigation */}
                          {elapsedTime > 0 && (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={async () => {
                                if (!discussionId) return;
                                
                                // Stop all active processes
                                stopTimer();
                                if (isRecording) {
                                  stopRecording();
                                }
                                if (isSpeaking) {
                                  window.speechSynthesis.cancel();
                                  setIsSpeaking(false);
                                }
                                
                                toast({
                                  title: "Ending Discussion",
                                  description: "Generating feedback..."
                                });
                                
                                try {
                                  // Wait for the server to process the discussion end
                                  const response = await fetch(`/api/discussion-sessions/${discussionId}/end`, {
                                    method: "POST",
                                    headers: {
                                      "Content-Type": "application/json",
                                    },
                                    body: JSON.stringify({
                                      duration: elapsedTime,
                                      difficultyLevel: 'b2'
                                    }),
                                  });
                                  
                                  if (response.ok) {
                                    // Get the feedback data from the response
                                    const data = await response.json();
                                    
                                    if (data.feedback) {
                                      // Show feedback directly on this page
                                      const feedbackData = {
                                        interactiveFeedback: data.feedback.interactiveFeedback || "Good interaction skills demonstrated.",
                                        interactiveScore: data.feedback.interactiveScore || 4,
                                        languageFeedback: data.feedback.languageFeedback || "Appropriate language use for IB English B level.",
                                        languageScore: data.feedback.languageScore || 8,
                                        messageFeedback: data.feedback.messageFeedback || "Clear communication of ideas about the text.",
                                        messageScore: data.feedback.messageScore || 4,
                                        overallFeedback: data.feedback.overallFeedback || "Good discussion performance overall.",
                                        improvementSuggestions: data.feedback.improvementSuggestions || ["Continue practicing your English conversation skills"],
                                        strengths: data.feedback.strengths || ["Successfully completed the discussion"]
                                      };
                                      
                                      // Simple feedback display - just show the scores in a toast
                                      toast({
                                        title: "Discussion Complete! 🎉",
                                        description: `Your Scores: Interactive ${feedbackData.interactiveScore}/6, Language ${feedbackData.languageScore}/12, Message ${feedbackData.messageScore}/6. Total: ${feedbackData.interactiveScore + feedbackData.languageScore + feedbackData.messageScore}/24`,
                                      });
                                    } else {
                                      throw new Error("No feedback received");
                                    }
                                  } else {
                                    throw new Error("Failed to end discussion");
                                  }
                                } catch (error) {
                                  console.error("Error ending discussion:", error);
                                  toast({
                                    title: "Error",
                                    description: "Failed to end discussion. Please try again.",
                                    variant: "destructive"
                                  });
                                }
                              }}
                              className="gap-2"
                            >
                              <Flag className="h-4 w-4" />
                              End & View Feedback
                            </Button>
                          )}
                        </div>
                      </div>
                      
                      {/* Text input as fallback */}
                      <div className="flex gap-2">
                        <Textarea
                          placeholder="Type your response (optional fallback)..."
                          value={userInput}
                          onChange={(e) => setUserInput(e.target.value)}
                          className="min-h-[60px] resize-none"
                          disabled={isSending || isWaitingForResponse || isRecording || isSpeaking}
                        />
                        <Button 
                          onClick={() => sendMessage()}
                          disabled={!userInput.trim() || isSending || isWaitingForResponse || isRecording || isSpeaking}
                          size="icon"
                          className="self-end"
                        >
                          <SendHorizontal className="h-4 w-4" />
                          <span className="sr-only">Send</span>
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}