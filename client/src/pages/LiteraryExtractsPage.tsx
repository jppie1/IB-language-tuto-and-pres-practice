import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Loader2, MoreVertical, Plus, Book, SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertLiteraryExtractSchema, DifficultyLevel } from "@shared/schema";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useAuth } from "@/hooks/use-auth";

// Define the LiteraryExtract interface
interface LiteraryExtract {
  id: number;
  title: string;
  author: string;
  content: string;
  bookTitle: string;
  pageReference: string | null;
  genre: string | null;
  createdBy: number | null;
  curriculum: string | null;
  difficultyLevel: string | null;
  tags: string[] | null;
  characters: string[] | null;
  themes: string[] | null;
  literaryDevices: string[] | null;
  symbols: string[] | null;
  globalIssues: string[] | null;
  createdAt: string;
}

export default function LiteraryExtractsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 300);
  const [activeTab, setActiveTab] = useState("all");

  const {
    data: extracts,
    isLoading,
    isError,
    error,
  } = useQuery<LiteraryExtract[]>({
    queryKey: ["/api/literary-extracts"],
    retry: 1,
  });

  // Handle the creation of a new prepared speech session
  const handleStartSession = async (extractId: number) => {
    try {
      const response = await fetch("/api/prepared-speech-sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ extractId }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create session");
      }

      const sessionData = await response.json();
      // Navigate to the prepared speech page with the session ID
      navigate(`/prepared-speech/${sessionData.id}`);
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "Failed to create session",
        variant: "destructive",
      });
    }
  };

  // Filter extracts based on search query and active tab
  const filteredExtracts = extracts?.filter((extract) => {
    // Filter by search query
    const matchesSearch = 
      debouncedSearchQuery === "" || 
      extract.title.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
      extract.author.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
      extract.bookTitle.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
      (extract.tags?.some(tag => tag.toLowerCase().includes(debouncedSearchQuery.toLowerCase())) ?? false);
    
    // Filter by tab
    if (activeTab === "all") return matchesSearch;
    if (activeTab === "my-extracts") return matchesSearch && extract.createdBy === user?.id;
    
    return false;
  });

  if (isError) {
    return (
      <div className="container py-10">
        <div className="flex flex-col items-center justify-center text-center">
          <h2 className="text-2xl font-bold">Error Loading Literary Extracts</h2>
          <p className="text-muted-foreground mt-2">
            {error instanceof Error ? error.message : "An unknown error occurred"}
          </p>
          <Button 
            variant="outline" 
            className="mt-4"
            onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/literary-extracts"] })}
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-6">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Literary Extracts</h1>
            <p className="text-muted-foreground mt-1">
              Select a literary extract for your prepared speech practice
            </p>
          </div>
          
          <AddNewExtractDialog userId={user?.id} />
        </div>

        <div className="flex gap-4 items-center">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by title, author, or tag..."
              className="pl-8"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <Tabs defaultValue="all" onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-2">
            <TabsTrigger value="all">All Extracts</TabsTrigger>
            <TabsTrigger value="my-extracts">My Extracts</TabsTrigger>
          </TabsList>
          
          <TabsContent value="all" className="mt-6">
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredExtracts?.length === 0 ? (
                  <div className="col-span-full py-8 text-center">
                    <h3 className="text-lg font-medium">No literary extracts found</h3>
                    <p className="text-muted-foreground mt-1">
                      Try adjusting your search or add a new extract
                    </p>
                  </div>
                ) : (
                  filteredExtracts?.map((extract) => (
                    <ExtractCard 
                      key={extract.id} 
                      extract={extract}
                      onStartSession={handleStartSession}
                    />
                  ))
                )}
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="my-extracts" className="mt-6">
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredExtracts?.length === 0 ? (
                  <div className="col-span-full py-8 text-center">
                    <h3 className="text-lg font-medium">No extracts created by you</h3>
                    <p className="text-muted-foreground mt-1">
                      Add your own literary extracts to practice with
                    </p>
                  </div>
                ) : (
                  filteredExtracts?.map((extract) => (
                    <ExtractCard 
                      key={extract.id} 
                      extract={extract}
                      onStartSession={handleStartSession}
                    />
                  ))
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

interface ExtractCardProps {
  extract: LiteraryExtract;
  onStartSession: (extractId: number) => void;
}

function ExtractCard({ extract, onStartSession }: ExtractCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showFullContent, setShowFullContent] = useState(false);
  const { user } = useAuth();
  const [, navigate] = useLocation();
  
  // Format the created date
  const formattedDate = new Date(extract.createdAt).toLocaleDateString();
  
  // Truncate the content for display
  const truncatedContent = extract.content.length > 300 
    ? extract.content.substring(0, 300) + "..." 
    : extract.content;

  // Handle difficulty level display
  const getDifficultyBadge = () => {
    switch (extract.difficultyLevel) {
      case DifficultyLevel.BEGINNER:
        return <Badge variant="outline" className="bg-green-100">Beginner</Badge>;
      case DifficultyLevel.INTERMEDIATE:
        return <Badge variant="outline" className="bg-yellow-100">Intermediate</Badge>;
      case DifficultyLevel.ADVANCED:
        return <Badge variant="outline" className="bg-red-100">Advanced</Badge>;
      default:
        return null;
    }
  };

  return (
    <Card className={`overflow-hidden transition-all ${isExpanded ? 'col-span-full' : ''}`}>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="line-clamp-1">{extract.title}</CardTitle>
            <CardDescription>
              by {extract.author} • From "{extract.bookTitle}"
            </CardDescription>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setIsExpanded(!isExpanded)}>
                {isExpanded ? "Collapse" : "Expand"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onStartSession(extract.id)}>
                Start Practice Session
              </DropdownMenuItem>
              {extract.createdBy === user?.id && (
                <DropdownMenuItem>Edit Extract</DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {getDifficultyBadge()}
          {extract.genre && <Badge variant="outline">{extract.genre}</Badge>}
          {extract.tags?.slice(0, 3).map((tag, index) => (
            <Badge key={index} variant="secondary" className="text-xs">
              {tag}
            </Badge>
          ))}
        </div>
      </CardHeader>
      <CardContent className="pb-3">
        <div className="prose prose-sm max-w-none dark:prose-invert">
          <div 
            className={`${!showFullContent && !isExpanded ? 'line-clamp-4' : ''}`}
          >
            {showFullContent || isExpanded ? extract.content : truncatedContent}
          </div>
          {!isExpanded && extract.content.length > 300 && !showFullContent && (
            <Button 
              variant="link" 
              className="p-0 h-auto text-xs"
              onClick={() => setShowFullContent(true)}
            >
              Read more
            </Button>
          )}
        </div>
        
        {isExpanded && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {extract.themes && extract.themes.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-1">Themes</h4>
                <div className="flex flex-wrap gap-1">
                  {extract.themes.map((theme, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {theme}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {extract.characters && extract.characters.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-1">Characters</h4>
                <div className="flex flex-wrap gap-1">
                  {extract.characters.map((character, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {character}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {extract.literaryDevices && extract.literaryDevices.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold mb-1">Literary Devices</h4>
                <div className="flex flex-wrap gap-1">
                  {extract.literaryDevices.map((device, index) => (
                    <Badge key={index} variant="outline" className="text-xs">
                      {device}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
      <CardFooter className="flex justify-between pt-3">
        <div className="text-xs text-muted-foreground">
          Added: {formattedDate}
        </div>
        <Button onClick={() => onStartSession(extract.id)}>
          <Book className="mr-2 h-4 w-4" />
          Practice
        </Button>
      </CardFooter>
    </Card>
  );
}

interface AddNewExtractDialogProps {
  userId: number | undefined;
}

function AddNewExtractDialog({ userId }: AddNewExtractDialogProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [tagsInput, setTagsInput] = useState("");
  
  // Create extended validation schema with custom validations
  const extractFormSchema = insertLiteraryExtractSchema.extend({
    title: z.string().min(3, "Title must be at least 3 characters"),
    author: z.string().min(2, "Author name required"),
    content: z.string().min(50, "Content must be at least 50 characters").max(5000, "Content is too long (max 5000 characters)"),
    bookTitle: z.string().min(2, "Book title required"),
    curriculum: z.string().optional(),
    tags: z.string().optional().transform(val => 
      val ? val.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0) : []
    ),
  });

  // Define the form with react-hook-form
  const form = useForm<z.infer<typeof extractFormSchema>>({
    resolver: zodResolver(extractFormSchema),
    defaultValues: {
      title: "",
      author: "",
      content: "",
      bookTitle: "",
      pageReference: "",
      genre: "",
      difficultyLevel: "standard",
      curriculum: "IB English B",
      createdBy: userId,
      tags: []
    }
  });

  // Set userId when it becomes available
  useEffect(() => {
    if (userId) {
      form.setValue("createdBy", userId);
    }
  }, [userId, form]);

  // Create mutation for adding new extract
  const addExtractMutation = useMutation({
    mutationFn: async (data: z.infer<typeof extractFormSchema>) => {
      return await apiRequest("POST", "/api/literary-extracts", data);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Literary extract added successfully",
      });
      // Reset form and close dialog
      form.reset();
      setTagsInput("");
      setOpen(false);
      // Invalidate queries to refetch extracts
      queryClient.invalidateQueries({ queryKey: ["/api/literary-extracts"] });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to add literary extract",
        variant: "destructive",
      });
    }
  });

  // Handle form submission
  const onSubmit = (data: z.infer<typeof extractFormSchema>) => {
    // Create tags array from comma-separated string
    if (tagsInput) {
      const tagsArray = tagsInput.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);
      data.tags = tagsArray;
    }
    
    addExtractMutation.mutate(data);
  };

  // Handle tag input changes
  const handleTagsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTagsInput(e.target.value);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="mt-4 sm:mt-0">
          <Plus className="mr-2 h-4 w-4" />
          Add New Extract
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Literary Extract</DialogTitle>
          <DialogDescription>
            Add a literary extract for students to practice prepared speech with.
          </DialogDescription>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Extract Title</FormLabel>
                    <FormControl>
                      <Input placeholder="Title of the extract" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="author"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Author</FormLabel>
                    <FormControl>
                      <Input placeholder="Author's name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="bookTitle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Book Title</FormLabel>
                    <FormControl>
                      <Input placeholder="Title of the book" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="pageReference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Page Reference</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., pp. 45-46" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="genre"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Genre</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Novel, Poetry, Drama" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="difficultyLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Difficulty Level</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select difficulty level" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="standard">Standard Level</SelectItem>
                        <SelectItem value="higher">Higher Level</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <FormField
                control={form.control}
                name="curriculum"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Curriculum</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select curriculum" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="IB English B">IB English B</SelectItem>
                        <SelectItem value="IB English A">IB English A</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              
              <div className="col-span-1 md:col-span-2">
                <FormItem>
                  <FormLabel>Tags</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="Enter comma-separated tags (e.g., identity, human ingenuity)"
                      value={tagsInput}
                      onChange={handleTagsChange}
                    />
                  </FormControl>
                  <FormDescription>
                    Enter tags separated by commas. The 5 IB topics are: Identities, Experiences, Human Ingenuity, Social Organization, Sharing the Planet.
                  </FormDescription>
                </FormItem>
              </div>
              
              <div className="col-span-1 md:col-span-2">
                <FormField
                  control={form.control}
                  name="content"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Extract Content</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="Enter the literary extract text here (40 lines max)"
                          className="min-h-[200px] resize-y"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        Maximum 40 lines of text. This will be displayed to students for analysis.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
            
            <DialogFooter>
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setOpen(false)}
                disabled={addExtractMutation.isPending}
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={addExtractMutation.isPending}
              >
                {addExtractMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : "Save Extract"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}