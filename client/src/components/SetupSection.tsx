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
  
  // Debug environment API key state
  useEffect(() => {
    console.log('Environment API key state:', {
      isLoading: envApiKey.isLoading,
      isValid: envApiKey.isValid,
      error: envApiKey.error
    });
  }, [envApiKey.isLoading, envApiKey.isValid, envApiKey.error]);
  
  // Set a random topic on component mount
  useEffect(() => {
    if (topicSelectionMethod === "random") {
      const randomIndex = Math.floor(Math.random() * ibTopics.length);
      const randomTopic = ibTopics[randomIndex];
      console.log("Initial random topic selected:", randomTopic);
      setSelectedTopic(randomTopic);
    }
  }, []);

  const handleTopicSelection = (topic: string) => {
    setSelectedTopic(topic);
  };

  const handleTopicMethodSelection = (method: "random" | "choose") => {
    setTopicSelectionMethod(method);
    if (method === "random") {
      const randomIndex = Math.floor(Math.random() * ibTopics.length);
      const randomTopic = ibTopics[randomIndex];
      console.log("Selected random topic:", randomTopic);
      setSelectedTopic(randomTopic);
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
      console.log("Using random topic for session:", finalTopic);
    } else {
      console.log("Using selected topic for session:", finalTopic);
    }
    
    console.log("Starting session with params:", {
      topic: finalTopic,
      apiKey: envApiKey.isValid ? "[ENV KEY]" : (apiKey ? "[USER KEY]" : "NONE"),
      spokenFeedback,
      writtenFeedback
    });
    
    // If environment API key is valid, use it (empty string as we'll use env key on server)
    if (envApiKey.isValid) {
      onStartSession(finalTopic, "", spokenFeedback, writtenFeedback);
    }
    // Otherwise use the user-provided key if it's valid
    else if (isApiKeyValid) {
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
            
            {topicSelectionMethod === "random" && selectedTopic && (
              <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-md">
                <p className="text-lg font-medium text-blue-800">
                  Selected Random Topic: <span className="font-bold">{selectedTopic}</span>
                </p>
              </div>
            )}
            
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
          
          {envApiKey.isLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-primary-600 mr-2" />
              <span className="text-sm text-secondary-700">Checking for API key...</span>
            </div>
          ) : envApiKey.isValid ? (
            <div className="bg-green-50 rounded-md p-4 border border-green-200">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-green-400" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm font-medium text-green-800">
                    OpenAI API key is available. You can start practicing without providing a personal API key.
                  </p>
                </div>
              </div>
            </div>
          ) : (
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
          )}
          
          <div className="mt-6 flex justify-center">
            <Button
              id="startSessionBtn"
              onClick={handleStartSession}
              disabled={topicSelectionMethod === "choose" && !selectedTopic}
              className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto"
              size="lg"
            >
              🎙️ START PRACTICE SESSION
            </Button>
          </div>
          
          {/* Debug message */}
          <div className="mt-2 text-xs text-gray-500">
            Selected Topic: {selectedTopic || "(none)"}, Method: {topicSelectionMethod}
          </div>
          
          {/* Debug info */}
          <div className="mt-2 text-xs text-gray-500">
            Environment API key: {envApiKey.isValid ? "Available" : "Not available"}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
