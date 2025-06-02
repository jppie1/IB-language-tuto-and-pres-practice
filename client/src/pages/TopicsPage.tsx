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
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { Loader2, PlusCircle, Edit, Trash2 } from "lucide-react";
import { Navbar } from "@/components/Navbar";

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
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [formData, setFormData] = useState<TopicFormData>({
    name: "",
    description: "",
    questions: "",
  });
  const [currentTopicId, setCurrentTopicId] = useState<number | null>(null);

  // Fetch topics (shared across all users)
  const {
    data: topicsData,
    isLoading: isTopicsLoading,
    error: topicsError,
    refetch: refetchTopics,
  } = useQuery({
    queryKey: ["/api/custom-topics"],
    enabled: !!user,
    retry: 3,
    refetchOnWindowFocus: true,
  });

  const topics = topicsData?.topics || [];

  // Debug logging
  console.log("Topics data:", topicsData);
  console.log("Number of topics:", topics.length);



  // Create a new topic
  const createTopicMutation = useMutation({
    mutationFn: async (data: TopicFormData) => {
      const res = await apiRequest("POST", "/api/custom-topics", {
        name: data.name,
        description: data.description || null,
        questions: data.questions.split("\n").filter(q => q.trim() !== ""),
      });
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Topic created",
        description: "Your custom topic has been created successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/custom-topics"] });
      setIsCreateDialogOpen(false);
      resetForm();
    },
    onError: (error) => {
      toast({
        title: "Error creating topic",
        description: error.message || "Something went wrong.",
        variant: "destructive",
      });
    },
  });

  // Update a topic
  const updateTopicMutation = useMutation({
    mutationFn: async (data: TopicFormData) => {
      if (!data.id) throw new Error("Topic ID is required");
      
      const res = await apiRequest("PUT", `/api/custom-topics/${data.id}`, {
        name: data.name,
        description: data.description || null,
        questions: data.questions.split("\n").filter(q => q.trim() !== ""),
      });
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Topic updated",
        description: "Your custom topic has been updated successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/custom-topics"] });
      setIsEditDialogOpen(false);
      resetForm();
    },
    onError: (error) => {
      toast({
        title: "Error updating topic",
        description: error.message || "Something went wrong.",
        variant: "destructive",
      });
    },
  });

  // Delete a topic
  const deleteTopicMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("DELETE", `/api/custom-topics/${id}`);
      return await res.json();
    },
    onSuccess: () => {
      toast({
        title: "Topic deleted",
        description: "Your custom topic has been deleted successfully.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/custom-topics"] });
      setIsDeleteDialogOpen(false);
      setCurrentTopicId(null);
    },
    onError: (error) => {
      toast({
        title: "Error deleting topic",
        description: error.message || "Something went wrong.",
        variant: "destructive",
      });
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createTopicMutation.mutate(formData);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateTopicMutation.mutate(formData);
  };

  const handleDeleteConfirm = () => {
    if (currentTopicId) {
      deleteTopicMutation.mutate(currentTopicId);
    }
  };

  const resetForm = () => {
    setFormData({
      name: "",
      description: "",
      questions: "",
    });
    setCurrentTopicId(null);
  };

  const handleEditClick = (topic: CustomTopic) => {
    setFormData({
      id: topic.id,
      name: topic.name,
      description: topic.description || "",
      questions: topic.questions ? topic.questions.join("\n") : "",
    });
    setCurrentTopicId(topic.id);
    setIsEditDialogOpen(true);
  };

  const handleDeleteClick = (topicId: number) => {
    setCurrentTopicId(topicId);
    setIsDeleteDialogOpen(true);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold mb-4">Authentication Required</h1>
        <p>Please log in to access this page.</p>
      </div>
    );
  }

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
            {user?.isAdmin && (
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
                    Create a custom topic with specific questions for your IB English B lessons.
                  </DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Topic Name</Label>
                    <Input
                      id="name"
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      placeholder="e.g., Novel Study: The Alchemist"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Description (Optional)</Label>
                    <Textarea
                      id="description"
                      name="description"
                      value={formData.description}
                      onChange={handleInputChange}
                      placeholder="Brief description of the topic"
                      rows={3}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="questions">
                      Questions (One per line)
                    </Label>
                    <Textarea
                      id="questions"
                      name="questions"
                      value={formData.questions}
                      onChange={handleInputChange}
                      placeholder="Enter questions, one per line&#10;Example: What themes do you find most relevant in the novel?&#10;Example: How does the protagonist evolve throughout the story?"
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

        <div className="grid gap-6">
          {isTopicsLoading ? (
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
                {user?.isAdmin ? (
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
            <Card>
              <CardHeader>
                <CardTitle>Your Custom Topics</CardTitle>
                <CardDescription>
                  Custom topics and questions for your IB English B practice sessions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableCaption>A list of your custom topics</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Questions</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topics.map((topic: CustomTopic) => (
                      <TableRow key={topic.id}>
                        <TableCell className="font-medium">{topic.name}</TableCell>
                        <TableCell>{topic.description || "-"}</TableCell>
                        <TableCell>{topic.questions?.length || 0} questions</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEditClick(topic)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteClick(topic.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                              <span className="sr-only">Delete</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle>Edit Topic</DialogTitle>
              <DialogDescription>
                Update your custom topic and its questions.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Topic Name</Label>
                <Input
                  id="edit-name"
                  name="name"
                  value={formData.name}
                  onChange={handleInputChange}
                  placeholder="e.g., Novel Study: The Alchemist"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Description (Optional)</Label>
                <Textarea
                  id="edit-description"
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  placeholder="Brief description of the topic"
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-questions">
                  Questions (One per line)
                </Label>
                <Textarea
                  id="edit-questions"
                  name="questions"
                  value={formData.questions}
                  onChange={handleInputChange}
                  placeholder="Enter questions, one per line"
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
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this topic? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteConfirm}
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
  );
}