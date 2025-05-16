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
import { 
  ArrowLeft, 
  RefreshCw, 
  Loader2, 
  Send, 
  Mic, 
  MicOff, 
  Book, 
  BookOpen,
  MessageSquare,
  Clock,
  VolumeX,
  Volume2,
  Square
} from "lucide-react";

interface Question {
  id: number;
  sessionId: number;
  question: string;
}

interface Exchange {
  id: number;
  sessionId: number;
  question: string;
  response: string | null;
  transcript: string | null;
  timestamp: string;
  metadata?: string;
  isAI?: boolean;
  isUser?: boolean;
}

interface DiscussionSession {
  id: number;
  preparedSpeechId: number;
  startTime: string;
  endTime: string | null;
  duration: number | null;
}

export default function SimpleDiscussionPage() {
  const [, params] = useRoute("/discussion/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const sessionId = params?.id ? parseInt(params.id) : null;
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // State variables
  const [discussionSession, setDiscussionSession] = useState<DiscussionSession | null>(null);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [transcript, setTranscript] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingResponse, setIsSendingResponse] = useState(false);
  const [preparedSpeechId, setPreparedSpeechId] = useState<number | null>(null);
  const [userResponse, setUserResponse] = useState("");
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [extractInfo, setExtractInfo] = useState<{ title: string; author: string } | null>(null);
  const [difficultyLevel, setDifficultyLevel] = useState<'b1' | 'b2'>('b2'); // Default to B2 (Normal)
  const [hasStartedDiscussion, setHasStartedDiscussion] = useState(false);
  
  // Voice and recording states
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  
  // Helper function to get conversational response from metadata
  const getConversationalResponse = (exchange: Exchange): string | null => {
    if (!exchange || !exchange.metadata) return null;
    
    try {
      const metadata = JSON.parse(exchange.metadata);
      return metadata.conversationalResponse || null;
    } catch (error) {
      console.error("Error parsing exchange metadata:", error);
      return null;
    }
  };
  
  // Helper function to get question type from metadata
  const getQuestionType = (exchange: Exchange): 'main' | 'followup' => {
    if (!exchange || !exchange.metadata) {
      // Default to old behavior if metadata doesn't exist
      const index = exchanges.findIndex(e => e.id === exchange.id);
      return index % 3 === 0 ? 'main' : 'followup';
    }
    
    try {
      const metadata = JSON.parse(exchange.metadata);
      return metadata.questionType || 'followup';
    } catch (error) {
      console.error("Error parsing exchange metadata:", error);
      // Default to old behavior if parsing fails
      const index = exchanges.findIndex(e => e.id === exchange.id);
      return index % 3 === 0 ? 'main' : 'followup';
    }
  };
  
  // Timer state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerDisplay, setTimerDisplay] = useState('00:00');
  const [timerActive, setTimerActive] = useState(false);
  const MAX_DISCUSSION_TIME = 240; // 4 minutes in seconds
  
  // Audio recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-scroll to bottom when messages are added
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [exchanges]);
  
  // Initialize speech synthesis voices
  useEffect(() => {
    if ('speechSynthesis' in window) {
      // Load voices for speech synthesis
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          console.log("Voices loaded successfully:", voices.length);
          
          // Filter for natural-sounding English voices, explicitly exclude Japanese voices
          const englishVoices = voices.filter(voice => 
            voice.lang.includes('en') && 
            !voice.name.includes('Google') && 
            !voice.lang.includes('ja') &&
            !voice.name.includes('Japan')
          );
          
          // Prioritize en-US and en-GB voices
          const prioritizedVoices = englishVoices.sort((a, b) => {
            // Prioritize en-US and en-GB voices
            if ((a.lang === 'en-US' || a.lang === 'en-GB') && (b.lang !== 'en-US' && b.lang !== 'en-GB')) {
              return -1;
            }
            if ((b.lang === 'en-US' || b.lang === 'en-GB') && (a.lang !== 'en-US' && a.lang !== 'en-GB')) {
              return 1;
            }
            return 0;
          });
          
          setAvailableVoices(prioritizedVoices.length > 0 ? prioritizedVoices : voices);
          setVoicesLoaded(true);
          
          // Set a default voice if none is selected
          if (!selectedVoiceId && prioritizedVoices.length > 0) {
            setSelectedVoiceId(prioritizedVoices[0].voiceURI);
            localStorage.setItem('selected-voice-id', prioritizedVoices[0].voiceURI);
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
  
  // Speech synthesis function to read text aloud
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
      console.log("Selected voice:", utterance.voice?.name);
      setIsSpeaking(true);
    };
    
    utterance.onend = () => {
      setIsSpeaking(false);
    };
    
    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setIsSpeaking(false);
    };
    
    // Speak the text
    window.speechSynthesis.speak(utterance);
  };

  // Load initial data
  useEffect(() => {
    if (!sessionId) {
      console.log("No sessionId available, skipping data fetch");
      return;
    }
    
    const fetchData = async () => {
      try {
        setIsLoading(true);
        console.log(`Fetching discussion session data for ID: ${sessionId}`);
        const response = await fetch(`/api/discussion-sessions/${sessionId}`);
        
        if (!response.ok) {
          const errorText = await response.text();
          console.error(`API Error (${response.status}): ${errorText}`);
          throw new Error(`Failed to load discussion data: ${response.status} ${response.statusText}`);
        }
        
        const data = await response.json();
        console.log("Successfully loaded discussion data:", data);
        
        // Set session info
        if (data.session) {
          console.log("Setting discussion session:", data.session);
          setDiscussionSession(data.session);
        } else {
          console.warn("No session data returned from API");
        }
        
      

  // Process exchanges
        if (data.exchanges && Array.isArray(data.exchanges)) {
          console.log(`Processing ${data.exchanges.length} exchanges`);
          // Create formatted exchanges
          const formattedExchanges = data.exchanges.map((exchange: Exchange) => {
            console.log("Processing exchange:", exchange);
            let parsedQuestion = exchange.question;
            
            // Try to parse JSON questions (they sometimes come in JSON format)
            try {
              const questionObj = JSON.parse(exchange.question);
              if (questionObj.question) {
                parsedQuestion = questionObj.question;
                console.log("Parsed JSON question:", parsedQuestion);
              }
            } catch (err) {
              // If parsing fails, use the original question
              console.log("Not a JSON question, using original string");
            }
            
            return {
              ...exchange,
              question: parsedQuestion,
              isAI: true,
              response: exchange.response || null
            };
          });
          
          // Sort by ID to ensure order
          formattedExchanges.sort((a: Exchange, b: Exchange) => a.id - b.id);
          console.log("Sorted exchanges:", formattedExchanges);
          setExchanges(formattedExchanges);
          
          // Set current question index based on which questions have responses
          const lastUnansweredIndex = formattedExchanges.findIndex((ex: Exchange) => !ex.response);
          console.log("Last unanswered question index:", lastUnansweredIndex);
          
          if (lastUnansweredIndex >= 0) {
            console.log(`Setting current question to index ${lastUnansweredIndex}`);
            setCurrentQuestionIndex(lastUnansweredIndex);
            
            // Question will be auto-read when the user clicks Start Discussion button
          } else if (formattedExchanges.length > 0) {
            console.log(`All questions answered, setting to last question (${formattedExchanges.length - 1})`);
            setCurrentQuestionIndex(formattedExchanges.length - 1);
          } else {
            console.warn("No exchanges found in the discussion data");
          }
        } else {
          console.warn("No exchanges array in data or invalid format:", data.exchanges);
        }
        
        // Set prepared speech info
        if (data.preparedSpeech) {
          console.log("Setting prepared speech info:", data.preparedSpeech);
          setPreparedSpeechId(data.preparedSpeech.id);
          if (data.preparedSpeech.transcript) {
            setTranscript(data.preparedSpeech.transcript);
          }
        }
        
        // Get extract info
        if (data.extract) {
          console.log("Setting extract info:", data.extract);
          setExtractInfo({
            title: data.extract.title,
            author: data.extract.author
          });
        }
      } catch (error) {
        console.error("Error loading data:", error);
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to load discussion data",
          variant: "destructive"
        });
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchData();
  }, [sessionId, toast]);

  // Update transcript and regenerate questions
  const saveAndRegenerateQuestions = async () => {
    if (!sessionId || !preparedSpeechId) {
      toast({
        title: "Error",
        description: "Missing session information",
        variant: "destructive"
      });
      return;
    }
    
    if (!transcript.trim()) {
      toast({
        title: "Error",
        description: "Please enter a transcript",
        variant: "destructive"
      });
      return;
    }
    
    setIsSaving(true);
    
    try {
      // 1. Update transcript
      const updateResponse = await fetch(`/api/prepared-speech-sessions/${preparedSpeechId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          transcript: transcript.trim()
        })
      });
      
      if (!updateResponse.ok) {
        throw new Error("Failed to update transcript");
      }
      
      // 2. Regenerate questions
      toast({
        title: "Regenerating questions",
        description: "Please wait while we generate new questions..."
      });
      
      const regenerateResponse = await fetch(`/api/discussion-sessions/${sessionId}/regenerate-questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          difficultyLevel: difficultyLevel
        })
      });
      
      if (!regenerateResponse.ok) {
        throw new Error("Failed to regenerate questions");
      }
      
      // 3. Reload data
      const refreshResponse = await fetch(`/api/discussion-sessions/${sessionId}`);
      if (refreshResponse.ok) {
        const data = await refreshResponse.json();
        if (data.exchanges) {
          // Process exchanges
          const formattedExchanges = data.exchanges.map((exchange: Exchange) => {
            let parsedQuestion = exchange.question;
            
            // Try to parse JSON questions
            try {
              const questionObj = JSON.parse(exchange.question);
              if (questionObj.question) {
                parsedQuestion = questionObj.question;
              }
            } catch (err) {
              // Not a JSON question
            }
            
            return {
              ...exchange,
              question: parsedQuestion,
              isAI: true,
              response: exchange.response || null
            };
          });
          
          formattedExchanges.sort((a: Exchange, b: Exchange) => a.id - b.id);
          setExchanges(formattedExchanges);
          setCurrentQuestionIndex(0);
          
          toast({
            title: "Success",
            description: `Generated ${data.exchanges.length} new questions.`
          });
        }
      }
    } catch (error) {
      console.error("Error:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };
  
  // Timer and Voice Functions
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
      
      // Check if we've reached the 5-minute mark (300 seconds)
      if (currentTime >= MAX_DISCUSSION_TIME) { // 5 minutes max
        stopTimer();
        // Stop recording if it's still going
        if (isRecording) {
          stopRecording();
        }
        
        // Officially end the discussion session
        if (sessionId && !discussionSession?.endTime) {
          endDiscussionSession(sessionId, MAX_DISCUSSION_TIME);
        }
        
        // Show completion message
        toast({
          title: "Discussion Complete",
          description: "You've completed the 5-minute discussion session.",
        });
      }
    }, 1000);
  };
  
  // Helper function to end the discussion session
  const endDiscussionSession = async (id: number, duration: number) => {
    try {
      const response = await fetch(`/api/discussion-sessions/${id}/end`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          duration: duration
        })
      });
      
      if (response.ok) {
        console.log("Discussion session officially ended on server");
        // Update local state
        setDiscussionSession(prev => prev ? {
          ...prev,
          endTime: new Date().toISOString(),
          duration: duration
        } : null);
      }
    } catch (error) {
      console.error("Error ending discussion session:", error);
    }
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
      
      console.log("Recording started with mime type:", options.mimeType);
      
      // Create recorder
      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      
      // Handle data
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
          console.log("Data available:", event.data.size, "bytes");
        }
      };
      
      // Handle stop event
      recorder.onstop = () => {
        console.log("MediaRecorder stopped with", audioChunksRef.current.length, "chunks");
        stream.getTracks().forEach(track => track.stop());
        
        // Process recording if we have data
        if (audioChunksRef.current.length > 0) {
          const audioType = mediaRecorderRef.current?.mimeType || 'audio/webm';
          const audioBlob = new Blob(audioChunksRef.current, { type: audioType });
          console.log("Processing audio blob:", audioBlob.size, "bytes, type:", audioType);
          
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
        console.log("Stopping MediaRecorder...");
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
    if (!sessionId) return;
    
    setIsSendingResponse(true);
    
    try {
      // Create a FormData object to send the audio file
      const formData = new FormData();
      const fileExtension = audioType.includes('mp4') ? 'mp4' : 'webm';
      formData.append('audio', audioBlob, `recording.${fileExtension}`);
      formData.append('sessionId', sessionId.toString());
      formData.append('difficultyLevel', difficultyLevel);
      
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
        // Use the transcribed text as the user response
        await submitTranscribedResponse(data.text);
      } else {
        toast({
          title: "No Speech Detected",
          description: "We couldn't detect any speech in your recording. Please try again.",
        });
        setIsSendingResponse(false);
      }
    } catch (error) {
      console.error('Error processing recording:', error);
      toast({
        title: "Error",
        description: "Failed to process your recording. Please try again.",
        variant: "destructive"
      });
      setIsSendingResponse(false);
    }
  };
  
  // Submit the transcribed response
  const submitTranscribedResponse = async (transcribedText: string) => {
    if (!sessionId || !transcribedText.trim() || currentQuestionIndex >= exchanges.length) {
      setIsSendingResponse(false);
      return;
    }
    
    const currentExchange = exchanges[currentQuestionIndex];
    
    try {
      const response = await fetch(`/api/discussion-exchanges/${currentExchange.id}/response`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          response: transcribedText.trim(),
          transcript: transcribedText.trim(), // Using the same for both to simplify
          difficultyLevel: difficultyLevel // Pass B1 (Easy) or B2 (Normal) level
        })
      });
      
      if (!response.ok) {
        throw new Error("Failed to submit response");
      }
      
      const responseData = await response.json();
      console.log("DISCUSSION RESPONSE DATA:", responseData);
      
      // Check specifically for new question
      if (responseData.newQuestionCreated) {
        console.log("NEW FOLLOW-UP QUESTION DETECTED:", responseData.newQuestion);
      } else {
        console.log("No new follow-up question was generated");
      }
      
      // Update local state
      const updatedExchanges = [...exchanges];
      updatedExchanges[currentQuestionIndex] = {
        ...updatedExchanges[currentQuestionIndex],
        response: transcribedText.trim(),
        transcript: transcribedText.trim()
      };
      
      // Check if a new follow-up question was generated
      if (responseData.newQuestionCreated && responseData.newQuestion) {
        console.log("New follow-up question received:", responseData.newQuestion);
        
        // Add the new question to our exchanges
        updatedExchanges.push({
          ...responseData.newQuestion,
          isAI: true
        });
        
        toast({
          title: "New follow-up question",
          description: "A follow-up question has been generated based on your response.",
        });
      }
      
      setExchanges(updatedExchanges);
      
      // If we have a new follow-up question, move to it
      if (responseData.newQuestionCreated) {
        // Move to the new question that was just added
        setCurrentQuestionIndex(updatedExchanges.length - 1);
        
        // Show different toast messages depending on if this is a new main question or follow-up
        if (responseData.isNewTopic) {
          toast({
            title: "New topic",
            description: "Moving to a new aspect of the literary extract.",
          });
        } else {
          toast({
            title: "Follow-up question",
            description: "Continuing with a follow-up to your response.",
          });
        }
        
        // Speak the new question after a short delay
        setTimeout(() => {
          // Get the conversational response from the new question
          let conversationalResponse = null;
          try {
            if (responseData.newQuestion.metadata) {
              const metadata = JSON.parse(responseData.newQuestion.metadata);
              conversationalResponse = metadata.conversationalResponse;
            }
          } catch (error) {
            console.error("Error parsing new question metadata:", error);
          }
          
          // If there's a conversational response, include it before the question
          if (conversationalResponse) {
            speakText(`${conversationalResponse}. ${responseData.newQuestion.question}`);
          } else {
            speakText(responseData.newQuestion.question);
          }
        }, 1000);
      }
      // Move to the next question if there is one
      else if (currentQuestionIndex < exchanges.length - 1) {
        // Move to the next pre-existing question
        setCurrentQuestionIndex(currentQuestionIndex + 1);
        
        // Speak the next question after a short delay
        setTimeout(() => {
          if (currentQuestionIndex + 1 < exchanges.length) {
            speakText(exchanges[currentQuestionIndex + 1].question);
          }
        }, 1000);
      }
      // If timer is still running, generate more questions
      else if (elapsedTime < MAX_DISCUSSION_TIME) {
        // No more questions, but the timer hasn't reached 4 minutes yet
        // Try to regenerate questions to continue the conversation
        toast({
          title: "Generating more questions",
          description: "Please wait while we generate new questions to continue the discussion...",
        });
        
        // Trigger the regeneration of questions
        saveAndRegenerateQuestions();
      }
      // If timer has expired, end the discussion
      else {
        toast({
          title: "Discussion complete",
          description: "You've completed the 4-minute discussion.",
        });
        
        // End the session formally
        if (sessionId) {
          endDiscussionSession(sessionId, elapsedTime);
        }
      }
      
      toast({
        title: "Response submitted",
        description: "Your recorded response has been transcribed and saved.",
      });
    } catch (error) {
      console.error("Error submitting response:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to submit response",
        variant: "destructive"
      });
    } finally {
      setIsSendingResponse(false);
    }
  };
  
  // Submit typed response
  const submitResponse = async () => {
    if (!sessionId || !userResponse.trim() || currentQuestionIndex >= exchanges.length) {
      return;
    }
    
    const currentExchange = exchanges[currentQuestionIndex];
    // Save difficulty level to include in the request
    
    setIsSendingResponse(true);
    
    try {
      const response = await fetch(`/api/discussion-exchanges/${currentExchange.id}/response`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          response: userResponse.trim(),
          transcript: userResponse.trim(), // Using the same for both to simplify
          difficultyLevel: difficultyLevel // Pass B1 (Easy) or B2 (Normal) level
        })
      });
      
      if (!response.ok) {
        throw new Error("Failed to submit response");
      }
      
      const responseData = await response.json();
      console.log("DISCUSSION RESPONSE DATA:", responseData);
      
      // Check specifically for new question
      if (responseData.newQuestionCreated) {
        console.log("NEW FOLLOW-UP QUESTION DETECTED:", responseData.newQuestion);
      } else {
        console.log("No new follow-up question was generated");
      }
      
      // Update local state
      const updatedExchanges = [...exchanges];
      updatedExchanges[currentQuestionIndex] = {
        ...updatedExchanges[currentQuestionIndex],
        response: userResponse.trim(),
        transcript: userResponse.trim()
      };
      
      // Check if a new follow-up question was generated
      if (responseData.newQuestionCreated && responseData.newQuestion) {
        console.log("New follow-up question received:", responseData.newQuestion);
        
        // Add the new question to our exchanges
        updatedExchanges.push({
          ...responseData.newQuestion,
          isAI: true
        });
        
        toast({
          title: "New follow-up question",
          description: "A follow-up question has been generated based on your response.",
        });
      }
      
      setExchanges(updatedExchanges);
      setUserResponse("");
      
      // Check if we've reached the maximum number of questions
      if (responseData.noMoreQuestions) {
        // We've reached the maximum questions limit
        toast({
          title: "Discussion complete",
          description: "You've reached the maximum of 3 questions for this discussion.",
        });
        
        // End the session formally
        if (sessionId) {
          endDiscussionSession(sessionId, elapsedTime);
        }
      }
      // If we have a new follow-up question, move to it
      else if (responseData.newQuestionCreated) {
        // Move to the new question that was just added
        setCurrentQuestionIndex(updatedExchanges.length - 1);
        
        // Speak the new follow-up question after a short delay
        setTimeout(() => {
          // Get the conversational response from the new question
          let conversationalResponse = null;
          try {
            if (responseData.newQuestion.metadata) {
              const metadata = JSON.parse(responseData.newQuestion.metadata);
              conversationalResponse = metadata.conversationalResponse;
            }
          } catch (error) {
            console.error("Error parsing new question metadata:", error);
          }
          
          // If there's a conversational response, include it before the question
          if (conversationalResponse) {
            speakText(`${conversationalResponse}. ${responseData.newQuestion.question}`);
          } else {
            speakText(responseData.newQuestion.question);
          }
        }, 1000);
      } 
      // Move to next question if there is one
      else if (currentQuestionIndex < exchanges.length - 1) {
        // Move to the next pre-existing question
        setCurrentQuestionIndex(currentQuestionIndex + 1);
        
        // Speak the next question after a short delay
        setTimeout(() => {
          if (currentQuestionIndex + 1 < exchanges.length) {
            const nextExchange = exchanges[currentQuestionIndex + 1];
            const conversationalResponse = getConversationalResponse(nextExchange);
            
            // If there's a conversational response, include it before the question
            if (conversationalResponse) {
              speakText(`${conversationalResponse}. ${nextExchange.question}`);
            } else {
              speakText(nextExchange.question);
            }
          }
        }, 1000);
      } 
      // If timer is still running and we need more questions
      else if (elapsedTime < MAX_DISCUSSION_TIME) {
        // No more questions, but the timer hasn't reached 4 minutes yet
        // Try to regenerate questions to continue the conversation
        toast({
          title: "Generating more questions",
          description: "Please wait while we generate new questions to continue the discussion...",
        });
        
        // Trigger the regeneration of questions
        saveAndRegenerateQuestions();
      } 
      // Otherwise, end the discussion
      else {
        // No more questions and timer has reached 4 minutes
        toast({
          title: "Discussion complete",
          description: "You have completed the 4-minute discussion session.",
        });
      }
      
      toast({
        title: "Response submitted",
        description: "Your response has been recorded.",
      });
    } catch (error) {
      console.error("Error submitting response:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to submit response",
        variant: "destructive"
      });
    } finally {
      setIsSendingResponse(false);
    }
  };
  
  return (
    <div className="container py-6">
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Discussion Session</CardTitle>
              <CardDescription>
                {extractInfo ? (
                  <span>
                    Discussing "{extractInfo.title}" by {extractInfo.author}
                  </span>
                ) : (
                  <span>Literary discussion based on your prepared speech</span>
                )}
              </CardDescription>
            </div>
            <div className="flex gap-3 items-center">
              <div className="flex gap-4 items-center">
                {voicesLoaded && availableVoices.length > 0 && (
                  <>
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedVoiceId}
                        onChange={(e) => {
                          setSelectedVoiceId(e.target.value);
                          localStorage.setItem('selected-voice-id', e.target.value);
                        }}
                        className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                        title="Select voice for text-to-speech"
                      >
                        {availableVoices.map((voice) => (
                          <option key={voice.voiceURI} value={voice.voiceURI}>
                            {voice.name} ({voice.lang})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm">Difficulty:</span>
                      <select
                        value={difficultyLevel}
                        onChange={(e) => setDifficultyLevel(e.target.value as 'b1' | 'b2')}
                        className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                        title="Select difficulty level"
                      >
                        <option value="b1">Easy (B1)</option>
                        <option value="b2">Normal (B2)</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => sessionId && setLocation(`/discussion/${sessionId}`)}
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
                <Button
                  variant="destructive"
                  onClick={() => {
                    if (sessionId) {
                      endDiscussionSession(sessionId, elapsedTime);
                      // Close current tab after small delay
                      setTimeout(() => {
                        window.close();
                      }, 1500);
                    }
                  }}
                  size="sm"
                >
                  <Square className="mr-2 h-4 w-4" />
                  End Discussion
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="md:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <BookOpen className="mr-2 h-5 w-5" />
                Prepared Speech
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-[300px] overflow-y-auto">
              {transcript ? (
                <div className="text-sm whitespace-pre-wrap">
                  {transcript}
                </div>
              ) : (
                <div className="text-sm text-muted-foreground italic">
                  No transcript available.
                </div>
              )}
            </CardContent>
            <CardFooter>
              <Button 
                onClick={saveAndRegenerateQuestions} 
                variant="secondary"
                size="sm"
                className="w-full"
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Update Transcript & Questions
              </Button>
            </CardFooter>
          </Card>
        </div>
        
        <div className="md:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle className="flex items-center">
                    <MessageSquare className="mr-2 h-5 w-5" />
                    Discussion with AI Teacher
                  </CardTitle>
                  {timerActive && (
                    <div className="text-xs mt-1 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      <span className={`${elapsedTime >= 180 ? 'text-green-600 dark:text-green-400 font-medium' : 'text-muted-foreground'}`}>
                        {timerDisplay} {elapsedTime >= 180 && '(complete!)'}
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {exchanges.length > 0 && (
                    <div className="text-sm text-muted-foreground">
                      Question {currentQuestionIndex + 1} of {exchanges.length}
                    </div>
                  )}
                  {(isRecording || isSpeaking) && (
                    <Badge variant={isRecording ? "destructive" : "default"} className="text-xs">
                      {isRecording ? 'Recording...' : 'Speaking...'}
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            
            <CardContent>
              {isLoading ? (
                <div className="flex justify-center items-center min-h-[300px]">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2">
                  {/* Welcome message */}
                  <div className="flex items-start gap-2.5">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="flex flex-col w-full p-4 border border-muted rounded-lg bg-background">
                      <div className="text-sm font-semibold">AI English Teacher</div>
                      <p className="text-sm">
                        Thank you for your prepared speech on the literary extract. I'd like to have a conversation with you about the text. I'll ask follow-up questions based on your responses to explore your understanding further. Let's discuss what the extract means and what the author might want readers to think about.
                      </p>

                      {!hasStartedDiscussion && (
                        <div className="mt-4">
                          <Button 
                            onClick={() => {
                              setHasStartedDiscussion(true);
                              // Start the timer when discussion begins
                              setTimerActive(true);
                              // Auto-speak the first question
                              if (exchanges.length > 0) {
                                const firstExchange = exchanges[0];
                                const conversationalResponse = getConversationalResponse(firstExchange);
                                
                                // If there's a conversational response, include it before the question
                                if (conversationalResponse) {
                                  speakText(`${conversationalResponse}. ${firstExchange.question}`);
                                } else {
                                  speakText(firstExchange.question);
                                }
                              }
                              toast({
                                title: "Discussion started",
                                description: `Using ${difficultyLevel === 'b1' ? 'B1 (Easy)' : 'B2 (Normal)'} difficulty level`,
                              });
                            }}
                            className="w-full solid-green-button"
                          >
                            Start Discussion
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  {/* Show conversation history up to current index */}
                  {hasStartedDiscussion && exchanges.slice(0, currentQuestionIndex + 1).map((exchange, index) => (
                    <div key={exchange.id} className="space-y-4">
                      {/* Teacher question */}
                      <div className="flex items-start gap-2.5">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground">
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <div 
                          className={`flex flex-col w-full p-4 border rounded-lg ${index === currentQuestionIndex ? 'border-primary bg-primary/5' : 'border-muted bg-background'}`}
                        >
                          <div className="flex justify-between items-center mb-1">
                            <div className="text-sm font-semibold">AI English Teacher</div>
                            <div className="flex items-center gap-2">
                              {index === currentQuestionIndex && !exchange.response && (
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  className="h-6 w-6" 
                                  onClick={() => {
                                    const conversationalResponse = getConversationalResponse(exchange);
                                    if (conversationalResponse) {
                                      speakText(`${conversationalResponse}. ${exchange.question}`);
                                    } else {
                                      speakText(exchange.question);
                                    }
                                  }}
                                  disabled={isSpeaking}
                                >
                                  {isSpeaking ? (
                                    <VolumeX className="h-3 w-3" />
                                  ) : (
                                    <Volume2 className="h-3 w-3" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-1.5">
                              {getQuestionType(exchange) === 'main' ? (
                                <Badge className="px-2 py-0 text-xs bg-primary/10 text-primary hover:bg-primary/20 border-primary/20">
                                  Main Question
                                </Badge>
                              ) : (
                                <Badge className="px-2 py-0 text-xs bg-secondary/10 text-secondary hover:bg-secondary/20 border-secondary/20">
                                  Follow-up Question
                                </Badge>
                              )}
                            </div>
                            {/* Display conversational response if available */}
                            {getConversationalResponse(exchange) && (
                              <div className="bg-secondary/20 p-2 rounded-md mb-3 border border-secondary/30 shadow-sm">
                                <p className="text-sm text-secondary-foreground font-medium">
                                  {getConversationalResponse(exchange)}
                                </p>
                              </div>
                            )}
                            <p className="text-sm font-medium">{exchange.question}</p>
                          </div>
                        </div>
                      </div>
                      
                      {/* Student response (if exists) */}
                      {exchange.response && (
                        <div className="flex items-start gap-2.5 pl-6">
                          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-secondary text-secondary-foreground">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                              <circle cx="12" cy="7" r="4"></circle>
                              <path d="M5 22V17C5 15.8954 5.89543 15 7 15H17C18.1046 15 19 15.8954 19 17V22"></path>
                            </svg>
                          </div>
                          <div className="flex flex-col w-full p-4 border border-muted rounded-lg bg-secondary/5">
                            <div className="text-sm font-semibold mb-1">You</div>
                            <p className="text-sm">{exchange.response}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  
                  {exchanges.length === 0 && (
                    <div className="flex items-start gap-2.5">
                      <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground opacity-50">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div className="flex flex-col w-full p-4 border border-muted rounded-lg bg-background/50">
                        <div className="text-sm font-semibold">AI English Teacher</div>
                        <p className="text-sm text-muted-foreground">
                          I need to analyze your prepared speech before I can generate discussion questions. If you've already provided a transcript, try updating it and regenerating questions.
                        </p>
                      </div>
                    </div>
                  )}
                  
                  {/* Reference for scrolling to bottom */}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </CardContent>
            
            {/* Response input */}
            {hasStartedDiscussion && exchanges.length > 0 && currentQuestionIndex < exchanges.length && !exchanges[currentQuestionIndex].response && (
              <CardFooter className="flex flex-col gap-3">
                <div className="flex gap-2 w-full">
                  <Textarea
                    placeholder="Type your response here..."
                    value={userResponse}
                    onChange={(e) => setUserResponse(e.target.value)}
                    className="resize-none w-full"
                    rows={3}
                    disabled={isRecording || isSpeaking}
                  />
                  <div className="flex flex-col gap-2 justify-center">
                    <Button
                      variant={isRecording ? "destructive" : "outline"}
                      size="icon"
                      onClick={() => isRecording ? stopRecording() : startRecording()}
                      disabled={isSendingResponse || isSpeaking}
                      className="h-12 w-12"
                      title={isRecording ? "Stop Recording" : "Start Voice Recording"}
                    >
                      {isRecording ? (
                        <Square className="h-5 w-5" />
                      ) : (
                        <Mic className="h-5 w-5" />
                      )}
                    </Button>
                    {timerActive && (
                      <div className="text-center text-xs text-muted-foreground">
                        {timerDisplay}
                      </div>
                    )}
                  </div>
                </div>
                
                <div className="flex justify-between w-full items-center">
                  <div className="flex flex-col gap-1">
                    <div className="text-xs text-muted-foreground">
                      {currentQuestionIndex === exchanges.length - 1 ? 
                        "Responding to follow-up question" : 
                        `Responding to question ${currentQuestionIndex + 1} of ${exchanges.length}`}
                    </div>
                    {elapsedTime >= 180 && (
                      <Badge variant="outline" className="text-xs text-green-600 dark:text-green-400">
                        Reached 3 minute minimum ✓
                      </Badge>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (currentQuestionIndex < exchanges.length) {
                          const currentExchange = exchanges[currentQuestionIndex];
                          const conversationalResponse = getConversationalResponse(currentExchange);
                          
                          // If there's a conversational response, speak it followed by the question
                          if (conversationalResponse) {
                            // Combine the conversational response and question with a brief pause between
                            speakText(`${conversationalResponse}. ${currentExchange.question}`);
                          } else {
                            // Just speak the question if no conversational response
                            speakText(currentExchange.question);
                          }
                        }
                      }}
                      disabled={isSendingResponse || isRecording || isSpeaking}
                    >
                      <Volume2 className="mr-2 h-4 w-4" />
                      Read Aloud
                    </Button>
                    <Button 
                      onClick={submitResponse} 
                      disabled={isSendingResponse || !userResponse.trim() || isRecording || isSpeaking}
                      size="sm"
                    >
                      {isSendingResponse ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Sending...
                        </>
                      ) : (
                        <>
                          <Send className="mr-2 h-4 w-4" />
                          Send Response
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardFooter>
            )}
            
            {/* If all questions are answered */}
            {exchanges.length > 0 && exchanges.every(ex => ex.response) && (
              <CardFooter>
                <div className="w-full text-center p-4 bg-muted/20 rounded-lg">
                  <p className="font-medium mb-2">Discussion Complete!</p>
                  <p className="text-sm text-muted-foreground mb-4">
                    You've answered all the questions in this discussion.
                  </p>
                  <Button 
                    onClick={saveAndRegenerateQuestions}
                    variant="outline"
                    className="mx-auto"
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Generate New Questions
                  </Button>
                </div>
              </CardFooter>
            )}
          </Card>
        </div>
      </div>
      
      {/* Transcript editor when needed */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Edit Transcript</CardTitle>
          <CardDescription>
            Update your prepared speech transcript to generate more relevant discussion questions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Enter your transcript here..."
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            className="min-h-[150px]"
          />
        </CardContent>
        <CardFooter>
          <Button 
            onClick={saveAndRegenerateQuestions} 
            disabled={isSaving || !transcript.trim()}
            className="ml-auto"
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Save & Generate Questions
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}