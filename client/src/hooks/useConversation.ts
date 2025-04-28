import { useState, useEffect, useCallback, useRef } from 'react';
import { useContinuousSpeechRecognition } from './useContinuousSpeechRecognition';
import { useWebSocketSpeechRecognition } from './useWebSocketSpeechRecognition';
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

interface QuestionCategory {
  name: string;
  questions: string[];
}

interface CustomTopicData {
  id: number;
  name: string;
  description: string | null;
  questions: string[] | QuestionCategory[] | null;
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
  const [currentTopicObj, setCurrentTopicObj] = useState<{ id: number; name: string; description: string | null; questions: string[] | QuestionCategory[] | null; } | null>(null);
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
  
  // Speech hooks - Using WebSocket with Whisper API for reliable speech recognition
  const { 
    transcript: recognitionTranscript, 
    isListening, 
    startListening, 
    stopListening, 
    resetTranscript,
    browserSupportsSpeechRecognition,
    microphoneAccessGranted,
    requestMicrophoneAccess
  } = useWebSocketSpeechRecognition({
    onResult: (result) => {
      // Store the incoming transcript
      if (result && result.trim().length > 0) {
        console.log("WebSocket speech recognition result:", result);
        
        // Store the transcript in a global variable for easy access
        (window as any)._lastFullTranscript = result;
        
        // Update our local state
        setTranscript(result);
        
        // We've removed auto-processing based on length
        // to give the user full control via the start/stop buttons
      }
    },
    sessionId: session?.id,
    userId: (window as any)._userId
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
    mutationFn: async (topic: string | { id: number; name: string; description: string | null; questions: string[] | QuestionCategory[] | null; }) => {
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
      // Set up a stuck detector that automatically resets after a timeout
      // Store the reference so we can clear it when needed
      const processingStuckTimeout = setTimeout(() => {
        if (isProcessing) {
          console.log("STUCK DETECTOR: Processing state appears stuck - auto-resetting");
          setIsProcessing(false);
          toast({
            title: "System Recovery",
            description: "The system detected it was stuck and has been reset."
          });
        }
      }, 20000); // 20 seconds max processing time
      
      // Store this in a global variable so we can cancel it from anywhere
      (window as any).__stuckDetectorTimeout = processingStuckTimeout;
      
      const response = await apiRequest('POST', '/api/messages', {
        message,
        sessionId,
        topic
      });
      
      // Clear the stuck detector since we got a response
      clearTimeout(processingStuckTimeout);
      clearTimeout((window as any).__stuckDetectorTimeout);
      
      return response.json();
    },
    onSuccess: (data) => {
      // Make sure to clear the stuck detector timeout
      if ((window as any).__stuckDetectorTimeout) {
        clearTimeout((window as any).__stuckDetectorTimeout);
        console.log("Cleared stuck detector on success");
      }
      
      const { studentMessage, aiMessage, sessionId } = data;
      
      if (!sessionIdRef.current) {
        sessionIdRef.current = sessionId;
      }
      
      setMessages(prev => [...prev, studentMessage, aiMessage]);
      setIsProcessing(false);
      
      // Speak the AI response - simplified approach
      console.log("Attempting to speak AI response:", aiMessage.content);
      try {
        // Always cancel any ongoing speech first
        if (window.speechSynthesis) {
          window.speechSynthesis.cancel();
        }
        
        // Don't stop listening until right before speaking
        if (settings.voice && speechSynthesisSupported) {
          // Make sure we're not listening while AI speaks
          if (isListening) {
            stopListening();
          }
          
          // Add a small delay before speaking
          setTimeout(() => {
            speak(aiMessage.content);
            console.log("Speaking AI response");
          }, 100);
          
          // Set a timeout to restart listening based on message length
          // This is a simple timer-based approach that doesn't depend on speech events
          const wordCount = aiMessage.content.split(' ').length;
          const estimatedSeconds = Math.max(3, Math.min(10, wordCount * 0.3));
          
          // Display countdown in console for debugging
          console.log(`Will restart listening in ~${estimatedSeconds.toFixed(1)} seconds`);
          
          // After the estimated time, restart listening
          setTimeout(() => {
            if (!isPaused && !isListening) {
              console.log("Auto-restarting listening after speech");
              startListening();
            }
          }, estimatedSeconds * 1000 + 500); // Add 500ms buffer
        } else {
          console.warn("Speech synthesis not supported or disabled");
          // If no speech, make sure we're listening
          if (!isListening && !isPaused) {
            setTimeout(() => startListening(), 500);
          }
        }
      } catch (err) {
        console.error("Error speaking AI response:", err);
        // Make sure we restart listening even if there's an error
        if (!isListening && !isPaused) {
          setTimeout(() => startListening(), 1000);
        }
      }
      
      // Update transcript
      updateTranscript([...messages, studentMessage, aiMessage]);
    },
    onError: (error) => {
      // Make sure to clear the stuck detector timeout
      if ((window as any).__stuckDetectorTimeout) {
        clearTimeout((window as any).__stuckDetectorTimeout);
        console.log("Cleared stuck detector on error");
      }
      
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
    sessionTopic: string | { id: number; name: string; description: string | null; questions: string[] | QuestionCategory[] | null; }, 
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
  
  // Enhanced approach for conversation handling with fallback support
  const stopRecording = () => {
    console.log("Stopping recording to process input...");
    
    // First, check if we have text from the fallback input
    const fallbackTextarea = document.getElementById('textInputFallback') as HTMLTextAreaElement;
    let message = '';
    
    if (fallbackTextarea && fallbackTextarea.value.trim()) {
      // Use the fallback text input value if it exists
      message = fallbackTextarea.value.trim();
      console.log("Using fallback text input:", message);
      
      // Clear the fallback textarea
      fallbackTextarea.value = '';
    } else if (isListening) {
      // If no fallback text, get the transcript from speech recognition
      console.log("No fallback text, checking speech transcript...");
      
      // IMPORTANT: Get the transcript from both local state and global variable
      const capturedTranscript = (window as any)._lastFullTranscript || recognitionTranscript;
      console.log("CAPTURED FULL TRANSCRIPT BEFORE PAUSE:", capturedTranscript);
      
      // Temporarily pause the speech recognition
      try {
        // Stop the speech recognition
        stopListening();
        console.log("Temporarily paused speech recognition to process");
      } catch (error) {
        console.error("Error pausing speech recognition:", error);
      }
      
      // Use the transcript we captured
      message = capturedTranscript.trim();
    }
    
    // Show processing indicator
    setIsProcessing(true);
    console.log("Processing input...");
    
    // If we have a message, send it to the API
    if (message) {
      console.log("Sending message to API:", message);
      
      // Set up a timeout to automatically reset if API call takes too long
      const processingTimeout = setTimeout(() => {
        if (isProcessing) {
          console.log("Processing timeout occurred - auto-resetting state");
          setIsProcessing(false);
          toast({
            variant: "destructive",
            title: "Processing timeout",
            description: "The request took too long. Please try again."
          });
        }
      }, 15000); // 15 second timeout
      
      // Send the message to the API with better error handling
      sendMessageMutation.mutate({
        message,
        sessionId: sessionIdRef.current || undefined,
        topic: !sessionIdRef.current ? topic : undefined
      }, {
        onSuccess: (data) => {
          // Clear the timeout since we got a response
          clearTimeout(processingTimeout);
          
          // After success, restart the speech recognition automatically
          setTimeout(() => {
            // Clear transcript for next segment
            resetTranscript();
            
            // Auto-restart listening ONLY if AI is not speaking
            // This prevents conflicts between speech synthesis and recognition
            if (!speaking) {
              console.log("Auto-restarting speech recognition (AI not speaking)");
              if (!isListening) {
                startListening();
              }
            } else {
              console.log("Delaying speech recognition restart (AI is speaking)");
            }
          }, 500);
        },
        onError: (error) => {
          // Clear the timeout since we got a response
          clearTimeout(processingTimeout);
          
          // Always reset processing state on error
          console.error("Error sending message to API:", error);
          setIsProcessing(false);
          
          toast({
            variant: "destructive",
            title: "Error",
            description: "Failed to process your message. Please try again or use the text input."
          });
          
          // Still try to restart listening
          setTimeout(() => {
            if (!isListening && !isPaused) {
              console.log("Restarting speech recognition after API error");
              startListening();
            }
          }, 1000);
        }
      });
      
      return;
    }
    
    // If we get here with no message but isProcessing is true, 
    // make sure we reset the processing state to prevent UI getting stuck
    if (isProcessing) {
      console.log("Resetting stuck processing state");
      setIsProcessing(false);
    }
    
    // If no message was captured, just restart listening if we were listening before
    if (isListening) {
      console.log("No transcript detected, restarting listening");
      resetTranscript();
      
      // A slight delay before restarting
      setTimeout(() => {
        if (!isPaused) {
          console.log("Restarting speech recognition");
          startListening();
        }
      }, 500);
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
  
  const reset = (fullReset = true) => {
    setSession(null);
    setMessages([]);
    setFeedback(null);
    resetTranscript();
    setTranscript('');
    setTranscriptFeedback('');
    setTimer('00:00');
    sessionIdRef.current = null;
    stopTimer();
    
    // Only reset these values for a full reset (not when retrying the same topic)
    if (fullReset) {
      setTopic('');
      setCurrentTopicObj(null);
      setCurrentDifficultyLevel('intermediate');
    }
  };
  
  // Enhanced recovery function for when speech processing gets stuck
  const handleRecoverFromStuck = useCallback(() => {
    console.log("Attempting to recover from stuck processing state");
    
    // Flag that we're recovering to prevent multiple calls
    if (window._isRecovering) {
      console.log("Already in recovery process, skipping additional attempt");
      return;
    }
    
    window._isRecovering = true;
    
    // First, stop any active listening/recording
    if (isListening) {
      stopListening();
    }
    
    // Reset processing state
    setIsProcessing(false);
    
    // Clear any existing recovery timers
    if (window._autoRecoveryTimer) {
      clearTimeout(window._autoRecoveryTimer);
      window._autoRecoveryTimer = null;
    }
    
    if (window._processingTimeout) {
      clearTimeout(window._processingTimeout);
      window._processingTimeout = null;
    }
    
    // Make a direct API call to generate a recovery AI message
    const attemptServerRecovery = async () => {
      if (!session?.id) {
        console.log("No active session for recovery");
        window._isRecovering = false;
        return;
      }
      
      try {
        // Optimistic UI update - add a system message indicating recovery
        const recoveryMessage = {
          content: "I'm sorry about the interruption. Let's continue our conversation. What were we discussing?",
          isAI: true,
          timestamp: new Date(),
          id: Math.floor(Math.random() * 1000000)
        };
        
        setMessages(prev => [...prev, recoveryMessage]);
        
        // Try to make a direct API call to resume the conversation
        const response = await fetch('/api/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            content: "[SYSTEM] Conversation recovery requested due to processing timeout",
            sessionId: session.id,
            recovery: true
          }),
        });
        
        if (response.ok) {
          const data = await response.json();
          
          // Replace the optimistic message with the real one
          setMessages(prev => {
            // Remove our temporary message
            const filtered = prev.filter(m => m.id !== recoveryMessage.id);
            // Add the real message from the server
            return [...filtered, data];
          });
          
          console.log("Recovery successful with new AI message");
        } else {
          console.error("Server recovery attempt failed:", await response.text());
        }
      } catch (error) {
        console.error("Error during recovery process:", error);
      } finally {
        // Reset recovery state after sufficient time
        setTimeout(() => {
          window._isRecovering = false;
        }, 5000);
      }
    };
    
    // Brief delay before attempting recovery
    setTimeout(() => {
      // Reset WebSocket connection by stopping and restarting
      resetTranscript();
      
      // Attempt server recovery
      attemptServerRecovery();
      
      // Small delay before restarting listening capability (but don't auto-start)
      setTimeout(() => {
        console.log("Recovery process completed, ready for next interaction");
      }, 1000);
    }, 500);
  }, [isListening, session, resetTranscript, stopListening, setIsProcessing, setMessages]);
  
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
    recoverFromStuckState: handleRecoverFromStuck,
  };
}
