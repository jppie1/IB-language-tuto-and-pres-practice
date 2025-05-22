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
  AlertTriangle,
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
  RefreshCw,
  X,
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
  
  // Get query parameters directly from URL 
  const editTranscript = window.location.href.includes('editTranscript=true');
  const discussionIdMatch = window.location.href.match(/discussionId=(\d+)/);
  const discussionId = discussionIdMatch ? parseInt(discussionIdMatch[1], 10) : null;
  
  // Difficulty level for discussion questions
  const [difficultyLevel, setDifficultyLevel] = useState<'b1' | 'b2'>('b2'); // Default to B2 (Normal)
  
  // Track active discussion session ID
  const [discSessionId, setDiscSessionId] = useState<number | null>(discussionId);
  
  // Set initial active tab based on query params - if editTranscript is true,
  // automatically open the transcript tab
  const [activeTab, setActiveTab] = useState(editTranscript ? "transcript" : "extract");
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
      // Reset any existing recording state
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
      
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
          if (mediaRecorderRef.current.stream) {
            mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
          }
        } catch (e) {
          console.log("Error cleaning up previous recorder:", e);
        }
      }
      
      audioChunksRef.current = [];
      setAudioBlob(null);
      console.log("Requesting microphone access...");
      
      // Check for browser compatibility
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast({
          title: "Browser Not Supported",
          description: "Your browser doesn't support audio recording. Please try Chrome or Firefox.",
          variant: "destructive",
        });
        return;
      }
      
      // Check for MediaRecorder support
      if (typeof MediaRecorder === 'undefined') {
        toast({
          title: "Browser Not Supported",
          description: "Your browser doesn't support MediaRecorder API. Please try Chrome or Firefox.",
          variant: "destructive",
        });
        return;
      }
      
      // Detect if we're on iPad/mobile for better compatibility
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const isMobile = /iPad|iPhone|iPod|Android/i.test(navigator.userAgent);
      
      // Use the simplest audio constraints, especially for mobile devices
      const constraints = { audio: true };
      console.log(`Device type: ${isIOS ? 'iOS' : isMobile ? 'Mobile' : 'Desktop'}`);
      console.log("Requesting microphone with constraints:", JSON.stringify(constraints));
      
      let stream: MediaStream | undefined;
      try {
        // Request microphone access
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        console.log("Microphone access granted successfully!");
        
        // Log track information for debugging
        const tracks = stream.getTracks();
        console.log(`Obtained ${tracks.length} tracks from getUserMedia`);
        tracks.forEach((track, i) => {
          console.log(`Track ${i}: kind=${track.kind}, enabled=${track.enabled}, readyState=${track.readyState}, label=${track.label}`);
        });
        
        if (tracks.length === 0 || !tracks.some(track => track.kind === 'audio')) {
          throw new Error("No audio track obtained from microphone");
        }
        
        // Determine the best supported mime type
        let mimeType = "";
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          console.log("Using audio/webm;codecs=opus format");
          mimeType = 'audio/webm;codecs=opus';
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
          console.log("Using audio/webm format");
          mimeType = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          console.log("Using audio/mp4 format");
          mimeType = 'audio/mp4';
        } else {
          console.log("No specific audio format supported, using browser default");
        }
        
        // Create MediaRecorder with better options
        let options: MediaRecorderOptions = { 
          audioBitsPerSecond: 128000 // Higher quality audio
        };
        
        if (mimeType) {
          options.mimeType = mimeType;
        }
        
        console.log("Creating MediaRecorder with options:", options);
        mediaRecorderRef.current = new MediaRecorder(stream, options);
        
        // Set up event handlers
        mediaRecorderRef.current.ondataavailable = (event) => {
          console.log(`Data available: ${event.data.size} bytes`);
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };
        
        mediaRecorderRef.current.onstop = async () => {
          console.log(`MediaRecorder stopped with ${audioChunksRef.current.length} chunks`);
          
          // Stop all tracks to release the microphone
          if (stream) {
            stream.getTracks().forEach((track: MediaStreamTrack) => {
              console.log(`Stopping ${track.kind} track`);
              track.stop();
            });
          }
          
          // Create and process audio blob
          if (audioChunksRef.current.length > 0) {
            console.log(`Processing ${audioChunksRef.current.length} audio chunks`);
            const audioBlob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
            console.log(`Created audio blob: ${audioBlob.size} bytes, type: ${mimeType || 'audio/webm'}`);
            setAudioBlob(audioBlob);
            
            // Process the recording
            await processAudio(audioBlob);
          } else {
            console.warn("No audio chunks recorded");
            toast({
              title: "Recording Error",
              description: "No audio was recorded. Please check your microphone and try again.",
              variant: "destructive",
            });
          }
        };
        
        mediaRecorderRef.current.onerror = (event) => {
          console.error('MediaRecorder error:', event);
          toast({
            title: "Recording Error",
            description: "An error occurred during recording. Please try again.",
            variant: "destructive",
          });
        };
        
        // Start recording with a shorter time slice for more frequent updates
        console.log("Starting MediaRecorder with 100ms timeslice");
        mediaRecorderRef.current.start(100);
        setIsRecording(true);
        setRecordingTime(0);
        
        // Start timer
        recordingIntervalRef.current = window.setInterval(() => {
          setRecordingTime((prev) => prev + 1);
        }, 1000);
        
      } catch (err: unknown) {
        // Clean up any partially established resources
        if (stream) {
          stream.getTracks().forEach((track: MediaStreamTrack) => track.stop());
        }
        
        console.error("Microphone access error:", err);
        
        // Check if this is a permission problem
        const error = err as Error; // Type assertion for better error handling
        if (error.name === 'NotAllowedError' || 
            error.name === 'PermissionDeniedError' ||
            (error.message && (
              error.message.includes('permission') || 
              error.message.includes('denied')
            ))) {
          setShowPermissionDialog(true);
          
          // Special message for iPad users
          const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
          const description = isIOS ? 
            "iPad detected: Please check Safari settings and allow microphone access. See the dialog for detailed steps." :
            "Please allow microphone access in your browser to record speech.";
            
          toast({
            title: "Microphone Permission Required",
            description,
            variant: "destructive",
          });
        } else {
          toast({
            title: "Microphone Access Error",
            description: error instanceof Error 
              ? error.message 
              : "Failed to access microphone. Please check your device settings.",
            variant: "destructive",
          });
        }
      }
    } catch (err) {
      console.error("Unexpected recording error:", err);
      toast({
        title: "Recording Error",
        description: "An unexpected error occurred. Please try again or use manual transcript entry.",
        variant: "destructive",
      });
    }
  };
  
  // Stop recording speech
  const stopRecording = () => {
    console.log("Stopping recording...");
    
    // Clear the recording timer first
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
    
    // Stop the MediaRecorder if it exists and is active
    if (mediaRecorderRef.current) {
      try {
        console.log(`Current recorder state: ${mediaRecorderRef.current.state}`);
        
        // If it's still recording, stop it
        if (mediaRecorderRef.current.state === "recording") {
          console.log("Requesting final data and stopping recorder...");
          // Request the final data chunk before stopping
          mediaRecorderRef.current.requestData();
          mediaRecorderRef.current.stop();
        }
        
        // Release all tracks/microphone access
        if (mediaRecorderRef.current.stream) {
          console.log("Releasing microphone tracks...");
          mediaRecorderRef.current.stream.getTracks().forEach((track) => {
            console.log(`Stopping track: ${track.kind} (${track.readyState})`);
            track.stop();
          });
        }
      } catch (error) {
        console.error("Error during recorder cleanup:", error);
      }
    }
    
    // Update UI state
    setIsRecording(false);
    console.log("Recording stopped");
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
      
      // Check if we came from discussion page (via query parameters)
      if (editTranscript && discussionId) {
        toast({
          title: "Transcript Saved",
          description: "Your transcript has been saved. Returning to discussion.",
        });
        
        // Wait a moment to show the toast before navigating
        setTimeout(() => {
          navigate(`/discussion/${discussionId}`);
        }, 1500);
      } 
      // Regular case - not coming from discussion page
      else if (!feedback) {
        toast({
          title: "Transcript Saved",
          description: "Your transcript has been saved. You can now submit it for feedback.",
        });
        // If no feedback yet, suggest the next step by showing submit dialog
        setShowSubmitDialog(true);
      } else {
        toast({
          title: "Transcript Updated",
          description: "Your speech transcript has been updated successfully",
        });
      }
      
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
        title: "Feedback Generated",
        description: "IB rubric-based feedback has been generated for your speech",
      });
      
      // Close the dialog
      setShowSubmitDialog(false);
      
      // Switch to the feedback tab
      setActiveTab("feedback");
      
      // Refresh the session data to get the feedback
      queryClient.invalidateQueries({ queryKey: [`/api/prepared-speech-sessions/${sessionId}`] });
      
      // Show a more prominent toast guiding them to the next step
      setTimeout(() => {
        toast({
          title: "Ready for Discussion Phase",
          description: "Click the 'Start Discussion' button to begin the follow-up discussion questions.",
        });
      }, 2000);
      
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
  
  // Function to refresh session data
  const fetchSession = async (id: number) => {
    try {
      const response = await fetch(`/api/prepared-speech-sessions/${id}`);
      const data = await response.json();
      return data.session;
    } catch (error) {
      console.error("Error fetching session:", error);
      return null;
    }
  };

  // Check for a stored discussion ID on component mount
  useEffect(() => {
    const storedDiscussionId = localStorage.getItem('lastDiscussionId');
    if (storedDiscussionId) {
      setDiscSessionId(parseInt(storedDiscussionId, 10));
    }
  }, []);

  // End the current discussion session
  const endDiscussion = async () => {
    // Check for active discussion ID - first try the state, then localStorage, then the URL parameter
    let activeDiscId = discSessionId;
    
    if (!activeDiscId) {
      const storedId = localStorage.getItem('lastDiscussionId');
      if (storedId) {
        activeDiscId = parseInt(storedId, 10);
      }
    }
    
    if (!activeDiscId && discussionId) {
      activeDiscId = discussionId;
    }
    
    if (!activeDiscId) {
      toast({
        title: "No active discussion",
        description: "There is no active discussion to end.",
        variant: "destructive",
      });
      return;
    }
    
    try {
      // Try to end the discussion session
      const response = await fetch(`/api/discussion-sessions/${activeDiscId}/end`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
      });
      
      if (response.ok) {
        toast({
          title: "Discussion Ended",
          description: "The discussion session has been completed.",
        });
        // Force refresh the current session data
        if (sessionId) {
          // Use query client to invalidate and refetch the session data
          queryClient.invalidateQueries({ queryKey: [`/api/prepared-speech-sessions/${sessionId}`] });
        }
        setDiscSessionId(null);
      } else {
        throw new Error("Failed to end discussion session");
      }
    } catch (err) {
      console.error("Error ending discussion:", err);
      
      let errorMessage = "Failed to end discussion session";
      if (err instanceof Error) {
        errorMessage = err.message;
      }
      
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    }
  };

  // Start a discussion session
  const startDiscussion = async () => {
    if (!sessionId) return;
    
    try {
      if (!session.transcript) {
        toast({
          title: "Transcript Required",
          description: "Please record or manually type your transcript before starting the discussion.",
          variant: "destructive",
        });
        return;
      }
      
      const response = await fetch(`/api/discussion-sessions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          preparedSpeechId: sessionId,
          difficultyLevel: difficultyLevel 
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        
        // If a discussion session already exists, navigate to it
        if (errorData.discussionSessionId) {
          toast({
            title: "Discussion Already Started",
            description: "Redirecting to your existing discussion session",
          });
          navigate(`/discussion/${errorData.discussionSessionId}`);
          return;
        }
        
        throw new Error(errorData.error || "Failed to create discussion session");
      }
      
      const data = await response.json();
      // Save the discussion session ID both in state and localStorage
      setDiscSessionId(data.session.id);
      localStorage.setItem('lastDiscussionId', data.session.id.toString());
      toast({
        title: "Success!",
        description: `Discussion session created with ${difficultyLevel === 'b1' ? 'B1 (Easy)' : 'B2 (Normal)'} difficulty. Starting discussion...`,
      });
      // Navigate in the same tab
      navigate(`/discussion/${data.session.id}`);
      
    } catch (err) {
      console.error("Error starting discussion:", err);
      
      let errorMessage = "Failed to start discussion session";
      if (err instanceof Error) {
        errorMessage = err.message;
      }
      
      toast({
        title: "Error",
        description: errorMessage,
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
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                <div className="flex items-center gap-2 bg-background/50 rounded-lg p-2 border">
                  <div className="flex items-center">
                    <span className="text-sm font-medium">Difficulty:</span>
                    <Dialog>
                      <DialogTrigger asChild>
                        <Info className="h-4 w-4 ml-1 text-muted-foreground hover:text-primary cursor-pointer" />
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                          <DialogTitle>Difficulty Levels</DialogTitle>
                          <DialogDescription>
                            Choose the appropriate difficulty level for the discussion questions:
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-2">
                            <h3 className="font-medium">B1 (Easy)</h3>
                            <p className="text-sm text-muted-foreground">Simpler vocabulary and sentence structures. Suitable for intermediate English speakers. Questions will be more direct and easier to understand.</p>
                          </div>
                          <div className="space-y-2">
                            <h3 className="font-medium">B2 (Normal)</h3>
                            <p className="text-sm text-muted-foreground">More varied vocabulary and complex questions. Suitable for upper-intermediate English speakers. Questions will explore deeper literary analysis.</p>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                  <div className="flex border rounded-md overflow-hidden">
                    <button 
                      onClick={() => setDifficultyLevel('b1')}
                      className={`px-3 py-1 text-xs font-medium ${difficultyLevel === 'b1' 
                        ? 'bg-primary text-primary-foreground' 
                        : 'bg-muted hover:bg-muted/80'}`}
                    >
                      B1 (Easy)
                    </button>
                    <button 
                      onClick={() => setDifficultyLevel('b2')}
                      className={`px-3 py-1 text-xs font-medium ${difficultyLevel === 'b2' 
                        ? 'bg-primary text-primary-foreground' 
                        : 'bg-muted hover:bg-muted/80'}`}
                    >
                      B2 (Normal)
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={startDiscussion}
                    className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-md flex items-center gap-2"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Start Discussion Phase
                  </button>
                  

                </div>
              </div>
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
                        className="flex-1 solid-green-button"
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
                    {editTranscript && discussionId ? (
                      <div className="mb-3 p-3 rounded-md bg-amber-50 border border-amber-200 dark:bg-amber-900/20 dark:border-amber-800">
                        <div className="flex items-center gap-2 mb-1">
                          <Info className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <p className="font-medium text-sm text-amber-800 dark:text-amber-300">
                            Adding transcript for discussion
                          </p>
                        </div>
                        <p className="text-xs text-amber-700 dark:text-amber-400 mb-2">
                          Enter your speech transcript below and click "Save Transcript" when done.
                          You'll automatically return to your discussion afterwards.
                        </p>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => {
                            if (discussionId) {
                              navigate(`/discussion/${discussionId}`);
                            }
                          }}
                          className="text-xs"
                        >
                          <ArrowLeft className="h-3 w-3 mr-1" />
                          Return to Discussion Without Saving
                        </Button>
                      </div>
                    ) : (
                      <div className="mb-2 text-xs text-muted-foreground flex items-center">
                        <Info className="w-3 h-3 mr-1" />
                        {audioBlob ? 
                          "You can edit this transcript if needed before saving." : 
                          "You can manually type your speech transcript here if recording doesn't work."}
                      </div>
                    )}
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
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl flex items-center">
              <MicIcon className="mr-2 h-5 w-5 text-red-500" />
              Microphone Access Required
            </DialogTitle>
            <DialogDescription>
              To record your speech for the IB English B exercise, your browser needs microphone access permission.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-5 py-4">
            <div className="rounded-md bg-amber-50 p-4 border border-amber-200">
              <h3 className="font-semibold text-amber-800 mb-2 flex items-center">
                <AlertTriangle className="h-5 w-5 mr-2" />
                Browser Permission Blocked
              </h3>
              <p className="text-sm text-amber-700 mb-2">
                It looks like microphone access was denied or is currently blocked by your browser.
              </p>
            </div>
            
            <div className="flex flex-col space-y-3">
              <h3 className="text-sm font-medium">How to enable microphone access:</h3>
              
              <div className="border rounded-md p-3 bg-slate-50">
                <h4 className="font-medium mb-1">Chrome / Edge</h4>
                <ol className="list-decimal list-inside space-y-1 text-sm pl-2 text-gray-700">
                  <li>Look for the <span className="font-medium">🔒 padlock</span> or <span className="font-medium">🎤 microphone</span> icon in the address bar</li>
                  <li>Click it and select <span className="font-medium">"Site settings"</span></li>
                  <li>Change microphone permission to <span className="font-medium">"Allow"</span></li>
                  <li>Refresh this page and try again</li>
                </ol>
              </div>
              
              <div className="border rounded-md p-3 bg-slate-50">
                <h4 className="font-medium mb-1">Firefox</h4>
                <ol className="list-decimal list-inside space-y-1 text-sm pl-2 text-gray-700">
                  <li>Look for the <span className="font-medium">ⓘ info</span> icon in the address bar</li>
                  <li>Click <span className="font-medium">"Connection Secure"</span> then <span className="font-medium">"More Information"</span></li>
                  <li>Go to <span className="font-medium">"Permissions"</span> and update the microphone setting</li>
                  <li>Refresh this page and try again</li>
                </ol>
              </div>
              
              <div className="border rounded-md p-3 bg-blue-50">
                <h4 className="font-medium mb-1">iPad / iPhone</h4>
                <ol className="list-decimal list-inside space-y-1 text-sm pl-2 text-gray-700">
                  <li>Tap the <span className="font-medium">🔒 padlock</span> or <span className="font-medium">aA</span> icon in the address bar</li>
                  <li>Look for <span className="font-medium">"Website Settings"</span> or microphone icon</li>
                  <li>Change microphone permission to <span className="font-medium">"Allow"</span></li>
                  <li>If that doesn't work, go to <span className="font-medium">Settings → Safari → Camera & Microphone Access</span></li>
                  <li>Refresh this page and try the recording again</li>
                </ol>
              </div>
            </div>
            
            <div className="rounded-md bg-blue-50 p-4 border border-blue-100">
              <div className="flex">
                <div className="flex-shrink-0">
                  <Info className="h-5 w-5 text-blue-500" />
                </div>
                <div className="ml-3">
                  <h4 className="text-sm font-medium text-blue-800">iPad Users: Manual Transcript Option</h4>
                  <p className="text-sm text-blue-700 mt-1">
                    <strong>If microphone still doesn't work:</strong> You can practice by speaking your speech out loud, then manually type what you said in the transcript box below. This works just as well for getting AI feedback!
                  </p>
                </div>
              </div>
            </div>
          </div>
          
          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button 
              variant="outline" 
              className="w-full sm:w-auto"
              onClick={() => setShowPermissionDialog(false)}
            >
              <X className="mr-2 h-4 w-4" />
              Close This Dialog
            </Button>
            
            <div className="flex gap-2 w-full sm:w-auto">
              <Button 
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  window.location.reload();
                }}
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh Page
              </Button>
              
              <Button 
                variant="default"
                className="flex-1"
                onClick={() => {
                  startRecording();
                  setShowPermissionDialog(false);
                }}
              >
                <MicIcon className="mr-2 h-4 w-4" />
                Try Again
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}