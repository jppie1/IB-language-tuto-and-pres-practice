import express from "express";
import { openaiService } from "./openai";
import { setupAuth } from "./auth";
import { storage } from "./storage";

const app = express();
const port = parseInt(process.env.PORT || "3000", 10);

app.use(express.json());
app.use(express.static("dist"));

// Initialize OpenAI service
if (process.env.OPENAI_API_KEY) {
  openaiService.initialize(process.env.OPENAI_API_KEY);
}

// Setup authentication
setupAuth(app);

// Get all custom topics - public access for students
app.get("/api/custom-topics", async (req, res) => {
  try {
    // Check if database is available
    if (!process.env.DATABASE_URL) {
      console.log("[API] No DATABASE_URL - using default topics");
      throw new Error("Database not configured");
    }
    
    const topics = await storage.getAllCustomTopics();
    console.log(`[API] Returning ${topics.length} topics from database`);
    res.json(topics);
  } catch (error) {
    console.error("Error fetching custom topics:", error);
    console.log("[API] Falling back to default topics");
    // Fallback to default topics if database fails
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
          "How do you think globalization affects local cultures?",
          "What challenges do immigrants face in adapting to new cultures?"
        ]
      },
      {
        id: 5,
        name: "Education and Learning",
        description: "Discuss learning methods and educational systems",
        questions: [
          "What makes an effective learning environment?",
          "How has online learning changed education?",
          "What role should standardized testing play in education?",
          "How can we make education more accessible to everyone?"
        ]
      }
    ];
    res.json(defaultTopics);
  }
});

// Create custom topic - admin only
app.post("/api/custom-topics", async (req, res) => {
  try {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const user = req.user;
    if (!user?.isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const { name, description, questions } = req.body;
    if (!name || !description || !questions) {
      return res.status(400).json({ error: "Name, description, and questions are required" });
    }

    const topic = await storage.createCustomTopic({
      name,
      description,
      questions: Array.isArray(questions) ? questions : [questions]
    });

    res.status(201).json(topic);
  } catch (error) {
    console.error("Failed to create custom topic:", error);
    res.status(500).json({ error: "Failed to create custom topic" });
  }
});

// Update custom topic - admin only
app.put("/api/custom-topics/:id", async (req, res) => {
  try {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const user = req.user;
    if (!user?.isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const topicId = parseInt(req.params.id);
    if (isNaN(topicId)) {
      return res.status(400).json({ error: "Invalid topic ID" });
    }

    const { name, description, questions } = req.body;
    if (!name || !description || !questions) {
      return res.status(400).json({ error: "Name, description, and questions are required" });
    }

    const topic = await storage.updateCustomTopic(topicId, {
      name,
      description,
      questions: Array.isArray(questions) ? questions : [questions]
    });

    if (!topic) {
      return res.status(404).json({ error: "Topic not found" });
    }

    res.json(topic);
  } catch (error) {
    console.error("Failed to update custom topic:", error);
    res.status(500).json({ error: "Failed to update custom topic" });
  }
});

// Delete custom topic - admin only  
app.delete("/api/custom-topics/:id", async (req, res) => {
  try {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const user = req.user;
    if (!user?.isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }

    const topicId = parseInt(req.params.id);
    if (isNaN(topicId)) {
      return res.status(400).json({ error: "Invalid topic ID" });
    }

    const success = await storage.deleteCustomTopic(topicId);
    if (!success) {
      return res.status(404).json({ error: "Topic not found" });
    }

    res.json({ message: "Topic deleted successfully" });
  } catch (error) {
    console.error("Failed to delete custom topic:", error);
    res.status(500).json({ error: "Failed to delete custom topic" });
  }
});

// API key check endpoint
app.get("/api/check-api-key", async (req, res) => {
  try {
    const isValid = openaiService.isInitialized();
    res.json({ valid: isValid });
  } catch (error) {
    console.error("Error checking API key:", error);
    res.json({ valid: false });
  }
});

// Validate API key endpoint
app.post("/api/validate-api-key", async (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey) {
      return res.status(400).json({ error: "API key is required" });
    }

    const isValid = await openaiService.validateAPIKey(apiKey);
    if (isValid) {
      openaiService.initialize(apiKey);
    }

    res.json({ valid: isValid });
  } catch (error) {
    console.error("Error validating API key:", error);
    res.status(500).json({ error: "Failed to validate API key" });
  }
});

// Catch all handler: send back React's index.html file
app.get("*", (req, res) => {
  res.sendFile("index.html", { root: "dist" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Server running on port ${port}`);
});