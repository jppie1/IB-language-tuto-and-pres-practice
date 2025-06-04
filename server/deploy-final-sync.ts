import express from "express";
import { openaiService } from "./openai";
import { setupAuth } from "./auth";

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

// Hardcoded topics to ensure consistency across all environments
const UNIFIED_TOPICS = [
  {
    id: 1,
    name: "Health and Well-being",
    description: "Explore physical and mental health topics for IB English B discussion",
    questions: [
      "What does being healthy mean to you personally, and what are some things you do to stay healthy?",
      "How do you think technology affects our health and well-being in modern society?",
      "What role should schools play in promoting student mental health and wellness?",
      "How has the COVID-19 pandemic changed the way people think about health and healthcare?"
    ]
  },
  {
    id: 2,
    name: "Technology and Society",
    description: "Examine the impact of technology on modern society and human relationships",
    questions: [
      "How has social media changed the way young people communicate and form relationships?",
      "What are the biggest benefits and risks of artificial intelligence for society?",
      "Should there be limits on screen time for children and teenagers? Why or why not?",
      "How do you think technology will change education in the next 10 years?"
    ]
  },
  {
    id: 3,
    name: "Environment and Sustainability",
    description: "Discuss environmental challenges and sustainable living practices",
    questions: [
      "What are the most effective ways individuals can help protect the environment?",
      "How does climate change affect your local community or country?",
      "Should governments prioritize economic growth or environmental protection? Why?",
      "What role do young people play in addressing environmental challenges?"
    ]
  },
  {
    id: 4,
    name: "Cultural Diversity and Identity",
    description: "Explore cultural differences, identity, and global citizenship",
    questions: [
      "How has living in a multicultural society influenced your identity and worldview?",
      "What are the benefits and challenges of cultural diversity in schools and workplaces?",
      "How do language and culture shape the way we think and see the world?",
      "What does it mean to be a global citizen in today's interconnected world?"
    ]
  },
  {
    id: 5,
    name: "Education and Learning",
    description: "Examine different approaches to education and lifelong learning",
    questions: [
      "How do you learn best, and what teaching methods work most effectively for you?",
      "Should traditional exams be replaced with alternative forms of assessment? Why or why not?",
      "What skills do you think are most important for success in the 21st century?",
      "How can education systems better prepare students for future careers and challenges?"
    ]
  }
];

// Unified topics endpoint that ensures consistency
app.get("/api/custom-topics", async (req, res) => {
  console.log(`[UNIFIED] Returning ${UNIFIED_TOPICS.length} standardized topics`);
  res.json(UNIFIED_TOPICS);
});

// Admin topic management (for future extensibility)
app.post("/api/custom-topics", async (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const user = req.user;
  if (!user?.isAdmin) {
    return res.status(403).json({ error: "Admin access required" });
  }

  // For now, return success but don't modify the unified topics
  res.status(201).json({ message: "Topic management feature coming soon" });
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
  console.log(`Unified server running on port ${port} with synchronized topics`);
});