import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import AuthPage from "@/pages/AuthPage";
import ProfilePage from "@/pages/ProfilePage";
import TopicsPage from "@/pages/TopicsPage";
import SimpleConversationPage from "@/pages/SimpleConversationPage";
import SimpleConversation2Page from "@/pages/SimpleConversation2Page";
import RecorderTestPage from "@/pages/RecorderTest";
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
          <ProtectedRoute path="/" component={Home} />
          <ProtectedRoute path="/profile" component={ProfilePage} />
          <ProtectedRoute path="/topics" component={TopicsPage} />
          <Route path="/simple" component={SimpleConversation2Page} />
          <Route path="/recorder-test" component={RecorderTestPage} />
          <Route path="/old-simple" component={SimpleConversationPage} />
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
