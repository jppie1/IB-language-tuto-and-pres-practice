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
            {/* Text area is hidden but needed for internal functionality */}
            <div className="hidden">
              <textarea id="textInputFallback"></textarea>
            </div>
            
            {/* Speech Status Indicator - Made more prominent */}
            <div className="mb-6 p-5 bg-primary-50 border-2 border-primary-300 rounded-lg shadow-md">
              <div className="flex flex-col sm:flex-row items-center">
                {/* Recording Status Indicator */}
                <div className="flex-shrink-0 mb-4 sm:mb-0 sm:mr-6">
                  {isRecording ? (
                    <div className="relative flex items-center justify-center">
                      <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-red-500 animate-pulse"></div>
                      </div>
                      <div className="absolute inset-0 rounded-full border-4 border-red-300"></div>
                      {/* Animated recording rings */}
                      <div className="absolute -inset-1 rounded-full border-2 border-red-200 animate-ping opacity-75"></div>
                      <div className="absolute -inset-3 rounded-full border border-red-100 animate-ping opacity-50"></div>
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-primary-100 border-2 border-primary-300 flex items-center justify-center">
                      <Mic className="w-8 h-8 text-primary-500" />
                    </div>
                  )}
                </div>
                
                {/* Status Text */}
                <div className="text-center sm:text-left">
                  <h3 className="font-bold text-xl text-secondary-900 mb-1">
                    {isRecording ? "🎙️ Recording Your Voice..." : "Voice Recognition Ready"}
                  </h3>
                  <p className="text-secondary-700 text-base max-w-lg">
                    {isRecording 
                      ? "Speak clearly at a normal pace into your microphone. Your voice is being transcribed in real-time. Click 'PROCESS MY SPEECH' when you want the AI to respond." 
                      : "Click the 'START CONVERSATION' button below to begin a continuous voice conversation with your AI teacher. The system will transcribe your speech in real-time."}
                  </p>
                </div>
              </div>
            </div>
            
            {/* Microphone permissions notice - changed depending on current state */}
            <div className="mb-4 p-3 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-800">
              <div className="flex flex-col md:flex-row justify-between items-start gap-4">
                <div>
                  <p className="font-semibold mb-1">📢 Voice Recognition Information</p>
                  <p>For best voice recognition results:</p>
                  <ol className="list-decimal pl-5 my-2 space-y-1">
                    <li>Use Chrome on desktop for optimal performance</li>
                    <li>Speak clearly at a normal pace</li>
                    <li>Make sure you're in a quiet environment</li>
                  </ol>
                  <p className="font-medium">Please grant microphone permissions when prompted!</p>
                </div>
                <div className="flex flex-col gap-2 w-full md:w-auto">
                  <Button 
                    onClick={onAllowMicrophone}
                    className="bg-green-600 hover:bg-green-700 text-white w-full md:w-auto"
                  >
                    <Mic className="h-4 w-4 mr-1" />
                    Allow Microphone Access
                  </Button>
                  
                  <div className="text-xs w-full bg-white p-2 rounded border border-amber-200">
                    <div className="mb-1">Microphone Status:</div>
                    <div className="flex flex-col gap-1">
                      <div>Access Permission: 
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
                      <div>Browser Compatibility: 
                        {browserSupport ? 
                          <span className="text-green-600 font-medium ml-1">Supported ✓</span> :
                          <span className="text-red-600 font-medium ml-1">Unsupported ✗</span>
                        }
                      </div>
                      {!browserSupport && (
                        <div className="text-red-600 mt-1">
                          Your browser doesn't support speech recognition. Please try Chrome on desktop.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Main Control Buttons - Made much larger and more visible */}
            <div className="bg-white p-4 rounded-lg border-2 border-primary-200 shadow-md mb-6">
              <div className="text-center mb-4">
                <h3 className="text-lg font-semibold text-primary-700">Conversation Controls</h3>
              </div>
              
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                {/* Primary Action Button (Start/Stop Speaking) */}
                <div className="w-full sm:w-auto">
                  {!isRecording ? (
                    <Button
                      id="startSpeakingBtn"
                      onClick={() => {
                        // Add a reliable timer element to the DOM
                        const timerEl = document.getElementById('conversationTimer');
                        if (timerEl) {
                          // Add special attribute to track timer status
                          timerEl.setAttribute('data-timer-active', 'true');
                          // Also add a CSS class to make it more visible
                          timerEl.classList.add('text-primary-600', 'font-bold');
                        }
                        
                        // Call the original handler
                        onStartSpeaking();
                      }}
                      className="w-full py-6 px-8 text-xl font-bold rounded-lg shadow-lg bg-green-600 hover:bg-green-700 text-white border-2 border-green-400 focus:outline-none focus:ring-4 focus:ring-green-300 transition-all duration-200 transform hover:scale-105"
                      disabled={isProcessing}
                    >
                      <div className="flex items-center justify-center">
                        <Mic className="h-6 w-6 mr-3 text-white" />
                        <span className="text-white">START CONVERSATION</span>
                      </div>
                    </Button>
                  ) : (
                    <Button
                      id="stopSpeakingBtn"
                      onClick={onStopSpeaking}
                      variant="destructive"
                      className="w-full py-6 px-8 text-xl font-bold rounded-lg shadow-lg bg-red-600 hover:bg-red-700 text-white border-2 border-red-400 transition-all duration-200 transform hover:scale-105"
                    >
                      <div className="flex items-center justify-center">
                        <Square className="h-6 w-6 mr-3 text-white" />
                        <span className="text-white">PROCESS MY SPEECH</span>
                      </div>
                    </Button>
                  )}
                  
                  {/* Text area is hidden but kept for internal functionality */}
                  <div className="hidden">
                    <textarea id="textInputFallback"></textarea>
                  </div>
                </div>
                
                {/* Secondary Action Buttons */}
                <div className="flex flex-wrap justify-center gap-3">
                  <Button
                    id="pauseConversationBtn"
                    onClick={onPauseConversation}
                    variant={session?.paused ? "secondary" : "outline"}
                    className={`flex items-center px-4 py-3 border border-secondary-300 text-sm font-medium rounded-md ${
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
                    className="flex items-center px-4 py-3 border border-secondary-300 text-sm font-medium rounded-md text-secondary-700 bg-white hover:bg-secondary-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
                  >
                    <Check className="h-5 w-5 mr-1" />
                    End Session
                  </Button>
                </div>
              </div>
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
            
            {/* Fallback Text Input for when speech recognition is unstable */}
            <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-md">
              <h4 className="text-amber-800 font-medium mb-2 flex items-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                Speech recognition not working?
              </h4>
              <p className="text-sm text-amber-700 mb-3">
                If you're having trouble with the voice recognition, you can type your message directly here:
              </p>
              <div className="flex space-x-2">
                <input 
                  type="text" 
                  id="fallbackTextInput"
                  className="flex-1 p-2 border border-amber-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  placeholder="Type your message here instead..."
                  disabled={isProcessing}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isProcessing) {
                      const input = e.currentTarget as HTMLInputElement;
                      if (input.value.trim()) {
                        // Store the value in the hidden textarea
                        const hiddenTextarea = document.getElementById('textInputFallback') as HTMLTextAreaElement;
                        if (hiddenTextarea) {
                          hiddenTextarea.value = input.value.trim();
                          // Trigger the stop speaking function which will process the text
                          onStopSpeaking();
                          // Clear the input
                          input.value = '';
                        }
                      }
                    }
                  }}
                />
                <Button
                  disabled={isProcessing}
                  onClick={() => {
                    const input = document.getElementById('fallbackTextInput') as HTMLInputElement;
                    if (input && input.value.trim()) {
                      // Store the value in the hidden textarea
                      const hiddenTextarea = document.getElementById('textInputFallback') as HTMLTextAreaElement;
                      if (hiddenTextarea) {
                        hiddenTextarea.value = input.value.trim();
                        // Trigger the stop speaking function which will process the text
                        onStopSpeaking();
                        // Clear the input
                        input.value = '';
                      }
                    }
                  }}
                  className="bg-primary-600 hover:bg-primary-700 text-white"
                >
                  Send
                </Button>
              </div>
              <p className="text-xs text-amber-600 mt-2">
                Tip: Press Enter to send your message quickly.
              </p>
            </div>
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
