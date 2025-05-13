import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useRoute, Link } from "wouter";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  BookOpen,
  Clock,
  PlayCircle,
  StopCircle,
  Save,
  Loader2,
  MicIcon,
  Volume2,
  VolumeX,
  Lightbulb,
  Award,
  MessageSquare,
  Info,
} from "lucide-react";
import { queryClient } from "@/lib/queryClient";

// Define types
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
  pageReference: string | null;
  genre: string | null;
  createdBy: number | null;
  curriculum: string | null;
  difficultyLevel: string | null;
  tags: string[] | null;
  characters: string[] | null;
  themes: string[] | null;
  literaryDevices: string[] | null;
  symbols: string[] | null;
  globalIssues: string[] | null;
  createdAt: string;
}

interface PreparedSpeechFeedback {
  id: number;
  sessionId: number;
  languageFeedback: string | null;
  languageScore: number | null;
  messageFeedback: string | null;
  messageScore: number | null;
  overallFeedback: string | null;
  strengthsAndWeaknesses: {
    strengths: string[];
    weaknesses: string[];
  } | null;
  improvementSuggestions: string[] | null;
  modelAnswer: string | null;
  timestamp: string;
}

interface SessionResponse {
  session: PreparedSpeechSession;
  extract: LiteraryExtract;
  feedback: PreparedSpeechFeedback | null;
}

