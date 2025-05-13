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
  AlertCircle,
} from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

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
  feedback: DiscussionFeedback | null;
  preparedSpeech: PreparedSpeechSession | null;
  extract: LiteraryExtract | null;
}

// Main component
export default function DiscussionPage() {
  // Hooks - all defined at the top level
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/discussion/:id");
  const [showTranscriptInput, setShowTranscriptInput] = useState(false);
  const [manualTranscript, setManualTranscript] = useState("");
  const [isSavingTranscript, setIsSavingTranscript] = useState(false);
  const [currentExchangeIndex, setCurrentExchangeIndex] = useState(0);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [showEndDialog, setShowEndDialog] = useState(false);
  
  // Get the session ID
  const sessionId = params?.id ? parseInt(params.id, 10) : null;

  // Fetch discussion data
  const { 
    data: discussionData, 
    isLoading, 
    isError, 
    error,
    refetch 
  } = useQuery<DiscussionResponse>({
    queryKey: ["/api/discussion-sessions", sessionId],
    enabled: !!sessionId,
  });
  
  // Debug logs
  useEffect(() => {
    if (isError) {
      console.error("Error loading discussion session:", error);
    }
    
    if (sessionId && !discussionData && !isLoading && !isError) {
      console.log("Session ID exists but no discussion data was returned:", sessionId);
    }
  }, [sessionId, discussionData, isLoading, isError, error]);
  
  // Initialize transcript when data loads
  useEffect(() => {
    if (discussionData?.preparedSpeech?.transcript) {
      console.log("Setting manual transcript from loaded data");
      setManualTranscript(discussionData.preparedSpeech.transcript);
    } else {
      console.log("No transcript found in loaded discussion data");
    }
  }, [discussionData?.preparedSpeech?.transcript]);
  
  // Loading state
  if (!sessionId) {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Invalid Session</CardTitle>
            <CardDescription>No discussion session ID provided.</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button onClick={() => setLocation("/")}>Go Home</Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  
  if (isLoading) {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Loading Discussion Session</CardTitle>
            <CardDescription>Please wait while we load your discussion...</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center py-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </CardContent>
        </Card>
      </div>
    );
  }
  
  if (isError) {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Error Loading Discussion</CardTitle>
            <CardDescription>We encountered an error loading your discussion session.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-red-500">
              {error instanceof Error ? error.message : "An unknown error occurred"}
            </p>
          </CardContent>
          <CardFooter className="flex gap-2">
            <Button onClick={() => setLocation("/")}>Go Home</Button>
            <Button 
              variant="outline" 
              onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] })}
            >
              Retry
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  
  // Safely destructure with fallbacks
  const session = discussionData?.session || { endTime: null };
  const exchanges = discussionData?.exchanges || [];
  const preparedSpeech = discussionData?.preparedSpeech || { id: 0, transcript: null, extractId: 0 };
  
  // Get current exchange
  const currentExchange = exchanges[currentExchangeIndex];
  
  // Function to save manually entered transcript
  const saveManualTranscript = async () => {
    // Validation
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
      
      // 1. Save the transcript to the prepared speech session
      const response = await fetch(`/api/prepared-speech-sessions/${preparedSpeech.id}`, {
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
      
      // 2. Re-generate discussion questions
      console.log("Regenerating questions for session", sessionId);
      
      const regenerateResponse = await fetch(`/api/discussion-sessions/${sessionId}/regenerate-questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });
      
      console.log("Regenerate response status:", regenerateResponse.status);
      
      // 3. Refresh the data and forcefully refetch
      await queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] });
      await refetch(); // Force immediate refetch
      
      // 4. Hide the transcript input
      setShowTranscriptInput(false);
      
      toast({
        title: regenerateResponse.ok ? "Success!" : "Transcript Saved",
        description: regenerateResponse.ok 
          ? "Your transcript was saved and discussion questions were updated."
          : "Your transcript was saved, but we couldn't update the questions. Try refreshing the page.",
        variant: "default"
      });
      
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
  
  // Function to end the session
  const endSession = async () => {
    if (!sessionId) return;
    
    setIsEndingSession(true);
    
    try {
      const response = await fetch(`/api/discussion-sessions/${sessionId}/end`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to end session");
      }
      
      queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] });
      
      toast({
        title: "Session Ended",
        description: "Your discussion session has been completed.",
      });
      
      setShowEndDialog(false);
    } catch (error) {
      console.error("Error ending session:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to end session",
        variant: "destructive"
      });
    } finally {
      setIsEndingSession(false);
    }
  };
  
  return (
    <div className="container py-10">
      <Card className="mb-6">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-2xl">Discussion Session</CardTitle>
              <CardDescription>
                Based on your prepared speech, let's have a discussion to deepen your understanding.
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="default"
                size="sm"
                onClick={() => discussionId && setLocation(`/ai-discussion/${discussionId}`)}
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                AI Teacher Discussion
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLocation("/")}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Home
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="col-span-1 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Session Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="text-sm font-medium mb-1">Status</h4>
                <div className="flex items-center">
                  {session.endTime ? (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Completed
                    </Badge>
                  ) : (
                    <Badge variant="default" className="gap-1">
                      <Clock className="h-3 w-3" />
                      In Progress
                    </Badge>
                  )}
                </div>
              </div>
              
              <div>
                <h4 className="text-sm font-medium mb-1">Literary Extract</h4>
                <p className="text-sm">
                  {discussionData?.extract?.title || "No extract information"}
                </p>
                {discussionData?.extract && (
                  <p className="text-xs text-muted-foreground">
                    By {discussionData.extract.author}
                  </p>
                )}
              </div>
              
              <div>
                <h4 className="text-sm font-medium mb-1">Questions</h4>
                <div className="flex items-center justify-between">
                  <p className="text-sm">
                    {exchanges.length} question{exchanges.length !== 1 ? "s" : ""}
                  </p>
                  <p className="text-sm">
                    {currentExchangeIndex + 1} of {exchanges.length}
                  </p>
                </div>
                <Progress 
                  value={((currentExchangeIndex + 1) / exchanges.length) * 100} 
                  className="h-2 mt-2" 
                />
              </div>
              
              {!session.endTime && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setShowEndDialog(true)}
                >
                  End Session & Get Feedback
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
        
        <div className="col-span-1 lg:col-span-2 space-y-4">
          {/* Question and Prepared Speech */}
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Question {currentExchangeIndex + 1}</CardTitle>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentExchangeIndex === 0}
                    onClick={() => setCurrentExchangeIndex(prev => Math.max(0, prev - 1))}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span className="sr-only">Previous</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentExchangeIndex >= exchanges.length - 1}
                    onClick={() => setCurrentExchangeIndex(prev => Math.min(exchanges.length - 1, prev + 1))}
                  >
                    <ArrowRight className="h-4 w-4" />
                    <span className="sr-only">Next</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Display the current question */}
              {isLoading ? (
                <div className="h-20 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : currentExchange?.question ? (
                <p className="text-lg font-medium mb-4">{currentExchange.question}</p>
              ) : (
                <div className="bg-muted/10 p-4 rounded-md mb-4 flex flex-col items-center justify-center text-center">
                  <p className="text-lg font-medium">No question available</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    There was an issue retrieving this question. You can try refreshing or moving to the next question.
                  </p>
                  <Button 
                    variant="outline" 
                    onClick={async () => {
                      try {
                        await refetch();
                        toast({
                          title: "Refreshed",
                          description: "Data has been refreshed."
                        });
                      } catch (err) {
                        toast({
                          title: "Error",
                          description: "Failed to refresh data.",
                          variant: "destructive"
                        });
                      }
                    }}
                    className="mt-4"
                    size="sm"
                  >
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Refresh
                  </Button>
                </div>
              )}
              
              <div className={`p-4 rounded-md mb-4 ${preparedSpeech.transcript ? 'bg-muted/50' : 'bg-red-50 dark:bg-red-900/20'}`}>
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-sm font-semibold">Your Prepared Speech (Excerpt)</h4>
                  <div className="flex items-center gap-2">
                    {!preparedSpeech.transcript && (
                      <Badge variant="destructive" className="text-xs">Missing</Badge>
                    )}
                    {preparedSpeech.transcript && (
                      <Button
                        variant="outline"
                        size="xs"
                        className="h-6 text-xs px-2"
                        onClick={async () => {
                          try {
                            const regenerateResponse = await fetch(`/api/discussion-sessions/${sessionId}/regenerate-questions`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" }
                            });
                            
                            if (!regenerateResponse.ok) {
                              throw new Error("Failed to regenerate questions");
                            }
                            
                            await refetch();
                            toast({
                              title: "Success",
                              description: "Questions have been regenerated."
                            });
                          } catch (error) {
                            toast({
                              title: "Error",
                              description: error instanceof Error ? error.message : "Failed to regenerate questions",
                              variant: "destructive"
                            });
                          }
                        }}
                      >
                        <RefreshCw className="h-3 w-3 mr-1" />
                        Regenerate Questions
                      </Button>
                    )}
                  </div>
                </div>
                
                {preparedSpeech.transcript ? (
                  <p className="text-sm italic">
                    {preparedSpeech.transcript.length > 200
                      ? preparedSpeech.transcript.substring(0, 200) + "..."
                      : preparedSpeech.transcript}
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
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
                        
                        {/* Simple textarea without complex nesting */}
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
                    {!showTranscriptInput && (
                      <div className="mt-2 flex gap-2">
                        <div className="flex flex-col gap-2">
                          <Button 
                            variant="default" 
                            size="sm"
                            onClick={() => {
                              // Navigate to the simplified transcript entry page
                              if (sessionId) {
                                setLocation(`/simple-transcript/${sessionId}`);
                              } else {
                                toast({
                                  title: "Error",
                                  description: "Could not find discussion session ID. Please refresh the page.",
                                  variant: "destructive"
                                });
                              }
                            }}
                          >
                            <Edit className="mr-2 h-4 w-4" />
                            Add Transcript Directly
                          </Button>
                          
                          <Button 
                            variant="secondary" 
                            size="sm"
                            onClick={() => {
                              // Navigate to the simplified discussion page
                              if (sessionId) {
                                setLocation(`/simple-discussion/${sessionId}`);
                              } else {
                                toast({
                                  title: "Error",
                                  description: "Could not find discussion session ID. Please refresh the page.",
                                  variant: "destructive"
                                });
                              }
                            }}
                          >
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Try Simplified Interface
                          </Button>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            // Clear form and refresh data
                            setShowTranscriptInput(false);
                            setManualTranscript("");
                            queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", sessionId] });
                          }}
                        >
                          <RefreshCw className="mr-2 h-4 w-4" />
                          Refresh
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
      
      {/* End Session Dialog */}
      <Dialog open={showEndDialog} onOpenChange={setShowEndDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End Discussion Session</DialogTitle>
            <DialogDescription>
              Are you sure you want to end this discussion session? Once ended, you'll receive feedback on your performance.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEndDialog(false)}>Cancel</Button>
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
                "End Session"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}