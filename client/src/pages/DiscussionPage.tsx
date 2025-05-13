import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useRoute } from "wouter";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  MicIcon,
  StopCircle,
  Loader2,
  MessageSquare,
  CheckCircle,
  Award,
  Save,
  Bookmark,
  BookOpen,
  X,
  Edit,
  RefreshCw,
  Square,
  Play,
  ChevronRight,
} from "lucide-react";
import { queryClient } from "@/lib/queryClient";

// Define types
interface DiscussionSession {
  id: number;
  preparedSpeechId: number;
  startTime: string;
  endTime: string | null;
  duration: number | null;
}

interface PreparedSpeechSession {
  id: number;
  userId: number | null;
  extractId: number;
  transcript: string | null;
  planningNotes: string | null;
  startTime: string;
  endTime: string | null;
  duration: number | null;
}

interface LiteraryExtract {
  id: number;
  title: string;
  author: string;
  content: string;
  bookTitle: string;
}

interface DiscussionExchange {
  id: number;
  sessionId: number;
  question: string;
  response: string | null;
  transcript: string | null;
  timestamp: string;
}

interface DiscussionFeedback {
  id: number;
  sessionId: number;
  interactiveFeedback: string | null;
  interactiveScore: number | null;
  naturalFlow: string | null;
  criticalThinking: string | null;
  vocabularyUsage: string | null;
  overallFeedback: string | null;
  improvementSuggestions: string[] | null;
  timestamp: string;
}

interface DiscussionResponse {
  session: DiscussionSession;
  exchanges: DiscussionExchange[];
  preparedSpeech: PreparedSpeechSession;
  extract: LiteraryExtract;
  feedback: DiscussionFeedback | null;
}

interface DiscussionFeedbackDisplayProps {
  feedback: DiscussionFeedback | null;
}

