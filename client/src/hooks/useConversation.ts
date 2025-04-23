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

interface CustomTopicData {
  id: number;
  name: string;
  description: string | null;
  questions: string[] | null;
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
  const [currentTopicObj, setCurrentTopicObj] = useState<CustomTopicData | null>(null);
  const [currentDifficultyLevel, setCurrentDifficultyLevel] = useState<string>('intermediate');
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
  // Use any type for timer to avoid TypeScript issues with window.setInterval
  const timerIntervalRef = useRef<any>(null);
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
    mutationFn: async (topic: string | CustomTopicData) => {
      // If topic is a string, it's a standard topic; otherwise, it's a custom topic object
      const isCustomTopic = typeof topic !== 'string';
      
      const payload = isCustomTopic 
        ? { 
            topic: topic.name,
            customTopic: true,
            customTopicId: topic.id,
            customTopicDescription: topic.description,
            customTopicQuestions: topic.questions,
            difficultyLevel: (window as any)._selectedDifficultyLevel
          }
        : { 
            topic,
            difficultyLevel: (window as any)._selectedDifficultyLevel 
          };
          
      const response = await apiRequest('POST', '/api/sessions', payload);
      return response.json();
    },
    onSuccess: (data) => {
      const { session, initialMessage } = data;
      setSession(session);
      sessionIdRef.current = session.id;
      setTopic(session.topic);
      setMessages([initialMessage]);
      
      // ULTRA SIMPLE TIMER IMPLEMENTATION
      console.log("Setting up the most basic possible timer implementation");
      
      // Reset timer state
      if (timerIntervalRef.current) {
        console.log("Clearing any existing timer");
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      
      // Set the start time in a global variable without React state
      // to avoid any race conditions
      (window as any)._timerStartTime = new Date();
      startTimeRef.current = (window as any)._timerStartTime;
      setIsPaused(false);
      
      // Most basic timer function possible
      const basicTimerFunction = () => {
        try {
          const startTime = (window as any)._timerStartTime;
          if (!startTime) {
            console.error("Timer start time is missing!");
            return;
          }
          
          const now = new Date();
          const elapsedSeconds = Math.floor((now.getTime() - startTime.getTime()) / 1000);
          
          // Directly format the time string
          const minutes = Math.floor(elapsedSeconds / 60).toString().padStart(2, '0');
          const seconds = (elapsedSeconds % 60).toString().padStart(2, '0');
          const timeString = `${minutes}:${seconds}`;
          
          // Update DOM directly as a fallback to ensure time is visible
          const timerElement = document.getElementById('timer');
          if (timerElement) {
            timerElement.textContent = timeString;
          }
          
          // Also update React state
          setTimer(timeString);
          
          console.log("Basic timer update:", timeString, "elapsed seconds:", elapsedSeconds);
          
          // Auto-end session after 10 minutes
          if (elapsedSeconds >= 600) { // 10 minutes
            if (sessionIdRef.current) {
              console.log("10 minutes reached, auto-ending session");
              endSession();
              return; // Exit early
            }
          }
        } catch (error) {
          console.error("Timer error:", error);
        }
      };
      
      // Start with immediate first update
      basicTimerFunction();
      
      // Create an interval that can't be affected by React's render cycle
      console.log("Creating ultra-simple timer interval");
      timerIntervalRef.current = window.setInterval(basicTimerFunction, 1000);
      
      console.log("New simple timer started, interval ID:", timerIntervalRef.current);
      
      // Speak the initial message
      console.log("Attempting to speak initial message:", initialMessage.content);
      console.log("Voice settings:", settings.voice, "Speech rate:", settings.speechRate);
      try {
        if (settings.voice && speechSynthesisSupported) {
          // Ensure speech synthesis is ready by using the window object directly
          stopListening(); // Temporarily stop listening while AI speaks
          
          // Cancel any ongoing speech first and reset speech synthesis
          window.speechSynthesis.cancel();
          
          // Chrome has a bug where speech synthesis can get stuck
          // Force reset by pausing and resuming if available
          try {
            if (window.speechSynthesis.pause) {
              window.speechSynthesis.pause();
              window.speechSynthesis.resume();
            }
          } catch (e) {
            console.warn("Speech synthesis pause/resume not supported:", e);
          }
          
          // Create a new utterance for more direct control
          const utterance = new SpeechSynthesisUtterance(initialMessage.content);
          
          // Try to find an appropriate voice
          if (voices.length > 0) {
            const preferredVoice = voices.find(voice => 
              voice.lang.includes('en-') && 
              ((settings.voice === 'female' && voice.name.includes('Female')) ||
               (settings.voice === 'male' && voice.name.includes('Male')))
            );
            
            if (preferredVoice) {
              utterance.voice = preferredVoice;
            }
          }
          
          utterance.rate = settings.speechRate;
          
          // Use a variable to track if we've already handled the end event
          // This prevents multiple startListening calls if events fire multiple times
          let handleComplete = false;
          
          const completeHandler = () => {
            if (handleComplete) return;
            handleComplete = true;
            
            console.log("Initial speech completed or errored, restarting listening");
            
            // Ensure we cancel any lingering speech 
            try {
              window.speechSynthesis.cancel();
            } catch (e) {
              console.warn("Error canceling speech:", e);
            }
            
            // Restart listening after speech ends
            if (!isPaused) {
              setTimeout(() => startListening(), 500);
            }
          };
          
          // Add event handlers for better debugging
          utterance.onstart = () => {
            console.log("Initial speech started successfully");
          };
          
          // Add a backup timeout in case the speech synthesis gets stuck
          // and doesn't fire onend or onerror
          const backupTimeout = setTimeout(() => {
            console.warn("Initial speech synthesis backup timeout fired");
            completeHandler();
          }, 10000); // 10 seconds timeout
          
          // Add end handler - make sure we only define this once
          utterance.onend = () => {
            console.log("Initial speech ended normally");
            clearTimeout(backupTimeout);
            completeHandler();
          };
          
          utterance.onerror = (e) => {
            console.error("Initial speech synthesis error:", e);
            clearTimeout(backupTimeout);
            completeHandler();
          };
          
          // Speak using the window object directly instead of the hook
          window.speechSynthesis.speak(utterance);
          console.log("Speaking initial message initiated");
        } else {
          console.warn("Speech synthesis not supported or disabled");
          // If speech is disabled, make sure to restart listening
          if (!isPaused) {
            setTimeout(() => startListening(), 500);
          }
        }
      } catch (err) {
        console.error("Error speaking initial message:", err);
        // Make sure to restart listening even if there's an error
        if (!isPaused) {
          setTimeout(() => startListening(), 500);
        }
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
          // Ensure speech synthesis is ready by using the window object directly
          stopListening(); // Temporarily stop listening while AI speaks
          
          // Cancel any ongoing speech first and reset speech synthesis
          window.speechSynthesis.cancel();
          
          // Chrome has a bug where speech synthesis can get stuck
          // Force reset by pausing and resuming if available
          try {
            if (window.speechSynthesis.pause) {
              window.speechSynthesis.pause();
              window.speechSynthesis.resume();
            }
          } catch (e) {
            console.warn("Speech synthesis pause/resume not supported:", e);
          }
          
          // Create a new utterance for more direct control
          const utterance = new SpeechSynthesisUtterance(aiMessage.content);
          
          // Try to find an appropriate voice
          if (voices.length > 0) {
            const preferredVoice = voices.find(voice => 
              voice.lang.includes('en-') && 
              ((settings.voice === 'female' && voice.name.includes('Female')) ||
               (settings.voice === 'male' && voice.name.includes('Male')))
            );
            
            if (preferredVoice) {
              utterance.voice = preferredVoice;
            }
          }
          
          utterance.rate = settings.speechRate;
          
          // Use a variable to track if we've already handled the end event
          // This prevents multiple startListening calls if events fire multiple times
          let handleComplete = false;
          
          const completeHandler = () => {
            if (handleComplete) return;
            handleComplete = true;
            
            console.log("Speech completed or errored, restarting listening");
            
            // Ensure we cancel any lingering speech
            try {
              window.speechSynthesis.cancel();
            } catch (e) {
              console.warn("Error canceling speech:", e);
            }
            
            // Restart listening after speech ends
            if (!isPaused) {
              setTimeout(() => startListening(), 500);
            }
          };
          
          // Add event handlers for better debugging
          utterance.onstart = () => {
            console.log("Speech started successfully");
          };
          
          // Add a backup timeout in case the speech synthesis gets stuck
          // and doesn't fire onend or onerror
          const backupTimeout = setTimeout(() => {
            console.warn("Speech synthesis backup timeout fired");
            completeHandler();
          }, 10000); // 10 seconds timeout
          
          // Add end handler - make sure we only define this once
          utterance.onend = () => {
            console.log("Speech ended normally");
            clearTimeout(backupTimeout);
            completeHandler();
          };
          
          utterance.onerror = (e) => {
            console.error("Speech synthesis error:", e);
            clearTimeout(backupTimeout);
            completeHandler();
          };
          
          // Speak using the window object directly instead of the hook
          window.speechSynthesis.speak(utterance);
          console.log("Speaking AI response initiated");
        } else {
          console.warn("Speech synthesis not supported or disabled");
          // If speech is disabled, make sure to restart listening
          if (!isPaused) {
            setTimeout(() => startListening(), 500);
          }
        }
      } catch (err) {
        console.error("Error speaking AI response:", err);
        // Make sure to restart listening even if there's an error
        if (!isPaused) {
          setTimeout(() => startListening(), 500);
        }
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
      console.log("Cleaning up speech and timers on component unmount");
      
      // Stop timers
      stopTimer();
      
      // Cancel any ongoing speech synthesis
      if (window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
          
          // Try to force reset by pausing and resuming if available
          if (window.speechSynthesis.pause) {
            window.speechSynthesis.pause();
            window.speechSynthesis.resume();
          }
        } catch (e) {
          console.warn("Error cleaning up speech synthesis:", e);
        }
      }
      
      // Also use the hook's cancel function if available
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
    sessionTopic: string | CustomTopicData, 
    key: string, 
    spokenFeedback: boolean, 
    writtenFeedback: boolean,
    difficultyLevel: string
  ) => {
    setApiKey(key);
    setFeedback(null);
    setMessages([]);
    resetTranscript();
    setTranscript('');
    setTranscriptFeedback('');
    
    // Store topic object and difficulty level for retry functionality
    setCurrentDifficultyLevel(difficultyLevel);
    
    // Store the difficulty level in a global variable for the mutation function to access
    (window as any)._selectedDifficultyLevel = difficultyLevel;
    
    if (!sessionTopic) {
      // Use a random topic if not provided
      const randomTopic = ibTopics[Math.floor(Math.random() * ibTopics.length)];
      setTopic(randomTopic);
      setCurrentTopicObj(null);
      startSessionMutation.mutate(randomTopic);
    } else {
      // If it's a custom topic object, we need to set the topic name as the display topic
      if (typeof sessionTopic !== 'string') {
        setTopic(sessionTopic.name);
        setCurrentTopicObj(sessionTopic); // Store the topic object for retry
      } else {
        setTopic(sessionTopic);
        setCurrentTopicObj(null); // Reset topic object for standard topics
      }
      
      // Start the session with the API (passing either the string or custom topic object)
      startSessionMutation.mutate(sessionTopic);
    }
    
    // Update settings
    setSettings(prev => ({
      ...prev,
      apiKey: key
    }));
  };
  
