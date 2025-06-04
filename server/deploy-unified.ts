import express from "express";
import { openaiService } from "./openai";
import { setupAuth } from "./auth";
import { db } from "./unified-db";
import { customTopics } from "@shared/schema";
import { eq } from "drizzle-orm";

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

// Direct database queries for custom topics - unified across all environments
app.get("/api/custom-topics", async (req, res) => {
  try {
    const topics = await db.select().from(customTopics);
    console.log(`[UNIFIED API] Returning ${topics.length} topics from unified database`);
    res.json(topics);
  } catch (error) {
    console.error("Unified database error:", error);
    res.status(500).json({ error: "Database connection failed" });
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
    const [topic] = await db.insert(customTopics).values({
      name,
      description,
      questions: Array.isArray(questions) ? questions : [questions],
      createdBy: user.id
    }).returning();

    console.log(`[UNIFIED API] Created topic: ${topic.name}`);
    res.status(201).json(topic);
  } catch (error) {
    console.error("Failed to create topic:", error);
    res.status(500).json({ error: "Failed to create topic" });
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
    const { name, description, questions } = req.body;
    
    const [topic] = await db.update(customTopics)
      .set({
        name,
        description,
        questions: Array.isArray(questions) ? questions : [questions]
      })
      .where(eq(customTopics.id, topicId))
      .returning();

    if (!topic) {
      return res.status(404).json({ error: "Topic not found" });
    }

    console.log(`[UNIFIED API] Updated topic: ${topic.name}`);
    res.json(topic);
  } catch (error) {
    console.error("Failed to update topic:", error);
    res.status(500).json({ error: "Failed to update topic" });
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
    await db.delete(customTopics).where(eq(customTopics.id, topicId));

    console.log(`[UNIFIED API] Deleted topic ID: ${topicId}`);
    res.json({ message: "Topic deleted successfully" });
  } catch (error) {
    console.error("Failed to delete topic:", error);
    res.status(500).json({ error: "Failed to delete topic" });
  }
});

// API key endpoints
app.get("/api/check-api-key", async (req, res) => {
  res.json({ valid: openaiService.isInitialized() });
});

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
    res.status(500).json({ error: "Failed to validate API key" });
  }
});

// Catch all
app.get("*", (req, res) => {
  res.sendFile("index.html", { root: "dist" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Unified server running on port ${port} with shared database`);
});