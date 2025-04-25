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
  onRecoverFromStuck?: () => void; // Optional recovery function for "stuck at processing" state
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
  onAllowMicrophone,
  onRecoverFromStuck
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
                  {onRecoverFromStuck && (
                    <button 
                      onClick={onRecoverFromStuck}
                      className="ml-2 px-2 py-0.5 text-xs bg-amber-100 hover:bg-amber-200 text-amber-800 rounded border border-amber-300"
                      title="Click if speech processing is stuck"
                    >
                      Recover
                    </button>
                  )}
                </span>
              )}
            </div>
          </div>
          
          {/* Conversation Content */}
          <div 
            id="conversationContent" 
            className="flex-grow p-4 overflow-y-auto custom-scrollbar space-y-4">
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
                  <div className={`
                    ai-bubble p-3 max-w-[80%] relative
                    ${message.id === messages[messages.length - 1]?.id && message.isAI ? 
                      'bg-primary-100 border-2 border-primary-300 shadow-md' : 
                      'bg-primary-50'
                    }
                  `}>
                    {/* "Your Turn" indicator for the most recent AI message */}
                    {message.id === messages[messages.length - 1]?.id && message.isAI && (
                      <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-green-100 px-3 py-1 rounded-full border border-green-300 text-green-800 text-xs font-bold whitespace-nowrap">
                        <span className="animate-pulse">❓ Your turn to respond</span>
                      </div>
                    )}
                    <p className="text-sm text-secondary-800">{message.content}</p>
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start justify-end">
                  <div className={`
                    student-bubble p-3 max-w-[80%] relative
                    ${message.id === messages[messages.length - 1]?.id && !message.isAI ? 
                      'bg-secondary-200 border-2 border-secondary-300 shadow-md' : 
                      'bg-secondary-100'
                    }
                  `}>
                    {/* "Speaking" indicator for the most recent student message */}
                    {message.id === messages[messages.length - 1]?.id && !message.isAI && (
                      <div className="absolute -top-8 right-1/2 transform translate-x-1/2 bg-blue-100 px-3 py-1 rounded-full border border-blue-300 text-blue-800 text-xs font-bold whitespace-nowrap">
                        <span>💬 Your response</span>
                      </div>
                    )}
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
            
            {/* Auto-scrolling handled by browser */}
          </div>
          
          {/* Conversation Controls */}
          <div className="p-4 border-t border-secondary-200">
            {/* Hidden functionality removed */}
            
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
                      ? "Speak clearly at a normal pace into your microphone. Your voice is being transcribed in real-time. Click 'STOP RECORDING' when you've finished your response." 
                      : "Click the 'START SPEAKING' button below when you're ready to respond to the AI teacher. When you've finished your answer, click 'STOP RECORDING'."}
                  </p>
                </div>
              </div>
            </div>
            
            {/* Microphone permissions notice - changed depending on current state */}
            <div className="mb-4 p-3 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-800">
              <div className="flex flex-col md:flex-row justify-between items-start gap-4">
                <div>
                  <p className="font-semibold mb-1">📢 Enhanced Voice Recognition with OpenAI Whisper</p>
                  <p>This application uses OpenAI's Whisper API for highly accurate speech recognition:</p>
                  <ol className="list-decimal pl-5 my-2 space-y-1">
                    <li>Your speech is processed in chunks for better accuracy</li>
                    <li>Speak clearly at a normal pace for best results</li>
                    <li>Use the Start/Stop buttons for complete control over your response timing</li>
                    <li>Works across all modern browsers and devices</li>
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
              
              <div className="flex flex-col items-center justify-center gap-6">
                {/* Updated Push-to-Talk Interface */}
                <div className="w-full max-w-md">
                  {/* Enhanced State-based instruction message */}
                  <div className="bg-gray-50 p-3 mb-4 rounded-lg border border-gray-200 text-center">
                    {isProcessing ? (
                      <p className="font-medium text-blue-700">
                        Processing your response... please wait for the AI teacher to reply
                      </p>
                    ) : isRecording ? (
                      <p className="font-medium text-red-600">
                        <span className="block text-lg mb-1">🎙️ Recording Your Answer</span>
                        <span className="block mb-1">Speak clearly at a normal pace</span>
                        Click STOP RECORDING when you've finished
                      </p>
                    ) : messages.length > 0 && messages[messages.length - 1].isAI ? (
                      <p className="font-medium text-green-700">
                        <span className="block text-lg mb-1">❓ Teacher has asked a question</span>
                        Click START RECORDING to respond to the teacher's question
                      </p>
                    ) : (
                      <p className="font-medium text-gray-700">
                        <span className="block text-lg mb-1">⏳ Waiting for teacher response</span>
                        The AI teacher will ask you a question soon
                      </p>
                    )}
                  </div>
                  
                  {/* Enhanced Push-to-Talk Control Button - Only available when ready to respond */}
                  <div className="flex justify-center mb-2">
                    {isProcessing ? (
                      // Processing state - show disabled button with spinner
                      <button
                        disabled
                        className="w-full py-8 px-6 rounded-full font-bold text-2xl
                          bg-gray-300 text-gray-600 cursor-not-allowed
                          flex flex-col items-center justify-center shadow-lg"
                      >
                        <div className="h-10 w-10 mb-2 flex items-center justify-center">
                          <div className="animate-spin h-8 w-8 border-4 border-blue-500 rounded-full border-t-transparent"></div>
                        </div>
                        <span>PROCESSING...</span>
                      </button>
                    ) : isRecording ? (
                      // Recording state - show stop button
                      <button
                        id="stopRecordingBtn" 
                        onClick={onStopSpeaking}
                        className="
                          w-full py-8 px-6 rounded-full font-bold text-2xl
                          bg-gradient-to-r from-red-500 to-red-600 text-white
                          border-4 border-red-300 hover:from-red-600 hover:to-red-700
                          flex flex-col items-center justify-center shadow-lg
                          transition-all duration-300 transform hover:scale-105
                          focus:outline-none focus:ring-4 focus:ring-red-300
                        "
                      >
                        <Square className="h-10 w-10 mb-2" />
                        <span>STOP RECORDING</span>
                        <span className="text-sm mt-1 bg-red-200 text-red-800 px-2 py-1 rounded-full animate-pulse">Recording in progress...</span>
                      </button>
                    ) : messages.length > 0 && messages[messages.length - 1].isAI ? (
                      // AI has asked a question - show start recording button
                      <button
                        id="startRecordingBtn"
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
                        className="
                          w-full py-8 px-6 rounded-full font-bold text-2xl
                          bg-gradient-to-r from-green-500 to-green-600 text-white
                          border-4 border-green-300 hover:from-green-600 hover:to-green-700
                          flex flex-col items-center justify-center shadow-lg
                          transition-all duration-300 transform hover:scale-105
                          focus:outline-none focus:ring-4 focus:ring-green-300
                        "
                      >
                        <Mic className="h-10 w-10 mb-2" />
                        <span>START RECORDING</span>
                        <span className="text-sm mt-1 bg-green-200 text-green-800 px-2 py-1 rounded-full animate-pulse">Ready to respond</span>
                      </button>
                    ) : (
                      // Waiting for AI response - show disabled button
                      <button
                        disabled
                        className="w-full py-8 px-6 rounded-full font-bold text-2xl
                          bg-gray-200 text-gray-500 cursor-not-allowed
                          flex flex-col items-center justify-center shadow-lg"
                      >
                        <Mic className="h-10 w-10 mb-2 text-gray-400" />
                        <span>WAITING FOR QUESTION...</span>
                      </button>
                    )}
                  </div>
                  
                  {/* Processing Indicator with Auto-Recovery */}
                  {isProcessing && (
                    <div className="flex flex-col items-center justify-center mt-2 p-4 bg-blue-50 border-2 border-blue-300 rounded-lg shadow-md">
                      <div className="flex items-center mb-3">
                        <div className="animate-spin h-6 w-6 border-4 border-blue-500 rounded-full border-t-transparent mr-3"></div>
                        <span className="text-blue-700 font-medium text-lg">Processing your answer...</span>
                      </div>
                      
                      {/* Processing Timer - Auto-increments to show progress */}
                      <div className="w-full bg-gray-200 rounded-full h-2.5 mb-3">
                        <div className="bg-blue-600 h-2.5 rounded-full animate-pulse"></div>
                      </div>
                      
                      {onRecoverFromStuck && (
                        <button 
                          id="recoverButton"
                          onClick={() => {
                            // Clear any auto-recovery timers
                            if (window._autoRecoveryTimer) {
                              clearTimeout(window._autoRecoveryTimer);
                              window._autoRecoveryTimer = null;
                            }
                            
                            // Call the recovery function
                            onRecoverFromStuck();
                          }}
                          className="mt-3 px-6 py-3 text-base font-medium bg-amber-100 hover:bg-amber-200 
                            text-amber-800 rounded-md border-2 border-amber-300 shadow-sm
                            transition-all hover:scale-105 focus:outline-none focus:ring-2 focus:ring-amber-400"
                        >
                          <span className="flex items-center">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                            Click to Recover from Stuck Processing
                          </span>
                        </button>
                      )}
                      
                      <p className="text-sm text-blue-600 mt-2">
                        If no response appears after 15 seconds, click the recovery button
                      </p>
                      
                      {/* Setup auto-recovery after 20 seconds if still processing */}
                      <div className="hidden">
                        {(() => {
                          // Clear any existing timer when this renders
                          if (window._autoRecoveryTimer) {
                            clearTimeout(window._autoRecoveryTimer);
                          }
                          
                          // Set up a new timer for auto-recovery
                          window._autoRecoveryTimer = setTimeout(() => {
                            if (isProcessing && onRecoverFromStuck) {
                              console.log("Auto-triggering recovery from stuck processing state");
                              
                              // Find and flash the recovery button
                              const recoverButton = document.getElementById('recoverButton');
                              if (recoverButton) {
                                recoverButton.classList.add('bg-amber-300');
                                setTimeout(() => {
                                  recoverButton.classList.remove('bg-amber-300');
                                }, 200);
                              }
                              
                              onRecoverFromStuck();
                            }
                          }, 20000); // Auto-recover after 20 seconds
                          
                          return null; // Doesn't render anything
                        })()}
                      </div>
                    </div>
                  )}
                  
                  {/* Text input as an alternative */}
                  <div className="w-full mt-4 p-3 border border-primary-200 rounded-lg bg-primary-50">
                    <label htmlFor="text-input" className="block mb-2 font-medium text-sm text-primary-700">
                      Manual Text Input (If Microphone Unavailable)
                    </label>
                    <div className="flex">
                      <input
                        id="text-input"
                        type="text"
                        className="flex-grow px-3 py-2 border border-secondary-300 rounded-l-lg focus:outline-none focus:ring-1 focus:ring-primary-500"
                        placeholder="Type your response and press Enter..."
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            const inputElement = e.target as HTMLInputElement;
                            const userInput = inputElement.value;
                            
                            if (userInput.trim()) {
                              // Send the text input through WebSocket for consistent handling
                              const ws = window.speechRecognitionWS;
                              if (ws && ws.readyState === WebSocket.OPEN) {
                                ws.send(JSON.stringify({
                                  type: 'audio',
                                  // We still need to include audioData field but it won't be used
                                  audioData: '',
                                  // The actual text input will be used instead of processed audio
                                  userInput: userInput,
                                  sessionId: session?.id,
                                  // Mark this as "final" so it gets processed right away
                                  finalized: true
                                }));
                                
                                console.log("Sent manual text input via WebSocket:", userInput);
                                
                                // Clear the input field
                                inputElement.value = '';
                                
                                // Set focus back to the input for continued conversation
                                inputElement.focus();
                              } else {
                                console.error("WebSocket not available for text input");
                              }
                            }
                          }
                        }}
                      />
                      <button
                        className="px-4 py-2 bg-primary-600 text-white rounded-r-lg hover:bg-primary-700"
                        onClick={() => {
                          const inputElement = document.getElementById('text-input') as HTMLInputElement;
                          if (inputElement && inputElement.value.trim()) {
                            // Simulate pressing Enter
                            const enterEvent = new KeyboardEvent('keydown', {
                              key: 'Enter',
                              bubbles: true
                            });
                            inputElement.dispatchEvent(enterEvent);
                          }
                        }}
                      >
                        Send
                      </button>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">You can type here if you prefer not to use your microphone.</p>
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