function DiscussionFeedbackDisplay({ feedback }: DiscussionFeedbackDisplayProps) {
  const [, navigate] = useLocation();
  
  // Safety check - if feedback is null or undefined, show a placeholder
  if (!feedback) {
    return (
      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-center">Discussion Session Feedback</CardTitle>
            <CardDescription className="text-center">
              Feedback is still being generated
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">Please wait while we process your feedback...</p>
          </CardContent>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>Discussion Feedback</CardTitle>
            <CardDescription>
              Based on IB English B Individual Oral criterion C: Interactive Skills
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <div className="font-medium">Interactive Skills</div>
                  <Badge variant="outline" className="bg-primary/10">
                    {feedback?.interactiveScore || 0}/10
                  </Badge>
                </div>
                <Progress 
                  value={feedback?.interactiveScore ? (feedback.interactiveScore / 10) * 100 : 0} 
                  className="h-2 mb-2" 
                />
                <p className="text-sm">{feedback?.interactiveFeedback || "No feedback available"}</p>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
                <div className="bg-muted/30 p-4 rounded-md">
                  <h3 className="font-medium mb-2">Natural Flow</h3>
                  <p className="text-sm">{feedback?.naturalFlow || "No feedback available"}</p>
                </div>
                <div className="bg-muted/30 p-4 rounded-md">
                  <h3 className="font-medium mb-2">Critical Thinking</h3>
                  <p className="text-sm">{feedback?.criticalThinking || "No feedback available"}</p>
                </div>
                <div className="bg-muted/30 p-4 rounded-md">
                  <h3 className="font-medium mb-2">Vocabulary Usage</h3>
                  <p className="text-sm">{feedback?.vocabularyUsage || "No feedback available"}</p>
                </div>
              </div>
              
              {/* Always show overall assessment section with fallback text */}
              <div className="mt-4">
                <h3 className="font-medium mb-2">Overall Assessment</h3>
                <p className="text-sm">{feedback?.overallFeedback || "No overall assessment available yet"}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* Always show improvement suggestions with fallback message */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Improvement Suggestions</CardTitle>
          </CardHeader>
          <CardContent>
            {feedback?.improvementSuggestions && feedback.improvementSuggestions.length > 0 ? (
              <ul className="list-disc list-inside space-y-2">
                {feedback.improvementSuggestions.map((suggestion, index) => (
                  <li key={index} className="text-sm">{suggestion}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No improvement suggestions available yet</p>
            )}
          </CardContent>
        </Card>
      </div>
      
      <div>
        <Card>
          <CardHeader>
            <CardTitle>Session Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Interactive Score:</span>
                <Badge variant="outline" className="bg-primary/10">
                  {feedback?.interactiveScore || 0}/10
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Questions Answered:</span>
                <span className="font-medium">{feedback?.interactiveScore || 0}/10</span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Session Date:</span>
                <span className="text-sm">{feedback?.timestamp ? new Date(feedback.timestamp).toLocaleDateString() : "Not available"}</span>
              </div>
              
              <Separator className="my-4" />
              
              <div className="flex flex-col gap-4">
                <Button 
                  variant="outline"
                  onClick={() => navigate("/literary-extracts")}
                  className="w-full"
                >
                  <Bookmark className="mr-2 h-4 w-4" />
                  Try Another Extract
                </Button>
                
                <Button 
                  onClick={() => navigate("/")}
                  className="w-full"
                >
                  <MessageSquare className="mr-2 h-4 w-4" />
                  Practice Conversation
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function DiscussionPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [, params] = useRoute<{ id: string }>("/discussion/:id");
  const sessionId = params?.id ? parseInt(params.id, 10) : null;
  
  const [currentExchangeIndex, setCurrentExchangeIndex] = useState(0);
  const [response, setResponse] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isSavingResponse, setIsSavingResponse] = useState(false);
  const [showEndSessionDialog, setShowEndSessionDialog] = useState(false);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [showTranscriptInput, setShowTranscriptInput] = useState(false);
  const [manualTranscript, setManualTranscript] = useState("");
  const [isSavingTranscript, setIsSavingTranscript] = useState(false);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<number | null>(null);
  
  // Fetch discussion session data
  const {
    data: discussionData,
    isLoading,
    isError,
    error,
  } = useQuery<DiscussionResponse>({
    queryKey: ["/api/discussion-sessions", sessionId],
    enabled: sessionId !== null,
    retry: 1,
  });
  
  // Update response state when navigating to a new exchange
  useEffect(() => {
    if (discussionData?.exchanges && discussionData.exchanges.length > 0) {
      // Make sure currentExchangeIndex is within the valid range
      if (currentExchangeIndex >= 0 && currentExchangeIndex < discussionData.exchanges.length) {
        const currentExchange = discussionData.exchanges[currentExchangeIndex];
        if (currentExchange && currentExchange.response) {
          setResponse(currentExchange.response);
        } else {
          setResponse("");
        }
      } else {
        // Reset to first exchange if index is out of bounds
        setCurrentExchangeIndex(0);
        setResponse("");
      }
    } else {
      // Reset response if no exchanges available
      setResponse("");
    }
  }, [discussionData, currentExchangeIndex]);
  
  // Start recording response
  const startRecording = async () => {
    try {
      // Get access to the microphone with more specific constraints
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } 
      });
      
      console.log("Microphone access granted!");
      console.log("Tracks obtained:", stream.getAudioTracks().length);
      stream.getAudioTracks().forEach((track, index) => {
        console.log(`Track ${index}:`, track);
      });
      
      // Use a specific MIME type that's well supported
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') 
        ? 'audio/webm' 
        : 'audio/mp4';
      
      console.log("Using MIME type:", mimeType);
      
      // Create the MediaRecorder with proper options
      mediaRecorderRef.current = new MediaRecorder(stream, {
        mimeType: mimeType,
        audioBitsPerSecond: 128000
      });
      
      audioChunksRef.current = [];
      
      // Configure event to collect audio data
      mediaRecorderRef.current.ondataavailable = (event) => {
        console.log("Data available event:", event.data.size, "bytes");
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      mediaRecorderRef.current.onstop = async () => {
        console.log("Recording stopped, processing audio...");
        console.log("Collected", audioChunksRef.current.length, "audio chunks");

        // Create a Blob with the correct MIME type from our recorder
        const audioBlob = new Blob(audioChunksRef.current, { 
          type: mimeType 
        });
        
        console.log("Created audio blob of size:", audioBlob.size, "bytes");
        setAudioBlob(audioBlob);
        
        // After recording stops, automatically process the audio
        if (audioBlob.size > 0) {
          await processAudio(audioBlob);
        } else {
          toast({
            title: "Error",
            description: "No audio data captured. Please try recording again with your microphone closer or volume higher.",
            variant: "destructive",
          });
        }
      };
      
      // Request data at regular intervals (100ms) to ensure we capture everything
      mediaRecorderRef.current.start(100);
      console.log("MediaRecorder started!");
      setIsRecording(true);
      setRecordingTime(0);
      
      // Start timer
      recordingIntervalRef.current = window.setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
      
    } catch (err) {
      toast({
        title: "Error",
        description: "Failed to access microphone. Please check your permissions.",
        variant: "destructive",
      });
    }
  };
  
  // Stop recording response
  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      
      // Stop all audio tracks
      mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
      
      // Clear interval
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      
      setIsRecording(false);
    }
  };
  
  // Process recorded audio
  const processAudio = async (blob: Blob) => {
    try {
      console.log("Processing audio blob of size:", blob.size, "bytes");
      console.log("Sending audio to server for transcription...");
      
      // Determine the correct file extension based on MIME type
      const fileExtension = blob.type.includes('webm') ? 'webm' : 
                           blob.type.includes('mp4') ? 'mp4' : 
                           blob.type.includes('mp3') ? 'mp3' : 'ogg';
                           
      // Create form data with proper filename extension
      const formData = new FormData();
      formData.append("audio", blob, `speech.${fileExtension}`);
      
      // Send to server for transcription
      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });
      
      console.log("Transcription response status:", response.status);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to transcribe audio");
      }
      
      const data = await response.json();
      console.log("Transcription successful:", data.text.substring(0, 50) + "...");
      setResponse(data.text);
      
      // Automatically save the response
      await saveResponse(data.text);
      
    } catch (err) {
      console.error("Process audio error:", err);
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to process audio",
        variant: "destructive",
      });
    }
  };
  
  // Save response to the server
  const saveResponse = async (text: string = response) => {
    if (!sessionId || !discussionData?.exchanges || discussionData.exchanges.length === 0) return;
    
    // Check if currentExchangeIndex is valid
    if (currentExchangeIndex < 0 || currentExchangeIndex >= discussionData.exchanges.length) {
      toast({
        title: "Error",
        description: "Invalid exchange selected",
        variant: "destructive",
      });
      return;
    }
    
    setIsSavingResponse(true);
    
    try {
      const exchangeId = discussionData.exchanges[currentExchangeIndex].id;
      
      const response = await fetch(`/api/discussion-exchanges/${exchangeId}/response`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          response: text,
          transcript: text 
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save response");
      }
      
      toast({
        title: "Response saved",
        description: "Your response has been saved successfully",
      });
      
      // Refresh the session data
      queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] });
      
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to save response",
        variant: "destructive",
      });
    } finally {
      setIsSavingResponse(false);
    }
  };
  
  // Navigate to the next exchange
  const goToNextExchange = () => {
    if (!discussionData?.exchanges || discussionData.exchanges.length === 0) return;
    
    if (currentExchangeIndex < discussionData.exchanges.length - 1) {
      setCurrentExchangeIndex(currentExchangeIndex + 1);
      setAudioBlob(null);
    } else {
      // If this is the last exchange, show the end session dialog
      setShowEndSessionDialog(true);
    }
  };
  
  // Navigate to the previous exchange
  const goToPreviousExchange = () => {
    if (!discussionData?.exchanges || discussionData.exchanges.length === 0) return;
    
    if (currentExchangeIndex > 0) {
      setCurrentExchangeIndex(currentExchangeIndex - 1);
      setAudioBlob(null);
    }
  };
  
  // End the discussion session and generate feedback
  const saveManualTranscript = async () => {
    // Enhanced validation for prepared speech ID
    if (!sessionId || !manualTranscript.trim()) {
      toast({
        title: "Error",
        description: "Missing required information",
        variant: "destructive"
      });
      return;
    }
    
    if (!preparedSpeech.id || preparedSpeech.id <= 0) {
      toast({
        title: "Error",
        description: "Could not find the prepared speech session. Try refreshing the page.",
        variant: "destructive"
      });
      return;
    }
    
    setIsSavingTranscript(true);
    
    try {
      console.log("Saving transcript for prepared speech ID:", preparedSpeech.id);
      
      // Get the latest discussion session data
      const discussionResponse = await fetch(`/api/discussion-sessions/${sessionId}`);
      const freshDiscussionData = await discussionResponse.json();
      
      if (!freshDiscussionData.preparedSpeech || !freshDiscussionData.preparedSpeech.id) {
        throw new Error("Could not retrieve prepared speech session. Please refresh and try again.");
      }
      
      const preparedSpeechId = freshDiscussionData.preparedSpeech.id;
      console.log("Retrieved fresh prepared speech ID:", preparedSpeechId);
      
      // 1. Save the transcript to the prepared speech session
      const response = await fetch(`/api/prepared-speech-sessions/${preparedSpeechId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          transcript: manualTranscript.trim()
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save transcript");
      }
      
      // 2. Re-generate discussion questions based on the new transcript
      // Note: The backend already knows the preparedSpeechId from the session,
      // so we don't need to send it in the request
      console.log("Regenerating questions for session", sessionId);
      
      const regenerateResponse = await fetch(`/api/discussion-sessions/${sessionId}/regenerate-questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });
      
      console.log("Regenerate response status:", regenerateResponse.status);
      
      if (!regenerateResponse.ok) {
        toast({
          title: "Transcript Saved",
          description: "Your transcript was saved, but we couldn't update the questions. Try refreshing the page.",
          variant: "default"
        });
      } else {
        toast({
          title: "Success!",
          description: "Your transcript was saved and discussion questions were updated.",
          variant: "default"
        });
      }
      
      // Refresh the discussion data
      queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] });
      
      // Hide the transcript input
      setShowTranscriptInput(false);
      setManualTranscript("");
      
    } catch (error) {
      console.error("Error saving transcript:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to save transcript",
        variant: "destructive"
      });
    } finally {
      setIsSavingTranscript(false);
    }
  };

  const endSession = async () => {
    if (!sessionId) return;
    
    setIsEndingSession(true);
    
    try {
      const response = await fetch(`/api/discussion-sessions/${sessionId}/end`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          duration: recordingTime || null 
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to end session");
      }
      
      toast({
        title: "Session completed",
        description: "Your discussion session has ended and feedback has been generated",
      });
      
      // Close the dialog
      setShowEndSessionDialog(false);
      
      // Refresh the session data to get the feedback
      queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] });
      
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to end session",
        variant: "destructive",
      });
    } finally {
      setIsEndingSession(false);
    }
  };
  
  // Format time display (MM:SS)
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };
  
  if (!sessionId) {
    return (
      <div className="container py-10">
        <div className="flex flex-col items-center justify-center text-center">
          <h2 className="text-2xl font-bold">Session Not Found</h2>
          <p className="text-muted-foreground mt-2">
            The discussion session ID is missing
          </p>
          
          <div className="mt-6 p-4 border border-amber-200 bg-amber-50 rounded-md max-w-lg text-left">
            <h3 className="font-medium text-amber-800 mb-2">How to Start a Discussion</h3>
            <ol className="text-sm text-amber-700 space-y-2 list-decimal pl-5 mb-4">
              <li>First select a literary extract from the Literary Extracts page</li>
              <li>Record or manually input your prepared speech transcript</li>
              <li>Submit your prepared speech for feedback</li>
              <li>Click on "Start Discussion" to begin the follow-up discussion</li>
            </ol>
            <Button 
              onClick={() => navigate("/literary-extracts")}
              className="w-full"
            >
              <BookOpen className="mr-2 h-4 w-4" />
              Go to Literary Extracts
            </Button>
          </div>
        </div>
      </div>
    );
  }
  
  if (isLoading) {
    return (
      <div className="container py-10">
        <div className="flex flex-col items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="mt-4 text-muted-foreground">Loading discussion data...</p>
        </div>
      </div>
    );
  }
  
  if (isError || !discussionData) {
    // Extract more specific error information if available
    let errorMessage = "Failed to load discussion data";
    let isPreparedSpeechMissing = false;
    
    if (error instanceof Error) {
      errorMessage = error.message;
      // Check if this is specifically a prepared speech not found error
      if (errorMessage.includes("Prepared speech session not found") || 
          errorMessage.includes("Prepared speech session ID is missing")) {
        isPreparedSpeechMissing = true;
      }
    }
    
    return (
      <div className="container py-10">
        <div className="flex flex-col items-center justify-center text-center">
          <h2 className="text-2xl font-bold">Error Loading Discussion</h2>
          <p className="text-muted-foreground mt-2">
            {errorMessage}
          </p>
          
          {isPreparedSpeechMissing ? (
            <div className="mt-4 p-4 border border-amber-200 bg-amber-50 rounded-md max-w-lg text-left">
              <h3 className="font-medium text-amber-800 mb-2">Transcript Not Found</h3>
              <p className="text-sm text-amber-700 mb-3">
                To start a discussion, you need to first complete a prepared speech with a transcript.
                Please return to the Literary Extracts page to select an extract and record your prepared speech.
              </p>
              <Button 
                onClick={() => navigate("/literary-extracts")}
                className="w-full"
              >
                <BookOpen className="mr-2 h-4 w-4" />
                Go to Literary Extracts
              </Button>
            </div>
          ) : (
            <div className="flex gap-4 mt-4">
              <Button 
                variant="outline"
                onClick={() => navigate("/literary-extracts")}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Literary Extracts
              </Button>
              <Button
                onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] })}
              >
                Try Again
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }
  
  // Safely destructure with fallbacks in case any properties are undefined
  const session = discussionData?.session || { endTime: null };
  const exchanges = discussionData?.exchanges || [];
  
  // Make sure we properly handle the prepared speech data
  const preparedSpeech = discussionData?.preparedSpeech || { id: 0, transcript: null, extractId: 0 };
  
  // ALL hooks must be called at the top level, not in conditionals
  // Log errors if they exist (moved outside of conditional)
  useEffect(() => {
    if (isError) {
      console.error("Error loading discussion session:", error);
    }
    
    if (sessionId && !discussionData && !isLoading && !isError) {
      console.log("Session ID exists but no discussion data was returned:", sessionId);
    }
  }, [sessionId, discussionData, isLoading, isError, error]);
  
  // Initialize the transcript state when the discussion data loads
  useEffect(() => {
    if (discussionData?.preparedSpeech?.transcript) {
      console.log("Setting manual transcript from loaded data:", 
        discussionData.preparedSpeech.transcript.substring(0, 50) + "...");
      setManualTranscript(discussionData.preparedSpeech.transcript);
    } else {
      console.log("No transcript found in loaded discussion data");
    }
  }, [discussionData?.preparedSpeech?.transcript]);

  console.log("Prepared speech data:", 
    { id: preparedSpeech.id, extractId: preparedSpeech.extractId, hasTranscript: !!preparedSpeech.transcript });
  
  const extract = discussionData?.extract || { id: 0, title: "", author: "", content: "", bookTitle: "" };
  const feedback = discussionData?.feedback;

  const hasFeedback = feedback !== null && feedback !== undefined;
  // Check if exchanges exist and has items before accessing
  const currentExchange = exchanges && exchanges.length > 0 ? exchanges[currentExchangeIndex] : null;
  const hasCompletedCurrentExchange = Boolean(currentExchange && currentExchange.response !== null);
  const showSessionComplete = session && session.endTime !== null && hasFeedback;
  
  return (
    <div className="container py-6">
      <div className="flex flex-col gap-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => navigate(`/prepared-speech/${preparedSpeech.id}`)}
              className="mr-2"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-2xl font-bold tracking-tight">Discussion Session</h1>
            <Button 
              variant="ghost" 
              size="icon"
              onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] })}
              title="Refresh discussion data"
              className="ml-2"
            >
              <ArrowRight className="h-4 w-4 rotate-45" />
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">
              {exchanges && exchanges.length > 0 
                ? `Question ${currentExchangeIndex + 1} of ${exchanges.length}` 
                : "No questions available"}
            </Badge>
            {!showSessionComplete && (
              <Button 
                variant="outline"
                onClick={() => setShowEndSessionDialog(true)}
              >
                End Session
              </Button>
            )}
          </div>
        </div>
        
        {showSessionComplete ? (
          <DiscussionFeedbackDisplay feedback={feedback} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <div className="flex items-center justify-between">
                      <span>{exchanges && exchanges.length > 0 ? `Question ${currentExchangeIndex + 1}` : "Waiting for questions"}</span>
                      <div className="flex gap-2">
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={goToPreviousExchange}
                          disabled={currentExchangeIndex === 0}
                        >
                          Previous
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={goToNextExchange}
                          disabled={currentExchangeIndex === exchanges.length - 1 && !hasCompletedCurrentExchange}
                        >
                          {currentExchangeIndex === exchanges.length - 1 ? "Finish" : "Next"}
                        </Button>
                      </div>
                    </div>
                  </CardTitle>
                  <CardDescription>
                    Based on your prepared speech about "{extract.title}" by {extract.author}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-sm max-w-none dark:prose-invert">
                    {exchanges.length === 0 ? (
                      <div className="bg-muted/10 p-4 rounded-md mb-4 flex flex-col items-center justify-center text-center">
                        <Loader2 className="h-8 w-8 animate-spin text-primary mb-2" />
                        <p className="text-lg font-medium">Generating discussion questions...</p>
                        <p className="text-sm text-muted-foreground mt-2">
                          Please wait while we analyze your prepared speech and create follow-up questions.
                          This may take a few moments.
                        </p>
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="mt-4"
                          onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] })}
                        >
                          <ArrowRight className="mr-2 h-4 w-4" />
                          Refresh Questions
                        </Button>
                      </div>
                    ) : currentExchange?.question ? (
                      <p className="text-lg font-medium mb-4">{currentExchange.question}</p>
                    ) : (
                      <div className="bg-muted/10 p-4 rounded-md mb-4 flex flex-col items-center justify-center text-center">
                        <p className="text-lg font-medium">No question available</p>
                        <p className="text-sm text-muted-foreground mt-2">
                          There was an issue retrieving this question. You can try refreshing or moving to the next question.
                        </p>
                      </div>
                    )}
                    
                    <div className={`p-4 rounded-md mb-4 ${preparedSpeech.transcript ? 'bg-muted/50' : 'bg-red-50 dark:bg-red-900/20'}`}>
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="text-sm font-semibold">Your Prepared Speech (Excerpt)</h4>
                        {!preparedSpeech.transcript && (
                          <Badge variant="destructive" className="text-xs">Missing</Badge>
                        )}
                      </div>
                      
                      {preparedSpeech.transcript ? (
                        <p className="text-sm italic">
                          {preparedSpeech.transcript.length > 200
                            ? preparedSpeech.transcript.substring(0, 200) + "..."
                            : preparedSpeech.transcript}
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {/* Separate this logic into a simpler conditional render that's less likely to cause issues */}
                          {showTranscriptInput ? (
                            <div className="bg-amber-50 dark:bg-amber-900/20 p-3 rounded-md border border-amber-200 dark:border-amber-800">
                              <div className="flex items-center justify-between mb-2">
                                <h3 className="text-sm font-medium text-amber-800 dark:text-amber-300">
                                  Add Your Transcript
                                </h3>
                                <Button 
                                  variant="ghost" 
                                  size="sm" 
                                  className="h-7 w-7 p-0" 
                                  onClick={() => setShowTranscriptInput(false)}
                                >
                                  <X className="h-4 w-4 text-amber-600" />
                                  <span className="sr-only">Close</span>
                                </Button>
                              </div>
                              
                              <p className="text-xs text-amber-700 dark:text-amber-400 mb-3">
                                Enter your prepared speech transcript below. This will be used to generate 
                                relevant discussion questions based on your speech content.
                              </p>
                              
                              {/* Simplified structure */}
                              <div>
                                <Textarea 
                                  placeholder="Enter your prepared speech transcript here..."
                                  className="min-h-[150px] mb-3 bg-white dark:bg-gray-900"
                                  value={manualTranscript}
                                  onChange={(e) => setManualTranscript(e.target.value)}
                                />
                                
                                <div className="flex justify-end gap-2">
                                  <Button 
                                    variant="outline" 
                                    size="sm" 
                                    onClick={() => setShowTranscriptInput(false)}
                                  >
                                    Cancel
                                  </Button>
                                  <Button 
                                    variant="default" 
                                    size="sm"
                                    disabled={!manualTranscript.trim() || isSavingTranscript}
                                    onClick={saveManualTranscript}
                                  >
                                    {isSavingTranscript ? "Saving..." : "Save & Update Questions"}
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2">
                                <p className="text-sm text-amber-600 dark:text-amber-400 font-medium">No transcript available</p>
                                <Badge variant="outline" className="text-xs bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800">Required for discussion</Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Adding a transcript of your prepared speech will help generate more relevant discussion questions.
                              </p>
                            </>
                          )}
                          <div className="mt-2 flex gap-2">
                            <Button 
                              variant="default" 
                              size="sm"
                              onClick={() => {
                                // Reset the state before showing the form
                                setManualTranscript("");
                                setShowTranscriptInput(true);
                              }}
                            >
                              <Edit className="mr-2 h-4 w-4" />
                              Add Transcript Directly
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                // Turn off transcript input form and refresh data
                                setShowTranscriptInput(false);
                                setManualTranscript("");
                                queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] })
                              }}
                            >
                              <ArrowRight className="mr-2 h-4 w-4 rotate-45" />
                              Refresh
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    <div className="bg-muted/30 p-4 rounded-md">
                      <h4 className="text-sm font-semibold mb-1">Extract Context</h4>
                      <p className="text-sm italic">
                        {extract.content.length > 200
                          ? extract.content.substring(0, 200) + "..."
                          : extract.content}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>Your Response</CardTitle>
                  <CardDescription>
                    Respond to the question with a 1-2 minute answer
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center">
                        <Clock className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">
                          {isRecording ? 'Recording:' : 'Duration:'} {formatTime(recordingTime)}
                        </span>
                      </div>
                      {isRecording ? (
                        <div className="flex items-center">
                          <span className="relative flex h-3 w-3 mr-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                          </span>
                          <span className="text-sm text-red-500 font-medium">Recording</span>
                        </div>
                      ) : null}
                    </div>
                    
                    <div className="flex gap-2">
                      {!isRecording ? (
                        <Button 
                          className="flex-1"
                          onClick={startRecording}
                          disabled={hasCompletedCurrentExchange}
                        >
                          <MicIcon className="mr-2 h-4 w-4" />
                          Record Response
                        </Button>
                      ) : (
                        <Button 
                          variant="destructive"
                          className="flex-1"
                          onClick={stopRecording}
                        >
                          <StopCircle className="mr-2 h-4 w-4" />
                          Stop Recording
                        </Button>
                      )}
                    </div>
                    
                    {audioBlob && (
                      <div className="mt-4">
                        <p className="text-sm font-medium mb-2">Recording Playback:</p>
                        <audio 
                          src={URL.createObjectURL(audioBlob)} 
                          controls 
                          className="w-full"
                        />
                      </div>
                    )}
                    
                    <div className="mt-4">
                      <div className="flex justify-between items-center mb-2">
                        <p className="text-sm font-medium">Response Text:</p>
                        {response && (
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => saveResponse()}
                            disabled={isSavingResponse || hasCompletedCurrentExchange}
                          >
                            {isSavingResponse ? (
                              <>
                                <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                                Saving...
                              </>
                            ) : (
                              <>
                                <Save className="mr-2 h-3 w-3" />
                                Save
                              </>
                            )}
                          </Button>
                        )}
                      </div>
                      <Textarea
                        placeholder="Your response will appear here after recording..."
                        className="min-h-[150px] text-sm"
                        value={response}
                        onChange={(e) => setResponse(e.target.value)}
                        disabled={hasCompletedCurrentExchange}
                      />
                    </div>
                    
                    {hasCompletedCurrentExchange && (
                      <div className="flex justify-end mt-4">
                        <Button 
                          onClick={goToNextExchange}
                          disabled={currentExchangeIndex === exchanges.length - 1 && hasCompletedCurrentExchange}
                        >
                          {currentExchangeIndex === exchanges.length - 1 ? (
                            <>
                              <CheckCircle className="mr-2 h-4 w-4" />
                              Finish Discussion
                            </>
                          ) : (
                            <>
                              <ArrowRight className="mr-2 h-4 w-4" />
                              Next Question
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
            
            <div>
              <Card>
                <CardHeader>
                  <CardTitle>All Questions</CardTitle>
                  <CardDescription>
                    Your current progress through the discussion
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {exchanges.length === 0 ? (
                    <div className="text-center p-4">
                      <p className="text-sm text-muted-foreground">
                        No questions available yet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {exchanges.map((exchange, index) => (
                        <div 
                          key={exchange.id} 
                          className={`p-3 rounded-lg cursor-pointer transition-colors ${
                            index === currentExchangeIndex 
                              ? 'bg-primary/10 border border-primary/30' 
                              : 'bg-muted/30'
                          }`}
                          onClick={() => setCurrentExchangeIndex(index)}
                        >
                          <div className="flex items-center">
                            <span className="font-medium mr-2">Q{index + 1}.</span>
                            <span className="text-sm truncate max-w-[180px]">
                              {exchange.question.length > 50
                                ? exchange.question.substring(0, 50) + "..."
                                : exchange.question}
                            </span>
                          </div>
                          <div className="flex justify-between items-center mt-2">
                            <span className="text-xs text-muted-foreground">
                              {new Date(exchange.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {exchange.response ? (
                              <Badge variant="outline" className="text-xs">Answered</Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs bg-muted/50">Waiting</Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
                <CardFooter>
                  <div className="text-xs text-muted-foreground">
                    Tip: Answer all questions to receive comprehensive feedback
                  </div>
                </CardFooter>
              </Card>
              
              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>Extract Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm font-medium">Title</p>
                      <p className="text-sm">{extract.title}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium">Author</p>
                      <p className="text-sm">{extract.author}</p>
                    </div>
                    <div>
                      <p className="text-sm font-medium">Book</p>
                      <p className="text-sm">{extract.bookTitle}</p>
                    </div>
                    <div className="pt-2">
                      <Button
                        variant="outline"
                        className="w-full text-sm"
                        onClick={() => navigate(`/literary-extracts/${extract.id}`)}
                      >
                        <BookOpen className="mr-2 h-4 w-4" />
                        View Full Extract
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>
      
      {/* End Session Confirmation Dialog */}
      <Dialog open={showEndSessionDialog} onOpenChange={setShowEndSessionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End Discussion Session</DialogTitle>
            <DialogDescription>
              Are you sure you want to end this discussion session? This will generate your feedback.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground">
              You've completed {exchanges.filter(e => e.response !== null).length} out of {exchanges.length} questions.
              {exchanges.some(e => e.response === null) && (
                " Any unanswered questions will not be included in your feedback."
              )}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEndSessionDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={endSession}
              disabled={isEndingSession}
            >
              {isEndingSession ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Ending...
                </>
              ) : (
                <>
                  <CheckCircle className="mr-2 h-4 w-4" />
                  End Session
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}