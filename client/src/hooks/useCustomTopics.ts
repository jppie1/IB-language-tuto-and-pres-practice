import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./use-auth";

interface CustomTopic {
  id: number;
  name: string;
  description: string | null;
  questions: string[] | null;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export function useCustomTopics() {
  const { user, isLoading: authLoading } = useAuth();
  
  return useQuery<CustomTopic[]>({
    queryKey: ["/api/custom-topics"],
    enabled: !!user && !authLoading,
    staleTime: 5 * 60 * 1000, // 5 minutes
    cacheTime: 10 * 60 * 1000, // 10 minutes
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
}