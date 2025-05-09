import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Mic, AlertCircle, CheckCircle2 } from "lucide-react";

export default function RecorderTest() {
  const { toast } = useToast();
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const testMicrophone = async () => {
    try {
      setStatus("idle");
      setErrorMessage("");
      
      // Basic request for microphone
      console.log("Requesting microphone access...");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      // If we get here, access was granted
      console.log("Microphone access granted!");
      
      // Stop the tracks to release the microphone
      stream.getTracks().forEach(track => track.stop());
      
      setStatus("success");
      toast({
        title: "Microphone Access Successful",
        description: "Your browser has successfully granted microphone access.",
      });
    } catch (err) {
      console.error("Microphone test error:", err);
      setStatus("error");
      setErrorMessage(err instanceof Error ? err.message : "Unknown error");
      toast({
        title: "Microphone Access Failed",
        description: err instanceof Error ? err.message : "Could not access microphone",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="container py-10">
      <Card className="max-w-md mx-auto">
        <CardHeader>
          <CardTitle>Microphone Access Test</CardTitle>
          <CardDescription>Test if your browser allows microphone access</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-center py-4">
            {status === "idle" && (
              <div className="text-muted-foreground">
                Click the button below to test your microphone access
              </div>
            )}
            
            {status === "success" && (
              <div className="flex items-center justify-center text-green-500 gap-2">
                <CheckCircle2 className="h-5 w-5" />
                <span>Microphone access granted successfully!</span>
              </div>
            )}
            
            {status === "error" && (
              <div className="space-y-2">
                <div className="flex items-center justify-center text-red-500 gap-2">
                  <AlertCircle className="h-5 w-5" />
                  <span>Microphone access denied</span>
                </div>
                <div className="text-sm text-muted-foreground bg-muted p-2 rounded-md">
                  {errorMessage}
                </div>
                <div className="text-sm">
                  Check your browser permissions by clicking the camera/microphone icon in the address bar.
                </div>
              </div>
            )}
          </div>
          
          <Button 
            className="w-full" 
            onClick={testMicrophone}
          >
            <Mic className="mr-2 h-4 w-4" />
            Test Microphone Access
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}