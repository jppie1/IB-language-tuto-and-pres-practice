import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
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
import { 
  ArrowLeft, 
  RefreshCw, 
  Loader2, 
  Send, 
  Mic, 
  MicOff, 
  Book, 
  BookOpen,
  MessageSquare 
} from "lucide-react";

interface Question {
  id: number;
  sessionId: number;
  question: string;
}

interface Exchange {
  id: number;
  sessionId: number;
  question: string;
  response: string | null;
  transcript: string | null;
  timestamp: string;
  isAI?: boolean;
  isUser?: boolean;
}

interface DiscussionSession {
  id: number;
  preparedSpeechId: number;
  startTime: string;
  endTime: string | null;
  duration: number | null;
}

export default function SimpleDiscussionPage() {
  const [, params] = useRoute("/simple-discussion/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const sessionId = params?.id ? parseInt(params.id) : null;
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // State variables
  const [discussionSession, setDiscussionSession] = useState<DiscussionSession | null>(null);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [transcript, setTranscript] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingResponse, setIsSendingResponse] = useState(false);
  const [preparedSpeechId, setPreparedSpeechId] = useState<number | null>(null);
  const [userResponse, setUserResponse] = useState("");
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [extractInfo, setExtractInfo] = useState<{ title: string; author: string } | null>(null);

  // Auto-scroll to bottom when messages are added
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [exchanges]);

  // Load initial data
  useEffect(() => {
    if (!sessionId) return;
    
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/discussion-sessions/${sessionId}`);
        if (response.ok) {
          const data = await response.json();
          console.log("Loaded discussion data:", data);
          
          // Set session info
          if (data.session) {
            setDiscussionSession(data.session);
          }
          
          // Process exchanges
          if (data.exchanges) {
            // Create formatted exchanges
            const formattedExchanges = data.exchanges.map((exchange: Exchange) => {
              let parsedQuestion = exchange.question;
              
              // Try to parse JSON questions (they sometimes come in JSON format)
              try {
                const questionObj = JSON.parse(exchange.question);
                if (questionObj.question) {
                  parsedQuestion = questionObj.question;
                }
              } catch (err) {
                // If parsing fails, use the original question
                console.log("Not a JSON question, using original string");
              }
              
              return {
                ...exchange,
                question: parsedQuestion,
                isAI: true,
                response: exchange.response || null
              };
            });
            
            // Sort by ID to ensure order
            formattedExchanges.sort((a: Exchange, b: Exchange) => a.id - b.id);
            setExchanges(formattedExchanges);
            
            // Set current question index based on which questions have responses
            const lastUnansweredIndex = formattedExchanges.findIndex(ex => !ex.response);
            if (lastUnansweredIndex >= 0) {
              setCurrentQuestionIndex(lastUnansweredIndex);
            } else if (formattedExchanges.length > 0) {
              setCurrentQuestionIndex(formattedExchanges.length - 1);
            }
          }
          
          // Set prepared speech info
          if (data.preparedSpeech) {
            setPreparedSpeechId(data.preparedSpeech.id);
            if (data.preparedSpeech.transcript) {
              setTranscript(data.preparedSpeech.transcript);
            }
          }
          
          // Get extract info
          if (data.extract) {
            setExtractInfo({
              title: data.extract.title,
              author: data.extract.author
            });
          }
        } else {
          toast({
            title: "Error",
            description: "Failed to load discussion data",
            variant: "destructive"
          });
        }
      } catch (error) {
        console.error("Error loading data:", error);
        toast({
          title: "Error",
          description: "Failed to load discussion data",
          variant: "destructive"
        });
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchData();
  }, [sessionId, toast]);

  // Update transcript and regenerate questions
  const saveAndRegenerateQuestions = async () => {
    if (!sessionId || !preparedSpeechId) {
      toast({
        title: "Error",
        description: "Missing session information",
        variant: "destructive"
      });
      return;
    }
    
    if (!transcript.trim()) {
      toast({
        title: "Error",
        description: "Please enter a transcript",
        variant: "destructive"
      });
      return;
    }
    
    setIsSaving(true);
    
    try {
      // 1. Update transcript
      const updateResponse = await fetch(`/api/prepared-speech-sessions/${preparedSpeechId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          transcript: transcript.trim()
        })
      });
      
      if (!updateResponse.ok) {
        throw new Error("Failed to update transcript");
      }
      
      // 2. Regenerate questions
      toast({
        title: "Regenerating questions",
        description: "Please wait while we generate new questions..."
      });
      
      const regenerateResponse = await fetch(`/api/discussion-sessions/${sessionId}/regenerate-questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });
      
      if (!regenerateResponse.ok) {
        throw new Error("Failed to regenerate questions");
      }
      
      // 3. Reload data
      const refreshResponse = await fetch(`/api/discussion-sessions/${sessionId}`);
      if (refreshResponse.ok) {
        const data = await refreshResponse.json();
        if (data.exchanges) {
          // Process exchanges
          const formattedExchanges = data.exchanges.map((exchange: Exchange) => {
            let parsedQuestion = exchange.question;
            
            // Try to parse JSON questions
            try {
              const questionObj = JSON.parse(exchange.question);
              if (questionObj.question) {
                parsedQuestion = questionObj.question;
              }
            } catch (err) {
              // Not a JSON question
            }
            
            return {
              ...exchange,
              question: parsedQuestion,
              isAI: true,
              response: exchange.response || null
            };
          });
          
          formattedExchanges.sort((a: Exchange, b: Exchange) => a.id - b.id);
          setExchanges(formattedExchanges);
          setCurrentQuestionIndex(0);
          
          toast({
            title: "Success",
            description: `Generated ${data.exchanges.length} new questions.`
          });
        }
      }
    } catch (error) {
      console.error("Error:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };
  
  // Submit response to the current question
  const submitResponse = async () => {
    if (!sessionId || !userResponse.trim() || currentQuestionIndex >= exchanges.length) {
      return;
    }
    
    const currentExchange = exchanges[currentQuestionIndex];
    
    setIsSendingResponse(true);
    
    try {
      const response = await fetch(`/api/discussion-exchanges/${currentExchange.id}/response`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          response: userResponse.trim(),
          transcript: userResponse.trim() // Using the same for both to simplify
        })
      });
      
      if (!response.ok) {
        throw new Error("Failed to submit response");
      }
      
      // Update local state
      const updatedExchanges = [...exchanges];
      updatedExchanges[currentQuestionIndex] = {
        ...updatedExchanges[currentQuestionIndex],
        response: userResponse.trim(),
        transcript: userResponse.trim()
      };
      
      setExchanges(updatedExchanges);
      setUserResponse("");
      
      // Move to next question if available
      if (currentQuestionIndex < exchanges.length - 1) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
      }
      
      toast({
        title: "Response submitted",
        description: "Your response has been recorded.",
      });
    } catch (error) {
      console.error("Error submitting response:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to submit response",
        variant: "destructive"
      });
    } finally {
      setIsSendingResponse(false);
    }
  };
  
  return (
    <div className="container py-6">
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Discussion Session</CardTitle>
              <CardDescription>
                {extractInfo ? (
                  <span>
                    Discussing "{extractInfo.title}" by {extractInfo.author}
                  </span>
                ) : (
                  <span>Literary discussion based on your prepared speech</span>
                )}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => sessionId && setLocation(`/discussion/${sessionId}`)}
                size="sm"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Discussion
              </Button>
              <Button
                variant="outline"
                onClick={() => setLocation("/")}
                size="sm"
              >
                Back to Home
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="md:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <BookOpen className="mr-2 h-5 w-5" />
                Prepared Speech
              </CardTitle>
            </CardHeader>
            <CardContent className="max-h-[300px] overflow-y-auto">
              {transcript ? (
                <div className="text-sm whitespace-pre-wrap">
                  {transcript}
                </div>
              ) : (
                <div className="text-sm text-muted-foreground italic">
                  No transcript available.
                </div>
              )}
            </CardContent>
            <CardFooter>
              <Button 
                onClick={saveAndRegenerateQuestions} 
                variant="secondary"
                size="sm"
                className="w-full"
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Update Transcript & Questions
              </Button>
            </CardFooter>
          </Card>
        </div>
        
        <div className="md:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle className="flex items-center">
                  <MessageSquare className="mr-2 h-5 w-5" />
                  Discussion with AI Teacher
                </CardTitle>
                {exchanges.length > 0 && (
                  <div className="text-sm text-muted-foreground">
                    Question {currentQuestionIndex + 1} of {exchanges.length}
                  </div>
                )}
              </div>
            </CardHeader>
            
            <CardContent>
              {isLoading ? (
                <div className="flex justify-center items-center min-h-[300px]">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : (
                <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2">
                  {/* Welcome message */}
                  <div className="flex items-start gap-2.5">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="flex flex-col w-full p-4 border border-muted rounded-lg bg-background">
                      <div className="text-sm font-semibold">AI English Teacher</div>
                      <p className="text-sm">
                        Thank you for your prepared speech on the literary extract. I'd like to ask you some follow-up questions to explore your analysis further. Let's discuss the themes, characters, and literary devices in more depth.
                      </p>
                    </div>
                  </div>
                  
                  {/* Show all exchanges */}
                  {exchanges.map((exchange, index) => (
                    <div key={exchange.id} className="space-y-4">
                      {/* Teacher question */}
                      <div className="flex items-start gap-2.5">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground">
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <div 
                          className={`flex flex-col w-full p-4 border rounded-lg ${index === currentQuestionIndex ? 'border-primary bg-primary/5' : 'border-muted bg-background'}`}
                        >
                          <div className="flex justify-between items-center mb-1">
                            <div className="text-sm font-semibold">AI English Teacher</div>
                            <div className="text-xs text-muted-foreground">Question {index + 1}</div>
                          </div>
                          <p className="text-sm">{exchange.question}</p>
                        </div>
                      </div>
                      
                      {/* Student response (if exists) */}
                      {exchange.response && (
                        <div className="flex items-start gap-2.5 pl-6">
                          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-secondary text-secondary-foreground">
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                              <circle cx="12" cy="7" r="4"></circle>
                              <path d="M5 22V17C5 15.8954 5.89543 15 7 15H17C18.1046 15 19 15.8954 19 17V22"></path>
                            </svg>
                          </div>
                          <div className="flex flex-col w-full p-4 border border-muted rounded-lg bg-secondary/5">
                            <div className="text-sm font-semibold mb-1">You</div>
                            <p className="text-sm">{exchange.response}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  
                  {exchanges.length === 0 && (
                    <div className="flex items-start gap-2.5">
                      <div className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground opacity-50">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div className="flex flex-col w-full p-4 border border-muted rounded-lg bg-background/50">
                        <div className="text-sm font-semibold">AI English Teacher</div>
                        <p className="text-sm text-muted-foreground">
                          I need to analyze your prepared speech before I can generate discussion questions. If you've already provided a transcript, try updating it and regenerating questions.
                        </p>
                      </div>
                    </div>
                  )}
                  
                  {/* Reference for scrolling to bottom */}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </CardContent>
            
            {/* Response input */}
            {exchanges.length > 0 && currentQuestionIndex < exchanges.length && !exchanges[currentQuestionIndex].response && (
              <CardFooter className="flex flex-col gap-3">
                <Textarea
                  placeholder="Type your response here..."
                  value={userResponse}
                  onChange={(e) => setUserResponse(e.target.value)}
                  className="resize-none w-full"
                  rows={3}
                />
                <div className="flex justify-between w-full">
                  <div className="text-xs text-muted-foreground">
                    Answer question {currentQuestionIndex + 1} of {exchanges.length}.
                  </div>
                  <Button 
                    onClick={submitResponse} 
                    disabled={isSendingResponse || !userResponse.trim()}
                  >
                    {isSendingResponse ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="mr-2 h-4 w-4" />
                        Send Response
                      </>
                    )}
                  </Button>
                </div>
              </CardFooter>
            )}
            
            {/* If all questions are answered */}
            {exchanges.length > 0 && exchanges.every(ex => ex.response) && (
              <CardFooter>
                <div className="w-full text-center p-4 bg-muted/20 rounded-lg">
                  <p className="font-medium mb-2">Discussion Complete!</p>
                  <p className="text-sm text-muted-foreground mb-4">
                    You've answered all the questions in this discussion.
                  </p>
                  <Button 
                    onClick={saveAndRegenerateQuestions}
                    variant="outline"
                    className="mx-auto"
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Generate New Questions
                  </Button>
                </div>
              </CardFooter>
            )}
          </Card>
        </div>
      </div>
      
      {/* Transcript editor when needed */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Edit Transcript</CardTitle>
          <CardDescription>
            Update your prepared speech transcript to generate more relevant discussion questions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Enter your transcript here..."
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            className="min-h-[150px]"
          />
        </CardContent>
        <CardFooter>
          <Button 
            onClick={saveAndRegenerateQuestions} 
            disabled={isSaving || !transcript.trim()}
            className="ml-auto"
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Save & Generate Questions
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}