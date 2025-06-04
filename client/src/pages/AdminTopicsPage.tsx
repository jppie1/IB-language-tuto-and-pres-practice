import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export default function AdminTopicsPage() {
  const [topicName, setTopicName] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!topicName.trim() || !description.trim()) {
      toast({
        title: "Error",
        description: "Topic name and description are required",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const questionList = questions
        .split('\n')
        .map(q => q.trim())
        .filter(q => q.length > 0);

      await apiRequest('POST', '/api/custom-topics', {
        name: topicName,
        description: description,
        questions: questionList
      });

      toast({
        title: "Success",
        description: `Topic "${topicName}" added successfully. Students can now see it.`
      });

      // Clear form
      setTopicName("");
      setDescription("");
      setQuestions("");

    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add topic. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container max-w-2xl mx-auto py-8">
      <Card>
        <CardHeader>
          <CardTitle>Add Custom Topic for Students</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="topicName">Topic Name</Label>
              <Input
                id="topicName"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="e.g., Climate Change Discussion"
                required
              />
            </div>

            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what students should discuss about this topic"
                required
              />
            </div>

            <div>
              <Label htmlFor="questions">Discussion Questions (one per line)</Label>
              <Textarea
                id="questions"
                value={questions}
                onChange={(e) => setQuestions(e.target.value)}
                placeholder="What are the main causes of climate change?
How can individuals help reduce their carbon footprint?
What role should governments play in environmental protection?"
                rows={6}
              />
            </div>

            <Button 
              type="submit" 
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? "Adding Topic..." : "Add Topic for Students"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}