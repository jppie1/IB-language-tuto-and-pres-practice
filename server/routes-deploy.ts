import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { openaiService } from "./openai";
import { storage } from "./storage";
import { insertCustomTopicSchema } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  // Topics endpoint - NO AUTH, NO DEPENDENCIES
  app.get("/api/custom-topics", async (req: Request, res: Response) => {
    const topics = [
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
    
    res.json(topics);
  });

  // API key check - minimal implementation
  app.get("/api/check-api-key", async (_req: Request, res: Response) => {
    res.json({ valid: openaiService.isInitialized() });
  });

  app.post("/api/validate-api-key", async (req: Request, res: Response) => {
    const { apiKey } = req.body;
    
    if (!apiKey) {
      return res.status(400).json({ valid: false, message: "API key required" });
    }

    try {
      const isValid = await openaiService.validateAPIKey(apiKey);
      if (isValid) {
        openaiService.initialize(apiKey);
      }
      res.json({ valid: isValid, message: isValid ? "Valid" : "Invalid" });
    } catch {
      res.status(400).json({ valid: false, message: "Validation failed" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}