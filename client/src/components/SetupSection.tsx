import { useState, useEffect } from "react";
import { ibTopics } from "@/lib/ibTopics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useEnvironmentApiKey } from "@/hooks/useEnvironmentApiKey";
import { Loader2 } from "lucide-react";

interface SetupSectionProps {
  onStartSession: (topic: string, apiKey: string, spokenFeedback: boolean, writtenFeedback: boolean) => void;
  isApiKeyValidating: boolean;
  apiKeyValidationResult: { valid: boolean; message: string } | null;
  onValidateApiKey: (apiKey: string) => Promise<boolean>;
}

export default function SetupSection({
  onStartSession,
  isApiKeyValidating,
  apiKeyValidationResult,
  onValidateApiKey
}: SetupSectionProps) {
  const [selectedTopic, setSelectedTopic] = useState<string>("");
  const [topicSelectionMethod, setTopicSelectionMethod] = useState<"random" | "choose">("random");
  const [apiKey, setApiKey] = useState<string>("");
  const [spokenFeedback, setSpokenFeedback] = useState<boolean>(true);
  const [writtenFeedback, setWrittenFeedback] = useState<boolean>(true);
  const [isApiKeyValid, setIsApiKeyValid] = useState<boolean>(false);
  
  // Check if the environment API key is available
  const envApiKey = useEnvironmentApiKey();

  const handleTopicSelection = (topic: string) => {
    setSelectedTopic(topic);
  };

  const handleTopicMethodSelection = (method: "random" | "choose") => {
    setTopicSelectionMethod(method);
    if (method === "random") {
      const randomIndex = Math.floor(Math.random() * ibTopics.length);
      setSelectedTopic(ibTopics[randomIndex]);
    } else {
      setSelectedTopic("");
    }
  };

  const handleValidateApiKey = async () => {
    if (apiKey.trim()) {
      const isValid = await onValidateApiKey(apiKey);
      setIsApiKeyValid(isValid);
      return isValid;
    }
    return false;
  };

  const handleStartSession = async () => {
    let finalTopic = selectedTopic;
    
    if (topicSelectionMethod === "random" || !selectedTopic) {
      const randomIndex = Math.floor(Math.random() * ibTopics.length);
      finalTopic = ibTopics[randomIndex];
    }
    
    if (isApiKeyValid) {
      onStartSession(finalTopic, apiKey, spokenFeedback, writtenFeedback);
    } else {
      const isValid = await handleValidateApiKey();
      if (isValid) {
        onStartSession(finalTopic, apiKey, spokenFeedback, writtenFeedback);
      }
    }
  };

  return (
    <Card className="bg-white rounded-lg shadow-md mb-6">
      <CardContent className="p-6">
        <h2 className="text-xl font-semibold mb-4">Configure Your Practice Session</h2>
        
        <div className="space-y-6">
          <div>
            <Label className="block text-sm font-medium text-secondary-700 mb-2">Topic Selection</Label>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant={topicSelectionMethod === "random" ? "default" : "outline"}
                className={topicSelectionMethod === "random" ? "bg-primary-100 text-primary-800 hover:bg-primary-200" : ""}
                onClick={() => handleTopicMethodSelection("random")}
              >
                Random Topic
              </Button>
              <Button
                type="button"
                variant={topicSelectionMethod === "choose" ? "default" : "outline"}
                className={topicSelectionMethod === "choose" ? "bg-primary-100 text-primary-800 hover:bg-primary-200" : ""}
                onClick={() => handleTopicMethodSelection("choose")}
              >
                Choose Topic
              </Button>
            </div>
            
            {topicSelectionMethod === "choose" && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ibTopics.map((topic) => (
                  <label 
                    key={topic} 
                    className={`flex items-center p-3 border ${selectedTopic === topic ? 'border-primary-500 bg-primary-50' : 'border-secondary-200'} rounded-md cursor-pointer hover:bg-secondary-50`}
                  >
                    <input 
                      type="radio" 
                      name="topic" 
                      className="h-4 w-4 text-primary-600 border-secondary-300 focus:ring-primary-500"
                      checked={selectedTopic === topic}
                      onChange={() => handleTopicSelection(topic)}
                    />
                    <span className="ml-2 text-sm text-secondary-800">{topic}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          
          <div>
            <Label className="block text-sm font-medium text-secondary-700 mb-2">Feedback Preferences</Label>
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="spokenFeedback" 
                  checked={spokenFeedback} 
                  onCheckedChange={(checked) => setSpokenFeedback(checked as boolean)}
                />
                <Label htmlFor="spokenFeedback" className="text-sm text-secondary-800">Spoken Feedback</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="writtenFeedback" 
                  checked={writtenFeedback} 
                  onCheckedChange={(checked) => setWrittenFeedback(checked as boolean)}
                />
                <Label htmlFor="writtenFeedback" className="text-sm text-secondary-800">Written Feedback</Label>
              </div>
            </div>
          </div>
          
          <div>
            <Label htmlFor="apiKey" className="block text-sm font-medium text-secondary-700 mb-2">OpenAI API Key</Label>
            <div className="flex rounded-md shadow-sm">
              <Input
                type="password"
                id="apiKey"
                placeholder="Enter your OpenAI API key"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="flex-1 block w-full rounded-md border-secondary-300 focus:border-primary-500 focus:ring-primary-500 sm:text-sm"
              />
              <Button
                id="validateApiKeyBtn"
                onClick={handleValidateApiKey}
                disabled={isApiKeyValidating || !apiKey.trim()}
                className="ml-3 inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                {isApiKeyValidating ? "Validating..." : "Validate"}
              </Button>
            </div>
            {apiKeyValidationResult && (
              <p className={`mt-1 text-xs ${apiKeyValidationResult.valid ? 'text-green-600' : 'text-red-600'}`}>
                {apiKeyValidationResult.message}
              </p>
            )}
            <p className="mt-1 text-xs text-secondary-500">Your API key is stored locally and never sent to our servers.</p>
          </div>
          
          <div className="flex justify-end">
            <Button
              id="startSessionBtn"
              onClick={handleStartSession}
              disabled={!apiKey.trim() || isApiKeyValidating}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Start Practice Session
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
