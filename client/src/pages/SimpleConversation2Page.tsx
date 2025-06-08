import { useState, useEffect, useCallback, useRef, Fragment } from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from "@/components/ui/badge";
import InteractiveFeedback from '@/components/InteractiveFeedback';
import { 
  AlertTriangle,
  Loader2, 
  Mic, 
  Square, 
  Info, 
  FileText, 
  Volume2, 
  VolumeX,
  PenTool,
  BookOpen,
  LayoutGrid,
  CheckCircle,
  Star,
  Lightbulb, 
  ChevronRight,
  RefreshCw,
  FolderOpen,
  ArrowRight,
  Trash2,
  PlusCircle
} from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { ibCategories, ibTopics } from '@/lib/ibTopics';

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

interface Feedback {
  id: number;
  sessionId: number;
  grammar: string;
  fluency: string;
  vocabulary: string;
  structure: string;
  overallAssessment: string;
  modelAnswer: string;
  practiceSuggestion?: string;
  timestamp?: Date;
}

export default function SimpleConversation2Page() {
  // State
  const [apiKey, setApiKey] = useState<string>('');
  const [topic, setTopic] = useState<string>('Identities: Lifestyles');
  const [difficultyLevel, setDifficultyLevel] = useState<string>('intermediate');
  const [isSpeechEnabled, setIsSpeechEnabled] = useState(true);
  const [topicMode, setTopicMode] = useState<'standard' | 'browse' | 'create'>('standard');
  const [customTopicName, setCustomTopicName] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [customQuestions, setCustomQuestions] = useState('');
  const [savedCustomTopics, setSavedCustomTopics] = useState<CustomTopic[]>([]);
  const [showSavedTopics, setShowSavedTopics] = useState(false);
  const [currentEditingTopicId, setCurrentEditingTopicId] = useState<string | null>(null);
  const [selectedCustomTopicId, setSelectedCustomTopicId] = useState<string | null>(null);

  // Custom topic interface
  interface CustomTopic {
    id: string;
    name: string;
    instructions: string;
    questions: string;
    createdAt: string;
  }
  
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showingTranscript, setShowingTranscript] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerDisplay, setTimerDisplay] = useState('00:00');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showingFeedback, setShowingFeedback] = useState(false);
  
  // Audio recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  
  // State to track if voices are loaded
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [showVoiceSelector, setShowVoiceSelector] = useState(false);
  
  // Effect to initialize speech synthesis voices on mount
  useEffect(() => {
    if ('speechSynthesis' in window) {
      // Function to get and store voices
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          console.log("Voices loaded successfully:", voices.length);
          setAvailableVoices(voices);
          setVoicesLoaded(true);
        }
      };
      
      // Try immediate load
      loadVoices();
      
      // Some browsers (like Chrome) need to listen for voiceschanged event
      const handleVoicesChanged = () => {
        loadVoices();
      };
      
      window.speechSynthesis.onvoiceschanged = handleVoicesChanged;
      
      // Clean up
      return () => {
        window.speechSynthesis.onvoiceschanged = null;
      };
    }
  }, []);
  
  // Effect to check for OpenAI API key and load saved topics on mount
  useEffect(() => {
    const storedApiKey = sessionStorage.getItem('openai-api-key');
    if (storedApiKey) {
      setApiKey(storedApiKey);
      checkApiKey(storedApiKey);
    } else {
      checkEnvironmentApiKey();
    }
    
    // Check if speech is supported
    const isSpeechSupported = 'speechSynthesis' in window;
    if (!isSpeechSupported) {
      setIsSpeechEnabled(false);
    }
    
    // Load saved custom topics
    loadSavedCustomTopics();
    
    // Load saved voice preference
    const savedVoiceId = localStorage.getItem('selected-voice-id');
    if (savedVoiceId) {
      setSelectedVoiceId(savedVoiceId);
    }
  }, []);
  


  // Load custom topics from API
  const loadSavedCustomTopics = async () => {
    try {
      const response = await fetch('/api/custom-topics');
      if (response.ok) {
        const topics = await response.json();
        // Convert API format to local format
        const convertedTopics = topics.map((topic: any) => ({
          id: topic.id.toString(),
          name: topic.name,
          instructions: topic.description,
          questions: topic.questions.join('\n'),
          createdAt: new Date().toISOString()
        }));
        setSavedCustomTopics(convertedTopics);
      }
    } catch (error) {
      console.error('Error loading custom topics from API:', error);
    }
  };
  
  // Save custom topic to localStorage (new or edit existing)
  const saveCustomTopic = () => {
    try {
      // Validate inputs
      if (!customTopicName.trim()) {
        setErrorMessage('Please provide a name for your custom topic');
        return;
      }
      if (!customInstructions.trim()) {
        setErrorMessage('Please provide instructions for the AI');
        return;
      }
      
      let updatedTopics: CustomTopic[];
      
      // Check if we're editing an existing topic
      if (currentEditingTopicId) {
        // Update existing topic
        updatedTopics = savedCustomTopics.map(topic => {
          if (topic.id === currentEditingTopicId) {
            return {
              ...topic,
              name: customTopicName.trim(),
              instructions: customInstructions.trim(),
              questions: customQuestions.trim(),
            };
          }
          return topic;
        });
        setErrorMessage('Custom topic updated successfully!');
        setCurrentEditingTopicId(null); // Reset editing state
      } else {
        // Create new topic
        const newTopic: CustomTopic = {
          id: Date.now().toString(),
          name: customTopicName.trim(),
          instructions: customInstructions.trim(),
          questions: customQuestions.trim(),
          createdAt: new Date().toISOString()
        };
        
        // Add to existing topics
        updatedTopics = [...savedCustomTopics, newTopic];
        setErrorMessage('Custom topic saved successfully!');
      }
      
      // Update state and localStorage
      setSavedCustomTopics(updatedTopics);
      localStorage.setItem('savedCustomTopics', JSON.stringify(updatedTopics));
      
      // Clear message after delay
      setTimeout(() => setErrorMessage(null), 3000);
    } catch (error) {
      console.error('Error saving custom topic:', error);
      setErrorMessage('Failed to save custom topic');
    }
  };
  
  // Function to edit a custom topic
  const editCustomTopic = (topic: CustomTopic) => {
    // Load the topic data into the form
    setCustomTopicName(topic.name);
    setCustomInstructions(topic.instructions);
    setCustomQuestions(topic.questions);
    
    // Set the current editing ID to track that we're in edit mode
    setCurrentEditingTopicId(topic.id);
    
    // Close the saved topics panel
    setShowSavedTopics(false);
    
    // Show a temporary message
    setErrorMessage('Editing topic: ' + topic.name);
    setTimeout(() => setErrorMessage(null), 3000);
  };
  
  // Load saved custom topic
  const loadCustomTopic = (topic: CustomTopic) => {
    setCustomTopicName(topic.name);
    setCustomInstructions(topic.instructions);
    setCustomQuestions(topic.questions);
    setShowSavedTopics(false);
  };
  
  // Clear custom topic form
  const clearCustomTopicForm = () => {
    setCustomTopicName('');
    setCustomInstructions('');
    setCustomQuestions('');
    setCurrentEditingTopicId(null); // Clear editing state
    setErrorMessage('Form cleared');
    setTimeout(() => setErrorMessage(null), 2000);
  };
  
  // Delete a custom topic
  const deleteCustomTopic = (topicId: string) => {
    try {
      // Remove from state
      const updatedTopics = savedCustomTopics.filter(topic => topic.id !== topicId);
      setSavedCustomTopics(updatedTopics);
      
      // Update localStorage
      localStorage.setItem('savedCustomTopics', JSON.stringify(updatedTopics));
      
      // Show success message
      setErrorMessage('Custom topic deleted successfully');
      setTimeout(() => setErrorMessage(null), 3000);
    } catch (error) {
      console.error('Error deleting custom topic:', error);
      setErrorMessage('Failed to delete custom topic');
    }
  };
  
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
      // If using custom topic, validate inputs
      const isUsingCustomTopic = topicMode === 'create' || topicMode === 'browse';
      
      if (isUsingCustomTopic) {
        if (!customTopicName.trim()) {
          setErrorMessage('Please provide a name for your custom topic');
          return;
        }
        if (!customInstructions.trim()) {
          setErrorMessage('Please provide instructions for the AI');
          return;
        }
      }
      
      // Create a new session with either the custom topic or the selected topic
      const sessionTopic = isUsingCustomTopic 
        ? `Custom: ${customTopicName}` 
        : topic;
      
      const payload: any = { 
        topic: sessionTopic,
        difficultyLevel
      };
      
      // Add custom instructions and questions if provided
      if (isUsingCustomTopic) {
        if (customInstructions) {
          payload.customInstructions = customInstructions;
        }
        if (customQuestions) {
          payload.customQuestions = customQuestions.split('\n').filter(q => q.trim() !== '');
        }
      }
      
      console.log('Sending session creation request with payload:', payload);
      const response = await apiRequest('POST', '/api/sessions', payload);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('Session creation failed:', response.status, errorText);
        throw new Error(`Session creation failed: ${response.status} ${errorText}`);
      }
      
      const data = await response.json();
      console.log('Session creation response:', data);
      
      if (!data.session || !data.initialMessage) {
        console.error('Invalid session response structure:', data);
        throw new Error('Invalid session response structure');
      }
      
      setSession(data.session);
      setMessages([data.initialMessage]);
      
      // Speak the initial AI message if speech is enabled
      if (isSpeechEnabled && data.initialMessage) {
        // Use a short delay to give the browser time to render the UI before speaking
        setTimeout(() => {
          speakText(data.initialMessage.content);
        }, 500);
      }
      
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
      
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 44100,
          channelCount: 1
        }
      });
      
      let options: MediaRecorderOptions = { 
        audioBitsPerSecond: 256000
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
  
  // Group voices by accent/region
  const groupVoicesByAccent = (voices: SpeechSynthesisVoice[]) => {
    const accents: Record<string, SpeechSynthesisVoice[]> = {};
    
    // Only include English voices
    const englishVoices = voices.filter(voice => voice.lang.includes('en'));
    
    englishVoices.forEach(voice => {
      let accent = "Other English";
      
      // Determine accent based on language code
      if (voice.lang.includes('en-US')) {
        accent = "American English";
      } else if (voice.lang.includes('en-GB')) {
        accent = "British English";
      } else if (voice.lang.includes('en-AU')) {
        accent = "Australian English";
      } else if (voice.lang.includes('en-IN')) {
        accent = "Indian English";
      } else if (voice.lang.includes('en-ZA')) {
        accent = "South African English";
      } else if (voice.lang.includes('en-CA')) {
        accent = "Canadian English";
      } else if (voice.lang.includes('en-IE')) {
        accent = "Irish English";
      } else if (voice.lang.includes('en-NZ')) {
        accent = "New Zealand English";
      }
      
      // Initialize the array if it doesn't exist
      if (!accents[accent]) {
        accents[accent] = [];
      }
      
      // Add voice to the appropriate accent group
      accents[accent].push(voice);
    });
    
    return accents;
  };
  
  // Get a random voice that matches the given language filter
  const getRandomVoice = (voices: SpeechSynthesisVoice[], langFilter: string = 'en'): SpeechSynthesisVoice | null => {
    // Filter voices by language
    const filteredVoices = voices.filter(voice => voice.lang.includes(langFilter));
    if (filteredVoices.length === 0) return null;
    
    // Choose a random voice
    const randomIndex = Math.floor(Math.random() * filteredVoices.length);
    return filteredVoices[randomIndex];
  };
  
  // Text-to-speech function
  const speakText = useCallback((text: string) => {
    if (!isSpeechEnabled || !('speechSynthesis' in window)) return;
    
    // Cancel any ongoing speech
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }
    
    // Create a new speech utterance
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Set voice preferences - slightly slower rate for better clarity
    utterance.rate = 0.9; // Slightly slower than normal for better clarity
    utterance.pitch = 1.0; // Normal pitch
    utterance.volume = 1.0; // Full volume
    
    // Use the voices we've loaded in state, or fall back to getting them directly
    const voices = availableVoices.length > 0 
      ? availableVoices 
      : window.speechSynthesis.getVoices();
    
    if (voices.length === 0) {
      console.log("No voices available");
      setIsSpeaking(false);
      return;
    }
    
    // If we have a selected voice ID, try to use it
    let voiceToUse: SpeechSynthesisVoice | null = null;
    
    if (selectedVoiceId) {
      // Find the selected voice
      voiceToUse = voices.find(voice => voice.voiceURI === selectedVoiceId) || null;
    } else {
      // Use a random English voice if no specific voice is selected
      voiceToUse = getRandomVoice(voices, 'en');
      
      // If no random voice found, try to find any English voice
      if (!voiceToUse) {
        voiceToUse = voices.find(voice => voice.lang.includes('en')) || null;
      }
    }
    
    if (voiceToUse) {
      console.log("Selected voice:", voiceToUse.name);
      utterance.voice = voiceToUse;
    } else {
      console.log("No suitable voice found, using default voice");
    }
    
    // Set speaking state
    setIsSpeaking(true);
    
    // Events to track speaking state
    utterance.onend = () => {
      setIsSpeaking(false);
    };
    
    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event);
      setIsSpeaking(false);
    };
    
    // Add a short delay before speaking to ensure the speech synthesis engine is ready
    setTimeout(() => {
      window.speechSynthesis.speak(utterance);
    }, 100);
  }, [isSpeechEnabled, availableVoices, selectedVoiceId]);
  
  // Toggle speech on/off
  const toggleSpeech = () => {
    if (isSpeaking) {
      // Stop current speech
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    
    setIsSpeechEnabled(prev => !prev);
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
      
      // Speak the AI response if speech is enabled
      if (isSpeechEnabled && data.aiMessage) {
        speakText(data.aiMessage.content);
      }
      
    } catch (error) {
      console.error('Error sending message:', error);
      setErrorMessage('Failed to get AI response');
    }
  };
  
  // Track if feedback mode dialog is showing
  const [showFeedbackModeDialog, setShowFeedbackModeDialog] = useState(false);
  const [selectedFeedbackMode, setSelectedFeedbackMode] = useState<"full" | "speed">("full");
  
  // Function to render model answer with blanks
  const renderModelAnswerWithBlanks = (modelAnswer: string): JSX.Element => {
    // Clean up the model answer text
    let text = modelAnswer;
    if (typeof text === 'string') {
      text = text.replace(/[{}"]/g, '');
    }
    
    // Create blanks for every 5th word approximately
    const words = text.split(' ');
    
    return (
      <div className="space-y-4">
        <p className="text-gray-700 mb-4">Fill in the missing words to test your understanding:</p>
        <div className="bg-white p-3 rounded-md border">
          {words.map((word, index) => {
            // Show a blank for approximately every 5th word, but not for very short words
            const showBlank = index % 5 === 4 && word.length > 3;
            
            return (
              <span key={index}>
                {showBlank ? (
                  <span className="inline-block mx-1">
                    <span className="border-b-2 border-blue-500 px-2 py-0.5 min-w-[60px] text-center italic text-gray-400">
                      {word.length > 5 ? `(${word.length} letters)` : '(_______)'}
                    </span>
                  </span>
                ) : (
                  <span>{word} </span>
                )}
                {' '}
              </span>
            );
          })}
        </div>
        <div className="mt-4">
          <details>
            <summary className="cursor-pointer text-blue-600 font-medium">Show all answers</summary>
            <div className="mt-2 p-3 bg-blue-50 rounded-md">
              <h4 className="font-medium mb-1">Missing words:</h4>
              <div className="flex flex-wrap gap-2">
                {words.map((word, index) => {
                  const showBlank = index % 5 === 4 && word.length > 3;
                  if (showBlank) {
                    return (
                      <span key={index} className="bg-white px-2 py-1 rounded-md text-sm border">
                        {word}
                      </span>
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          </details>
        </div>
      </div>
    );
  };
  
  // End conversation - now shows the mode selection dialog
  const endConversation = async () => {
    if (!session) return;
    
    try {
      // Stop any ongoing recording
      if (isRecording && mediaRecorderRef.current) {
        console.log("Stopping recording before ending conversation");
        try {
          mediaRecorderRef.current.stop();
        } catch (recorderError) {
          console.error("Error stopping recorder:", recorderError);
        }
      }
      
      // Cancel any ongoing speech
      if (window.speechSynthesis && window.speechSynthesis.speaking) {
        console.log("Canceling speech synthesis before ending conversation");
        try {
          window.speechSynthesis.cancel();
        } catch (speechError) {
          console.error("Error canceling speech:", speechError);
        }
      }
      
      // Show the feedback mode selection dialog
      setShowFeedbackModeDialog(true);
    } catch (error) {
      console.error("Error in endConversation:", error);
      setErrorMessage("Failed to prepare for conversation ending");
    }
  };
  
  // Called when user confirms their feedback mode selection
  const confirmEndConversation = async () => {
    if (!session) {
      console.log("No active session to end");
      setShowFeedbackModeDialog(false);
      return;
    }
    
    try {
      setIsEnding(true);
      setShowFeedbackModeDialog(false);
      
      console.log(`Ending session ${session.id} with ${selectedFeedbackMode} feedback mode`);
      
      // End the session and get feedback with the selected mode
      const response = await apiRequest('POST', '/api/sessions/end', { 
        sessionId: session.id,
        feedbackMode: selectedFeedbackMode
      });
      
      if (!response.ok) {
        throw new Error(`Server returned ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log('Session ended with feedback:', data);
      
      if (data.feedback) {
        // Set feedback and show feedback view
        setFeedback(data.feedback);
        setShowingFeedback(true);
      } else {
        console.log("No feedback received, resetting session");
        // If no feedback, reset session
        resetSession();
      }
      
    } catch (error) {
      console.error('Error ending conversation:', error);
      setErrorMessage(`Failed to end conversation: ${error instanceof Error ? error.message : String(error)}`);
      // Reset on error
      resetSession();
    } finally {
      setIsEnding(false);
    }
  };
  
  // Reset session state
  const resetSession = () => {
    setSession(null);
    setMessages([]);
    setTranscript('');
    setElapsedTime(0);
    setTimerDisplay('00:00');
    setFeedback(null);
    setShowingFeedback(false);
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
            try {
              endConversation().catch(error => {
                console.error("Auto-end session error:", error);
                // Force reset if auto-ending fails
                setErrorMessage("Session auto-ended due to time limit, but feedback could not be generated.");
                resetSession();
              });
            } catch (error) {
              console.error("Error in auto-end logic:", error);
              setErrorMessage("Session auto-ended due to time limit");
              resetSession();
            }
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
  
  // Function to start a new conversation after feedback
  const startNewConversation = () => {
    resetSession();
  };
  
  // State for tracking if student wants to retry with the same topic
  const [isRetrying, setIsRetrying] = useState(false);
  const [previousFeedback, setPreviousFeedback] = useState<any>(null);

  // Function to retry the same conversation topic
  const handleRetry = () => {
    // Store current feedback for comparison
    setPreviousFeedback(feedback);
    // Reset session but keep topic
    const currentTopic = session?.topic || topic;
    setSession(null);
    setMessages([]);
    setTranscript('');
    setElapsedTime(0);
    setTimerDisplay('00:00');
    setShowingFeedback(false);
    setFeedback(null);
    // Mark as retrying to later compare feedback
    setIsRetrying(true);
    // First, set the topic if needed
    if (currentTopic.startsWith('Custom')) {
      setCustomTopicName(currentTopic.replace('Custom: ', ''));
      setTopicMode('create');
    } else {
      setTopic(currentTopic);
      setTopicMode('standard');
    }
    
    // Start a new session after brief delay
    setTimeout(() => {
      startSession();
    }, 100);
  };

  // Function to determine if student should be prompted to try again
  const shouldPromptRetry = (): boolean => {
    if (!feedback) return false;
    
    // Clean the text from any JSON artifacts for more reliable checking
    const cleanAssessment = (feedback.overallAssessment || '').replace(/[{}"]/g, '');
    
    // Debug the feedback checking
    console.log("Checking retry conditions with assessment:", cleanAssessment);
    
    // Check if assessment contains indicators that suggest retry would be beneficial
    const shouldRetry = cleanAssessment.includes('🔄') || 
           cleanAssessment.includes('needs work') || 
           cleanAssessment.includes('Some corrections') ||
           cleanAssessment.includes('needs improvement') ||
           cleanAssessment.includes('⛔') || 
           cleanAssessment.toLowerCase().includes('error') || 
           cleanAssessment.toLowerCase().includes('mistake');
    
    console.log("Should show retry button:", shouldRetry);
    return shouldRetry;
  };

  // If showing feedback after a conversation has ended
  if (showingFeedback && feedback) {
    // Check if this is a retry comparison
    const isComparisonView = isRetrying && previousFeedback;
    
    return (
      <div className="container py-8 max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Conversation Feedback</h1>
        
        {/* Show comparison notice if this is a retry */}
        {isComparisonView && (
          <Alert className="mb-6 bg-blue-50 border-blue-200">
            <AlertTitle className="flex items-center">
              <Info className="h-4 w-4 mr-2" />
              Comparison Mode
            </AlertTitle>
            <AlertDescription>
              You are seeing feedback from your second attempt. Look for improvements from your previous try!
            </AlertDescription>
          </Alert>
        )}
        
        <Card className="mb-6 border-t-4 border-t-primary shadow-md">
          <CardHeader className="bg-gradient-to-r from-primary/10 to-transparent">
            <CardTitle>Performance Assessment</CardTitle>
            <CardDescription>
              Here's your feedback for the conversation on "{session?.topic || 'your topic'}"
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Grammar section */}
              <div className="rounded-lg border p-4 bg-orange-50">
                <h3 className="text-lg font-semibold mb-2 flex items-center text-orange-700">
                  <PenTool className="h-5 w-5 mr-2" />
                  Grammar
                </h3>
                <div className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: typeof feedback.grammar === 'string' ? feedback.grammar.replace(/[{}"]/g, '') : JSON.stringify(feedback.grammar)}} />
              </div>
              
              {/* Fluency section */}
              <div className="rounded-lg border p-4 bg-blue-50">
                <h3 className="text-lg font-semibold mb-2 flex items-center text-blue-700">
                  <Mic className="h-5 w-5 mr-2" />
                  Fluency
                </h3>
                <div className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: typeof feedback.fluency === 'string' ? feedback.fluency.replace(/[{}"]/g, '') : JSON.stringify(feedback.fluency)}} />
              </div>
              
              {/* Vocabulary section */}
              <div className="rounded-lg border p-4 bg-green-50">
                <h3 className="text-lg font-semibold mb-2 flex items-center text-green-700">
                  <BookOpen className="h-5 w-5 mr-2" />
                  Vocabulary
                </h3>
                <div className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: typeof feedback.vocabulary === 'string' ? feedback.vocabulary.replace(/[{}"]/g, '') : JSON.stringify(feedback.vocabulary)}} />
              </div>
              
              {/* Structure section */}
              <div className="rounded-lg border p-4 bg-purple-50">
                <h3 className="text-lg font-semibold mb-2 flex items-center text-purple-700">
                  <LayoutGrid className="h-5 w-5 mr-2" />
                  Structure
                </h3>
                <div className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: typeof feedback.structure === 'string' ? feedback.structure.replace(/[{}"]/g, '') : JSON.stringify(feedback.structure)}} />
              </div>
              
              {/* Overall Assessment */}
              <div className="rounded-lg border p-4 bg-gray-50">
                <h3 className="text-lg font-semibold mb-2 flex items-center">
                  <CheckCircle className="h-5 w-5 mr-2" />
                  Overall Assessment
                </h3>
                <div className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: typeof feedback.overallAssessment === 'string' ? feedback.overallAssessment.replace(/[{}"]/g, '') : JSON.stringify(feedback.overallAssessment)}} />
              </div>
            </div>
          </CardContent>
        </Card>
        
        {feedback.modelAnswer && (
          <Card className="mb-6 border-t-4 border-t-indigo-400 shadow-md">
            <CardHeader className="bg-gradient-to-r from-indigo-100 to-transparent">
              <CardTitle className="flex items-center">
                <Star className="h-5 w-5 mr-2 text-indigo-500" />
                Model Answer
              </CardTitle>
              <CardDescription>
                Here's an example of how you might respond to the conversation topic
              </CardDescription>
              <div className="mt-2">
                <select 
                  className="w-full p-2 border rounded-md"
                  onChange={(e) => {
                    const selectedContent = document.getElementById('model-answer-content');
                    if (selectedContent) {
                      selectedContent.style.display = e.target.value === 'fill-blanks' ? 'none' : 'block';
                    }
                    
                    const blankContent = document.getElementById('model-answer-blanks');
                    if (blankContent) {
                      blankContent.style.display = e.target.value === 'fill-blanks' ? 'block' : 'none';
                    }
                  }}
                >
                  <option value="full">Complete Answer</option>
                  <option value="fill-blanks">Fill in the Blanks</option>
                </select>
              </div>
            </CardHeader>
            <CardContent>
              <div className="bg-muted p-4 rounded-md">
                <div id="model-answer-content" className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: typeof feedback.modelAnswer === 'string' ? feedback.modelAnswer.replace(/[{}"]/g, '') : JSON.stringify(feedback.modelAnswer)}} />
                <div id="model-answer-blanks" className="whitespace-pre-wrap prose max-w-none hidden">
                  {renderModelAnswerWithBlanks(typeof feedback.modelAnswer === 'string' ? feedback.modelAnswer : JSON.stringify(feedback.modelAnswer))}
                </div>
              </div>
            </CardContent>
          </Card>
        )}
        
        {feedback.practiceSuggestion && (
          <Card className="mb-6 border-t-4 border-t-amber-400 shadow-md">
            <CardHeader className="bg-gradient-to-r from-amber-100 to-transparent">
              <CardTitle className="flex items-center">
                <Lightbulb className="h-5 w-5 mr-2 text-amber-500" />
                Practice Suggestions
              </CardTitle>
              <CardDescription>
                Tips for improving your English speaking skills
              </CardDescription>
            </CardHeader>
            <CardContent>
              {typeof feedback.practiceSuggestion === 'string' ? (
                <div className="whitespace-pre-wrap prose max-w-none" dangerouslySetInnerHTML={{__html: feedback.practiceSuggestion?.replace(/[{}"]/g, '')}} />
              ) : (
                <div className="space-y-4">
                  {/* Handle case where practiceSuggestion is an object */}
                  {Object.entries(feedback.practiceSuggestion as Record<string, string>).map(([key, value]) => (
                    <div key={key} className="border rounded-md p-3 bg-amber-50">
                      <h4 className="font-medium capitalize flex items-center text-amber-700">
                        <ChevronRight className="h-4 w-4 mr-1" />
                        {key.replace(/([A-Z])/g, ' $1').trim()}
                      </h4>
                      <div className="whitespace-pre-wrap ml-5 mt-1 prose max-w-none" dangerouslySetInnerHTML={{__html: typeof value === 'string' ? value.replace(/[{}"]/g, '') : String(value)}} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
        
        {transcript && (
          <Card className="mb-6 border-t-4 border-t-slate-400 shadow-md">
            <CardHeader className="bg-gradient-to-r from-slate-100 to-transparent">
              <CardTitle className="flex items-center">
                <FileText className="h-5 w-5 mr-2 text-slate-500" />
                Your Transcript
              </CardTitle>
              <CardDescription>
                What you said during the conversation
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="bg-muted p-4 rounded-md max-h-60 overflow-y-auto">
                <p className="whitespace-pre-wrap">{transcript}</p>
              </div>
            </CardContent>
          </Card>
        )}
        
        <div className="flex justify-center gap-4">
          {shouldPromptRetry() && (
            <Button 
              onClick={handleRetry} 
              variant="secondary"
              className="px-8 flex items-center"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Try Again
            </Button>
          )}
          <Button onClick={startNewConversation} className="px-8">
            Start a New Conversation
          </Button>
        </div>
      </div>
    );
  }
  
  // If no session yet
  if (!session) {
    return (
      <div className="container py-8 max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">IB English B Speaking Practice</h1>
        
        <Card>
          <CardHeader>
            <CardTitle>Select a Topic from IB Categories</CardTitle>
            <CardDescription>
              Choose from the 5 IB categories and their subtopics for your practice session.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="mb-4">
              <div className="flex items-center space-x-2 mb-4">
                <button 
                  type="button"
                  onClick={() => setTopicMode('standard')}
                  className={`px-4 py-2 rounded-md ${topicMode === 'standard' ? 'bg-primary text-white' : 'bg-gray-100'}`}
                >
                  Standard IB Topics
                </button>
                <button 
                  type="button"
                  onClick={() => setTopicMode('browse')}
                  className={`px-4 py-2 rounded-md ${topicMode === 'browse' ? 'bg-primary text-white' : 'bg-gray-100'}`}
                >
                  Browse Custom Topics
                </button>
                <button 
                  type="button"
                  onClick={() => setTopicMode('create')}
                  className={`px-4 py-2 rounded-md ${topicMode === 'create' ? 'bg-primary text-white' : 'bg-gray-100'}`}
                >
                  Create Custom Topic
                </button>
              </div>
              
              {topicMode === 'standard' && (
                <div>
                  <label className="block text-sm font-medium mb-1">IB Topic Categories</label>
                  <select 
                    className="w-full p-2 border rounded-md"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  >
                    <optgroup label="Identities">
                      <option value="Identities: Lifestyles">Lifestyles</option>
                      <option value="Identities: Health">Health</option>
                      <option value="Identities: Values and Beliefs">Values and Beliefs</option>
                      <option value="Identities: Language and Identity">Language and Identity</option>
                    </optgroup>
                    
                    <optgroup label="Experiences">
                      <option value="Experiences: Leisure">Leisure</option>
                      <option value="Experiences: Holidays">Holidays</option>
                      <option value="Experiences: Life Stories">Life Stories</option>
                      <option value="Experiences: Rites of Passage">Rites of Passage</option>
                    </optgroup>
                    
                    <optgroup label="Human Ingenuity">
                      <option value="Human Ingenuity: Technology">Technology</option>
                      <option value="Human Ingenuity: Entertainment">Entertainment</option>
                      <option value="Human Ingenuity: Artistic Expression">Artistic Expression</option>
                      <option value="Human Ingenuity: Communication">Communication</option>
                    </optgroup>
                    
                    <optgroup label="Social Organization">
                      <option value="Social Organization: Education">Education</option>
                      <option value="Social Organization: Social Relationships">Social Relationships</option>
                      <option value="Social Organization: Law and Order">Law and Order</option>
                      <option value="Social Organization: The Workplace">The Workplace</option>
                    </optgroup>
                    
                    <optgroup label="Sharing the Planet">
                      <option value="Sharing the Planet: Environment">Environment</option>
                      <option value="Sharing the Planet: Human Rights">Human Rights</option>
                      <option value="Sharing the Planet: Equality">Equality</option>
                      <option value="Sharing the Planet: Peace and Conflict">Peace and Conflict</option>
                    </optgroup>
                  </select>
                </div>
              )}
              
              {topicMode === 'browse' && (
                <div className="space-y-4">
                  {savedCustomTopics.length === 0 ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-md p-4">
                      <h3 className="text-amber-800 font-medium flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5" />
                        No Custom Topics Found
                      </h3>
                      <p className="text-amber-700 mt-1">
                        You haven't created any custom topics yet. Click "Create Custom Topic" to make your first one.
                      </p>
                      <Button 
                        variant="outline" 
                        className="mt-3 text-amber-700 border-amber-300 hover:bg-amber-100"
                        onClick={() => setTopicMode('create')}
                      >
                        <PlusCircle className="h-4 w-4 mr-2" />
                        Create Your First Topic
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="font-medium">Select a Custom Topic</h3>
                        <Badge variant="outline" className="ml-2">
                          {savedCustomTopics.length} saved
                        </Badge>
                      </div>
                      <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                        {savedCustomTopics.map((savedTopic) => (
                          <div 
                            key={savedTopic.id}
                            className={`flex justify-between items-center border-2 rounded-md p-3 cursor-pointer transition-all duration-200 ${
                              selectedCustomTopicId === savedTopic.id 
                                ? 'border-blue-500 bg-blue-100 shadow-lg ring-2 ring-blue-300 transform scale-[1.02]' 
                                : 'border-gray-200 bg-card hover:border-blue-300 hover:bg-accent/10'
                            }`}
                            onClick={() => {
                              setSelectedCustomTopicId(savedTopic.id);
                              loadCustomTopic(savedTopic);
                              // When a topic is selected from browse mode, we stay in browse mode
                            }}
                          >
                            <div className="flex-1 min-w-0">
                              <p className={`font-semibold truncate ${
                                selectedCustomTopicId === savedTopic.id ? 'text-blue-900' : 'text-gray-900'
                              }`}>{savedTopic.name}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {savedTopic.instructions.substring(0, 50)}...
                              </p>
                              {savedTopic.questions && (
                                <p className="text-xs text-blue-500 mt-1">
                                  {savedTopic.questions.split('\n').filter(q => q.trim()).length} questions
                                </p>
                              )}
                            </div>
                            <div className="flex gap-1 ml-2 flex-shrink-0">
                              <Button 
                                variant="ghost" 
                                size="icon"
                                className="text-red-500 hover:text-red-700 hover:bg-red-100"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm('Are you sure you want to delete this topic?')) {
                                    deleteCustomTopic(savedTopic.id);
                                  }
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon"
                                className="text-blue-500 hover:text-blue-700 hover:bg-blue-100"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  editCustomTopic(savedTopic);
                                  setTopicMode('create'); // Switch to create mode for editing
                                }}
                              >
                                <PenTool className="h-4 w-4" />
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="icon"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadCustomTopic(savedTopic);
                                }}
                              >
                                <ArrowRight className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end mt-2">
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => setTopicMode('create')}
                          className="flex items-center gap-1"
                        >
                          <PlusCircle className="h-4 w-4" />
                          Create New Topic
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              
              {topicMode === 'create' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Custom Topic Name</label>
                    <input
                      type="text"
                      className="w-full p-2 border rounded-md"
                      placeholder="e.g., Career Interview Practice"
                      value={customTopicName}
                      onChange={(e) => setCustomTopicName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">AI Behavior Instructions</label>
                    <textarea
                      className="w-full p-2 border rounded-md min-h-[120px]"
                      placeholder="Describe how the AI should behave. For example: 'Act as a job interviewer for a marketing position. Ask challenging questions about the student's experience and skills. Evaluate their responses based on clarity, relevance, and persuasiveness.'"
                      value={customInstructions}
                      onChange={(e) => setCustomInstructions(e.target.value)}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Your instructions will guide how the AI interacts with the student during the conversation.
                      Be specific about the role, questions to ask, and criteria for evaluation.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Specific Questions (Optional)</label>
                    <textarea
                      className="w-full p-2 border rounded-md min-h-[100px]"
                      placeholder="Enter specific questions for the AI to ask, one per line. For example: 
1. Tell me about a challenge you faced in your previous role.
2. How do you approach collaborative projects?
3. What are your strengths and weaknesses?

The AI will focus on these questions during the conversation."
                      value={customQuestions}
                      onChange={(e) => setCustomQuestions(e.target.value)}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Enter each question on a new line. The AI will prioritize these questions during the conversation.
                    </p>
                  </div>
                  <div className="flex justify-between gap-2">
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => setTopicMode('browse')}
                      className="flex items-center gap-1"
                    >
                      <FolderOpen className="h-4 w-4" />
                      Browse Saved Topics
                    </Button>
                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={clearCustomTopicForm}
                        className="flex items-center gap-1 text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <RefreshCw className="h-4 w-4" />
                        Clear Form
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={saveCustomTopic}
                        className={`flex items-center gap-1 ${currentEditingTopicId ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' : ''}`}
                      >
                        <CheckCircle className="h-4 w-4" />
                        {currentEditingTopicId ? 'Update Topic' : 'Save Topic'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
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
            
            <div className="mt-4 space-y-4">
              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <Switch 
                    checked={isSpeechEnabled}
                    onCheckedChange={setIsSpeechEnabled}
                    id="speech-toggle"
                  />
                  <span className="font-medium">
                    {isSpeechEnabled ? (
                      <span className="flex items-center">
                        <Volume2 className="mr-2 h-4 w-4" /> AI Voice Enabled
                      </span>
                    ) : (
                      <span className="flex items-center">
                        <VolumeX className="mr-2 h-4 w-4" /> AI Voice Disabled
                      </span>
                    )}
                  </span>
                </label>
                <p className="text-sm text-muted-foreground mt-1 ml-12">
                  {isSpeechEnabled 
                    ? "The AI teacher will speak its responses aloud"
                    : "The AI teacher will only display text responses"}
                </p>
              </div>
              
              {isSpeechEnabled && (
                <div>
                  <div className="flex items-center justify-between">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowVoiceSelector(!showVoiceSelector)}
                      className="flex items-center"
                    >
                      <Volume2 className="mr-2 h-4 w-4" />
                      {showVoiceSelector ? 'Hide Voice Options' : 'Change AI Voice'}
                    </Button>
                    
                    {selectedVoiceId ? (
                      <span className="text-xs text-muted-foreground">
                        Using fixed voice
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Using random voices
                      </span>
                    )}
                  </div>
                  
                  {showVoiceSelector && availableVoices.length > 0 && (
                    <div className="p-3 bg-slate-50 rounded-md mt-2">
                      <h3 className="text-sm font-medium mb-2">Select AI Voice</h3>
                      <p className="text-xs text-slate-600 mb-3">
                        Choose different voices for varied accents and speaking styles
                      </p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[200px] overflow-y-auto p-1">
                        <button
                          onClick={() => {
                            setSelectedVoiceId('');
                            localStorage.removeItem('selected-voice-id');
                            setErrorMessage('Random voice selection enabled');
                            setTimeout(() => setErrorMessage(null), 2000);
                          }}
                          className={`text-left p-2 rounded border ${selectedVoiceId === '' ? 'bg-primary/10 border-primary' : 'hover:bg-slate-100'}`}
                        >
                          <div className="font-medium">Random Voice (Changes Every Time)</div>
                          <div className="text-xs text-slate-500">Mimics a classroom with different speakers</div>
                        </button>
                        
                        {/* Display voices grouped by accent categories */}
                        {Object.entries(groupVoicesByAccent(availableVoices)).map(([accent, voices]) => (
                          <Fragment key={accent}>
                            <div className="col-span-2 mb-1 mt-2">
                              <h4 className="text-sm font-semibold text-slate-600 border-b pb-1">{accent}</h4>
                            </div>
                            
                            {voices.map(voice => (
                              <button
                                key={voice.voiceURI}
                                onClick={() => {
                                  setSelectedVoiceId(voice.voiceURI);
                                  localStorage.setItem('selected-voice-id', voice.voiceURI);
                                  setErrorMessage(`Voice set to ${voice.name}`);
                                  setTimeout(() => setErrorMessage(null), 2000);
                                  
                                  // Speak a sample
                                  const utterance = new SpeechSynthesisUtterance('This is a sample of my voice for your IB English practice.');
                                  utterance.voice = voice;
                                  utterance.rate = 0.9;
                                  window.speechSynthesis.speak(utterance);
                                }}
                                className={`text-left p-2 rounded border ${selectedVoiceId === voice.voiceURI ? 'bg-primary/10 border-primary' : 'hover:bg-slate-100'}`}
                              >
                                <div className="font-medium truncate">{voice.name}</div>
                                <div className="text-xs text-slate-500 truncate">{voice.lang} {voice.localService ? '(Local)' : '(Network)'}</div>
                              </button>
                            ))}
                          </Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter>
            <Button 
              onClick={startSession} 
              className="px-8 flex items-center"
            >
              <Mic className="mr-2 h-4 w-4" />
              Start Conversation
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  
  // Feedback Mode Dialog Component
  const FeedbackModeDialog = () => {
    if (!showFeedbackModeDialog) return null;
    
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-6 max-w-md w-full">
          <h2 className="text-xl font-bold mb-4">Select Feedback Mode</h2>
          
          <div className="space-y-4 mb-6">
            <div 
              className={`border rounded-lg p-4 cursor-pointer ${selectedFeedbackMode === 'full' ? 'border-primary bg-primary/10' : 'border-gray-200'}`}
              onClick={() => setSelectedFeedbackMode('full')}
            >
              <div className="flex items-center">
                <div className={`w-4 h-4 rounded-full mr-2 ${selectedFeedbackMode === 'full' ? 'bg-primary' : 'bg-gray-200'}`}></div>
                <h3 className="font-medium">Full Feedback Mode</h3>
              </div>
              <p className="text-sm text-gray-600 mt-1 ml-6">
                Provides comprehensive feedback with detailed explanations and examples
              </p>
            </div>
            
            <div 
              className={`border rounded-lg p-4 cursor-pointer ${selectedFeedbackMode === 'speed' ? 'border-primary bg-primary/10' : 'border-gray-200'}`}
              onClick={() => setSelectedFeedbackMode('speed')}
            >
              <div className="flex items-center">
                <div className={`w-4 h-4 rounded-full mr-2 ${selectedFeedbackMode === 'speed' ? 'bg-primary' : 'bg-gray-200'}`}></div>
                <h3 className="font-medium">Speed Feedback Mode</h3>
              </div>
              <p className="text-sm text-gray-600 mt-1 ml-6">
                Provides concise feedback focused on key points for quick review
              </p>
            </div>
          </div>
          
          <div className="flex justify-end space-x-3">
            <Button 
              variant="outline" 
              onClick={() => setShowFeedbackModeDialog(false)}
            >
              Cancel
            </Button>
            <Button 
              onClick={confirmEndConversation}
              disabled={isEnding}
            >
              {isEnding ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                'End Conversation'
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="container py-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">IB English B Speaking Practice</h1>
      
      {/* Feedback Mode Selection Dialog */}
      <FeedbackModeDialog />
      
      <div className="w-full space-y-4">
        {/* Timer and controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="text-2xl font-bold">
              {timerDisplay}
            </div>
            <div className="flex items-center space-x-2">
              <button 
                type="button"
                onClick={toggleSpeech}
                className={`inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring h-9 px-3
                  ${isSpeechEnabled 
                    ? 'bg-primary text-primary-foreground hover:bg-primary/90' 
                    : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'}`}
                disabled={isSpeaking}
                aria-pressed={isSpeechEnabled}
              >
                {isSpeechEnabled ? (
                  <>
                    <Volume2 className="mr-2 h-4 w-4" />
                    <span>AI Voice On</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="mr-2 h-4 w-4" />
                    <span>AI Voice Off</span>
                  </>
                )}
              </button>
            </div>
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