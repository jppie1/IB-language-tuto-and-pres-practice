import React, { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { Loader2, PlusCircle, Edit, Trash2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Link } from "wouter";

interface CustomTopic {
  id: number;
  name: string;
  description: string | null;
  questions: string[] | null;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

interface TopicFormData {
  id?: number;
  name: string;
  description: string;
  questions: string;
}

export default function TopicsPage() {
  const { user, isLoading: authLoading } = useAuth();
  
  // Debug logging
  console.log("TopicsPage - User object:", user);
  console.log("TopicsPage - User isAdmin:", user?.isAdmin);
  console.log("TopicsPage - Auth loading:", authLoading);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<CustomTopic | null>(null);
  const [formData, setFormData] = useState<TopicFormData>({
    name: "",
    description: "",
    questions: "",
  });

  const [topicsData, setTopicsData] = useState<any[]>([]);
  const [isTopicsLoading, setIsTopicsLoading] = useState(false);
  const [topicsError, setTopicsError] = useState<Error | null>(null);

  // Manual fetch function
  const refetchTopics = async () => {
    if (!user) return;
    
    setIsTopicsLoading(true);
    setTopicsError(null);
    
    try {
      // Add cache-busting parameter and headers
      const cacheBuster = Date.now();
      const response = await fetch(`/api/custom-topics?_t=${cacheBuster}`, {
        credentials: 'include',
        cache: 'no-cache',
        headers: {
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache'
        }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const data = await response.json();
      console.log('Manual fetch result:', data, 'Length:', data.length);
      setTopicsData(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to fetch topics:', error);
      setTopicsError(error as Error);
      setTopicsData([]);
    } finally {
      setIsTopicsLoading(false);
    }
  };

  // Fetch topics when user is authenticated or when component mounts
  useEffect(() => {
    if (!authLoading && user) {
      // Add a small delay to ensure authentication is fully settled
      setTimeout(() => {
        refetchTopics();
      }, 100);
    }
  }, [authLoading, user]);

  // Also fetch when component mounts (for navigation scenarios)
  useEffect(() => {
    if (!authLoading && user) {
      refetchTopics();
    }
  }, []); // Empty dependency array for mount-only effect

  const topics = topicsData;
  const shouldShowTopics = !authLoading && user && !isTopicsLoading;

  const createTopicMutation = useMutation({
    mutationFn: async (data: Omit<TopicFormData, "id">) => {
      const payload = {
        name: data.name,
        description: data.description,
        questions: data.questions.split("\n").filter((q) => q.trim()),
      };
      const res = await apiRequest("POST", "/api/custom-topics", payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-topics"] });
      toast({ title: "Topic created successfully" });
      setIsCreateDialogOpen(false);
      resetForm();
    },
    onError: (error) => {
      toast({
        title: "Failed to create topic",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateTopicMutation = useMutation({
    mutationFn: async (data: TopicFormData) => {
      const payload = {
        name: data.name,
        description: data.description,
        questions: data.questions.split("\n").filter((q) => q.trim()),
      };
      const res = await apiRequest("PUT", `/api/custom-topics/${data.id}`, payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-topics"] });
      toast({ title: "Topic updated successfully" });
      setIsEditDialogOpen(false);
      resetForm();
    },
    onError: (error) => {
      toast({
        title: "Failed to update topic",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteTopicMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/custom-topics/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/custom-topics"] });
      toast({ title: "Topic deleted successfully" });
      setIsDeleteDialogOpen(false);
      setSelectedTopic(null);
    },
    onError: (error) => {
      toast({
        title: "Failed to delete topic",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setFormData({
      name: "",
      description: "",
      questions: "",
    });
  };

  const openEditDialog = (topic: CustomTopic) => {
    setSelectedTopic(topic);
    setFormData({
      id: topic.id,
      name: topic.name,
      description: topic.description || "",
      questions: topic.questions?.join("\n") || "",
    });
    setIsEditDialogOpen(true);
  };

  const openDeleteDialog = (topic: CustomTopic) => {
    setSelectedTopic(topic);
    setIsDeleteDialogOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createTopicMutation.mutate(formData);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.id) {
      updateTopicMutation.mutate(formData);
    }
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  if (authLoading || (isTopicsLoading && !topicsData)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isAdmin = user && (user as any).isAdmin;
  
  // Debug the admin check
  console.log("TopicsPage - isAdmin check result:", isAdmin);
  console.log("TopicsPage - Raw user.isAdmin:", (user as any)?.isAdmin);
  console.log("TopicsPage - Topics array:", topics);
  console.log("TopicsPage - Number of topics:", topics?.length);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Custom Topics</h1>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => refetchTopics()}
              disabled={isTopicsLoading}
            >
              {isTopicsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Refresh"}
            </Button>
            {isAdmin && (
              <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
                <DialogTrigger asChild>
                  <Button 
                    className="flex items-center gap-2" 
                    onClick={() => {
                      resetForm();
                      setIsCreateDialogOpen(true);
                    }}
                  >
                    <PlusCircle className="h-4 w-4" />
                    Create Topic
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[550px]">
                  <form onSubmit={handleCreateSubmit}>
                    <DialogHeader>
                      <DialogTitle>Create New Topic</DialogTitle>
                      <DialogDescription>
                        Create a custom discussion topic for IB English B practice sessions.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                      <div className="grid gap-2">
                        <Label htmlFor="name">Topic Name</Label>
                        <Input
                          id="name"
                          name="name"
                          value={formData.name}
                          onChange={handleInputChange}
                          placeholder="Enter topic name"
                          required
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea
                          id="description"
                          name="description"
                          value={formData.description}
                          onChange={handleInputChange}
                          placeholder="Describe the topic and its purpose"
                          rows={3}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="questions">Discussion Questions</Label>
                        <Textarea
                          id="questions"
                          name="questions"
                          value={formData.questions}
                          onChange={handleInputChange}
                          placeholder="Enter discussion questions (one per line)"
                          rows={6}
                        />
                        <p className="text-sm text-muted-foreground">
                          Enter each question on a new line. These questions will guide the conversation.
                        </p>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsCreateDialogOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        disabled={createTopicMutation.isPending || !formData.name}
                      >
                        {createTopicMutation.isPending && (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        )}
                        Create Topic
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>

        <div className="grid gap-6">
          {!shouldShowTopics ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : topicsError ? (
            <Card className="bg-destructive/10 border-destructive">
              <CardContent className="pt-6">
                <p>Failed to load topics. Please try again later.</p>
              </CardContent>
            </Card>
          ) : topics.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center">
                {isAdmin ? (
                  <>
                    <p className="mb-4">No custom topics have been created yet.</p>
                    <Button
                      onClick={() => setIsCreateDialogOpen(true)}
                      className="flex mx-auto items-center gap-2"
                    >
                      <PlusCircle className="h-4 w-4" />
                      Create Your First Topic
                    </Button>
                  </>
                ) : (
                  <p className="mb-4">No custom topics are available yet. Your teacher will create discussion topics for the class.</p>
                )}
              </CardContent>
            </Card>
          ) : (
            <>

              {topics.map((topic: CustomTopic, index: number) => (
                <Card key={topic.id} className="p-6 mb-4">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-xl font-semibold mb-2">{topic.name}</h3>
                      <p className="text-muted-foreground mb-4">{topic.description}</p>
                    </div>
                    {isAdmin && (
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditDialog(topic)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openDeleteDialog(topic)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">
                      {topic.questions?.length || 0} questions
                    </span>
                    <Link href={`/ai-discussion?topicId=${topic.id}`}>
                      <Button>Start Discussion</Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </>
          )}
        </div>

        {/* Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="sm:max-w-[550px]">
            <form onSubmit={handleEditSubmit}>
              <DialogHeader>
                <DialogTitle>Edit Topic</DialogTitle>
                <DialogDescription>
                  Update the details of this discussion topic.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="edit-name">Topic Name</Label>
                  <Input
                    id="edit-name"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    placeholder="Enter topic name"
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-description">Description</Label>
                  <Textarea
                    id="edit-description"
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    placeholder="Describe the topic and its purpose"
                    rows={3}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-questions">Discussion Questions</Label>
                  <Textarea
                    id="edit-questions"
                    name="questions"
                    value={formData.questions}
                    onChange={handleInputChange}
                    placeholder="Enter discussion questions (one per line)"
                    rows={6}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={updateTopicMutation.isPending || !formData.name}
                >
                  {updateTopicMutation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Update Topic
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete Dialog */}
        <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Topic</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete "{selectedTopic?.name}"? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setIsDeleteDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => selectedTopic && deleteTopicMutation.mutate(selectedTopic.id)}
                disabled={deleteTopicMutation.isPending}
              >
                {deleteTopicMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}