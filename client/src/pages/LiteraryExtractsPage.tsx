import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { queryClient } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { DifficultyLevel } from "@shared/schema";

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
          
          <Dialog>
            <DialogTrigger asChild>
              <Button className="mt-4 sm:mt-0">
                <Plus className="mr-2 h-4 w-4" />
                Add New Extract
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Add New Literary Extract</DialogTitle>
                <DialogDescription>
                  This feature will be implemented in a future update.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline">Cancel</Button>
                <Button disabled>Save Extract</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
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