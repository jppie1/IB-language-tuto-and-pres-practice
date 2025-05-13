import { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useRoute } from "wouter";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft, Save } from "lucide-react";
import { queryClient } from "@/lib/queryClient";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DirectTranscriptPage() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [, params] = useRoute("/direct-transcript/:preparedSpeechId/:discussionId");
  const [transcript, setTranscript] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [extractTitle, setExtractTitle] = useState("");
  
  const preparedSpeechId = params?.preparedSpeechId ? parseInt(params.preparedSpeechId, 10) : null;
  const discussionId = params?.discussionId ? parseInt(params.discussionId, 10) : null;
  
  // Load prepared speech info
  useEffect(() => {
    const loadPreparedSpeechInfo = async () => {
      if (!preparedSpeechId) return;
      
      try {
        const response = await fetch(`/api/prepared-speech-sessions/${preparedSpeechId}`);
        if (response.ok) {
          const data = await response.json();
          if (data.extract?.title) {
            setExtractTitle(data.extract.title);
          }
          if (data.session?.transcript) {
            setTranscript(data.session.transcript);
          }
        }
      } catch (error) {
        console.error("Error loading prepared speech info:", error);
      } finally {
        setLoadingInfo(false);
      }
    };
    
    loadPreparedSpeechInfo();
  }, [preparedSpeechId]);
  
  // Save transcript and regenerate questions
  const saveTranscript = async () => {
    if (!preparedSpeechId || !discussionId || !transcript.trim()) {
      toast({
        title: "Error",
        description: "Missing required information",
        variant: "destructive"
      });
      return;
    }
    
    setIsSaving(true);
    
    try {
      // 1. Save transcript to prepared speech
      const saveResponse = await fetch(`/api/prepared-speech-sessions/${preparedSpeechId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          transcript: transcript.trim()
        })
      });
      
      if (!saveResponse.ok) {
        const errorData = await saveResponse.json();
        throw new Error(errorData.error || "Failed to save transcript");
      }
      
      // 2. Regenerate questions
      const regenerateResponse = await fetch(`/api/discussion-sessions/${discussionId}/regenerate-questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        }
      });
      
      if (!regenerateResponse.ok) {
        throw new Error("Failed to regenerate questions");
      }
      
      // 3. Navigate back to discussion
      toast({
        title: "Success!",
        description: "Transcript saved and questions updated successfully."
      });
      
      // 4. Navigate back to the discussion page
      queryClient.invalidateQueries({ queryKey: ["/api/discussion-sessions", discussionId] });
      setLocation(`/discussion/${discussionId}`);
      
    } catch (error) {
      console.error("Error saving transcript:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "An unexpected error occurred",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };
  
  // Validation
  if (!preparedSpeechId || !discussionId) {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Invalid Parameters</CardTitle>
            <CardDescription>Missing required information to add transcript.</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button onClick={() => setLocation("/")}>Go Home</Button>
          </CardFooter>
        </Card>
      </div>
    );
  }
  
  return (
    <div className="container py-10">
      <Card className="max-w-3xl mx-auto">
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Add Transcript</CardTitle>
              <CardDescription>
                Enter your prepared speech transcript to generate discussion questions
                {extractTitle ? ` for "${extractTitle}"` : ""}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLocation(`/discussion/${discussionId}`)}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Discussion
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-md border border-amber-200 dark:border-amber-800">
              <h3 className="text-sm font-medium text-amber-800 dark:text-amber-300 mb-2">
                Instructions
              </h3>
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Please enter your prepared speech transcript below. This will be used to generate 
                relevant discussion questions based on the content. Include as much detail as possible
                for better results.
              </p>
            </div>
            
            <Textarea
              placeholder="Enter your prepared speech transcript here..."
              className="min-h-[300px]"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
            />
          </div>
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button 
            variant="outline"
            onClick={() => setLocation(`/discussion/${discussionId}`)}
          >
            Cancel
          </Button>
          <Button
            onClick={saveTranscript}
            disabled={isSaving || !transcript.trim()}
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save & Generate Questions
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}