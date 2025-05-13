import { useState, useEffect } from "react";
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
import { ArrowLeft, RefreshCw, Loader2 } from "lucide-react";

interface Question {
  id: number;
  sessionId: number;
  question: string;
}

export default function SimpleDiscussionPage() {
  const [, params] = useRoute("/simple-discussion/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const sessionId = params?.id ? parseInt(params.id) : null;

  const [questions, setQuestions] = useState<Question[]>([]);
  const [transcript, setTranscript] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [preparedSpeechId, setPreparedSpeechId] = useState<number | null>(null);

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
          
          if (data.session && data.exchanges) {
            setQuestions(data.exchanges.map((exchange: any) => ({
              id: exchange.id,
              sessionId: exchange.sessionId,
              question: exchange.question
            })));
          }
          
          if (data.preparedSpeech) {
            setPreparedSpeechId(data.preparedSpeech.id);
            if (data.preparedSpeech.transcript) {
              setTranscript(data.preparedSpeech.transcript);
            }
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
          setQuestions(data.exchanges.map((exchange: any) => ({
            id: exchange.id,
            sessionId: exchange.sessionId,
            question: exchange.question
          })));
          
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
  
  return (
    <div className="container py-10">
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Simple Discussion Interface</CardTitle>
              <CardDescription>
                View and update discussion questions
              </CardDescription>
            </div>
            <Button
              variant="outline"
              onClick={() => setLocation("/")}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Home
            </Button>
          </div>
        </CardHeader>
      </Card>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Transcript</CardTitle>
            <CardDescription>
              Enter or update your prepared speech transcript
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="Enter your transcript here..."
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              className="min-h-[300px]"
            />
          </CardContent>
          <CardFooter>
            <Button 
              onClick={saveAndRegenerateQuestions} 
              disabled={isSaving || !transcript.trim()}
              className="w-full"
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
        
        <Card>
          <CardHeader>
            <CardTitle>Discussion Questions</CardTitle>
            <CardDescription>
              These questions are based on your transcript
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center items-center min-h-[300px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : questions.length > 0 ? (
              <div className="space-y-4">
                {questions.map((question, index) => (
                  <div 
                    key={question.id} 
                    className="p-4 bg-muted/20 rounded-md"
                  >
                    <div className="font-medium mb-1">Question {index + 1}</div>
                    <p>{question.question}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center p-10 text-muted-foreground">
                <p>No questions available.</p>
                <p className="text-sm mt-2">Enter a transcript and click "Save & Generate Questions"</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}