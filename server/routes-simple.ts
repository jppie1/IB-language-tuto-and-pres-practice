import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { openaiService } from "./openai";
import { setupAuth } from "./auth";

import { storage } from "./storage";

export async function registerRoutes(app: Express): Promise<Server> {

  // Topics endpoint for students - includes both default and custom topics
  app.get("/api/custom-topics", async (req: Request, res: Response) => {
    try {
      console.log("[API] Providing student topics including custom ones");
      const defaultTopics = [
        {
          id: 1,
          name: "Health and Well-being",
          description: "Discuss personal health habits and lifestyle choices",
          questions: [
            "What does being healthy mean to you personally?",
            "How do you maintain a work-life balance?",
            "What role does mental health play in overall wellness?",
            "How has your understanding of health changed over time?"
          ]
        },
        {
          id: 2,
          name: "Technology and Society",
          description: "Explore the impact of technology on modern life",
          questions: [
            "How has technology changed the way we communicate?",
            "What are the benefits and drawbacks of social media?",
            "How might artificial intelligence affect future careers?",
            "What role should technology play in education?"
          ]
        },
        {
          id: 3,
          name: "Environment and Sustainability",
          description: "Discuss environmental challenges and solutions",
          questions: [
            "What environmental issues concern you most?",
            "How can individuals contribute to environmental protection?",
            "What role do governments play in addressing climate change?",
            "How can we balance economic growth with environmental protection?"
          ]
        },
        {
          id: 4,
          name: "Cultural Diversity and Identity",
          description: "Explore cultural differences and personal identity",
          questions: [
            "How does your cultural background influence your worldview?",
            "What are the benefits of living in a multicultural society?",
            "How do you define your personal identity?",
            "What role does language play in cultural identity?"
          ]
        },
        {
          id: 5,
          name: "Education and Learning",
          description: "Discuss educational systems and learning approaches",
          questions: [
            "What makes an effective learning environment?",
            "How has your approach to learning changed over time?",
            "What role should standardized testing play in education?",
            "How can education systems better prepare students for the future?"
          ]
        }
      ];
      
      // Get custom topics from database
      const customTopics = await storage.getCustomTopics();
      
      // Combine default topics with custom topics
      const allTopics = [...defaultTopics, ...customTopics];
      
      console.log(`[API] Returning ${allTopics.length} topics (${defaultTopics.length} default + ${customTopics.length} custom)`);
      return res.status(200).json(allTopics);
    } catch (error) {
      console.error("Failed to fetch topics:", error);
      return res.status(500).json({ error: "Failed to fetch topics" });
    }
  });

  setupAuth(app);

  // API key validation
  app.get("/api/check-api-key", async (_req: Request, res: Response) => {
    try {
      const isValid = openaiService.isInitialized();
      return res.status(200).json({ valid: isValid });
    } catch (error) {
      console.error("Error checking API key:", error);
      return res.status(500).json({ error: "Failed to check API key" });
    }
  });

  app.post("/api/validate-api-key", async (req: Request, res: Response) => {
    try {
      const { apiKey } = req.body;
      
      if (!apiKey || typeof apiKey !== 'string') {
        return res.status(400).json({ 
          valid: false, 
          message: "API key is required" 
        });
      }

      const isValid = await openaiService.validateAPIKey(apiKey);
      
      if (isValid) {
        openaiService.initialize(apiKey);
      }
      
      return res.status(200).json({ 
        valid: isValid,
        message: isValid ? "API key is valid" : "Invalid API key"
      });
    } catch (error) {
      console.error("Error validating API key:", error);
      return res.status(400).json({ 
        valid: false,
        message: "Failed to validate API key"
      });
    }
  });

  // Add custom topic endpoint for teachers
  app.post("/api/custom-topics", async (req: Request, res: Response) => {
    try {
      const { name, description, questions } = req.body;
      
      if (!name || !description) {
        return res.status(400).json({ error: "Name and description are required" });
      }

      const newTopic = await storage.createCustomTopic({
        name,
        description,
        questions: questions || []
      });

      console.log(`[TEACHER] Added custom topic: ${name}`);
      
      return res.status(201).json(newTopic);
    } catch (error) {
      console.error("Error creating custom topic:", error);
      return res.status(500).json({ error: "Failed to create topic" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}