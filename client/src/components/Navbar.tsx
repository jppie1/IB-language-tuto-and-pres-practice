import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Loader2, User, LogOut, BookOpen, Mic, Scroll, MessageSquare } from "lucide-react";

export function Navbar() {
  const { user, isLoading, logoutMutation } = useAuth();
  const [location, navigate] = useLocation();

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSuccess: () => {
        navigate("/auth");
      },
    });
  };

  return (
    <header className="border-b">
      <div className="container flex h-16 items-center justify-between px-4">
        <Link href="/">
          <Button variant="link" className="p-0 text-xl font-bold">
            IB English Practice
          </Button>
        </Link>

        <nav className="flex items-center gap-4">
          <div className="hidden md:flex md:gap-2">
            <Link href="/">
              <Button 
                variant={location === "/" ? "default" : "outline"} 
                size="sm"
              >
                <Mic className="mr-2 h-4 w-4" /> Conversation
              </Button>
            </Link>
            <Link href="/literary-extracts">
              <Button 
                variant={location === "/literary-extracts" || location.startsWith("/prepared-speech") ? "default" : "outline"} 
                size="sm"
              >
                <Scroll className="mr-2 h-4 w-4" /> Prepared Speech
              </Button>
            </Link>
          </div>
          
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-9 w-9 rounded-full">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="bg-primary/10 text-primary">
                      {user.username.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="flex items-center justify-start gap-2 p-2">
                  <div className="flex flex-col space-y-1 leading-none">
                    <p className="font-medium">{user.username}</p>
                  </div>
                </div>
                <DropdownMenuSeparator />
                
                {/* Mobile-only navigation items */}
                <div className="md:hidden">
                  <DropdownMenuItem asChild>
                    <Link href="/" className="cursor-pointer w-full flex items-center">
                      <Mic className="mr-2 h-4 w-4" />
                      Conversation Practice
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/literary-extracts" className="cursor-pointer w-full flex items-center">
                      <Scroll className="mr-2 h-4 w-4" />
                      Prepared Speech
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </div>
                
                <DropdownMenuItem asChild>
                  <Link href="/profile" className="cursor-pointer w-full flex items-center">
                    <User className="mr-2 h-4 w-4" />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/topics" className="cursor-pointer w-full flex items-center">
                    <BookOpen className="mr-2 h-4 w-4" />
                    Custom Topics
                  </Link>
                </DropdownMenuItem>
                {user.isAdmin && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin" className="cursor-pointer w-full flex items-center">
                      <MessageSquare className="mr-2 h-4 w-4" />
                      Admin Topics
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  disabled={logoutMutation.isPending}
                  onClick={handleLogout}
                >
                  {logoutMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Logging out...
                    </>
                  ) : (
                    <>
                      <LogOut className="mr-2 h-4 w-4" />
                      Logout
                    </>
                  )}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button variant="default" onClick={() => navigate("/auth")}>
              Login
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}