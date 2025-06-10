import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Pencil, Trash2, Plus, Save, X } from "lucide-react";

interface CustomTopic {
  id: number;
  name: string;
  description: string;
  questions: string[];
}

export default function AdminTopicsPage() {
  const [topics, setTopics] = useState<CustomTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  
  // Form state
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    questions: ""
  });
  
  const { toast } = useToast();

  // Load topics
  const loadTopics = async () => {
    try {
      const response = await fetch('/api/custom-topics');
      if (response.ok) {
        const data = await response.json();
        setTopics(data);
      }
    } catch (error) {
      console.error('Failed to load topics:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTopics();
  }, []);

  const clearForm = () => {
    setFormData({ name: "", description: "", questions: "" });
    setEditingId(null);
    setShowAddForm(false);
  };

  const startEdit = (topic: CustomTopic) => {
    setFormData({
      name: topic.name,
      description: topic.description,
      questions: topic.questions.join('\n')
    });
    setEditingId(topic.id);
    setShowAddForm(false);
  };

  const startAdd = () => {
    clearForm();
    setShowAddForm(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.description.trim()) {
      toast({
        title: "Error",
        description: "Name and description are required",
        variant: "destructive"
      });
      return;
    }

    const questionList = formData.questions
      .split('\n')
      .map(q => q.trim())
      .filter(q => q.length > 0);

    const data = {
      name: formData.name,
      description: formData.description,
      questions: questionList
    };

    try {
      if (editingId) {
        // Update existing topic
        await apiRequest('PUT', `/api/custom-topics/${editingId}`, data);
        toast({ title: "Success", description: "Topic updated successfully" });
      } else {
        // Add new topic
        await apiRequest('POST', '/api/custom-topics', data);
        toast({ title: "Success", description: "Topic added successfully" });
      }
      
      clearForm();
      loadTopics();
    } catch (error) {
      toast({
        title: "Error",
        description: editingId ? "Failed to update topic" : "Failed to add topic",
        variant: "destructive"
      });
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this topic?")) return;
    
    try {
      await apiRequest('DELETE', `/api/custom-topics/${id}`);
      toast({ title: "Success", description: "Topic deleted successfully" });
      loadTopics();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete topic",
        variant: "destructive"
      });
    }
  };

  if (loading) {
    return <div className="p-8">Loading topics...</div>;
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Manage Custom Topics</h1>
        <Button onClick={startAdd} className="flex items-center gap-2">
          <Plus className="h-4 w-4" />
          Add New Topic
        </Button>
      </div>

      {/* Add/Edit Form */}
      {(showAddForm || editingId !== null) && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>{editingId ? "Edit Topic" : "Add New Topic"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="name">Topic Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Enter topic name"
              />
            </div>
            
            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Enter topic description"
                rows={3}
              />
            </div>
            
            <div>
              <Label htmlFor="questions">Questions (one per line)</Label>
              <Textarea
                id="questions"
                value={formData.questions}
                onChange={(e) => setFormData(prev => ({ ...prev, questions: e.target.value }))}
                placeholder="Enter questions, one per line"
                rows={8}
              />
            </div>
            
            <div className="flex gap-2">
              <Button onClick={handleSave} className="flex items-center gap-2">
                <Save className="h-4 w-4" />
                {editingId ? "Update Topic" : "Add Topic"}
              </Button>
              <Button onClick={clearForm} variant="outline" className="flex items-center gap-2">
                <X className="h-4 w-4" />
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Topics List */}
      <div className="space-y-4">
        {topics.map((topic) => (
          <Card key={topic.id}>
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle>{topic.name}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">{topic.description}</p>
                </div>
                <div className="flex gap-2">
                  {topic.id >= 1000 ? (
                    <>
                      <Button
                        onClick={() => startEdit(topic)}
                        variant="outline"
                        size="sm"
                        className="flex items-center gap-1"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        onClick={() => handleDelete(topic.id)}
                        variant="outline"
                        size="sm"
                        className="flex items-center gap-1 text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </Button>
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground italic">
                      Built-in topic (read-only)
                    </span>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div>
                <h4 className="font-medium mb-2">Questions ({topic.questions.length}):</h4>
                <ul className="space-y-1">
                  {topic.questions.slice(0, 3).map((question, index) => (
                    <li key={index} className="text-sm text-muted-foreground">
                      • {question}
                    </li>
                  ))}
                  {topic.questions.length > 3 && (
                    <li className="text-sm text-muted-foreground italic">
                      ... and {topic.questions.length - 3} more questions
                    </li>
                  )}
                </ul>
              </div>
            </CardContent>
          </Card>
        ))}
        
        {topics.length === 0 && (
          <Card>
            <CardContent className="text-center py-8">
              <p className="text-muted-foreground">No custom topics yet. Add your first topic to get started.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}