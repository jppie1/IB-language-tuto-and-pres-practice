import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Mic, Square, Pause, Play, Check } from "lucide-react";

interface Message {
  id: number;
  content: string;
  isAI: boolean;
  timestamp: Date;
}

interface Session {
  id: number;
  topic: string;
  paused?: boolean;
}

interface ConversationSectionProps {
  session: Session | null;
  messages: Message[];
  sessionTopic: string;
  isRecording: boolean;
  isProcessing: boolean;
  timer: string;
  transcript: string;
  transcriptFeedback: string;
  showingTranscript: boolean;
  micPermissionState: boolean | null;
  browserSupport: boolean;
  onStartSpeaking: () => void;
  onStopSpeaking: () => void;
  onPauseConversation: () => void;
  onEndConversation: () => void;
  onShowTranscript: () => void;
  onShowFeedback: () => void;
  onAllowMicrophone: () => void;
}

export default function ConversationSection({
  session,
  messages,
  sessionTopic,
  isRecording,
  isProcessing,
  timer,
  transcript,
  transcriptFeedback,
  showingTranscript,
  micPermissionState,
  browserSupport,
  onStartSpeaking,
  onStopSpeaking,
  onPauseConversation,
  onEndConversation,
  onShowTranscript,
  onShowFeedback,
  onAllowMicrophone
}: ConversationSectionProps) {
  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* Conversation Area */}
      <div className="flex-grow lg:w-2/3">
        <div className="bg-white rounded-lg shadow-md h-full flex flex-col">
          {/* Conversation Header */}
          <div className="p-4 border-b border-secondary-200 flex justify-between items-center">
            <div>
              <h2 className="text-lg font-medium text-secondary-900">Conversation</h2>
              <p id="conversationTopic" className="text-sm text-secondary-600">Topic: {sessionTopic}</p>
            </div>
            <div className="flex items-center">
              <span id="conversationTimer" className="text-secondary-600 font-medium mr-3">{timer}</span>
              {isRecording && (
                <span id="recordingIndicator" className="flex items-center">
                  <span className="h-3 w-3 bg-danger-500 rounded-full animate-pulse mr-1"></span>
                  <span className="text-sm text-danger-500">Recording</span>
                </span>
              )}
              {isProcessing && (
                <span id="processingIndicator" className="flex items-center ml-2">
                  <span className="h-3 w-3 bg-blue-500 rounded-full animate-spin mr-1"></span>
                  <span className="text-sm text-blue-500">Processing</span>
                </span>
              )}
            </div>
          </div>
          
          {/* Conversation Content */}
          <div id="conversationContent" className="flex-grow p-4 overflow-y-auto custom-scrollbar space-y-4">
            {messages.map((message) => (
              message.isAI ? (
                <div key={message.id} className="flex items-start">
                  <div className="flex-shrink-0 mr-3">
                    <div className="h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                    </div>
                  </div>
                  <div className="bg-primary-50 ai-bubble p-3 max-w-[80%]">
                    <p className="text-sm text-secondary-800">{message.content}</p>
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start justify-end">
                  <div className="bg-secondary-100 student-bubble p-3 max-w-[80%]">
                    <p className="text-sm text-secondary-800">{message.content}</p>
                  </div>
                  <div className="flex-shrink-0 ml-3">
                    <div className="h-10 w-10 rounded-full bg-secondary-200 flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-secondary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </div>
                  </div>
                </div>
              )
            ))}
          </div>
          
          {/* Conversation Controls */}
          <div className="p-4 border-t border-secondary-200">
            {/* Text Input Fallback (always shown, but emphasized when recording) */}
            <div className="mb-4">
              <div className="relative">
                <textarea
                  id="textInputFallback"
                  className={`w-full p-3 border rounded-md focus:ring-primary-500 focus:border-primary-500 ${
                    isRecording 
                      ? "border-primary-400 bg-primary-50" 
                      : "border-secondary-300 bg-white"
                  }`}
                  placeholder={isRecording ? "Speak or type your response here..." : "You'll be able to type here when recording starts..."}
                  rows={3}
                  disabled={!isRecording}
                ></textarea>
                <div className="absolute bottom-2 right-2">
                  <div className={`text-xs ${isRecording ? "text-primary-600 font-medium" : "text-secondary-500"}`}>
                    {isRecording ? "✏️ Type here if voice isn't working" : "Start recording to respond"}
                  </div>
                </div>
              </div>
            </div>
            
            {/* Microphone permissions notice - changed depending on current state */}
            <div className="mb-4 p-3 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-800">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-semibold mb-1">📢 Microphone Access Required</p>
                  <p>For voice recognition to work, please ensure you:</p>
                  <ol className="list-decimal pl-5 my-2 space-y-1">
                    <li>Allow microphone access when prompted</li>
                    <li>Use Chrome for best compatibility</li>
                    <li>If you don't see a microphone prompt, check the icon in your browser's address bar</li>
                  </ol>
                  <p>If your voice isn't being captured, you can type your responses in the text area above.</p>
                </div>
                <Button 
                  onClick={onAllowMicrophone}
                  className="bg-green-600 hover:bg-green-700 text-white"
                >
                  <Mic className="h-4 w-4 mr-1" />
                  Allow Microphone
                </Button>
              </div>
              <div className="mt-3 flex items-center">
                <div className="flex-1">
                  <div className="text-xs">Microphone Access: 
                    {micPermissionState === true && 
                      <span className="text-green-600 font-medium ml-1">Granted ✓</span>
                    }
                    {micPermissionState === false && 
                      <span className="text-red-600 font-medium ml-1">Denied ✗</span>
                    }
                    {micPermissionState === null && 
                      <span className="text-amber-600 font-medium ml-1">Not Requested</span>
                    }
                  </div>
                </div>
                <div className="text-xs">Browser Support: 
                  {browserSupport ? 
                    <span className="text-green-600 font-medium ml-1">Available ✓</span> :
                    <span className="text-red-600 font-medium ml-1">Unsupported ✗</span>
                  }
                </div>
              </div>
            </div>
            
            <div id="conversationControls" className="flex flex-wrap items-center justify-center gap-4">
              {!isRecording ? (
                <Button
                  id="startSpeakingBtn"
                  onClick={onStartSpeaking}
                  className="inline-flex items-center px-6 py-3 text-base font-medium rounded-full shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  disabled={isProcessing}
                >
                  <Mic className="h-5 w-5 mr-2" />
                  Start Speaking
                </Button>
              ) : (
                <Button
                  id="stopSpeakingBtn"
                  onClick={onStopSpeaking}
                  variant="destructive"
                  className="inline-flex items-center px-6 py-3 text-base font-medium rounded-full shadow-sm"
                >
                  <Square className="h-5 w-5 mr-2" />
                  Submit Response
                </Button>
              )}
              <Button
                id="pauseConversationBtn"
                onClick={onPauseConversation}
                variant={session?.paused ? "secondary" : "outline"}
                className={`inline-flex items-center px-4 py-2 border border-secondary-300 text-sm font-medium rounded-md ${
                  session?.paused 
                  ? "text-white bg-secondary-600 hover:bg-secondary-700" 
                  : "text-secondary-700 bg-white hover:bg-secondary-50"
                } focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500`}
              >
                {session?.paused ? (
                  <Play className="h-5 w-5 mr-1" />
                ) : (
                  <Pause className="h-5 w-5 mr-1" />
                )}
                {session?.paused ? "Resume" : "Pause"}
              </Button>
              <Button
                id="endConversationBtn"
                onClick={onEndConversation}
                variant="outline"
                className="inline-flex items-center px-4 py-2 border border-secondary-300 text-sm font-medium rounded-md text-secondary-700 bg-white hover:bg-secondary-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                <Check className="h-5 w-5 mr-1" />
                End Session
              </Button>
            </div>
            
            {isProcessing && (
              <div id="processingIndicator" className="text-center py-2">
                <div className="inline-flex items-center">
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-primary-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span className="text-sm text-secondary-600">Processing your response...</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* Transcript & Feedback Panel */}
      <div className="lg:w-1/3">
        <div className="bg-white rounded-lg shadow-md h-full">
          <div className="p-4 border-b border-secondary-200">
            <h2 className="text-lg font-medium text-secondary-900">Transcript & Feedback</h2>
          </div>
          <div className="p-4">
            <div className="space-y-4">
              <div id="transcriptTab" className={`min-h-[400px] max-h-[70vh] overflow-y-auto custom-scrollbar ${!showingTranscript && 'hidden'}`}>
                <div id="transcriptContent" className="space-y-3">
                  {transcript ? (
                    <div dangerouslySetInnerHTML={{ __html: transcript }} />
                  ) : (
                    <p className="text-sm text-secondary-600">This is where the full transcript will appear as the conversation progresses...</p>
                  )}
                </div>
              </div>
              
              <div id="feedbackTab" className={`min-h-[400px] max-h-[70vh] overflow-y-auto custom-scrollbar ${showingTranscript && 'hidden'}`}>
                <div id="feedbackContent" className="space-y-6">
                  {transcriptFeedback ? (
                    <div dangerouslySetInnerHTML={{ __html: transcriptFeedback }} />
                  ) : (
                    <p className="text-sm text-secondary-600">Feedback will appear here after the conversation...</p>
                  )}
                </div>
              </div>
              
              {/* Transcript/Feedback Toggle */}
              <div className="flex border-b border-secondary-200">
                <button 
                  id="showTranscriptBtn" 
                  className={`flex-1 py-2 font-medium text-sm ${showingTranscript ? 'text-primary-600 border-b-2 border-primary-500' : 'text-secondary-500 hover:text-secondary-700'} focus:outline-none`}
                  onClick={onShowTranscript}
                >
                  Transcript
                </button>
                <button 
                  id="showFeedbackBtn" 
                  className={`flex-1 py-2 font-medium text-sm ${!showingTranscript ? 'text-primary-600 border-b-2 border-primary-500' : 'text-secondary-500 hover:text-secondary-700'} focus:outline-none`}
                  onClick={onShowFeedback}
                >
                  Feedback
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
