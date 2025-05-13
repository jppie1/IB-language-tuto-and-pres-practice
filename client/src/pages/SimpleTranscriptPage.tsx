import { useState, useEffect } from "react";
import { useLocation, useRoute } from "wouter";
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
import { Loader2, ArrowLeft } from "lucide-react";
import { queryClient } from "@/lib/queryClient";

export default function SimpleTranscriptPage() {
  const [, params] = useRoute("/simple-transcript/:discussionId");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const [transcript, setTranscript] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [preparedSpeechId, setPreparedSpeechId] = useState<number | null>(null);
  
  const discussionId = params?.discussionId ? parseInt(params.discussionId) : null;
  
  // Fetch discussion data to get the prepared speech ID
  useEffect(() => {
    const fetchDiscussionData = async () => {
      if (!discussionId) return;
      
      try {
        const response = await fetch(`/api/discussion-sessions/${discussionId}`);
        if (response.ok) {
          const data = await response.json();
          if (data.preparedSpeech?.id) {
            setPreparedSpeechId(data.preparedSpeech.id);
            
            // Set transcript if it exists
            if (data.preparedSpeech.transcript) {
              setTranscript(data.preparedSpeech.transcript);
            }
          }
        }
      } catch (error) {
        console.error("Error fetching discussion data:", error);
      }
    };
    
    fetchDiscussionData();
  }, [discussionId]);
  
  const handleSave = async () => {
    if (!discussionId || !preparedSpeechId) {
      toast({
        title: "Error",
        description: "Missing required information. Please try refreshing the page.",
        variant: "destructive"
      });
      return;
    }
    
    setIsSaving(true);
    
    try {
      // 1. Save the transcript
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
        throw new Error("Failed to save transcript");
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
      
      // 3. Invalidate queries - use force flag to ensure immediate refetch
      await queryClient.invalidateQueries({ 
        queryKey: ["/api/discussion-sessions", discussionId],
        refetchType: 'all' 
      });
      
      toast({
        title: "Success",
        description: "Transcript saved and questions updated. Please refresh the page if questions don't appear.",
      });
      
      // Short delay to allow refetch to complete
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Navigate back to discussion
      setLocation(`/discussion/${discussionId}`);
      
    } catch (error) {
      console.error("Error saving transcript:", error);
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
      <Card className="max-w-3xl mx-auto">
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Add Transcript</CardTitle>
              <CardDescription>
                Enter your prepared speech transcript to generate discussion questions
              </CardDescription>
            </div>
            <Button 
              variant="outline" 
              onClick={() => discussionId ? setLocation(`/discussion/${discussionId}`) : setLocation("/")}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Enter your prepared speech transcript here..."
            className="min-h-[300px]"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
          />
        </CardContent>
        <CardFooter className="flex justify-end space-x-2">
          <Button 
            variant="outline" 
            onClick={() => discussionId ? setLocation(`/discussion/${discussionId}`) : setLocation("/")}
          >
            Cancel
          </Button>
          <Button 
            onClick={handleSave}
            disabled={isSaving || !transcript.trim()}
          >
            {isSaving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              "Save & Update Questions"
            )}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}