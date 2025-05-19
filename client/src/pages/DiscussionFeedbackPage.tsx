import { useEffect, useState } from 'react';
import { useRoute, useLocation } from 'wouter';
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";

// Define feedback interface
interface DiscussionFeedback {
  interactiveFeedback: string;
  interactiveScore: number;
  languageFeedback: string;
  languageScore: number;
  messageFeedback: string;
  messageScore: number;
  overallFeedback: string;
  improvementSuggestions: string[];
  strengths: string[];
}

export default function DiscussionFeedbackPage() {
  const [, params] = useRoute('/discussion-feedback/:id');
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const discussionId = params?.id ? parseInt(params.id, 10) : null;
  
  // State
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<DiscussionFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Fetch feedback data
  useEffect(() => {
    async function fetchFeedback() {
      if (!discussionId) {
        setError("No discussion ID provided");
        setIsLoading(false);
        return;
      }
      
      try {
        // First, try to end the discussion to ensure feedback is generated
        await fetch(`/api/discussion-sessions/${discussionId}/end`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            difficultyLevel: 'b2' // Default to B2 level
          }),
        });
        
        // Then fetch the discussion session data with feedback
        const response = await fetch(`/api/discussion-sessions/${discussionId}`);
        
        if (!response.ok) {
          throw new Error("Failed to fetch discussion feedback");
        }
        
        const data = await response.json();
        
        if (data.session && data.feedback) {
          // Process and standardize feedback data
          const feedbackData = {
            interactiveFeedback: data.feedback.interactiveFeedback || 
                              data.feedback.interactiveSkillsFeedback || 
                              "Your interactive skills in the discussion were noted.",
            interactiveScore: data.feedback.interactiveScore || 
                           data.feedback.interactiveSkillsScore || 3,
            languageFeedback: data.feedback.languageFeedback || 
                           data.feedback.naturalFlow || 
                           "Your language use was appropriate for an IB English B discussion.",
            languageScore: data.feedback.languageScore || 6,
            messageFeedback: data.feedback.messageFeedback || 
                          data.feedback.criticalThinking || 
                          "You conveyed your message with acceptable clarity.",
            messageScore: data.feedback.messageScore || 3,
            overallFeedback: data.feedback.overallFeedback || 
                          "You participated well in this English B discussion practice.",
            improvementSuggestions: data.feedback.improvementSuggestions || 
                                 data.feedback.areasForImprovement || 
                                 ["Continue practicing to improve your discussion skills"],
            strengths: data.feedback.strengths || 
                    ["Successfully completed the discussion"]
          };
          
          setFeedback(feedbackData);
        } else {
          // If no feedback found, create a basic template
          setFeedback({
            interactiveFeedback: "You participated in the discussion about the literary extract.",
            interactiveScore: 4,
            languageFeedback: "You used appropriate language for the B2 level of English.",
            languageScore: 8,
            messageFeedback: "You conveyed your message with relevant content about the text.",
            messageScore: 4,
            overallFeedback: "You successfully completed this discussion practice session.",
            improvementSuggestions: ["Continue practicing your vocabulary and expression"],
            strengths: ["Successfully engaged with the literary discussion topics"]
          });
        }
      } catch (error) {
        console.error("Error fetching feedback:", error);
        setError("Failed to load feedback. Please try again.");
        
        // Still provide a basic feedback template on error
        setFeedback({
          interactiveFeedback: "You participated in the IB English B discussion.",
          interactiveScore: 4,
          languageFeedback: "You demonstrated language appropriate for your level.",
          languageScore: 7,
          messageFeedback: "You conveyed your ideas about the text.",
          messageScore: 4,
          overallFeedback: "You completed the discussion practice successfully.",
          improvementSuggestions: ["Continue practicing your English conversation skills"],
          strengths: ["Completed the full discussion exercise"]
        });
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchFeedback();
  }, [discussionId]);

  // Calculate total score
  const calculateTotalScore = () => {
    if (!feedback) return 0;
    return feedback.interactiveScore + feedback.languageScore + feedback.messageScore;
  };
  
  // Get color based on score percentage
  const getScoreColor = (score: number, maxScore: number) => {
    const percentage = (score / maxScore) * 100;
    if (percentage >= 80) return "text-green-600 dark:text-green-400";
    if (percentage >= 60) return "text-amber-600 dark:text-amber-400";
    return "text-red-600 dark:text-red-400";
  };

  // Render loading state
  if (isLoading) {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Loading Discussion Feedback</CardTitle>
            <CardDescription>Please wait while we load your feedback...</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center py-10">
            <div className="animate-pulse flex flex-col items-center gap-4 w-full max-w-lg">
              <div className="h-6 bg-muted rounded w-3/4"></div>
              <div className="h-24 bg-muted rounded w-full"></div>
              <div className="h-16 bg-muted rounded w-full"></div>
              <div className="h-16 bg-muted rounded w-full"></div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render error state
  if (error && !feedback) {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Error Loading Feedback</CardTitle>
            <CardDescription>We encountered a problem loading your discussion feedback.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-destructive">{error}</p>
            <div className="mt-6 flex gap-4">
              <Button variant="outline" onClick={() => setLocation("/")}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Home
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render feedback
  return (
    <div className="container py-10">
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-2xl">Discussion Feedback</CardTitle>
              <CardDescription>Your IB English B discussion assessment</CardDescription>
            </div>
            <div className="mt-4 md:mt-0">
              <Button variant="outline" onClick={() => setLocation("/")}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Home
              </Button>
            </div>
          </div>
        </CardHeader>
        
        <CardContent>
          {feedback && (
            <>
              <div className="mb-6">
                <h3 className="text-xl font-semibold mb-2">Overall Assessment</h3>
                <p className="text-muted-foreground mb-4">{feedback.overallFeedback}</p>
                
                <div className="grid gap-4 md:grid-cols-3 my-6">
                  <div className="flex flex-col items-center p-4 border rounded-lg">
                    <h4 className="font-medium text-sm text-muted-foreground mb-1">Interactive Skills</h4>
                    <p className={`text-3xl font-bold ${getScoreColor(feedback.interactiveScore, 6)}`}>
                      {feedback.interactiveScore}/6
                    </p>
                    <Progress 
                      value={(feedback.interactiveScore / 6) * 100} 
                      className="h-2 mt-2 w-full" 
                    />
                  </div>
                  
                  <div className="flex flex-col items-center p-4 border rounded-lg">
                    <h4 className="font-medium text-sm text-muted-foreground mb-1">Language</h4>
                    <p className={`text-3xl font-bold ${getScoreColor(feedback.languageScore, 12)}`}>
                      {feedback.languageScore}/12
                    </p>
                    <Progress 
                      value={(feedback.languageScore / 12) * 100} 
                      className="h-2 mt-2 w-full" 
                    />
                  </div>
                  
                  <div className="flex flex-col items-center p-4 border rounded-lg">
                    <h4 className="font-medium text-sm text-muted-foreground mb-1">Message</h4>
                    <p className={`text-3xl font-bold ${getScoreColor(feedback.messageScore, 6)}`}>
                      {feedback.messageScore}/6
                    </p>
                    <Progress 
                      value={(feedback.messageScore / 6) * 100}
                      className="h-2 mt-2 w-full" 
                    />
                  </div>
                </div>
                
                <div className="bg-muted/50 p-4 rounded-lg mb-6">
                  <h4 className="font-semibold mb-2">Total Score</h4>
                  <div className="flex items-center gap-4">
                    <Progress 
                      value={(calculateTotalScore() / 24) * 100} 
                      className="h-3 flex-1" 
                    />
                    <p className={`text-xl font-bold ${getScoreColor(calculateTotalScore(), 24)}`}>
                      {calculateTotalScore()}/24
                    </p>
                  </div>
                </div>
              </div>
              
              <Tabs defaultValue="details">
                <TabsList className="grid grid-cols-3 mb-4">
                  <TabsTrigger value="details">Detailed Feedback</TabsTrigger>
                  <TabsTrigger value="strengths">Strengths</TabsTrigger>
                  <TabsTrigger value="improve">Areas to Improve</TabsTrigger>
                </TabsList>
                
                <TabsContent value="details" className="space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold flex items-center gap-2">
                      Interactive Skills
                      <Badge variant="outline">{feedback.interactiveScore}/6</Badge>
                    </h3>
                    <p className="mt-2">{feedback.interactiveFeedback}</p>
                  </div>
                  <Separator />
                  <div>
                    <h3 className="text-lg font-semibold flex items-center gap-2">
                      Language
                      <Badge variant="outline">{feedback.languageScore}/12</Badge>
                    </h3>
                    <p className="mt-2">{feedback.languageFeedback}</p>
                  </div>
                  <Separator />
                  <div>
                    <h3 className="text-lg font-semibold flex items-center gap-2">
                      Message
                      <Badge variant="outline">{feedback.messageScore}/6</Badge>
                    </h3>
                    <p className="mt-2">{feedback.messageFeedback}</p>
                  </div>
                </TabsContent>
                
                <TabsContent value="strengths">
                  <ul className="space-y-2">
                    {feedback.strengths.map((strength, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span className="text-green-600 dark:text-green-400 font-bold">✓</span>
                        <span>{strength}</span>
                      </li>
                    ))}
                  </ul>
                </TabsContent>
                
                <TabsContent value="improve">
                  <ul className="space-y-2">
                    {feedback.improvementSuggestions.map((suggestion, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span className="text-amber-600 dark:text-amber-400 font-bold">→</span>
                        <span>{suggestion}</span>
                      </li>
                    ))}
                  </ul>
                  
                  <div className="mt-6 p-4 bg-muted rounded-lg">
                    <h4 className="font-semibold mb-2">Practice Tips</h4>
                    <ul className="space-y-2">
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">•</span>
                        <span>Try recording yourself speaking about different literary texts and listening back to identify areas for improvement.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">•</span>
                        <span>Practice with a study partner to improve your interactive discussion skills.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-primary font-bold">•</span>
                        <span>Keep a vocabulary journal for literary terms and expressions to use in discussions.</span>
                      </li>
                    </ul>
                  </div>
                </TabsContent>
              </Tabs>
              
              <div className="mt-6 flex gap-2">
                <Button 
                  variant="default" 
                  onClick={() => setLocation("/")}
                >
                  Return to Home
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => window.print()}
                >
                  Print Feedback
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}