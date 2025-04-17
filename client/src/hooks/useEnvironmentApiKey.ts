import { useState, useEffect } from 'react';
import { apiRequest } from '@/lib/queryClient';

export function useEnvironmentApiKey() {
  const [isLoading, setIsLoading] = useState(true);
  const [isValid, setIsValid] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function checkApiKey() {
      try {
        setIsLoading(true);
        
        // Check if OpenAI API key is available on the server
        const response = await apiRequest('GET', '/api/check-api-key');
        const data = await response.json();
        
        console.log('Environment API key check:', data);
        setIsValid(data.valid);
        setError(data.valid ? null : 'No valid API key available');
      } catch (err) {
        setIsValid(false);
        setError('Failed to check API key');
        console.error('Error checking API key:', err);
      } finally {
        setIsLoading(false);
      }
    }

    checkApiKey();
  }, []);

  return {
    isLoading,
    isValid,
    error
  };
}