  const startRecording = () => {
    if (!isListening && !isProcessing) {
      console.log("Starting voice recording...");
      
      // IMPORTANT: Reset the global transcript storage
      console.log("Resetting global transcript storage");
      (window as any)._lastFullTranscript = '';
      (window as any)._fullTranscriptHistory = [];
      
      // IMPORTANT: Start the timer immediately and explicitly
      // This ensures the timer starts when recording begins
      console.log("Explicitly starting the timer as first action");
      
      // Set a global timer start time
      (window as any)._timerStartTime = new Date();
      startTimeRef.current = (window as any)._timerStartTime;
      setIsPaused(false);
      
      // Force an immediate timer update to make it visible
      const now = new Date();
      const startTime = startTimeRef.current;
      if (startTime) {
        const elapsedSeconds = Math.floor((now.getTime() - startTime.getTime()) / 1000);
        const minutes = Math.floor(elapsedSeconds / 60).toString().padStart(2, '0');
        const seconds = (elapsedSeconds % 60).toString().padStart(2, '0');
        const timeString = `${minutes}:${seconds}`;
        
        // Set the timer display
        setTimer(timeString);
        console.log("Timer initialized with:", timeString);
      }
      
      // Create a timer interval if none exists
      if (!timerIntervalRef.current) {
        timerIntervalRef.current = window.setInterval(() => {
          const st = (window as any)._timerStartTime;
          if (!st) return;
          
          const now = new Date();
          const elapsed = Math.floor((now.getTime() - st.getTime()) / 1000);
          const mins = Math.floor(elapsed / 60).toString().padStart(2, '0');
          const secs = (elapsed % 60).toString().padStart(2, '0');
          const ts = `${mins}:${secs}`;
          
          // Update DOM directly to ensure visibility
          const timerElement = document.getElementById('conversationTimer');
          if (timerElement) {
            timerElement.textContent = ts;
            timerElement.classList.add('text-primary-600', 'font-bold');
          }
          
          // Also update React state
          setTimer(ts);
          
          console.log("Timer tick:", ts);
        }, 1000);
        console.log("Created new timer interval:", timerIntervalRef.current);
      }
      
      // Clear any previous transcript before we begin
      resetTranscript();
      
      // Start the speech recognition with a fresh state
      startListening();
    }
  };
  
