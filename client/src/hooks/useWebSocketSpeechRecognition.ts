import { useCallback, useEffect, useRef, useState } from 'react';

// Add global access to WebSocket and recovery mechanisms
declare global {
  interface Window {
    speechRecognitionWS?: WebSocket;
    setTranscriptFromTextInput?: (text: string) => void;
    wsPingInterval?: NodeJS.Timeout | null;
    _autoRecoveryTimer?: NodeJS.Timeout | null;
    _wsReconnectAttempts?: number;
    _lastMessageTimestamp?: number; // Track when last successful message was received
    _processingTimeout?: NodeJS.Timeout | null; // Timeout for automated recovery
    _isRecovering?: boolean; // Flag to prevent multiple recovery attempts
  }
}

// Initialize global state if not already set
if (typeof window !== 'undefined') {
  window._wsReconnectAttempts = window._wsReconnectAttempts || 0;
  window._lastMessageTimestamp = window._lastMessageTimestamp || 0;
  window._isRecovering = window._isRecovering || false;
}

/**
 * Interface for the WebSocket speech recognition hook options
 */
interface UseWebSocketSpeechRecognitionOptions {
  onResult?: (transcript: string) => void;
  onEnd?: () => void;
  onStart?: () => void;
  onError?: (error: any) => void;
  sessionId?: number;
  userId?: number;
}

/**
 * Interface for the hook return values
 */
interface UseWebSocketSpeechRecognitionReturn {
  transcript: string;
  isListening: boolean;
  startListening: () => void;
  stopListening: () => void;
  resetTranscript: () => void;
  browserSupportsSpeechRecognition: boolean;
  microphoneAccessGranted: boolean | null; // null = unknown, true = granted, false = denied
  requestMicrophoneAccess: () => Promise<boolean>;
}

/**
 * A hook that provides a more reliable speech recognition service using WebSockets
 * instead of the browser's inconsistent SpeechRecognition API
 */
/**
 * A hook that provides a reliable push-to-talk speech recognition service using WebSockets
 * with OpenAI's Whisper API for better accuracy compared to browser's SpeechRecognition
 * 
 * This implementation uses a more reliable approach:
 * 1. User explicitly starts recording with push-to-talk
 * 2. Audio is collected in larger chunks for more accurate transcription
 * 3. When user stops recording, final audio is processed
 * 4. Clear feedback is provided during each state
 */
