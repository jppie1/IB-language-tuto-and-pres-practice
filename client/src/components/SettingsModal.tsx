import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface AppSettings {
  apiKey: string;
  model: string;
  voice: string;
  speechRate: number;
  showTimer: boolean;
  showTranscript: boolean;
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}: SettingsModalProps) {
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings, isOpen]);

  const handleChange = (field: keyof AppSettings, value: any) => {
    setLocalSettings(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleSaveSettings = () => {
    onSaveSettings(localSettings);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-10 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
      <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 bg-secondary-500 bg-opacity-75 transition-opacity" aria-hidden="true"></div>
        <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
        <div className="inline-block align-bottom bg-white rounded-lg px-4 pt-5 pb-4 text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full sm:p-6">
          <div className="absolute top-0 right-0 pt-4 pr-4">
            <button 
              onClick={onClose}
              type="button" 
              className="bg-white rounded-md text-secondary-400 hover:text-secondary-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              <span className="sr-only">Close</span>
              <svg className="h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div>
            <div className="mt-3 text-center sm:mt-0 sm:text-left">
              <h3 className="text-lg leading-6 font-medium text-secondary-900" id="modal-title">
                Settings
              </h3>
              <div className="mt-4 space-y-6">
                {/* API Settings */}
                <div>
                  <h4 className="text-sm font-medium text-secondary-700">API Configuration</h4>
                  <div className="mt-2">
                    <Label htmlFor="settingsApiKey" className="block text-sm text-secondary-700 mb-1">OpenAI API Key</Label>
                    <Input
                      type="password"
                      id="settingsApiKey"
                      value={localSettings.apiKey}
                      onChange={(e) => handleChange('apiKey', e.target.value)}
                      className="block w-full rounded-md border-secondary-300 shadow-sm focus:border-primary-500 focus:ring-primary-500 sm:text-sm"
                      placeholder="Enter your OpenAI API key"
                    />
                    <p className="mt-1 text-xs text-secondary-500">Your API key is stored locally in your browser and never sent to our servers.</p>
                  </div>
                  <div className="mt-3">
                    <Label htmlFor="settingsModel" className="block text-sm text-secondary-700 mb-1">AI Model</Label>
                    <Select 
                      value={localSettings.model} 
                      onValueChange={(value) => handleChange('model', value)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select model" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="gpt-4o">GPT-4o (Recommended)</SelectItem>
                        <SelectItem value="gpt-4">GPT-4</SelectItem>
                        <SelectItem value="gpt-3.5-turbo">GPT-3.5 Turbo (Faster, less accurate)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                {/* Voice Settings */}
                <div>
                  <h4 className="text-sm font-medium text-secondary-700">Voice Settings</h4>
                  <div className="mt-2">
                    <Label htmlFor="settingsVoice" className="block text-sm text-secondary-700 mb-1">AI Voice</Label>
                    <Select 
                      value={localSettings.voice} 
                      onValueChange={(value) => handleChange('voice', value)}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select voice" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="female">Female</SelectItem>
                        <SelectItem value="male">Male</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="mt-3">
                    <Label htmlFor="settingsSpeechRate" className="block text-sm text-secondary-700 mb-1">Speech Rate</Label>
                    <div className="flex items-center">
                      <span className="text-xs text-secondary-500 mr-2">Slower</span>
                      <input
                        type="range"
                        id="settingsSpeechRate"
                        min="0.5"
                        max="2"
                        step="0.1"
                        value={localSettings.speechRate}
                        onChange={(e) => handleChange('speechRate', parseFloat(e.target.value))}
                        className="w-full mx-2"
                      />
                      <span className="text-xs text-secondary-500 ml-2">Faster</span>
                    </div>
                    <div className="text-center text-xs text-secondary-600 mt-1">
                      {localSettings.speechRate === 1 ? 'Normal' : localSettings.speechRate < 1 ? 'Slow' : 'Fast'} ({localSettings.speechRate.toFixed(1)}x)
                    </div>
                  </div>
                </div>
                
                {/* Display Settings */}
                <div>
                  <h4 className="text-sm font-medium text-secondary-700">Display Settings</h4>
                  <div className="mt-2 space-y-2">
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="settingsShowTimer" 
                        checked={localSettings.showTimer}
                        onCheckedChange={(checked) => handleChange('showTimer', checked === true)}
                      />
                      <Label htmlFor="settingsShowTimer" className="text-sm text-secondary-800">Show timer during conversation</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="settingsShowTranscript" 
                        checked={localSettings.showTranscript}
                        onCheckedChange={(checked) => handleChange('showTranscript', checked === true)}
                      />
                      <Label htmlFor="settingsShowTranscript" className="text-sm text-secondary-800">Show live transcript</Label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-5 sm:mt-6">
            <Button
              onClick={handleSaveSettings}
              className="inline-flex justify-center w-full rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 sm:text-sm"
            >
              Save Settings
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