  // New approach for continuous conversation
  const stopRecording = () => {
    if (isListening) {
      console.log("Stopping voice recording to process current message...");
      
      // IMPORTANT: Get the transcript from both local state and global variable
      // Using the global variable helps ensure we get the complete transcript
      const capturedTranscript = (window as any)._lastFullTranscript || recognitionTranscript;
      console.log("CAPTURED FULL TRANSCRIPT BEFORE PAUSE:", capturedTranscript);
      
      // Temporarily pause the speech recognition
      const tempPause = () => {
        // We'll use the stopListening function that's already available
        // No need to access recognitionRef directly
        try {
          // Just call the stopListening function directly
          stopListening();
          console.log("Temporarily paused speech recognition to process");
        } catch (error) {
          console.error("Error pausing speech recognition:", error);
        }
      };
      
      // Show processing indicator
      setIsProcessing(true);
      console.log("Processing speech input...");
      
      // Use the transcript we captured
      let message = capturedTranscript.trim();
      
      // If we have a message, send it to the API
      if (message) {
        console.log("Sending message to API:", message);
        
        // Briefly pause recognition while we process
        tempPause();
        
        // Send the message to the API
        sendMessageMutation.mutate({
          message,
          sessionId: sessionIdRef.current || undefined,
          topic: !sessionIdRef.current ? topic : undefined
        }, {
          onSuccess: (data) => {
            // After success, restart the speech recognition automatically
            // This allows the user to continue speaking seamlessly
            setTimeout(() => {
              // Clear transcript for next segment
              resetTranscript();
              
              // Auto-restart listening in 2 seconds (after AI responds)
              setTimeout(() => {
                if (!isListening) {
                  console.log("Auto-restarting speech recognition");
                  startListening();
                }
              }, 2000);
            }, 500);
          }
        });
        
        return;
      }
      
      // If no message was captured, just restart listening
      console.log("No transcript detected, restarting listening");
      resetTranscript();
      
      // Stop speech recognition completely (for the end of conversation)
      stopListening();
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
    
    // Cancel speech synthesis in multiple ways to ensure it stops
    // First cancel using the window object
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        
        // Try to force reset by pausing and resuming if available
        if (window.speechSynthesis.pause) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      } catch (e) {
        console.warn("Error canceling speech synthesis:", e);
      }
    }
    