export function useWebSocketSpeechRecognition({
  onResult,
  onEnd,
  onStart,
  onError,
  sessionId,
  userId
}: UseWebSocketSpeechRecognitionOptions = {}): UseWebSocketSpeechRecognitionReturn {
  // State for transcript and listening status
  const [transcript, setTranscript] = useState<string>('');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [microphoneAccessGranted, setMicrophoneAccessGranted] = useState<boolean | null>(null);
  
  // WebSocket and reconnection refs
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttempts = useRef<number>(0);
  const reconnectTimer = useRef<NodeJS.Timeout | null>(null);
  const transcriptParts = useRef<string[]>([]);
  const forcedReconnect = useRef<boolean>(false);
  
  // Audio recording refs for push-to-talk model
  const audioChunks = useRef<Blob[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  
  // Browser support check
  const [browserSupport, setBrowserSupport] = useState<boolean>(true);
  
  // Clean up function to be called on unmount or when stopping recognition
  const cleanup = useCallback(() => {
    if (wsRef.current) {
      // Send a clean disconnect message if possible
      if (wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({
            type: 'disconnect',
            sessionId,
            reason: 'user_initiated'
          }));
        } catch (e) {
          console.error("Failed to send disconnect message:", e);
        }
      }
      
      wsRef.current.close();
      wsRef.current = null;
    }
    
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
    
    // Also clean up ping interval if it exists
    if (window.wsPingInterval) {
      clearInterval(window.wsPingInterval);
      window.wsPingInterval = null;
    }
  }, [sessionId]);
  
  // Request microphone access
  const requestMicrophoneAccess = useCallback(async (): Promise<boolean> => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.error('Media devices API not supported');
        setBrowserSupport(false);
        return false;
      }
      
      console.log("Requesting microphone access...");
      await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log("Microphone access granted!");
      setMicrophoneAccessGranted(true);
      return true;
    } catch (error) {
      console.error('Error requesting microphone access:', error);
      setMicrophoneAccessGranted(false);
      if (onError) onError(error);
      return false;
    }
  }, [onError]);
  
  // Initialize WebSocket connection with better error handling and reconnection
  const initializeWebSocket = useCallback(() => {
    // Force close any existing connection that might be stale
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
        try {
          console.log("Closing existing WebSocket connection before initializing a new one");
          wsRef.current.close();
        } catch (e) {
          console.error("Error closing existing WebSocket:", e);
        }
      }
      wsRef.current = null;
    }
    
    // Create WebSocket connection
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/speech`;
    
    console.log(`Connecting to WebSocket speech service at ${wsUrl}`);
    
    // Create WebSocket with automatic reconnection capability
    const ws = new WebSocket(wsUrl);
    
    // Setup ping-pong for keeping connection alive
    
    // Helper to setup ping interval
    const setupPingInterval = () => {
      // Clear any existing interval
      if (window.wsPingInterval) {
        clearInterval(window.wsPingInterval);
        window.wsPingInterval = null;
      }
      
      // Setup new ping interval - send ping every 10 seconds (reduced from 20)
      window.wsPingInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            // Send a ping message to keep connection alive
            ws.send(JSON.stringify({ type: 'ping' }));
            console.log("Sent ping to keep WebSocket alive");
          } catch (e) {
            console.error("Error sending ping:", e);
            
            // If we can't ping, try to reconnect immediately
            if (wsRef.current === ws) {
              console.log("Failed to ping, forcing reconnection...");
              ws.close();
            }
          }
        } else if (ws.readyState !== WebSocket.CONNECTING) {
          // If the WebSocket is not open or connecting, try to reconnect
          console.log("WebSocket not open during ping check, reconnecting...");
          if (wsRef.current === ws) {
            initializeWebSocket();
          }
        }
      }, 10000);
    };
    
    wsRef.current = ws;
    
    // Make WebSocket available globally for development
    window.speechRecognitionWS = ws;
    
    // Set up a function to manually update transcript
    window.setTranscriptFromTextInput = (text: string) => {
      console.log("Setting transcript from text input:", text);
      setTranscript(text);
      if (onResult) onResult(text);
    };
    
    // Setup ping interval on connection
    ws.addEventListener('open', () => {
      console.log('WebSocket connection established');
      setupPingInterval();
    });
    
    // Set up event handlers
    ws.onopen = () => {
      console.log('WebSocket connection established');
      reconnectAttempts.current = 0; // Reset reconnect counter on successful connection
      
      // Send any necessary initialization data
      if (sessionId) {
        ws.send(JSON.stringify({
          type: 'init',
          sessionId,
          userId
        }));
      }
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        switch (data.type) {
          case 'connected': 
            console.log('Connected to speech service:', data.message);
            break;
            
          case 'status':
            console.log('Speech service status:', data.status, data.message);
            break;
            
          case 'transcript':
            // Process transcript
            if (data.interim) {
              // Just display interim results
              if (onResult) onResult(data.text);
            } else {
              // Accumulate text to maintain the conversation history
              // Only add if the text is not empty and not just "you"
              console.log("WebSocket speech recognition result:", data.text);
              
              // Enhanced filtering for common false positives like "Thanks for watching" and prompt leakage
              // Note: We're specifically NOT filtering legitimate short responses like "Thank you" or "Yes" anymore
              const commonFalsePositives = [
                "Thanks for watching",
                "Thank you for watching",
                "don't forget to like and subscribe",
                "conversation with a student",
                "Student speaking English",
                "IB English B curriculum",
                "Transcribe",
                "This is a conversation",
                "academic topics",
                "speaking about academic topics",
                "related to the IB",
                "without adding any context",
                "exactly what is being said",
                "is being spoken"
              ];
              
              const trimmedText = data.text.trim();
              const isCommonFalsePositive = commonFalsePositives.some(phrase => 
                trimmedText.toLowerCase().includes(phrase.toLowerCase())
              );
              
              // Expanded list of short but valid responses 
              const isShortPhrase = /^(thank you|thanks|yes|no|okay|sure|maybe|perhaps|i agree|i disagree|i'm not sure|i think so|i don't think so)\.?!?$/i.test(trimmedText);
              
              // Always recognize these short phrases even if they match other patterns
              if (isShortPhrase) {
                console.log("Detected valid short phrase:", trimmedText);
              }
              
              if ((trimmedText && 
                  !/^you\s*$/i.test(trimmedText) && 
                  !isCommonFalsePositive) || isShortPhrase) {
                setTranscript(prevTranscript => {
                  // Combine with previous transcript without duplication
                  const newText = data.text.trim();
                  
                  // Check if the new text is already contained in the previous transcript
                  if (prevTranscript.includes(newText)) {
                    console.log("Text already in transcript, not adding");
                    return prevTranscript;
                  }
                  
                  // Add to transcript, separating with a newline
                  const updatedTranscript = prevTranscript 
                    ? `${prevTranscript}\n${newText}`
                    : newText;
                  
                  console.log("Updated transcript:", updatedTranscript);
                  if (onResult) onResult(updatedTranscript);
                  return updatedTranscript;
                });
              } else {
                if (isCommonFalsePositive) {
                  console.log("Filtered out false positive:", trimmedText);
                } else {
                  console.log("Ignoring empty or simple 'you' transcript");
                }
              }
            }
            break;
            
          case 'error':
            console.error('Speech service error:', data.message);
            if (onError) onError(data.message);
            break;
            
          case 'pong':
            // Received pong response from server, connection is alive
            console.log('Received pong from server, connection healthy');
            break;
            
          default:
            console.log('Unknown message type:', data.type);
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
        if (onError) onError(error);
      }
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      if (onError) onError(error);
    };
    
    ws.onclose = (event) => {
      console.log(`WebSocket connection closed: ${event.code} ${event.reason}`);
      
      // Mark as null only if this is still our current WebSocket
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      
      // Always attempt to reconnect if we were actively listening
      // or if the connection was closed unexpectedly (codes 1006, 1001, 1011, 1012)
      const unexpectedCloseCodes = [1006, 1001, 1011, 1012];
      if (isListening || unexpectedCloseCodes.includes(event.code)) {
        reconnectAttempts.current++;
        
        // Aggressive reconnection strategy, especially for code 1006 (abnormal closure)
        let baseDelay = 500; // Start with a quick retry
        if (event.code === 1006) {
          // For code 1006 (abnormal closure), use even more aggressive reconnection
          baseDelay = 300;
          console.log("Abnormal closure detected (code 1006) - using aggressive reconnection strategy");
        }
        
        // Cap max attempts at 10, but keep trying with a max delay
        const maxAttempts = 10;
        const useExponentialBackoff = reconnectAttempts.current <= maxAttempts;
        
        // Calculate delay with exponential backoff, but with a maximum
        const delay = useExponentialBackoff 
          ? Math.min(baseDelay * Math.pow(1.2, reconnectAttempts.current), 5000) // Reduced max delay to 5 seconds
          : 5000; // After max attempts, just retry every 5 seconds
          
        console.log(`Attempting to reconnect in ${delay}ms (attempt ${reconnectAttempts.current})`);
        
        reconnectTimer.current = setTimeout(() => {
          console.log(`Executing scheduled reconnection (attempt ${reconnectAttempts.current})...`);
          if (isListening || !wsRef.current) {
            // If we're on a high reconnect attempt, reset the WebSocket URL path
            // This helps with potential server-side socket cleanup issues
            if (reconnectAttempts.current > 5) {
              console.log("Multiple reconnect attempts - forcibly resetting WebSocket connection");
              initializeWebSocket();
              
              // Also try resetting any processing state on the client side
              if (isListening) {
                console.log("Attempting to recover from 'stuck at processing' state");
                // Brief pause before sending start command again
                setTimeout(() => {
                  if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                    console.log("Resending start command to resume recognition");
                    wsRef.current.send(JSON.stringify({
                      type: 'start',
                      sessionId,
                      userId
                    }));
                  }
                }, 800);
              }
            } else {
              initializeWebSocket();
            }
          }
        }, delay);
      }
    };
  }, [isListening, onError, onResult, sessionId, userId]);
  
  // Push-to-talk audio recording implementation 
  const startPushToTalkRecording = useCallback(() => {
    console.log('Starting push-to-talk recording mode');
    
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.error('Media devices API not supported');
      if (onError) onError(new Error('Browser does not support media devices API'));
      return;
    }
    
    let mediaStream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    
    const startRecording = async () => {
      try {
        // Get microphone stream with audio constraints optimized for speech
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1, // Mono for better speech recognition
            sampleRate: 44100, // Higher sample rate for better quality
          }
        });
        
        // Clear any previous audio chunks
        audioChunks.current = [];
        
        // Set up MediaRecorder with optimal quality settings for speech
        const options = {
          mimeType: 'audio/webm;codecs=opus',
          audioBitsPerSecond: 128000 // Set a consistent bitrate for better handling
        };
        
        try {
          recorder = new MediaRecorder(mediaStream, options);
        } catch (error) {
          console.warn("Preferred audio format not supported, using default format");
          recorder = new MediaRecorder(mediaStream);
        }
        
        // When data becomes available, store it for later sending
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunks.current.push(event.data);
          }
        };
        
        // Start recording, collecting data in larger chunks (15 seconds) for better processing
        recorder.start(15000);
        
        // Set state to show we're recording
        setIsListening(true);
        if (onStart) onStart();
        
        // Store recorder for later stopping
        recorderRef.current = recorder;
        mediaStreamRef.current = mediaStream;
        
        console.log('Push-to-talk recording started');
      } catch (error) {
        console.error('Error starting push-to-talk recording:', error);
        if (onError) onError(error);
      }
    };
    
    startRecording();
  }, [onError, onStart]);
  
  // Start listening function using push-to-talk model
  const startListening = useCallback(async () => {
    if (isListening) {
      console.log('Already recording audio');
      return;
    }
    
    // Check microphone access
    if (microphoneAccessGranted === null || microphoneAccessGranted === false) {
      const granted = await requestMicrophoneAccess();
      if (!granted) {
        console.error('Cannot start speech recognition without microphone access');
        return;
      }
    }
    
    // Initialize WebSocket if needed
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      initializeWebSocket();
      
      // Give connection time to establish
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      // Notify the server that we're starting to listen
      wsRef.current.send(JSON.stringify({
        type: 'start',
        sessionId,
        userId
      }));
      
      // Start the push-to-talk recording
      startPushToTalkRecording();
      
      console.log('Push-to-talk recording started');
    } else {
      console.error('WebSocket connection not ready');
      if (onError) onError(new Error('WebSocket connection not ready'));
    }
  }, [isListening, microphoneAccessGranted, onError, requestMicrophoneAccess, initializeWebSocket, sessionId, userId, startPushToTalkRecording]);
  
  // Enhanced stop listening function for push-to-talk model
  const stopListening = useCallback(() => {
    console.log('Stopping push-to-talk recording...');
    
    if (!isListening) {
      console.log('Speech recognition is not active');
      return;
    }
    
    // Stop the media recorder if it exists
    if (recorderRef.current) {
      try {
        // First request data to get what we have so far
        if (recorderRef.current.state === 'recording') {
          recorderRef.current.requestData();
          
          // Then stop the recorder
          recorderRef.current.stop();
          console.log('MediaRecorder stopped');
        }
      } catch (error) {
        console.error('Error stopping MediaRecorder:', error);
      }
    }
    
    // Stop and release the media stream if it exists
    if (mediaStreamRef.current) {
      try {
        const tracks = mediaStreamRef.current.getTracks();
        tracks.forEach(track => {
          track.stop();
        });
        console.log('Media stream tracks stopped');
      } catch (error) {
        console.error('Error stopping media stream tracks:', error);
      }
    }
    
    // Send collected audio chunks to the server for processing
    if (audioChunks.current.length > 0 && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      console.log(`Processing ${audioChunks.current.length} audio chunks...`);
      
      // Combine all audio chunks into a single blob
      const audioBlob = new Blob(audioChunks.current, { type: 'audio/webm;codecs=opus' });
      
      // Convert blob to base64
      const reader = new FileReader();
      reader.onloadend = () => {
        try {
          const base64Audio = (reader.result as string).split(',')[1];
          
          // Send the audio data to the server
          wsRef.current?.send(JSON.stringify({
            type: 'audio',
            audioData: base64Audio,
            audioFormat: 'webm', // Default format for simplicity
            sessionId,
            userId,
            finalized: true // Mark as final so it gets processed immediately
          }));
          
          console.log(`Sent final combined audio (${(audioBlob.size / 1024).toFixed(1)} KB)`);
        } catch (err) {
          console.error("Error sending final audio data:", err);
        } finally {
          // Clear the audio chunks after sending
          audioChunks.current = [];
        }
      };
      reader.readAsDataURL(audioBlob);
    } else {
      console.log('No audio chunks to process or WebSocket not available');
      
      // Still send stop command to let server know we're done
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: 'stop',
          sessionId
        }));
      }
    }
    
    // Update state
    setIsListening(false);
    
    // Reset refs
    recorderRef.current = null;
    mediaStreamRef.current = null;
    
    if (onEnd) onEnd();
    console.log('Speech recognition stopped');
  }, [isListening, onEnd, sessionId, userId]);
  
  // Reset transcript function
  const resetTranscript = useCallback(() => {
    console.log("WebSocket speech recognition transcript reset");
    setTranscript('');
    transcriptParts.current = [];
    
    // Send a reset message to the server
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'reset',
        sessionId
      }));
    }
  }, [sessionId]);
  
  // Setup and cleanup effect
  useEffect(() => {
    // Check browser support for basic features needed
    // This is more about MediaDevices API than SpeechRecognition
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      console.warn('MediaDevices API not supported in this browser.');
      setBrowserSupport(false);
    }
    
    // Check for previously stored permission status
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      // Try to get microphone permission state
      navigator.permissions.query({ name: 'microphone' as PermissionName })
        .then(permissionStatus => {
          console.log("Current microphone permission state:", permissionStatus.state);
          
          // Update permission state based on browser's knowledge
          if (permissionStatus.state === 'granted') {
            setMicrophoneAccessGranted(true);
          } else if (permissionStatus.state === 'denied') {
            setMicrophoneAccessGranted(false);
          } else {
            // 'prompt' state - we don't know yet
            setMicrophoneAccessGranted(null);
          }
          
          // Listen for changes in permission
          permissionStatus.addEventListener('change', () => {
            console.log("Microphone permission state changed to:", permissionStatus.state);
            if (permissionStatus.state === 'granted') {
              setMicrophoneAccessGranted(true);
            } else {
              setMicrophoneAccessGranted(false);
            }
          });
        })
        .catch(error => {
          console.error("Error querying microphone permission:", error);
          setMicrophoneAccessGranted(null); // We don't know
        });
    }
    
    // Cleanup on unmount
    return () => {
      cleanup();
    };
  }, [cleanup]);
  
  // Original continuous streaming implementation (kept for reference)
  const processAudio = useCallback(() => {
    if (!isListening) return;
    
    let audioContext: AudioContext | null = null;
    let mediaStream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let audioProcessor: ScriptProcessorNode | null = null;
    let chunkInterval: NodeJS.Timeout | null = null;
    let pauseBetweenChunks = false;
    let silenceStartTime: number | null = null;
    let lastAudioLevel = 0;
    const SILENCE_THRESHOLD = 3; // Silence detection threshold - further lowered to be even more sensitive
    const PAUSE_DURATION_MS = 4500; // Pause duration in ms to consider a natural speech break - increased to 4.5 seconds for longer pauses
    
    const startRecording = async () => {
      try {
        // Get microphone stream with audio constraints optimized for speech
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1, // Mono for better speech recognition
            sampleRate: 44100, // Higher sample rate for better quality
          }
        });
        
        // Create audio context
        audioContext = new AudioContext();
        const source = audioContext.createMediaStreamSource(mediaStream);
        
        // Try to use audio formats in order of preference for Whisper API compatibility
        const mimeTypes = [
          'audio/wav',
          'audio/webm;codecs=opus',
          'audio/mp3',
          'audio/mpeg',
          'audio/ogg;codecs=opus',
          'audio/webm',
          'audio/ogg'
        ];
        
        // Find the first supported mime type
        let selectedMimeType = '';
        for (const type of mimeTypes) {
          if (MediaRecorder.isTypeSupported(type)) {
            selectedMimeType = type;
            console.log(`Using audio format: ${selectedMimeType}`);
            break;
          }
        }
        
        // Create recorder with best available format and high quality settings
        const options = { 
          mimeType: selectedMimeType, 
          audioBitsPerSecond: 256000, // 256 kbps for higher speech quality
          bitsPerSecond: 256000,
          sampleRate: 44100,
          numberOfChannels: 1
        };
        
        if (selectedMimeType) {
          recorder = new MediaRecorder(mediaStream, options);
        } else {
          // Fallback to browser's default format
          console.warn("None of the preferred audio formats are supported, using default format");
          recorder = new MediaRecorder(mediaStream);
        }
        
        // When data is available, send it to the WebSocket
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0 && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            // Convert blob to base64
            const reader = new FileReader();
            reader.onloadend = () => {
              try {
                const base64Audio = (reader.result as string).split(',')[1];
                
                // Check if this is the final chunk to mark it for processing
                const isFinalChunk = pauseBetweenChunks;
                
                // Get the MIME type to send with the audio
                const mimeType = recorder?.mimeType || '';
                const audioFormat = mimeType.split(';')[0].split('/')[1] || 'webm';
                
                console.log(`Using audio format: ${audioFormat}`);
                
                // Simple Voice Activity Detection (VAD)
                // Convert base64 to ArrayBuffer for analysis
                const binaryString = atob(base64Audio);
                const bytes = new Uint8Array(binaryString.length);
                for (let i = 0; i < binaryString.length; i++) {
                  bytes[i] = binaryString.charCodeAt(i);
                }
                
                // Analysis for VAD
                let hasAudioContent = false;
                
                if (bytes.length > 100) {
                  // Calculate average amplitude and variance
                  let sum = 0;
                  let max = 0;
                  let min = 255;
                  
                  // Sample a subset of the buffer for performance
                  const sampleSize = Math.min(1000, bytes.length);
                  const step = Math.floor(bytes.length / sampleSize);
                  
                  for (let i = 0; i < bytes.length; i += step) {
                    sum += bytes[i];
                    max = Math.max(max, bytes[i]);
                    min = Math.min(min, bytes[i]);
                  }
                  
                  // Calculate dynamic range and average
                  const dynamicRange = max - min;
                  const avg = sum / sampleSize;
                  
                  // Dynamic range and intensity thresholds for detecting speech with increased sensitivity
                  const dynamicRangeThreshold = 15; // Further lowered from 20 to capture even quieter speech
                  const avgThreshold = 5; // Minimum average amplitude lowered to better detect soft speech
                  
                  // Check both dynamic range and average intensity
                  hasAudioContent = dynamicRange > dynamicRangeThreshold || avg > avgThreshold;
                  
                  console.log(`Audio VAD: range = ${dynamicRange}, avg = ${avg.toFixed(2)}, hasContent = ${hasAudioContent}`);
                }
                
                // Only send if we detect actual audio content or if it's a final chunk
                if (hasAudioContent || isFinalChunk) {
                  wsRef.current?.send(JSON.stringify({
                    type: 'audio',
                    audioData: base64Audio,
                    audioFormat: audioFormat,
                    sessionId,
                    userId,
                    finalized: isFinalChunk
                  }));
                  
                  console.log(`Sent audio chunk (${(event.data.size / 1024).toFixed(1)} KB)${isFinalChunk ? ' - FINAL CHUNK' : ''}`);
                } else {
                  console.log(`Skipping silent audio chunk (${(event.data.size / 1024).toFixed(1)} KB)`);
                }
              } catch (err) {
                console.error("Error sending audio data:", err);
              }
            };
            reader.readAsDataURL(event.data);
          }
        };
        
        // Start recording with a 12-second chunk size for better speech context
        // Longer chunks significantly improve Whisper API transcription quality by giving more context
        recorder.start(12000); // Increased from 10000ms to 12000ms for even better context and complete sentences
        
        // Set up a interval to periodically pause and restart recording
        // This helps create natural breakpoints for the Whisper API to process
        chunkInterval = setInterval(() => {
          if (recorder && recorder.state === 'recording' && !pauseBetweenChunks) {
            pauseBetweenChunks = true;
            
            // Request data now to get what we have so far
            recorder.requestData();
            
            // Brief pause to create a clear boundary between speech segments
            setTimeout(() => {
              pauseBetweenChunks = false;
            }, 50); // Reduced to 50ms to minimize gaps between continuous speech
          }
        }, 12000); // Process in 12-second segments matching the recorder chunk size
        
        // Set up process for handling speech data and detecting pauses
        audioProcessor = audioContext.createScriptProcessor(4096, 1, 1);
        
        // Add audio processing for audio level monitoring only
        // Removed natural pause detection as it was causing excessive chunking
        audioProcessor.onaudioprocess = (e) => {
          const input = e.inputBuffer.getChannelData(0);
          let sum = 0;
          
          // Calculate RMS (root mean square) of the audio buffer
          for (let i = 0; i < input.length; i++) {
            sum += input[i] * input[i];
          }
          const rms = Math.sqrt(sum / input.length);
          const audioLevel = rms * 100;
          
          // Store the current audio level for reference
          lastAudioLevel = audioLevel;
          
          // Only log periodic audio levels for debugging (every ~5 seconds)
          if (Math.random() < 0.01) {
            console.log(`Current audio level: ${audioLevel.toFixed(2)}`);
          }
        };
        
        source.connect(audioProcessor);
        audioProcessor.connect(audioContext.destination);
        
        console.log('Started enhanced audio recording for Whisper API speech recognition');
      } catch (error) {
        console.error('Error starting audio recording:', error);
        if (onError) onError(error);
      }
    };
    
    // Start the recording process
    startRecording();
    
    // Cleanup function
    return () => {
      try {
        if (recorder) {
          // Request final data before stopping
          if (recorder.state === 'recording') {
            try {
              // Mark this as the final chunk
              pauseBetweenChunks = true;
              recorder.requestData();
              
              // Brief delay to ensure data is processed
              setTimeout(() => {
                if (recorder) {
                  recorder.stop();
                }
              }, 100);
            } catch (e) {
              console.warn("Error requesting final data chunk:", e);
              if (recorder) {
                recorder.stop();
              }
            }
          }
        }
        
        if (chunkInterval) {
          clearInterval(chunkInterval);
        }
        
        if (audioProcessor) {
          audioProcessor.disconnect();
        }
        
        if (mediaStream) {
          mediaStream.getTracks().forEach(track => track.stop());
        }
        
        if (audioContext && audioContext.state !== 'closed') {
          audioContext.close();
        }
        
        console.log('Cleaned up enhanced audio processing');
      } catch (error) {
        console.error('Error cleaning up audio processing:', error);
      }
    };
  }, [isListening, sessionId, userId, onError]);
  
  // Start audio processing when listening starts
  useEffect(() => {
    if (isListening) {
      // Start the audio capture and processing
      const cleanup = processAudio();
      
      // Return cleanup function to stop audio processing when needed
      return () => {
        if (cleanup) cleanup();
      };
    }
  }, [isListening, processAudio]);
  
  return {
    transcript,
    isListening,
    startListening,
    stopListening,
    resetTranscript,
    browserSupportsSpeechRecognition: browserSupport,
    microphoneAccessGranted,
    requestMicrophoneAccess
  };
}