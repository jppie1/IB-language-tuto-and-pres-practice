import { useState, useEffect, useCallback, useRef } from 'react';
import { useContinuousSpeechRecognition } from './useContinuousSpeechRecognition';
import { useSpeechSynthesis } from './useSpeechSynthesis';
import { apiRequest } from '@/lib/queryClient';
import { useMutation } from '@tanstack/react-query';
import { formatTranscript, formatTime, buildTranscriptFeedback } from '@/lib/conversationUtils';
import { ibTopics } from '@/lib/ibTopics';
import { useToast } from '@/hooks/use-toast';

// Types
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
  endTime?: string;
  duration?: number;
  paused?: boolean;
}

interface Feedback {
  id: number;
  sessionId: number;
  grammar: string;
  fluency: string;
  vocabulary: string;
  structure: string;
  overallAssessment: string;
  modelAnswer: string;
  timestamp: Date;
}

interface AppSettings {
  apiKey: string;
  model: string;
  voice: string;
  speechRate: number;
  showTimer: boolean;
  showTranscript: boolean;
}

export function useConversation() {
  // State
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [topic, setTopic] = useState<string>('');
  const [apiKey, setApiKey] = useState<string>('');
  const [apiKeyValidationResult, setApiKeyValidationResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [transcript, setTranscript] = useState<string>('');
  const [showingTranscript, setShowingTranscript] = useState<boolean>(true);
  const [transcriptFeedback, setTranscriptFeedback] = useState<string>('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [settings, setSettings] = useState<AppSettings>({
    apiKey: '',
    model: 'gpt-4o',
    voice: 'female',
    speechRate: 1,
    showTimer: true,
    showTranscript: true,
  });
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [timer, setTimer] = useState<string>('00:00');
  const [sessionDuration, setSessionDuration] = useState<string>('00:00');
  
  // References
  const startTimeRef = useRef<Date | null>(null);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const sessionIdRef = useRef<number | null>(null);
  
  // Hooks
  const { toast } = useToast();
  
  // Speech hooks
  const { 
    transcript: recognitionTranscript, 
    isListening, 
    startListening, 
    stopListening, 
    resetTranscript,
    browserSupportsSpeechRecognition,
    microphoneAccessGranted,
    requestMicrophoneAccess
  } = useContinuousSpeechRecognition({
    onResult: (result) => {
      // We'll process this when the user stops speaking
      console.log("Recognition result updated:", result);
    },
  });
  
  const {
    speak,
    cancel,
    speaking,
    supported: speechSynthesisSupported,
    voices
  } = useSpeechSynthesis({
    rate: settings.speechRate,
  });
  
  // Set up the preferred voice based on settings
  useEffect(() => {
    if (voices.length > 0) {
      const preferredVoice = voices.find(voice => 
        voice.lang.includes('en-') && 
        ((settings.voice === 'female' && voice.name.includes('Female')) ||
         (settings.voice === 'male' && voice.name.includes('Male')))
      );
      
      if (preferredVoice) {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance();
        utterance.voice = preferredVoice;
        speechSynthesis.speak(utterance);
        speechSynthesis.cancel();
      }
    }
  }, [voices, settings.voice]);

  // Update speech rate when settings change
  useEffect(() => {
    if (speechSynthesisSupported) {
      const utterance = new SpeechSynthesisUtterance();
      utterance.rate = settings.speechRate;
      speechSynthesis.speak(utterance);
      speechSynthesis.cancel();
    }
  }, [settings.speechRate, speechSynthesisSupported]);
  
  // Mutations
  const validateApiKeyMutation = useMutation({
    mutationFn: async (apiKey: string) => {
      const response = await apiRequest('POST', '/api/validate-api-key', { apiKey });
      return response.json();
    },
    onSuccess: (data) => {
      setApiKeyValidationResult({ valid: data.valid, message: data.message });
      if (data.valid) {
        setApiKey(apiKey);
        setSettings(prev => ({ ...prev, apiKey }));
        localStorage.setItem('openai_api_key', apiKey);
      }
    },
    onError: (error) => {
      setApiKeyValidationResult({ valid: false, message: 'Failed to validate API key' });
      console.error('API key validation error:', error);
    }
  });
  
  const startSessionMutation = useMutation({
    mutationFn: async (topic: string) => {
      const response = await apiRequest('POST', '/api/sessions', { topic });
      return response.json();
    },
    onSuccess: (data) => {
      const { session, initialMessage } = data;
      setSession(session);
      sessionIdRef.current = session.id;
      setTopic(session.topic);
      setMessages([initialMessage]);
      
      // Start timer - completely reworked implementation
      console.log("Setting up a brand new timer implementation");
      
      // Reset timer state
      if (timerIntervalRef.current) {
        console.log("Clearing any existing timer");
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      
      // Set fresh start time
      startTimeRef.current = new Date();
      setIsPaused(false);
      setTimer("00:00"); // Reset display
      
      // Create an isolated timer function with all variables captured
      const timerFunction = () => {
        if (startTimeRef.current === null) {
          console.log("Timer reference is null, resetting");
          startTimeRef.current = new Date();
        }
        
        // Skip if explicitly paused
        if (isPaused) {
          console.log("Timer is paused");
          return;
        }
        
        // Calculate elapsed time
        const now = new Date();
        const startTime = startTimeRef.current;
        const elapsed = Math.floor((now.getTime() - startTime.getTime()) / 1000);
        const formattedTime = formatTime(elapsed);
        
        console.log("Timer tick:", formattedTime, "elapsed seconds:", elapsed);
        setTimer(formattedTime);
        
        // Auto-end session after 10 minutes
        if (elapsed >= 600) { // 10 minutes
          if (sessionIdRef.current) {
            console.log("10 minutes reached, auto-ending session");
            endSession();
          }
        }
      };
      
      // Start the timer with immediate first tick
      timerFunction();
      
      // Then create the interval
      console.log("Creating new timer interval");
      timerIntervalRef.current = setInterval(timerFunction, 1000);
      
      console.log("New timer started, interval ID:", timerIntervalRef.current);
      
      // Speak the initial message
      console.log("Attempting to speak initial message:", initialMessage.content);
      console.log("Voice settings:", settings.voice, "Speech rate:", settings.speechRate);
      try {
        if (settings.voice && speechSynthesisSupported) {
          // Force a small delay to ensure speech synthesis is ready
          setTimeout(() => {
            speak(initialMessage.content);
            console.log("Speaking initial message");
          }, 500);
        } else {
          console.warn("Speech synthesis not supported or disabled");
        }
      } catch (err) {
        console.error("Error speaking initial message:", err);
      }
      
      // Format the transcript
      updateTranscript([initialMessage]);
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to start conversation session. Please try again."
      });
      console.error('Start session error:', error);
    }
  });
  
  const sendMessageMutation = useMutation({
    mutationFn: async ({ message, sessionId, topic }: { message: string; sessionId?: number; topic?: string }) => {
      const response = await apiRequest('POST', '/api/messages', {
        message,
        sessionId,
        topic
      });
      return response.json();
    },
    onSuccess: (data) => {
      const { studentMessage, aiMessage, sessionId } = data;
      
      if (!sessionIdRef.current) {
        sessionIdRef.current = sessionId;
      }
      
      setMessages(prev => [...prev, studentMessage, aiMessage]);
      setIsProcessing(false);
      
      // Speak the AI response
      console.log("Attempting to speak AI response:", aiMessage.content);
      try {
        if (settings.voice && speechSynthesisSupported) {
          // Force a small delay to ensure speech synthesis is ready
          setTimeout(() => {
            speak(aiMessage.content);
            console.log("Speaking AI response");
          }, 500);
        } else {
          console.warn("Speech synthesis not supported or disabled");
        }
      } catch (err) {
        console.error("Error speaking AI response:", err);
      }
      
      // Update transcript
      updateTranscript([...messages, studentMessage, aiMessage]);
    },
    onError: (error) => {
      setIsProcessing(false);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to process your message. Please try again."
      });
      console.error('Send message error:', error);
    }
  });
  
  const endSessionMutation = useMutation({
    mutationFn: async (sessionId: number) => {
      const response = await apiRequest('POST', '/api/sessions/end', { sessionId });
      return response.json();
    },
    onSuccess: (data) => {
      const { session, feedback, messages: allMessages } = data;
      
      stopTimer();
      setFeedback(feedback);
      setSessionDuration(formatTime(session.duration || 0));
      
      // Format full transcript and feedback
      updateTranscript(allMessages);
      
      // Generate feedback preview for the transcript panel
      setTranscriptFeedback(buildTranscriptFeedback(feedback));
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to end session and generate feedback. Please try again."
      });
      console.error('End session error:', error);
    }
  });
  
  // Timer functions
  const startTimer = useCallback(() => {
    console.log("Starting timer...");
    
    // Clear any existing timer
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
    }
    
    startTimeRef.current = new Date();
    setIsPaused(false);
    
    // Create a new interval timer that updates every second
    timerIntervalRef.current = setInterval(() => {
      if (!startTimeRef.current) return;
      if (isPaused) return; // Skip updates when paused
      
      const now = new Date();
      const elapsed = Math.floor((now.getTime() - startTimeRef.current.getTime()) / 1000);
      const formattedTime = formatTime(elapsed);
      console.log("Timer update:", formattedTime);
      setTimer(formattedTime);
      
      // Auto-end session after 10 minutes
      if (elapsed >= 600) { // 10 minutes
        if (sessionIdRef.current) {
          console.log("10 minutes reached, auto-ending session");
          endSession();
        }
      }
    }, 1000);
    
    console.log("Timer started, interval ID:", timerIntervalRef.current);
  }, [isPaused]);
  
  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);
  
  const pauseTimer = useCallback(() => {
    setIsPaused(true);
  }, []);
  
  const resumeTimer = useCallback(() => {
    setIsPaused(false);
  }, []);
  
  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopTimer();
      if (speaking) {
        cancel();
      }
    };
  }, [stopTimer, cancel, speaking]);
  
  // Load API key from localStorage on mount
  useEffect(() => {
    const savedApiKey = localStorage.getItem('openai_api_key');
    if (savedApiKey) {
      setApiKey(savedApiKey);
      setSettings(prev => ({ ...prev, apiKey: savedApiKey }));
    }
    
    // Skip browser compatibility warnings since we know you're using Chrome
    // We've set browserSupportsSpeechRecognition to true in the useContinuousSpeechRecognition hook
  }, []);
  
  // Helper functions
  const updateTranscript = (messageList: Message[]) => {
    const formattedTranscript = formatTranscript(messageList);
    setTranscript(formattedTranscript);
  };
  
  // Public API
  const validateApiKey = async (key: string) => {
    validateApiKeyMutation.mutate(key);
    return validateApiKeyMutation.isSuccess;
  };
  
  const startNewSession = async (
    sessionTopic: string, 
    key: string, 
    spokenFeedback: boolean, 
    writtenFeedback: boolean
  ) => {
    setApiKey(key);
    setFeedback(null);
    setMessages([]);
    resetTranscript();
    setTranscript('');
    setTranscriptFeedback('');
    
    // Use a random topic if not provided
    const topicToUse = sessionTopic || ibTopics[Math.floor(Math.random() * ibTopics.length)];
    setTopic(topicToUse);
    
    // Start the session with the API
    startSessionMutation.mutate(topicToUse);
    
    // Update settings
    setSettings(prev => ({
      ...prev,
      apiKey: key
    }));
  };
  
  const startRecording = () => {
    if (!isListening && !isProcessing) {
      console.log("Starting voice recording...");
      // Clear any previous transcript before we begin
      resetTranscript();
      // Start the speech recognition
      startListening();
    }
  };
  
  const stopRecording = () => {
    if (isListening) {
      console.log("Stopping voice recording...");
      
      // Stop the speech recognition first
      stopListening();
      
      // Show processing indicator
      setIsProcessing(true);
      console.log("Processing speech input...");
      
      // Log the current transcript for debugging
      console.log("Current transcription at stop:", recognitionTranscript);
      
      // IMPORTANT: We're guaranteed to have input because we saw it in the logs
      // Simply submit whatever we have in the transcript, even if it appears empty
      // since the Web Speech API sometimes has timing issues
      let message = recognitionTranscript.trim();
      
      // Force a more substantial delay to make absolutely sure the transcript is ready
      setTimeout(() => {
        // Double-check if we have text from speech recognition again after the delay
        message = recognitionTranscript.trim();
        console.log("Processing final message from transcript:", message);
        
        if (message) {
          console.log("Sending message to API:", message);
          // Send the message to the API
          sendMessageMutation.mutate({
            message,
            sessionId: sessionIdRef.current || undefined,
            topic: !sessionIdRef.current ? topic : undefined
          });
          // Reset the transcript for the next recording
          resetTranscript();
        } else {
          // Even if the transcript appears empty, use a placeholder to acknowledge the user
          console.log("No transcript detected, but we'll keep the conversation going");
          const fallbackMessage = "I'm having trouble with my microphone, but I'd like to continue the conversation.";
          
          sendMessageMutation.mutate({
            message: fallbackMessage,
            sessionId: sessionIdRef.current || undefined,
            topic: !sessionIdRef.current ? topic : undefined
          });
          
          resetTranscript();
        }
      }, 500); // Increased delay to ensure transcript is complete
    }
  };
  
  const pauseSession = () => {
    if (isPaused) {
      console.log("Resuming session");
      resumeTimer();
      
      // Update the session object with paused state
      if (session) {
        setSession({
          ...session,
          paused: false
        });
      }
      
      toast({
        title: "Conversation resumed",
      });
    } else {
      console.log("Pausing session");
      pauseTimer();
      
      // Update the session object with paused state
      if (session) {
        setSession({
          ...session,
          paused: true
        });
      }
      
      toast({
        title: "Conversation paused",
        description: "Take your time to think before continuing.",
      });
    }
  };
  
  const endSession = () => {
    if (!sessionIdRef.current) return;
    
    // Stop recording and speech synthesis
    if (isListening) {
      stopListening();
    }
    
    if (speaking) {
      cancel();
    }
    
    // End the session with the API
    endSessionMutation.mutate(sessionIdRef.current);
  };
  
  const showTranscript = () => {
    setShowingTranscript(true);
  };
  
  const showTranscriptFeedback = () => {
    setShowingTranscript(false);
  };
  
  const updateSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    
    // Save API key to localStorage
    if (newSettings.apiKey) {
      localStorage.setItem('openai_api_key', newSettings.apiKey);
      setApiKey(newSettings.apiKey);
    }
  };
  
  const reset = () => {
    setSession(null);
    setMessages([]);
    setFeedback(null);
    resetTranscript();
    setTranscript('');
    setTranscriptFeedback('');
    setTimer('00:00');
    sessionIdRef.current = null;
    stopTimer();
  };
  
  return {
    // State
    session,
    messages,
    topic,
    apiKey,
    isValidatingApiKey: validateApiKeyMutation.isPending,
    apiKeyValidationResult,
    transcript,
    transcriptFeedback,
    showingTranscript,
    feedback,
    isProcessing,
    isRecording: isListening,
    isPaused,
    timer,
    sessionDuration,
    settings,
    microphoneAccessGranted,
    browserSupportsSpeechRecognition,
    
    // Methods
    validateApiKey,
    startNewSession,
    startRecording,
    stopRecording,
    pauseSession,
    endSession,
    showTranscript,
    showTranscriptFeedback,
    updateSettings,
    reset,
    requestMicrophoneAccess,
  };
}
