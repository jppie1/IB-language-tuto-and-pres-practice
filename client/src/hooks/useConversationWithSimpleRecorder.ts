import { useState, useCallback, useEffect } from 'react';
import { useSimpleRecorder } from './useSimpleRecorder';
import { queryClient, apiRequest } from '../lib/queryClient';

interface Session {
  id: number;
  topic: string;
  startTime: string;
  endTime?: string | null;
  duration?: number | null;
  userId: number | null;
}

interface Message {
  id: number;
  content: string;
  isAI: boolean;
  timestamp: Date;
  sessionId: number;
}

interface UseConversationWithSimpleRecorderOptions {
  apiKey?: string;
  sessionId?: number;
  initialTopic?: string;
  spokenFeedback?: boolean;
  writtenFeedback?: boolean;
  difficultyLevel?: string;
}

/**
 * Hook that manages the conversation flow with simplified audio recording
 */
export function useConversationWithSimpleRecorder({
  apiKey,
  sessionId: initialSessionId,
  initialTopic,
  spokenFeedback = false,
  writtenFeedback = true,
  difficultyLevel = 'intermediate'
}: UseConversationWithSimpleRecorderOptions = {}) {
  // Session state
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isEnding, setIsEnding] = useState(false);
  
  // Timer state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerDisplay, setTimerDisplay] = useState('00:00');
  
  // Transcription state
  const [transcript, setTranscript] = useState('');
  const [showingTranscript, setShowingTranscript] = useState(false);
  const [transcriptFeedback, setTranscriptFeedback] = useState('');
  
  // Initialize the OpenAI API key
  useEffect(() => {
    if (apiKey) {
      // Set the API key in sessionStorage
      sessionStorage.setItem('openai-api-key', apiKey);
    }
  }, [apiKey]);
  
  // Set up the recorder
  const {
    isRecording,
    isProcessing,
    startRecording,
    stopRecording,
    resetRecording,
    errorMessage,
    browserSupported,
    micPermissionGranted,
    requestMicrophoneAccess
  } = useSimpleRecorder({
    onResult: (text) => handleTranscriptionResult(text),
    onProcessingStart: () => console.log('Started processing audio...'),
    onProcessingEnd: () => console.log('Finished processing audio'),
    onError: (error) => console.error('Recording error:', error),
    sessionId: session?.id
  });
  
  // Function to handle transcription results
  const handleTranscriptionResult = useCallback(async (text: string) => {
    // Set the transcript text
    setTranscript(text);
    
    // If we have a session, send this as a message to get an AI response
    if (session) {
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
        
        // Speak the AI response if enabled
        if (spokenFeedback) {
          speakText(data.aiMessage.content);
        }
      } catch (error) {
        console.error('Error sending message:', error);
      }
    }
  }, [session, difficultyLevel, spokenFeedback]);
  
  // Function to speak text using browser's speech synthesis
  const speakText = useCallback((text: string) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9; // Slightly slower rate
      window.speechSynthesis.speak(utterance);
    }
  }, []);
  
  // Start a session
  const startSession = useCallback(async (
    topic: string, 
    userApiKey: string, 
    enableSpokenFeedback: boolean,
    enableWrittenFeedback: boolean,
    sessionDifficultyLevel: string
  ) => {
    try {
      // If no API key provided, check if one is in session storage
      const effectiveApiKey = userApiKey || sessionStorage.getItem('openai-api-key') || '';
      
      // Validate the API key before starting the session
      const validationResponse = await apiRequest('POST', '/api/validate-api-key', { 
        apiKey: effectiveApiKey 
      });
      const validationData = await validationResponse.json();
      
      if (!validationData.valid) {
        throw new Error('Invalid OpenAI API key');
      }
      
      // Store the API key
      sessionStorage.setItem('openai-api-key', effectiveApiKey);
      
      // Create a new session
      const response = await apiRequest('POST', '/api/sessions', { 
        topic,
        difficultyLevel: sessionDifficultyLevel
      });
      
      const data = await response.json();
      setSession(data.session);
      setMessages([data.initialMessage]);
      
      // Start the timer
      setElapsedTime(0);
      
      // Update settings
      if (enableSpokenFeedback !== undefined) {
        sessionStorage.setItem('spoken-feedback', enableSpokenFeedback.toString());
      }
      
      if (enableWrittenFeedback !== undefined) {
        sessionStorage.setItem('written-feedback', enableWrittenFeedback.toString());
      }
      
      // Speak the initial message if enabled
      if (enableSpokenFeedback) {
        speakText(data.initialMessage.content);
      }
      
      return data.session;
    } catch (error) {
      console.error('Error starting session:', error);
      throw error;
    }
  }, [speakText]);
  
  // Start speaking (recording)
  const startSpeaking = useCallback(() => {
    if (!isRecording && !isProcessing) {
      startRecording();
    }
  }, [isRecording, isProcessing, startRecording]);
  
  // Stop speaking (recording)
  const stopSpeaking = useCallback(() => {
    if (isRecording) {
      stopRecording();
    }
  }, [isRecording, stopRecording]);
  
  // Toggle transcript visibility
  const toggleTranscript = useCallback(() => {
    setShowingTranscript(prev => !prev);
  }, []);
  
  // Request microphone access
  const allowMicrophone = useCallback(async () => {
    try {
      const granted = await requestMicrophoneAccess();
      return granted;
    } catch (error) {
      console.error('Error requesting microphone access:', error);
      return false;
    }
  }, [requestMicrophoneAccess]);
  
  // End the conversation
  const endConversation = useCallback(async () => {
    if (!session) return;
    
    try {
      setIsEnding(true);
      
      // Stop any ongoing recording
      if (isRecording) {
        stopRecording();
      }
      
      // Stop any ongoing speech
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      
      // End the session
      await apiRequest('POST', '/api/sessions/end', { 
        sessionId: session.id 
      });
      
      // Get feedback if enabled
      if (writtenFeedback) {
        try {
          const feedbackResponse = await apiRequest('GET', `/api/sessions/${session.id}`);
          const feedbackData = await feedbackResponse.json();
          
          if (feedbackData.feedback) {
            setTranscriptFeedback(JSON.stringify(feedbackData.feedback, null, 2));
          }
        } catch (error) {
          console.error('Error fetching feedback:', error);
        }
      }
    } catch (error) {
      console.error('Error ending conversation:', error);
    } finally {
      setIsEnding(false);
    }
  }, [session, isRecording, stopRecording, writtenFeedback]);
  
  // Timer effect
  useEffect(() => {
    if (session && !session.endTime) {
      const timer = setInterval(() => {
        setElapsedTime(prev => {
          const newTime = prev + 1;
          
          // Format time display
          const minutes = Math.floor(newTime / 60);
          const seconds = newTime % 60;
          setTimerDisplay(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
          
          // Log basic timer info
          console.log("Basic timer update:", timerDisplay, "elapsed seconds:", newTime);
          
          // Auto-end after 10 minutes (600 seconds)
          if (newTime >= 600) {
            console.log("10 minutes reached, auto-ending session");
            
            try {
              endConversation().catch(error => {
                console.error("End session error:", error);
              });
            } catch (error) {
              console.error("End session error:", error);
            }
          }
          
          return newTime;
        });
      }, 1000);
      
      return () => clearInterval(timer);
    }
  }, [session, timerDisplay, endConversation]);
  
  return {
    session,
    messages,
    isRecording,
    isProcessing,
    isEnding,
    errorMessage,
    browserSupported,
    micPermissionGranted,
    timerDisplay,
    transcript,
    transcriptFeedback,
    showingTranscript,
    startSession,
    startSpeaking,
    stopSpeaking,
    endConversation,
    toggleTranscript,
    allowMicrophone
  };
}