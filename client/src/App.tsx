import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import NotFound from "@/pages/not-found";
import AuthPage from "@/pages/AuthPage";
import ProfilePage from "@/pages/ProfilePage";
import TopicsPage from "@/pages/TopicsPage";
import ConversationPage from "@/pages/ConversationPage";
import LiteraryExtractsPage from "@/pages/LiteraryExtractsPage";
import PreparedSpeechPage from "@/pages/PreparedSpeechPage";
import DiscussionPage from "@/pages/DiscussionPage";
import DirectTranscriptPage from "@/pages/DirectTranscriptPage";
import RecorderTest from "@/pages/RecorderTest";
import { AuthProvider } from "@/hooks/use-auth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Navbar } from "@/components/Navbar";

function Router() {
  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      <main className="flex-1">
        <Switch>
          <Route path="/auth" component={AuthPage} />
          <ProtectedRoute path="/" component={ConversationPage} />
          <ProtectedRoute path="/profile" component={ProfilePage} />
          <ProtectedRoute path="/topics" component={TopicsPage} />
          <ProtectedRoute path="/literary-extracts" component={LiteraryExtractsPage} />
          <ProtectedRoute path="/prepared-speech/:id" component={PreparedSpeechPage} />
          <ProtectedRoute path="/discussion/:id" component={DiscussionPage} />
          <ProtectedRoute path="/direct-transcript/:preparedSpeechId/:discussionId" component={DirectTranscriptPage} />
          <ProtectedRoute path="/recorder-test" component={RecorderTest} />
          <Route component={NotFound} />
        </Switch>
      </main>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router />
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
