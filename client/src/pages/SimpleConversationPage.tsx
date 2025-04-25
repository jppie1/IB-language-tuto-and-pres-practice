import { useState } from "react";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import SimpleConversationSection from "@/components/SimpleConversationSection";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default function SimpleConversationPage() {
  const [_, setLocation] = useLocation();
  const [apiKey, setApiKey] = useState(sessionStorage.getItem('openai-api-key') || '');
  const [topic, setTopic] = useState('');
  const [difficultyLevel, setDifficultyLevel] = useState('intermediate');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSetupDone, setIsSetupDone] = useState(false);
  
  // Quick topics for testing
  const quickTopics = [
    "Environmental Conservation",
    "Technology and Society",
    "Global Healthcare Issues",
    "Cultural Traditions",
    "Modern Education Systems"
  ];
  
  const validateAndStart = async () => {
    if (!apiKey) {
      setValidationError("Please enter your OpenAI API key");
      return;
    }
    
    if (!topic) {
      setValidationError("Please enter or select a conversation topic");
      return;
    }
    
    setIsValidating(true);
    setValidationError(null);
    
    try {
      const response = await fetch('/api/validate-api-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ apiKey }),
      });
      
      const data = await response.json();
      
      if (data.valid) {
        // Store API key in session storage
        sessionStorage.setItem('openai-api-key', apiKey);
        
        // Proceed to conversation
        setIsSetupDone(true);
      } else {
        setValidationError("Invalid API key. Please check and try again.");
      }
    } catch (error) {
      setValidationError("Error validating API key. Please try again.");
      console.error(error);
    } finally {
      setIsValidating(false);
    }
  };
  
  // For returning to home
  const handleDone = () => {
    setLocation("/");
  };
  
  if (isSetupDone) {
    return (
      <div className="min-h-screen flex flex-col bg-secondary-100 font-sans text-secondary-900 antialiased">
        <Header timer="" onSettingsClick={() => {}} />
        
        <main className="flex-grow py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <SimpleConversationSection 
              apiKey={apiKey}
              topic={topic}
              difficultyLevel={difficultyLevel}
              onEndConversation={handleDone}
            />
          </div>
        </main>
        
        <Footer />
      </div>
    );
  }
  
  return (
    <div className="min-h-screen flex flex-col bg-secondary-100 font-sans text-secondary-900 antialiased">
      <Header timer="" onSettingsClick={() => {}} />
      
      <main className="flex-grow py-6">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Card className="w-full">
            <CardHeader>
              <CardTitle>Simple Conversation Mode</CardTitle>
              <CardDescription>
                This mode uses a simplified recording approach for more reliable conversations
              </CardDescription>
            </CardHeader>
            
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="apiKey">OpenAI API Key</Label>
                <Input
                  id="apiKey"
                  type="password"
                  placeholder="sk-..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
                <p className="text-sm text-muted-foreground">
                  Your API key is stored locally and never sent to our servers
                </p>
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="topic">Conversation Topic</Label>
                <Input
                  id="topic"
                  placeholder="Enter a topic for the conversation"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="difficultyLevel">Difficulty Level</Label>
                <Select value={difficultyLevel} onValueChange={setDifficultyLevel}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select difficulty level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beginner">Beginner (SL)</SelectItem>
                    <SelectItem value="intermediate">Intermediate (SL/HL)</SelectItem>
                    <SelectItem value="advanced">Advanced (HL)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {validationError && (
                <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                  {validationError}
                </div>
              )}
              
              <div className="pt-4">
                <Label>Quick Topics</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {quickTopics.map((quickTopic) => (
                    <Button
                      key={quickTopic}
                      variant="outline"
                      size="sm"
                      onClick={() => setTopic(quickTopic)}
                    >
                      {quickTopic}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
            
            <CardFooter className="flex justify-between">
              <Button 
                variant="outline" 
                onClick={() => setLocation("/")}
              >
                Back to Home
              </Button>
              <Button 
                onClick={validateAndStart}
                disabled={isValidating || !apiKey || !topic}
              >
                {isValidating ? "Validating..." : "Start Conversation"}
              </Button>
            </CardFooter>
          </Card>
        </div>
      </main>
      
      <Footer />
    </div>
  );
}