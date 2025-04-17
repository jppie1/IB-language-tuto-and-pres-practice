import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";
import { useState } from "react";
import { formatTime } from "@/lib/conversationUtils";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

// Session type
interface Session {
  id: number;
  topic: string;
  startTime: string;
  endTime?: string | null;
  duration?: number | null;
  userId: number | null;
}

export function UserProfile() {
  const { user, logoutMutation } = useAuth();
  const [, navigate] = useLocation();

  // Fetch user sessions
  const { data: sessions, isLoading } = useQuery<Session[]>({
    queryKey: ["/api/my-sessions"],
    queryFn: getQueryFn({ on401: "throw" }),
    enabled: !!user,
  });

  // Handle logout click
  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSuccess: () => {
        navigate("/auth");
      },
    });
  };

  // Handle session click
  const handleSessionClick = (sessionId: number) => {
    navigate(`/sessions/${sessionId}`);
  };

  // Format date for display
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Welcome, {user.username}</h1>
          <p className="text-muted-foreground">View your practice history and start a new session</p>
        </div>
        <Button onClick={handleLogout} variant="outline">
          {logoutMutation.isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Logging out
            </>
          ) : (
            "Logout"
          )}
        </Button>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Your Practice Sessions</h2>
        
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : sessions && sessions.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sessions.map((session) => (
              <Card 
                key={session.id} 
                className="cursor-pointer hover:bg-accent/50 transition-colors"
                onClick={() => handleSessionClick(session.id)}
              >
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">{session.topic}</CardTitle>
                  <CardDescription>
                    {formatDate(session.startTime)}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm">
                    {session.duration 
                      ? `Duration: ${formatTime(session.duration)}` 
                      : "Session in progress"}
                  </p>
                </CardContent>
                <CardFooter>
                  <Button variant="ghost" size="sm" className="w-full">
                    View Details
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <div className="bg-muted rounded-lg p-8 text-center">
            <h3 className="text-lg font-medium mb-2">No practice sessions yet</h3>
            <p className="text-muted-foreground mb-4">
              Start a new session to begin practicing your English speaking skills
            </p>
            <Button onClick={() => navigate("/")}>Start New Session</Button>
          </div>
        )}
      </div>
    </div>
  );
}