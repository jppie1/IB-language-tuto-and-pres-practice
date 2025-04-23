import { useState, useEffect, useCallback, useRef } from 'react';

interface UseSpeechSynthesisOptions {
  voice?: SpeechSynthesisVoice | null;
  rate?: number;
  pitch?: number;
  volume?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: any) => void;
}

interface UseSpeechSynthesisReturn {
  speak: (text: string) => void;
  cancel: () => void;
  speaking: boolean;
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  setVoice: (voice: SpeechSynthesisVoice) => void;
  setRate: (rate: number) => void;
  setPitch: (pitch: number) => void;
  setVolume: (volume: number) => void;
}

export function useSpeechSynthesis({
  voice = null,
  rate = 1,
  pitch = 1,
  volume = 1,
  onStart,
  onEnd,
  onError,
}: UseSpeechSynthesisOptions = {}): UseSpeechSynthesisReturn {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);
  
  const voiceRef = useRef<SpeechSynthesisVoice | null>(voice);
  const rateRef = useRef(rate);
  const pitchRef = useRef(pitch);
  const volumeRef = useRef(volume);
  
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    // Check for browser support
    if (!('speechSynthesis' in window)) {
      console.error('Speech synthesis not supported by your browser.');
      return;
    }
    
    setSupported(true);
    
    const getVoices = () => {
      // Get the voices
      const availableVoices = window.speechSynthesis.getVoices();
      if (availableVoices.length > 0) {
        setVoices(availableVoices);
        // Set a default voice if none is provided
        if (!voiceRef.current) {
          // Prefer English voices
          const englishVoice = availableVoices.find(v => 
            v.lang.includes('en-') && v.name.includes('Female')
          );
          if (englishVoice) {
            voiceRef.current = englishVoice;
          } else {
            voiceRef.current = availableVoices[0];
          }
        }
      }
    };
    
    getVoices();
    
    // Chrome loads voices asynchronously
    window.speechSynthesis.onvoiceschanged = getVoices;
    
    return () => {
      window.speechSynthesis.cancel();
    };
  }, []);
  
  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);
  
  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);
  
  useEffect(() => {
    pitchRef.current = pitch;
  }, [pitch]);
  
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);
  
  const speak = useCallback((text: string) => {
    if (!supported) {
      console.warn("Speech synthesis not supported");
      return;
    }
    
    try {
      console.log("Speaking text:", text.substring(0, 50) + "...");
      console.log("Speech params - Voice:", voiceRef.current?.name || "default", 
                 "Rate:", rateRef.current, 
                 "Pitch:", pitchRef.current);
      
      // Some browsers have issues if we don't cancel before speaking
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Only set the voice if we have one (can cause issues in some browsers otherwise)
      if (voiceRef.current) {
        utterance.voice = voiceRef.current;
      } else if (voices.length > 0) {
        // Try to find a good default English voice
        const defaultVoice = voices.find(v => v.lang.includes('en-'));
        if (defaultVoice) {
          utterance.voice = defaultVoice;
          console.log("Using default English voice:", defaultVoice.name);
        }
      }
      
      utterance.rate = rateRef.current;
      utterance.pitch = pitchRef.current;
      utterance.volume = volumeRef.current;
      
      utterance.onstart = () => {
        console.log("Speech started");
        setSpeaking(true);
        if (onStart) onStart();
      };
      
      utterance.onend = () => {
        console.log("Speech ended");
        setSpeaking(false);
        
        // Give the speech recognition a moment to restart after speech ends
        setTimeout(() => {
          if (onEnd) onEnd();
        }, 300);
      };
      
      utterance.onerror = (event) => {
        console.error('Speech synthesis error', event);
        if (onError) onError(event);
        setSpeaking(false);
      };
      
      // Chrome and other browsers sometimes need a timeout before they're ready to speak
      setTimeout(() => {
        try {
          window.speechSynthesis.speak(utterance);
        } catch (err) {
          console.error("Error in speech synthesis speak:", err);
          if (onError) onError(err);
        }
      }, 100);
    } catch (error) {
      console.error("Error setting up speech synthesis:", error);
      if (onError) onError(error);
    }
  }, [supported, voices, onStart, onEnd, onError]);
  
  const cancel = useCallback(() => {
    if (!supported) return;
    
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);
  
  const setVoice = useCallback((newVoice: SpeechSynthesisVoice) => {
    voiceRef.current = newVoice;
  }, []);
  
  const setRate = useCallback((newRate: number) => {
    rateRef.current = newRate;
  }, []);
  
  const setPitch = useCallback((newPitch: number) => {
    pitchRef.current = newPitch;
  }, []);
  
  const setVolume = useCallback((newVolume: number) => {
    volumeRef.current = newVolume;
  }, []);
  
  return {
    speak,
    cancel,
    speaking,
    supported,
    voices,
    setVoice,
    setRate,
    setPitch,
    setVolume,
  };
}
