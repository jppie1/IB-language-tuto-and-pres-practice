import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Mic, AlertCircle, CheckCircle2, Info, RefreshCw, ExternalLink } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";

export default function RecorderTest() {
  const { toast } = useToast();
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [browserInfo, setBrowserInfo] = useState("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [mimeTypes, setMimeTypes] = useState<string[]>([]);
  const [recordingSupported, setRecordingSupported] = useState<boolean | null>(null);

  // Check for supported MIME types
  useEffect(() => {
    const checkMimeTypes = () => {
      const types = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/mpeg'];
      const supported: string[] = [];
      
      if (typeof MediaRecorder !== 'undefined') {
        types.forEach(type => {
          if (MediaRecorder.isTypeSupported(type)) {
            supported.push(type);
          }
        });
        
        setMimeTypes(supported);
        setRecordingSupported(supported.length > 0);
      } else {
        setRecordingSupported(false);
      }
    };
    
    checkMimeTypes();
  }, []);
  
  // Get browser info
  useEffect(() => {
    const getBrowserInfo = () => {
      const userAgent = navigator.userAgent;
      const browserInfo = `
        User Agent: ${userAgent}
        Platform: ${navigator.platform}
        Vendor: ${navigator.vendor}
        Cookies Enabled: ${navigator.cookieEnabled}
        Language: ${navigator.language}
      `;
      setBrowserInfo(browserInfo);
    };
    
    getBrowserInfo();
  }, []);
  
  const enumerateDevices = async () => {
    try {
      console.log("Enumerating media devices...");
      const deviceList = await navigator.mediaDevices.enumerateDevices();
      const audioDevices = deviceList.filter(device => device.kind === 'audioinput');
      console.log("Found audio input devices:", audioDevices.length);
      setDevices(audioDevices);
      
      if (audioDevices.length === 0) {
        toast({
          title: "No Audio Devices Found",
          description: "Your browser doesn't detect any microphones connected to your device.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Audio Devices Detected",
          description: `Found ${audioDevices.length} audio input devices.`,
        });
      }
    } catch (err) {
      console.error("Error enumerating devices:", err);
      toast({
        title: "Device Detection Failed",
        description: err instanceof Error ? err.message : "Failed to detect audio devices",
        variant: "destructive",
      });
    }
  };

  const testMicrophone = async () => {
    try {
      setStatus("idle");
      setErrorMessage("");
      
      // First, check if getUserMedia is even supported
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("getUserMedia is not supported in this browser");
      }
      
      // Basic request for microphone
      console.log("Requesting microphone access...");
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          // Start with minimal constraints for maximum compatibility
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        } 
      });
      
      // If we get here, access was granted
      console.log("Microphone access granted!");
      console.log("Stream tracks:", stream.getTracks().map(track => track.kind));
      
      // Try to create a MediaRecorder instance to test if recording is possible
      if (typeof MediaRecorder !== 'undefined') {
        try {
          console.log("Testing MediaRecorder...");
          let recorder: MediaRecorder | null = null;
          
          // Try with different MIME types
          for (const type of mimeTypes) {
            try {
              console.log(`Trying MIME type: ${type}`);
              recorder = new MediaRecorder(stream, { mimeType: type });
              console.log(`MediaRecorder created successfully with MIME type: ${type}`);
              break;
            } catch (e) {
              console.log(`Failed to create MediaRecorder with MIME type ${type}:`, e);
            }
          }
          
          // If no MIME type worked, try without specifying one
          if (!recorder) {
            console.log("Trying MediaRecorder without MIME type");
            recorder = new MediaRecorder(stream);
            console.log("MediaRecorder created successfully without MIME type");
          }
          
          // Test starting and stopping the recorder
          if (recorder) {
            console.log("Starting MediaRecorder for 500ms");
            recorder.start();
            setTimeout(() => {
              recorder!.stop();
              console.log("MediaRecorder stopped successfully");
            }, 500);
          }
        } catch (recorderErr) {
          console.error("MediaRecorder test failed:", recorderErr);
          throw new Error(`Microphone access granted but MediaRecorder failed: ${recorderErr instanceof Error ? recorderErr.message : 'Unknown error'}`);
        }
      }
      
      // Stop all tracks to release the microphone
      stream.getTracks().forEach(track => {
        console.log(`Stopping ${track.kind} track`);
        track.stop();
      });
      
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
      <Card className="max-w-3xl mx-auto">
        <CardHeader>
          <CardTitle>Microphone & Recording Diagnostics</CardTitle>
          <CardDescription>
            Test browser microphone access and diagnose recording issues
          </CardDescription>
        </CardHeader>
        
        <Tabs defaultValue="test">
          <div className="px-6 mb-4">
            <TabsList className="w-full">
              <TabsTrigger value="test">Microphone Test</TabsTrigger>
              <TabsTrigger value="diagnostics">Browser Diagnostics</TabsTrigger>
              <TabsTrigger value="troubleshooting">Troubleshooting</TabsTrigger>
            </TabsList>
          </div>
          
          <TabsContent value="test" className="px-6">
            <div className="space-y-4">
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
                    <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md">
                      {errorMessage}
                    </div>
                  </div>
                )}
              </div>
              
              <div className="flex flex-col gap-2">
                <Button 
                  className="w-full" 
                  onClick={testMicrophone}
                >
                  <Mic className="mr-2 h-4 w-4" />
                  Test Microphone Access
                </Button>
                
                <Button 
                  className="w-full"
                  variant="outline"
                  onClick={enumerateDevices}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Scan for Audio Devices
                </Button>
              </div>
              
              {devices.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-sm font-medium mb-2">Detected Audio Devices:</h3>
                  <div className="bg-muted p-3 rounded-md text-sm">
                    <ul className="space-y-2">
                      {devices.map((device, index) => (
                        <li key={index} className="overflow-hidden text-ellipsis">
                          {device.label || `Device ${index + 1} (no label available)`}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </TabsContent>
          
          <TabsContent value="diagnostics" className="space-y-4 px-6">
            <div>
              <h3 className="text-sm font-medium mb-2">Browser Information:</h3>
              <pre className="bg-muted p-3 rounded-md text-xs overflow-auto whitespace-pre-wrap">
                {browserInfo}
              </pre>
            </div>
            
            <div>
              <h3 className="text-sm font-medium mb-2">MediaRecorder Support:</h3>
              <div className="bg-muted p-3 rounded-md">
                <p className="text-sm mb-2">
                  MediaRecorder API: {typeof MediaRecorder !== 'undefined' ? '✅ Supported' : '❌ Not Supported'}
                </p>
                
                {recordingSupported === false && (
                  <p className="text-sm text-red-500">
                    Your browser doesn't support the MediaRecorder API or any compatible audio formats.
                  </p>
                )}
                
                {mimeTypes.length > 0 && (
                  <div className="mt-2">
                    <p className="text-sm mb-1">Supported MIME types:</p>
                    <ul className="list-disc list-inside text-xs space-y-1">
                      {mimeTypes.map((type, index) => (
                        <li key={index}>{type}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
            
            <div>
              <h3 className="text-sm font-medium mb-2">Audio API Support:</h3>
              <div className="bg-muted p-3 rounded-md">
                <p className="text-sm">
                  getUserMedia: {navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? '✅ Supported' : '❌ Not Supported'}
                </p>
                <p className="text-sm">
                  enumerateDevices: {navigator.mediaDevices && navigator.mediaDevices.enumerateDevices ? '✅ Supported' : '❌ Not Supported'}
                </p>
                <p className="text-sm">
                  AudioContext: {typeof AudioContext !== 'undefined' || typeof (window as any).webkitAudioContext !== 'undefined' ? '✅ Supported' : '❌ Not Supported'}
                </p>
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="troubleshooting" className="space-y-4 px-6">
            <div>
              <h3 className="text-sm font-medium mb-2">Common Solutions:</h3>
              <ul className="space-y-3">
                <li className="bg-muted p-3 rounded-md">
                  <h4 className="font-medium text-sm">Check Browser Permissions</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    Look for the camera/microphone icon in your browser's address bar. Click it and make sure microphone access is allowed.
                  </p>
                </li>
                
                <li className="bg-muted p-3 rounded-md">
                  <h4 className="font-medium text-sm">Try a Different Browser</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    Chrome and Firefox have the best support for audio recording. Try using one of these browsers if you're experiencing issues.
                  </p>
                </li>
                
                <li className="bg-muted p-3 rounded-md">
                  <h4 className="font-medium text-sm">Check System Settings</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    Make sure your microphone is properly connected and enabled in your system settings. On Windows, check Privacy & Security settings for microphone access.
                  </p>
                </li>
                
                <li className="bg-muted p-3 rounded-md">
                  <h4 className="font-medium text-sm">Using Headphones with Microphone</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    If using a headset or earbuds with a microphone, ensure they're properly connected and selected as the input device.
                  </p>
                </li>
                
                <li className="bg-muted p-3 rounded-md">
                  <h4 className="font-medium text-sm">Clear Browser Data</h4>
                  <p className="text-sm text-muted-foreground mt-1">
                    Sometimes clearing cache and cookies can resolve permission issues. Try clearing your browser data and restarting the browser.
                  </p>
                </li>
              </ul>
            </div>
          </TabsContent>
        </Tabs>
        
        <CardFooter className="flex-col items-start pt-6">
          <div className="flex items-start gap-2 text-sm text-muted-foreground">
            <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <p>
              If you're using Replit's browser environment, try opening this application in an external browser 
              for better microphone support. <a href="https://replit.com/@username/project" className="text-primary underline flex items-center gap-1" target="_blank">
                Open in external browser <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}