export default function PreparedSpeechPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [, params] = useRoute<{ id: string }>("/prepared-speech/:id");
  const sessionId = params?.id ? parseInt(params.id, 10) : null;
  
  const [activeTab, setActiveTab] = useState("extract");
  const [planningNotes, setPlanningNotes] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [isSavingTranscript, setIsSavingTranscript] = useState(false);
  const [isSubmittingForFeedback, setIsSubmittingForFeedback] = useState(false);
  const [showSubmitDialog, setShowSubmitDialog] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<number | null>(null);
  
  // Fetch session data
  const {
    data: sessionData,
    isLoading,
    isError,
    error,
  } = useQuery<SessionResponse>({
    queryKey: [`/api/prepared-speech-sessions/${sessionId}`],
    enabled: sessionId !== null,
    retry: 1,
    queryFn: async ({ queryKey }) => {
      console.log("Making request to:", queryKey[0]);
      const res = await fetch(queryKey[0] as string, {
        credentials: "include",
      });
      if (!res.ok) {
        const errorText = await res.text();
        console.error("Error response:", errorText);
        throw new Error(`${res.status}: ${errorText}`);
      }
      return res.json();
    }
  });
  
  // Set initial state from session data
  useEffect(() => {
    if (sessionData?.session) {
      if (sessionData.session.planningNotes) {
        setPlanningNotes(sessionData.session.planningNotes);
      }
      
      if (sessionData.session.transcript) {
        setTranscript(sessionData.session.transcript);
      }
      
      // If there's feedback, automatically show the feedback tab
      if (sessionData.feedback) {
        setActiveTab("feedback");
      }
    }
  }, [sessionData]);
  
  // Save planning notes to the server
  const handleSavePlanningNotes = async () => {
    if (!sessionId) return;
    
    try {
      const response = await fetch(`/api/prepared-speech-sessions/${sessionId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ planningNotes }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save planning notes");
      }
      
      toast({
        title: "Planning notes saved",
        description: "Your planning notes have been saved successfully",
      });
      
      // Refresh the session data
      queryClient.invalidateQueries({ queryKey: [`/api/prepared-speech-sessions/${sessionId}`] });
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to save planning notes",
        variant: "destructive",
      });
    }
  };
  
  // Start recording speech
  const startRecording = async () => {
    console.log("Starting recording...");
    try {
      console.log("Requesting microphone access...");
      
      // Check for browser compatibility
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error("Your browser doesn't support audio recording. Please try a different browser like Chrome or Firefox.");
        }
        
        // Check for MediaRecorder support
        if (typeof MediaRecorder === 'undefined') {
          throw new Error("Your browser doesn't support MediaRecorder API. Please try a different browser.");
        }
      } catch (err) {
        console.error("Browser compatibility check failed:", err);
        toast({
          title: "Browser Not Supported",
          description: err instanceof Error ? err.message : "Your browser doesn't support recording. Please try Chrome or Firefox.",
          variant: "destructive",
        });
        return;
      }
      
      // Try with the simplest audio constraints possible
      const constraints = {
        audio: true
      };
      
      console.log("Requesting microphone with constraints:", JSON.stringify(constraints));
      
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        console.log("Microphone access granted!");
        
        // DEBUG: Log all tracks to verify we got an audio track
        const tracks = stream.getTracks();
        console.log("Tracks obtained:", tracks.length);
        tracks.forEach((track, index) => {
          console.log(`Track ${index}:`, {
            kind: track.kind,
            id: track.id,
            enabled: track.enabled,
            muted: track.muted,
            readyState: track.readyState,
            label: track.label
          });
        });
        
        // Try different MIME types
        let mimeType = "";
        
        // Check support for various mime types
        if (MediaRecorder.isTypeSupported('audio/webm')) {
          mimeType = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4';
        } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
          mimeType = 'audio/ogg';
        }
        
        console.log("Using MIME type:", mimeType || "browser default");
        
        // Create the media recorder with or without mime type
        mediaRecorderRef.current = mimeType 
          ? new MediaRecorder(stream, { mimeType }) 
          : new MediaRecorder(stream);
          
        audioChunksRef.current = [];
        
        mediaRecorderRef.current.ondataavailable = (event) => {
          console.log("Data available event:", event.data.size, "bytes");
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };
        
        mediaRecorderRef.current.onstop = async () => {
          console.log("Recording stopped, processing audio...");
          console.log("Collected", audioChunksRef.current.length, "audio chunks");
          
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
          console.log("Created audio blob of size:", audioBlob.size, "bytes");
          setAudioBlob(audioBlob);
          
          // After recording stops, automatically process the audio
          await processAudio(audioBlob);
        };
        
        // Request data every second
        mediaRecorderRef.current.start(1000);
        console.log("MediaRecorder started!");
        setIsRecording(true);
        setRecordingTime(0);
        
        // Start timer
        recordingIntervalRef.current = window.setInterval(() => {
          setRecordingTime((prev) => prev + 1);
        }, 1000);
        
      } catch (micErr) {
        // Handle microphone permission specifically
        console.error("Microphone permission error:", micErr);
        let errorMessage = micErr instanceof Error ? micErr.message : "Unknown error";
        
        // Check if this is a permission error
        if (errorMessage.includes("Permission") || errorMessage.includes("denied")) {
          toast({
            title: "Microphone Permission Denied",
            description: "Please check your browser settings and allow microphone access.",
            variant: "destructive",
          });
          return;
        } else {
          throw micErr; // Re-throw to be caught by the outer catch
        }
      }
      
    } catch (err) {
      console.error("Recording error:", err);
      toast({
        title: "Microphone Access Error",
        description: err instanceof Error 
          ? err.message 
          : "Failed to access microphone. Please make sure your microphone is connected and you've granted permission in your browser settings. Look for the camera icon in your address bar to check permissions.",
        variant: "destructive",
      });
    }
  };
  
  // Stop recording speech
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
    if (!sessionId) return;
    
    setIsProcessing(true);
    try {
      console.log("Processing audio blob of size:", blob.size, "bytes");
      
      // Create form data
      const formData = new FormData();
      formData.append("audio", blob, "speech.webm");
      formData.append("sessionId", sessionId.toString());
      
      console.log("Sending audio to server for transcription...");
      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });
      
      console.log("Transcription response status:", response.status);
      
      // If response is not ok, try to get error details
      if (!response.ok) {
        const contentType = response.headers.get("content-type");
        let errorMessage;
        
        if (contentType && contentType.includes("application/json")) {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.details || "Failed to transcribe audio";
        } else {
          errorMessage = await response.text();
        }
        
        console.error("Transcription error:", errorMessage);
        throw new Error(errorMessage);
      }
      
      // Parse the successful response
      const data = await response.json();
      console.log("Transcription successful, received:", data);
      
      setTranscript(data.text);
      
      // Automatically save the transcript to the session
      await saveTranscript(data.text);
      
    } catch (err) {
      console.error("Process audio error:", err);
      
      // Handle different types of errors with more specific messages
      let errorMessage = "Failed to process audio";
      let errorAdvice = "You can still manually type your transcript in the text area below.";
      
      if (err instanceof Error) {
        // Check for specific error messages
        if (err.message.includes("Invalid file format") || err.message.includes("format")) {
          errorMessage = "Audio format not supported";
          errorAdvice = "Try recording again with a different browser or device, or manually type your transcript.";
        } else if (err.message.includes("network") || err.message.includes("connection")) {
          errorMessage = "Network error during audio processing";
          errorAdvice = "Check your internet connection and try again, or manually type your transcript.";
        } else if (err.message.includes("transcribe")) {
          errorMessage = "Transcription service error";
          errorAdvice = "The speech-to-text service encountered an issue. Please manually type your transcript.";
        }
      }
      
      // Show a more informative error toast
      toast({
        title: "Transcription Failed",
        description: (
          <div className="space-y-1">
            <p className="font-medium">{errorMessage}</p>
            <p className="text-xs">{errorAdvice}</p>
          </div>
        ),
        variant: "destructive",
      });
      
      // Set an empty transcript to enable manual entry
      if (!transcript) {
        setTranscript("");
      }
    } finally {
      setIsProcessing(false);
    }
  };
  
  // Save transcript to the server
  const saveTranscript = async (text: string = transcript) => {
    if (!sessionId) return;
    
    setIsSavingTranscript(true);
    
    try {
      const response = await fetch(`/api/prepared-speech-sessions/${sessionId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          transcript: text,
          endTime: true,
          duration: recordingTime || null 
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save transcript");
      }
      
      toast({
        title: "Transcript saved",
        description: "Your speech transcript has been saved successfully",
      });
      
      // Refresh the session data
      queryClient.invalidateQueries({ queryKey: [`/api/prepared-speech-sessions/${sessionId}`] });
      
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to save transcript",
        variant: "destructive",
      });
    } finally {
      setIsSavingTranscript(false);
    }
  };
  
  // Submit for feedback
  const submitForFeedback = async () => {
    if (!sessionId) return;
    
    setIsSubmittingForFeedback(true);
    
    try {
      const response = await fetch(`/api/prepared-speech-sessions/${sessionId}/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to generate feedback");
      }
      
      toast({
        title: "Feedback generated",
        description: "IB rubric-based feedback has been generated for your speech",
      });
      
      // Close the dialog
      setShowSubmitDialog(false);
      
      // Switch to the feedback tab
      setActiveTab("feedback");
      
      // Refresh the session data to get the feedback
      queryClient.invalidateQueries({ queryKey: [`/api/prepared-speech-sessions/${sessionId}`] });
      
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to generate feedback",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingForFeedback(false);
    }
  };
  
  // Start a discussion session
  const startDiscussion = async () => {
    if (!sessionId) return;
    
    try {
      const response = await fetch(`/api/discussion-sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ preparedSpeechId: sessionId }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        
        // If a discussion session already exists, navigate to it
        if (errorData.discussionSessionId) {
          navigate(`/discussion/${errorData.discussionSessionId}`);
          return;
        }
        
        throw new Error(errorData.error || "Failed to create discussion session");
      }
      
      const data = await response.json();
      navigate(`/discussion/${data.session.id}`);
      
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to start discussion session",
        variant: "destructive",
      });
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
            The prepared speech session ID is missing
          </p>
          <Button 
            variant="outline" 
            className="mt-4"
            onClick={() => navigate("/literary-extracts")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Literary Extracts
          </Button>
        </div>
      </div>
    );
  }
  
  if (isLoading) {
    return (
      <div className="container py-10">
        <div className="flex flex-col items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="mt-4 text-muted-foreground">Loading session data...</p>
        </div>
      </div>
    );
  }
  
  if (isError || !sessionData) {
    return (
      <div className="container py-10">
        <div className="flex flex-col items-center justify-center text-center">
          <h2 className="text-2xl font-bold">Error Loading Session</h2>
          <p className="text-muted-foreground mt-2">
            {error instanceof Error ? error.message : "Failed to load session data"}
          </p>
          <div className="flex gap-4 mt-4">
            <Button 
              variant="outline"
              onClick={() => navigate("/literary-extracts")}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Literary Extracts
            </Button>
            <Button
              onClick={() => queryClient.invalidateQueries({ queryKey: [`/api/prepared-speech-sessions/${sessionId}`] })}
            >
              Try Again
            </Button>
          </div>
        </div>
      </div>
    );
  }
  
  const { session, extract, feedback } = sessionData;
  console.log("Extracted feedback:", feedback, typeof feedback);
  // Fix the issue with the recording button being disabled
  // The feedback might be undefined, but hasFeedback logic treats it as truthy
  const hasFeedback = feedback !== null && feedback !== undefined;
  const hasRecordedSpeech = session.transcript !== null;
  
  return (
    <div className="container py-6">
      <div className="flex flex-col gap-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center">
            <Button 
              variant="ghost" 
              size="sm"
              onClick={() => navigate("/literary-extracts")}
              className="mr-2"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-2xl font-bold tracking-tight">Prepared Speech</h1>
          </div>
          <div className="flex gap-2">
            {hasRecordedSpeech && !hasFeedback && (
              <Button 
                variant="outline" 
                onClick={() => setShowSubmitDialog(true)}
              >
                <Award className="mr-2 h-4 w-4" />
                Submit for Feedback
              </Button>
            )}
            {hasFeedback && (
              <Button 
                variant="outline"
                onClick={startDiscussion}
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                Start Discussion
              </Button>
            )}
          </div>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid grid-cols-3">
                <TabsTrigger value="extract">Literary Extract</TabsTrigger>
                <TabsTrigger value="planning">Planning</TabsTrigger>
                <TabsTrigger value="feedback" disabled={!hasFeedback}>Feedback</TabsTrigger>
              </TabsList>
              
              <TabsContent value="extract" className="mt-4">
                <Card>
                  <CardHeader>
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle>{extract.title}</CardTitle>
                        <CardDescription>
                          by {extract.author} • From "{extract.bookTitle}"
                          {extract.pageReference && ` • Page ${extract.pageReference}`}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="prose prose-sm max-w-none dark:prose-invert">
                      <pre className="relative p-0 m-0 overflow-auto bg-transparent border-0 whitespace-pre-wrap font-sans text-base leading-normal">
                        {extract.content.split('\n').map((line, index) => (
                          <div key={index} className="flex">
                            <span className="w-6 inline-block text-right mr-2 select-none text-black dark:text-white">
                              {index + 1}
                            </span>
                            <span className="text-black dark:text-white">{line}</span>
                          </div>
                        ))}
                      </pre>
                    </div>
                    
                    {(extract.themes || extract.characters || extract.literaryDevices) && (
                      <>
                        <Separator className="my-4" />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {extract.themes && extract.themes.length > 0 && (
                            <div>
                              <h4 className="text-sm font-semibold mb-1">Themes</h4>
                              <div className="flex flex-wrap gap-1">
                                {extract.themes.map((theme, index) => (
                                  <Badge key={index} variant="outline" className="text-xs">
                                    {theme}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {extract.characters && extract.characters.length > 0 && (
                            <div>
                              <h4 className="text-sm font-semibold mb-1">Characters</h4>
                              <div className="flex flex-wrap gap-1">
                                {extract.characters.map((character, index) => (
                                  <Badge key={index} variant="outline" className="text-xs">
                                    {character}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {extract.literaryDevices && extract.literaryDevices.length > 0 && (
                            <div>
                              <h4 className="text-sm font-semibold mb-1">Literary Devices</h4>
                              <div className="flex flex-wrap gap-1">
                                {extract.literaryDevices.map((device, index) => (
                                  <Badge key={index} variant="outline" className="text-xs">
                                    {device}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
              
              <TabsContent value="planning" className="mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Planning Notes</CardTitle>
                    <CardDescription>
                      Take notes to plan your speech about the literary extract
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Textarea
                      placeholder="Write your planning notes here..."
                      className="min-h-[300px]"
                      value={planningNotes}
                      onChange={(e) => setPlanningNotes(e.target.value)}
                    />
                  </CardContent>
                  <CardFooter className="flex justify-end">
                    <Button onClick={handleSavePlanningNotes}>
                      <Save className="mr-2 h-4 w-4" />
                      Save Notes
                    </Button>
                  </CardFooter>
                </Card>
              </TabsContent>
              
              <TabsContent value="feedback" className="mt-4">
                {!hasFeedback ? (
                  <Card>
                    <CardHeader>
                      <CardTitle>Feedback Not Available</CardTitle>
                      <CardDescription>
                        Record your speech and submit it for feedback first
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="text-center py-10">
                      <p>No feedback available yet. Record your speech and submit it for evaluation.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <Card className="mb-6">
                      <CardHeader>
                        <CardTitle>IB Assessment Feedback</CardTitle>
                        <CardDescription>
                          Based on IB English B Individual Oral criteria
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-6">
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <div className="font-medium">Criterion A: Language</div>
                              <Badge variant="outline" className="bg-primary/10">
                                {feedback?.languageScore ?? 0}/10
                              </Badge>
                            </div>
                            <Progress 
                              value={feedback?.languageScore ? (feedback?.languageScore / 10) * 100 : 0} 
                              className="h-2 mb-2" 
                            />
                            <p className="text-sm text-muted-foreground">{feedback?.languageFeedback}</p>
                          </div>
                          
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <div className="font-medium">Criterion B: Message</div>
                              <Badge variant="outline" className="bg-primary/10">
                                {feedback?.messageScore}/10
                              </Badge>
                            </div>
                            <Progress 
                              value={feedback?.messageScore ? (feedback?.messageScore / 10) * 100 : 0} 
                              className="h-2 mb-2" 
                            />
                            <p className="text-sm text-muted-foreground">{feedback?.messageFeedback}</p>
                          </div>
                          
                          {feedback?.overallFeedback && (
                            <div>
                              <h3 className="font-medium mb-2">Overall Assessment</h3>
                              <p className="text-sm">{feedback?.overallFeedback}</p>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {feedback?.strengthsAndWeaknesses && (
                        <Card>
                          <CardHeader>
                            <CardTitle>Strengths & Weaknesses</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-4">
                              <div>
                                <h3 className="font-medium text-green-600 dark:text-green-400 mb-2">Strengths</h3>
                                <ul className="list-disc list-inside space-y-1">
                                  {feedback?.strengthsAndWeaknesses.strengths.map((strength, index) => (
                                    <li key={index} className="text-sm">{strength}</li>
                                  ))}
                                </ul>
                              </div>
                              
                              <div>
                                <h3 className="font-medium text-red-600 dark:text-red-400 mb-2">Areas for Improvement</h3>
                                <ul className="list-disc list-inside space-y-1">
                                  {feedback?.strengthsAndWeaknesses.weaknesses.map((weakness, index) => (
                                    <li key={index} className="text-sm">{weakness}</li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      )}
                      
                      {feedback?.improvementSuggestions && feedback?.improvementSuggestions.length > 0 && (
                        <Card>
                          <CardHeader>
                            <CardTitle>Improvement Suggestions</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <ul className="list-disc list-inside space-y-2">
                              {feedback?.improvementSuggestions.map((suggestion, index) => (
                                <li key={index} className="text-sm">{suggestion}</li>
                              ))}
                            </ul>
                          </CardContent>
                        </Card>
                      )}
                    </div>
                    
                    {feedback?.modelAnswer && (
                      <Card className="mt-6">
                        <CardHeader>
                          <CardTitle>Model Answer Example</CardTitle>
                          <CardDescription>
                            An example of how to approach this extract effectively
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <div className="prose prose-sm max-w-none dark:prose-invert">
                            {feedback?.modelAnswer}
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </>
                )}
              </TabsContent>
            </Tabs>
          </div>
          
          <div>
            <Card>
              <CardHeader>
                <CardTitle>Recording & Transcript</CardTitle>
                <CardDescription>
                  Record your 3-4 minute speech about the literary extract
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
                        onClick={startRecording} // Directly start recording instead of showing dialog
                        disabled={hasFeedback || isProcessing}
                      >
                        <MicIcon className="mr-2 h-4 w-4" />
                        Start Recording
                      </Button>
                    ) : (
                      <Button 
                        variant="destructive"
                        className="flex-1"
                        onClick={stopRecording}
                        disabled={isProcessing}
                      >
                        <StopCircle className="mr-2 h-4 w-4" />
                        Stop Recording
                      </Button>
                    )}
                    
                    {isProcessing && (
                      <div className="flex items-center ml-2">
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span className="text-sm">Processing audio...</span>
                      </div>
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
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">Transcript:</p>
                        <Badge variant={audioBlob ? "default" : "outline"} className="text-xs">
                          {audioBlob ? "Auto-transcribed" : "Manual entry available"}
                        </Badge>
                      </div>
                      {transcript && (
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => saveTranscript()}
                          disabled={isSavingTranscript || hasFeedback}
                        >
                          {isSavingTranscript ? (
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
                    <div className="mb-2 text-xs text-muted-foreground flex items-center">
                      <Info className="w-3 h-3 mr-1" />
                      {audioBlob ? 
                        "You can edit this transcript if needed before saving." : 
                        "You can manually type your speech transcript here if recording doesn't work."}
                    </div>
                    <Textarea
                      placeholder={audioBlob ? 
                        "Your speech transcript will appear here after recording..." : 
                        "Type your speech transcript here if auto-transcription isn't working..."}
                      className="min-h-[200px] text-sm"
                      value={transcript}
                      onChange={(e) => setTranscript(e.target.value)}
                      disabled={hasFeedback}
                    />
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex-col items-start gap-2">
                <div className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Lightbulb className="h-4 w-4 mt-0.5 flex-shrink-0" />
                  <p>Your recorded speech should be 3-4 minutes long and address the main themes and literary devices in the extract.</p>
                </div>
              </CardFooter>
            </Card>
          </div>
        </div>
      </div>
      
      {/* Submit for Feedback Dialog */}
      <Dialog open={showSubmitDialog} onOpenChange={setShowSubmitDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit for Feedback</DialogTitle>
            <DialogDescription>
              Your speech will be analyzed based on IB English B Individual Oral criteria
            </DialogDescription>
          </DialogHeader>
          
          <div className="py-2">
            <p className="text-sm mb-4">
              Are you sure you want to submit your speech for feedback? This will:
            </p>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li>Analyze your speech against IB assessment criteria</li>
              <li>Provide detailed feedback on language use and message content</li>
              <li>Identify strengths and areas for improvement</li>
              <li>Create a model answer for reference</li>
            </ul>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowSubmitDialog(false)}
            >
              Cancel
            </Button>
            <Button 
              disabled={isSubmittingForFeedback}
              onClick={submitForFeedback}
            >
              {isSubmittingForFeedback ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating Feedback...
                </>
              ) : (
                <>
                  <Award className="mr-2 h-4 w-4" />
                  Submit for Feedback
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Microphone Permission Dialog */}
      <Dialog open={showPermissionDialog} onOpenChange={setShowPermissionDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Microphone Access Needed</DialogTitle>
            <DialogDescription>
              To record your speech, please allow microphone access when prompted
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-2">
            <div className="flex flex-col space-y-2">
              <h3 className="text-sm font-medium">How to enable microphone access:</h3>
              <ol className="list-decimal list-inside space-y-1 text-sm pl-2">
                <li>Look for the camera/microphone icon in your browser's address bar</li>
                <li>Click it and select "Allow" for microphone access</li>
                <li>If you don't see the prompt, check your browser settings</li>
                <li>Make sure your microphone is properly connected to your device</li>
              </ol>
            </div>
            
            <div className="rounded-md bg-blue-50 p-4 dark:bg-blue-900/20">
              <div className="flex">
                <div className="flex-shrink-0">
                  <Info className="h-5 w-5 text-blue-400" />
                </div>
                <div className="ml-3">
                  <p className="text-sm text-blue-700 dark:text-blue-200">
                    Your audio will be processed securely and only used for transcription purposes.
                  </p>
                </div>
              </div>
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowPermissionDialog(false)}
            >
              Cancel
            </Button>
            <Button 
              onClick={() => {
                startRecording();
                setShowPermissionDialog(false);
              }}
            >
              <MicIcon className="mr-2 h-4 w-4" />
              Start Recording
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}