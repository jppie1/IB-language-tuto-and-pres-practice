import { useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SetupSection from "@/components/SetupSection";
import ConversationSection from "@/components/ConversationSection";
import FeedbackSection from "@/components/FeedbackSection";
import SettingsModal from "@/components/SettingsModal";
import { useConversation } from "@/hooks/useConversation";

type AppSection = "setup" | "conversation" | "feedback";

export default function Home() {
  const [currentSection, setCurrentSection] = useState<AppSection>("setup");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const conversation = useConversation();
  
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
    setCurrentSection("setup");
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