    // Also use the hook's cancel function if available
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
  
  const reset = (fullReset = true) => {
    // Stop any speech recognition first
    if (isListening) {
      stopListening();
    }
    
    // Clean up speech synthesis
    if (window.speechSynthesis) {
      try {
        // Cancel and reset speech synthesis
        window.speechSynthesis.cancel();
        
        // Try to force reset by pausing and resuming if available
        if (window.speechSynthesis.pause) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      } catch (e) {
        console.warn("Error canceling speech synthesis during reset:", e);
      }
    }
    
    // Use the hook's cancel function for cleanup too
    if (speaking) {
      cancel();
    }
    
    // Reset state
    setSession(null);
    setMessages([]);
    setFeedback(null);
    resetTranscript();
    setTranscript('');
    setTranscriptFeedback('');
    setTimer('00:00');
    sessionIdRef.current = null;
    stopTimer();
    setIsProcessing(false); // Ensure processing state is cleared
    
    // Only reset these values for a full reset (not when retrying the same topic)
    if (fullReset) {
      setTopic('');
      setCurrentTopicObj(null);
      setCurrentDifficultyLevel('intermediate');
    }
    
    console.log("Application state fully reset");
  };
  
  return {
    // State
    session,
    messages,
    topic,
    currentTopicObj,
    currentDifficultyLevel,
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
