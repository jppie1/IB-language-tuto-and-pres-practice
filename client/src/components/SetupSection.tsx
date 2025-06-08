import { useState, useEffect } from "react";
import { ibTopics, ibCategories } from "@/lib/ibTopics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { useEnvironmentApiKey } from "@/hooks/useEnvironmentApiKey";
import { Loader2, BookOpen, PlusCircle } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { DifficultyLevel } from "@shared/schema";

interface CustomTopic {
  id: number;
  name: string;
  description: string;
  questions: string[];
}

interface SetupSectionProps {
  onStartSession: (topic: string | CustomTopicData, apiKey: string, spokenFeedback: boolean, writtenFeedback: boolean, difficultyLevel: string) => void;
  isApiKeyValidating: boolean;
  apiKeyValidationResult: { valid: boolean; message: string } | null;
  onValidateApiKey: (apiKey: string) => Promise<boolean>;
}

interface CustomTopicData {
  id: number;
  name: string;
  description: string;
  questions: string[];
}

export default function SetupSection({
  onStartSession,
  isApiKeyValidating,
  apiKeyValidationResult,
  onValidateApiKey
}: SetupSectionProps) {
  const [selectedTopic, setSelectedTopic] = useState<string>("");
  const [topicSelectionMethod, setTopicSelectionMethod] = useState<"choose" | "custom">("choose");
  const [selectedCustomTopicId, setSelectedCustomTopicId] = useState<number | null>(null);
  const [apiKey, setApiKey] = useState<string>("");
  const [spokenFeedback, setSpokenFeedback] = useState<boolean>(true);
  const [writtenFeedback, setWrittenFeedback] = useState<boolean>(true);
  const [isApiKeyValid, setIsApiKeyValid] = useState<boolean>(false);
  const [difficultyLevel, setDifficultyLevel] = useState<string>(DifficultyLevel.INTERMEDIATE);
  
  // Check if the environment API key is available
  const envApiKey = useEnvironmentApiKey();
  
  // Get the authenticated user
  const { user } = useAuth();
  
  // Fetch custom topics with forced refetch - NO AUTH REQUIRED
  const { data: customTopicsArray, isLoading: isLoadingCustomTopics, error: topicsError } = useQuery<CustomTopic[]>({
    queryKey: ["/api/custom-topics"],
    queryFn: async () => {
      console.log("Fetching custom topics...");
      const res = await fetch("/api/custom-topics");
      console.log("API Response status:", res.status);
      if (!res.ok) throw new Error("Failed to fetch topics");
      const data = await res.json();
      console.log("API Response data:", data);
      return data;
    },
    enabled: true,
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
  });
  
  // Transform to expected format for compatibility
  const customTopics = customTopicsArray ? { topics: customTopicsArray } : undefined;
  
  // Debug logging - show in alert for visibility
  useEffect(() => {
    if (customTopicsArray) {
      alert(`Found ${customTopicsArray.length} topics: ${customTopicsArray.map(t => t.name).join(', ')}`);
    } else if (topicsError) {
      alert(`Error loading topics: ${topicsError.message}`);
    }
  }, [customTopicsArray, topicsError]);
  
  // Debug environment API key state
  useEffect(() => {
    console.log('Environment API key state:', {
      isLoading: envApiKey.isLoading,
      isValid: envApiKey.isValid,
      error: envApiKey.error
    });
  }, [envApiKey.isLoading, envApiKey.isValid, envApiKey.error]);

  // Set first category topic as default on mount
  useEffect(() => {
    if (topicSelectionMethod === "choose") {
      // Get first category and subtopic
      const categories = Object.keys(ibCategories);
      if (categories.length > 0) {
        const firstCategory = categories[0];
        const subtopics = ibCategories[firstCategory as keyof typeof ibCategories];
        if (subtopics.length > 0) {
          const firstTopic = `${firstCategory}: ${subtopics[0]}`;
          console.log("Default topic selected:", firstTopic);
          setSelectedTopic(firstTopic);
        }
      }
    }
  }, []);

  const handleTopicSelection = (topic: string) => {
    setSelectedTopic(topic);
  };

  const handleTopicMethodSelection = (method: "choose" | "custom") => {
    setTopicSelectionMethod(method);
    if (method === "choose") {
      setSelectedTopic("");
      setSelectedCustomTopicId(null);
    } else if (method === "custom") {
      setSelectedTopic("");
      setSelectedCustomTopicId(null);
    }
  };
  
  const handleCustomTopicSelection = (topicId: number, topicName: string) => {
    console.log('Selecting custom topic:', { topicId, topicName });
    setSelectedCustomTopicId(topicId);
    setSelectedTopic(topicName);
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
    let customTopicInfo = null;
    
    if (!selectedTopic) {
      // If no topic is selected, choose the first one from the first category
      const categories = Object.keys(ibCategories);
      if (categories.length > 0) {
        const firstCategory = categories[0];
        const subtopics = ibCategories[firstCategory as keyof typeof ibCategories];
        if (subtopics.length > 0) {
          finalTopic = `${firstCategory}: ${subtopics[0]}`;
          console.log("Using default topic for session:", finalTopic);
        }
      }
    } else if (topicSelectionMethod === "custom" && selectedCustomTopicId) {
      // If a custom topic is selected, find the topic data
      const customTopic = customTopicsArray?.find(t => t.id === selectedCustomTopicId);
      if (customTopic) {
        customTopicInfo = {
          id: customTopic.id,
          name: customTopic.name,
          description: customTopic.description,
          questions: customTopic.questions
        };
        console.log("Using custom topic for session:", customTopic.name);
      }
    } else {
      console.log("Using selected topic for session:", finalTopic);
    }
    
    console.log("Starting session with params:", {
      topic: finalTopic,
      customTopic: customTopicInfo ? customTopicInfo.name : null,
      apiKey: envApiKey.isValid ? "[ENV KEY]" : (apiKey ? "[USER KEY]" : "NONE"),
      spokenFeedback,
      writtenFeedback,
      difficultyLevel
    });
    
    // If a custom topic is selected, pass the custom topic data to the session
    let topicData = customTopicInfo || finalTopic;
    
    // If environment API key is valid, use it (empty string as we'll use env key on server)
    if (envApiKey.isValid) {
      onStartSession(topicData, "", spokenFeedback, writtenFeedback, difficultyLevel);
    }
    // Otherwise use the user-provided key if it's valid
    else if (isApiKeyValid) {
      onStartSession(topicData, apiKey, spokenFeedback, writtenFeedback, difficultyLevel);
    } else {
      const isValid = await handleValidateApiKey();
      if (isValid) {
        onStartSession(topicData, apiKey, spokenFeedback, writtenFeedback, difficultyLevel);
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
                variant={topicSelectionMethod === "choose" ? "default" : "outline"}
                className={topicSelectionMethod === "choose" ? "bg-primary-100 text-primary-800 hover:bg-primary-200" : ""}
                onClick={() => handleTopicMethodSelection("choose")}
              >
                IB Categories
              </Button>
              <div className="relative inline-block">
                <Button
                  type="button"
                  variant={topicSelectionMethod === "custom" ? "default" : "outline"}
                  className={topicSelectionMethod === "custom" ? "bg-primary-100 text-primary-800 hover:bg-primary-200" : ""}
                  onClick={() => handleTopicMethodSelection("custom")}
                  disabled={isLoadingCustomTopics || (customTopicsArray?.length === 0)}
                >
                  My Custom Topics
                </Button>
                {!user && (
                  <>
                    <div className="absolute top-full left-0 mt-1 bg-black bg-opacity-80 text-white text-xs p-2 rounded z-10 whitespace-nowrap">
                      Sign in to use custom topics
                    </div>
                    <Link href="/auth" className="absolute top-full left-0 mt-10">
                      <Button 
                        type="button" 
                        variant="default" 
                        size="sm"
                        className="bg-primary-600 hover:bg-primary-700 text-white"
                      >
                        Sign In / Register
                      </Button>
                    </Link>
                  </>
                )}
                {user && customTopicsArray?.length === 0 && (
                  <div className="absolute top-full left-0 mt-1 bg-black bg-opacity-80 text-white text-xs p-2 rounded z-10 whitespace-nowrap">
                    No topics available. Create one first.
                  </div>
                )}
              </div>
              {user && !isLoadingCustomTopics && customTopicsArray?.length === 0 && (
                <Link href="/topics">
                  <Button
                    type="button"
                    variant="outline"
                    className="ml-2 text-primary-600 border-primary-300"
                    size="sm"
                  >
                    <PlusCircle className="h-4 w-4 mr-2" />
                    Create Topic
                  </Button>
                </Link>
              )}
            </div>
            
            {topicSelectionMethod === "choose" && (
              <div className="mt-4 space-y-6">
                {Object.entries(ibCategories).map(([category, subtopics]) => (
                  <div key={category} className="space-y-2">
                    <h3 className="text-lg font-semibold text-primary-700">{category}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {subtopics.map((subtopic) => {
                        const fullTopic = `${category}: ${subtopic}`;
                        return (
                          <label 
                            key={fullTopic} 
                            className={`flex items-center p-3 border ${selectedTopic === fullTopic ? 'border-primary-500 bg-primary-50' : 'border-secondary-200'} rounded-md cursor-pointer hover:bg-secondary-50`}
                          >
                            <input 
                              type="radio" 
                              name="topic" 
                              className="h-4 w-4 text-primary-600 border-secondary-300 focus:ring-primary-500"
                              checked={selectedTopic === fullTopic}
                              onChange={() => handleTopicSelection(fullTopic)}
                            />
                            <span className="ml-2 text-sm text-secondary-800">{subtopic}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {topicSelectionMethod === "custom" && (
              <>

                {isLoadingCustomTopics ? (
                  <div className="mt-4 flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-primary-600 mr-2" />
                    <span className="text-primary-700">Loading your custom topics...</span>
                  </div>
                ) : customTopicsArray?.length ? (
                  <div className="mt-4 space-y-4">
                    <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-4">
                      <div className="text-sm text-blue-800 font-medium">Custom Topics Mode Active</div>
                      <div className="text-xs text-blue-600">Selected Topic ID: {selectedCustomTopicId || 'None selected - click a topic below'}</div>
                      <div className="text-xs text-blue-600">Current mode: {topicSelectionMethod}</div>
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                      {customTopicsArray.map((topic) => (
                        <div
                          key={topic.id}
                          className={`p-4 border-4 rounded-lg ${
                            selectedCustomTopicId === topic.id 
                              ? 'border-red-500 bg-red-100 shadow-xl ring-4 ring-red-300' 
                              : 'border-gray-300 hover:border-blue-400 hover:shadow-sm'
                          } cursor-pointer transition-all duration-200`}
                          onClick={() => {
                            console.log('CLICK: Topic clicked', topic.id, topic.name);
                            console.log('BEFORE: selectedCustomTopicId =', selectedCustomTopicId);
                            handleCustomTopicSelection(topic.id, topic.name);
                            console.log('AFTER: should be', topic.id);
                          }}
                        >
                          <div className="flex justify-between items-start">
                            <div>
                              <h3 className={`font-semibold ${
                                selectedCustomTopicId === topic.id ? 'text-blue-900' : 'text-gray-900'
                              }`}>{topic.name}</h3>
                              {topic.description && (
                                <p className="mt-1 text-sm text-gray-500">{topic.description}</p>
                              )}
                            </div>
                            <input
                              type="radio"
                              name="customTopic"
                              className="h-4 w-4 text-primary-600 border-gray-300 focus:ring-primary-500"
                              checked={selectedCustomTopicId === topic.id}
                              onChange={() => handleCustomTopicSelection(topic.id, topic.name)}
                            />
                          </div>
                          {topic.questions && topic.questions.length > 0 && (
                            <div className="mt-3">
                              <h4 className="text-sm font-medium text-gray-700">Sample Questions:</h4>
                              <ul className="mt-1 list-disc list-inside space-y-1">
                                {topic.questions.slice(0, 2).map((question, idx) => (
                                  <li key={idx} className="text-sm text-gray-600">{question}</li>
                                ))}
                                {topic.questions.length > 2 && (
                                  <li className="text-xs text-gray-500 italic">
                                    +{topic.questions.length - 2} more questions
                                  </li>
                                )}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-center">
                      <Link href="/topics">
                        <Button variant="outline" className="mt-2" size="sm">
                          <BookOpen className="mr-2 h-4 w-4" />
                          Manage Custom Topics
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-center py-8 border border-dashed border-gray-300 rounded-lg">
                    <BookOpen className="mx-auto h-10 w-10 text-gray-400" />
                    <h3 className="mt-2 text-sm font-medium text-gray-900">No custom topics</h3>
                    <p className="mt-1 text-sm text-gray-500">Create custom topics to use in your conversations.</p>
                    <div className="mt-4">
                      <Link href="/topics">
                        <Button variant="default" size="sm">
                          <span className="mr-1">+</span> Create Custom Topic
                        </Button>
                      </Link>
                    </div>
                  </div>
                )}
              </>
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
            <Label className="block text-sm font-medium text-secondary-700 mb-2">Difficulty Level</Label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label 
                className={`flex items-center justify-center p-3 border rounded-md cursor-pointer hover:bg-primary-50 ${difficultyLevel === DifficultyLevel.BEGINNER ? 'border-primary-500 bg-primary-50' : 'border-secondary-200'}`}
              >
                <input 
                  type="radio" 
                  name="difficultyLevel" 
                  className="sr-only"
                  checked={difficultyLevel === DifficultyLevel.BEGINNER}
                  onChange={() => {
                    console.log("Setting difficulty to beginner");
                    setDifficultyLevel(DifficultyLevel.BEGINNER);
                  }}
                />
                <div className="text-center">
                  <span className="block font-medium">Beginner</span>
                  <span className="text-xs text-gray-500 mt-1">Simple conversations</span>
                </div>
              </label>
              
              <label 
                className={`flex items-center justify-center p-3 border rounded-md cursor-pointer hover:bg-primary-50 ${difficultyLevel === DifficultyLevel.INTERMEDIATE ? 'border-primary-500 bg-primary-50' : 'border-secondary-200'}`}
              >
                <input 
                  type="radio" 
                  name="difficultyLevel" 
                  className="sr-only"
                  checked={difficultyLevel === DifficultyLevel.INTERMEDIATE}
                  onChange={() => {
                    console.log("Setting difficulty to intermediate");
                    setDifficultyLevel(DifficultyLevel.INTERMEDIATE);
                  }}
                />
                <div className="text-center">
                  <span className="block font-medium">Intermediate</span>
                  <span className="text-xs text-gray-500 mt-1">Standard IB level</span>
                </div>
              </label>
              
              <label 
                className={`flex items-center justify-center p-3 border rounded-md cursor-pointer hover:bg-primary-50 ${difficultyLevel === DifficultyLevel.ADVANCED ? 'border-primary-500 bg-primary-50' : 'border-secondary-200'}`}
              >
                <input 
                  type="radio" 
                  name="difficultyLevel" 
                  className="sr-only"
                  checked={difficultyLevel === DifficultyLevel.ADVANCED}
                  onChange={() => {
                    console.log("Setting difficulty to advanced");
                    setDifficultyLevel(DifficultyLevel.ADVANCED);
                  }}
                />
                <div className="text-center">
                  <span className="block font-medium">Advanced</span>
                  <span className="text-xs text-gray-500 mt-1">Challenging topics</span>
                </div>
              </label>
              
              <label 
                className={`flex items-center justify-center p-3 border rounded-md cursor-pointer hover:bg-primary-50 ${difficultyLevel === DifficultyLevel.ADAPTIVE ? 'border-primary-500 bg-primary-50' : 'border-secondary-200'}`}
              >
                <input 
                  type="radio" 
                  name="difficultyLevel" 
                  className="sr-only"
                  checked={difficultyLevel === DifficultyLevel.ADAPTIVE}
                  onChange={() => {
                    console.log("Setting difficulty to adaptive");
                    setDifficultyLevel(DifficultyLevel.ADAPTIVE);
                  }}
                />
                <div className="text-center">
                  <span className="block font-medium">Adaptive</span>
                  <span className="text-xs text-gray-500 mt-1">Adjusts to your level</span>
                </div>
              </label>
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
              disabled={(topicSelectionMethod === "choose" && !selectedTopic) || 
                (topicSelectionMethod === "custom" && !selectedCustomTopicId)}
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
          
          {/* Difficulty level debug */}
          <div className="mt-2 text-xs text-gray-500">
            Selected Difficulty: {difficultyLevel}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
