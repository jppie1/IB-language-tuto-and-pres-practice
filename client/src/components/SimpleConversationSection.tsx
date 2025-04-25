import { useState } from 'react';
import { useConversationWithSimpleRecorder } from '@/hooks/useConversationWithSimpleRecorder';
import { Button } from '@/components/ui/button';
import { Loader2, Mic, MicOff, Square, MessageSquare, FileText, Info } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface SimpleConversationSectionProps {
  apiKey: string;
  sessionId?: number;
  topic?: string;
  difficultyLevel?: string;
  onEndConversation?: () => void;
}

export default function SimpleConversationSection({
  apiKey,
  sessionId,
  topic,
  difficultyLevel = 'intermediate',
  onEndConversation
}: SimpleConversationSectionProps) {
  // Local state for transcript display options
  const [showingAIFeedback, setShowingAIFeedback] = useState(false);
  
  // Use the conversation hook
  const {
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
  } = useConversationWithSimpleRecorder({
    apiKey,
    sessionId,
    initialTopic: topic,
    difficultyLevel
  });
  
  // If browser doesn't support recording
  if (!browserSupported) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Browser Not Supported</CardTitle>
          <CardDescription>
            Your browser doesn't support audio recording. Please try using Chrome or Firefox.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }
  
  // If microphone permission is needed
  if (micPermissionGranted === false) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Microphone Access Required</CardTitle>
          <CardDescription>
            Please allow microphone access to use the conversation feature.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          <Button onClick={allowMicrophone}>
            Allow Microphone
          </Button>
        </CardFooter>
      </Card>
    );
  }
  
  // If still checking microphone permission
  if (micPermissionGranted === null) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Checking Microphone Access</CardTitle>
          <CardDescription>
            Please wait while we check your microphone permission...
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }
  
  // If no session exists yet and we have a topic, start one
  if (!session && topic) {
    return (
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Starting Conversation</CardTitle>
          <CardDescription>
            Preparing to start a conversation about "{topic}"...
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button 
            onClick={() => startSession(topic, apiKey, false, true, difficultyLevel)}
            disabled={!topic || !apiKey}
          >
            Start Conversation
          </Button>
        </CardContent>
      </Card>
    );
  }
  
  // Handle ending conversation
  const handleEndConversation = async () => {
    await endConversation();
    if (onEndConversation) {
      onEndConversation();
    }
  };
  
  // Display transcript or feedback
  const showTranscriptOrFeedback = () => {
    if (showingAIFeedback && transcriptFeedback) {
      try {
        const feedback = JSON.parse(transcriptFeedback);
        return (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>AI Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <h3 className="font-medium">Grammar</h3>
                  <p>{feedback.grammar}</p>
                </div>
                <Separator />
                <div>
                  <h3 className="font-medium">Fluency</h3>
                  <p>{feedback.fluency}</p>
                </div>
                <Separator />
                <div>
                  <h3 className="font-medium">Vocabulary</h3>
                  <p>{feedback.vocabulary}</p>
                </div>
                <Separator />
                <div>
                  <h3 className="font-medium">Structure</h3>
                  <p>{feedback.structure}</p>
                </div>
                <Separator />
                <div>
                  <h3 className="font-medium">Overall Assessment</h3>
                  <p>{feedback.overallAssessment}</p>
                </div>
                <Separator />
                <div>
                  <h3 className="font-medium">Model Answer</h3>
                  <p>{feedback.modelAnswer}</p>
                </div>
                {feedback.practiceSuggestion && (
                  <>
                    <Separator />
                    <div>
                      <h3 className="font-medium">Practice Suggestion</h3>
                      <p>{feedback.practiceSuggestion}</p>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
            <CardFooter>
              <Button variant="outline" onClick={() => setShowingAIFeedback(false)}>
                Back to Transcript
              </Button>
            </CardFooter>
          </Card>
        );
      } catch (error) {
        return (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>AI Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="whitespace-pre-wrap text-sm">{transcriptFeedback}</pre>
            </CardContent>
            <CardFooter>
              <Button variant="outline" onClick={() => setShowingAIFeedback(false)}>
                Back to Transcript
              </Button>
            </CardFooter>
          </Card>
        );
      }
    }
    
    if (showingTranscript) {
      return (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Your Speech Transcript</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{transcript || "No transcript available yet."}</p>
          </CardContent>
          <CardFooter className="flex justify-between">
            <Button variant="outline" onClick={toggleTranscript}>
              Hide Transcript
            </Button>
            {transcriptFeedback && (
              <Button onClick={() => setShowingAIFeedback(true)}>
                View AI Feedback
              </Button>
            )}
          </CardFooter>
        </Card>
      );
    }
    
    return null;
  };
  
  return (
    <div className="w-full space-y-4">
      {/* Timer and controls */}
      <div className="flex items-center justify-between">
        <div className="text-2xl font-bold">
          {timerDisplay}
        </div>
        <div className="space-x-2">
          <Button
            variant={isRecording ? "destructive" : "default"}
            onClick={isRecording ? stopSpeaking : startSpeaking}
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
            onClick={handleEndConversation}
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
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
      
      {/* Conversation display */}
      <Card className="w-full">
        <CardHeader>
          <CardTitle>{session?.topic || "Conversation"}</CardTitle>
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
      
      {/* Transcript or feedback display */}
      {showTranscriptOrFeedback()}
    </div>
  );
}