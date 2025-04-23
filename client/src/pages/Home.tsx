import { useState, useEffect } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SetupSection from "@/components/SetupSection";
import ConversationSection from "@/components/ConversationSection";
import FeedbackSection from "@/components/FeedbackSection";
import SettingsModal from "@/components/SettingsModal";
import { useConversation } from "@/hooks/useConversation";
import { Feedback } from "@shared/schema";

type AppSection = "setup" | "conversation" | "feedback";

export default function Home() {
  const [currentSection, setCurrentSection] = useState<AppSection>("setup");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRetry, setIsRetry] = useState(false);
  const [previousFeedback, setPreviousFeedback] = useState<any>(null);
  const conversation = useConversation();
  
  // Add an effect to automatically clear the processing state if it gets stuck
  useEffect(() => {
    let processingTimeout: NodeJS.Timeout | null = null;
    
    if (conversation.isProcessing) {
      console.log("Processing state detected, setting safety timeout...");
      // Set a timeout to automatically clear the processing state after 8 seconds
      processingTimeout = setTimeout(() => {
        console.log("Processing timeout triggered - clearing stuck processing state");
        // Access the internal state setter to reset processing
        if (conversation.isProcessing) {
          // Get element and check if it still exists
          const processingIndicator = document.getElementById('processingIndicator');
          if (processingIndicator) {
            console.log("Found stuck processing indicator, removing it");
            // This is a way to ensure the UI shows the button again without directly calling
            // the conversation hook's internal methods
            processingIndicator.style.display = 'none';
            
            // Enable start speaking button again
            const startBtn = document.getElementById('startSpeakingBtn');
            if (startBtn) {
              startBtn.removeAttribute('disabled');
            }
          }
        }
      }, 8000); // 8 seconds is plenty for processing to complete
    }
    
    // Clean up the timeout on component unmount or when processing state changes
    return () => {
      if (processingTimeout) {
        clearTimeout(processingTimeout);
      }
    };
  }, [conversation.isProcessing]);
  
  const handleStartSession = async (
    topic: string | { id: number; name: string; description: string | null; questions: string[] | null }, 
    apiKey: string, 
    spokenFeedback: boolean, 
    writtenFeedback: boolean,
    difficultyLevel: string
  ) => {
    await conversation.startNewSession(topic, apiKey, spokenFeedback, writtenFeedback, difficultyLevel);
    setCurrentSection("conversation");
  };
  
  const handleEndSession = async () => {
    await conversation.endSession();
    setCurrentSection("feedback");
  };
  
  const handleStartNewSession = () => {
    conversation.reset();
    setIsRetry(false);
    setPreviousFeedback(null);
    setCurrentSection("setup");
  };
  
  // Function to handle "Try Again" with same topic
  const handleTryAgain = () => {
    if (conversation.feedback) {
      // Store the current feedback for comparison
      setPreviousFeedback(conversation.feedback);
      
      // Keep topic and API key, but reset conversation state
      const currentTopic = conversation.topic;
      const currentTopicObj = conversation.currentTopicObj;
      const apiKey = conversation.settings.apiKey;
      const difficultyLevel = conversation.currentDifficultyLevel || "intermediate";
      
      // Reset conversation but keep some settings
      conversation.reset(false); // partial reset to keep settings
      
      // Set retry flag to true for comparative feedback
      setIsRetry(true);
      
      // Start a new session with the same topic
      if (currentTopicObj && typeof currentTopicObj === 'object') {
        // For custom topics
        conversation.startNewSession(
          currentTopicObj, 
          apiKey, 
          false, // spoken feedback
          true,  // written feedback
          difficultyLevel
        );
      } else {
        // For standard topics
        conversation.startNewSession(
          currentTopic, 
          apiKey, 
          false, // spoken feedback
          true,  // written feedback  
          difficultyLevel
        );
      }
      
      // Go back to conversation section
      setCurrentSection("conversation");
    }
  };
  
  return (
    <div className="min-h-screen flex flex-col bg-secondary-100 font-sans text-secondary-900 antialiased">
      <Header 
        timer={conversation.timer}
        onSettingsClick={() => setIsSettingsOpen(true)}
      />
      
      <main className="flex-grow py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {currentSection === "setup" && (
            <SetupSection 
              onStartSession={handleStartSession}
              isApiKeyValidating={conversation.isValidatingApiKey}
              apiKeyValidationResult={conversation.apiKeyValidationResult}
              onValidateApiKey={conversation.validateApiKey}
            />
          )}
          
          {currentSection === "conversation" && (
            <ConversationSection 
              session={conversation.session}
              messages={conversation.messages}
              sessionTopic={conversation.topic}
              isRecording={conversation.isRecording}
              isProcessing={conversation.isProcessing}
              timer={conversation.timer}
              transcript={conversation.transcript}
              transcriptFeedback={conversation.transcriptFeedback}
              showingTranscript={conversation.showingTranscript}
              micPermissionState={conversation.microphoneAccessGranted}
              browserSupport={conversation.browserSupportsSpeechRecognition}
              onStartSpeaking={conversation.startRecording}
              onStopSpeaking={conversation.stopRecording}
              onPauseConversation={conversation.pauseSession}
              onEndConversation={handleEndSession}
              onShowTranscript={conversation.showTranscript}
              onShowFeedback={conversation.showTranscriptFeedback}
              onAllowMicrophone={() => conversation.requestMicrophoneAccess()}
            />
          )}
          
          {currentSection === "feedback" && (
            <FeedbackSection 
              feedback={conversation.feedback}
              sessionDuration={conversation.sessionDuration}
              transcript={conversation.transcript}
              onStartNewSession={handleStartNewSession}
              onTryAgain={handleTryAgain}
              isRetry={isRetry}
              previousFeedback={previousFeedback}
            />
          )}
        </div>
      </main>
      
      <Footer />
      
      <SettingsModal 
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={conversation.settings}
        onSaveSettings={conversation.updateSettings}
      />
    </div>
  );
}
