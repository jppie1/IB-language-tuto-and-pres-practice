import express from "express";
import { openaiService } from "./openai";
import { setupAuth } from "./auth";
import { registerRoutes } from "./routes-deploy";

const app = express();
const port = parseInt(process.env.PORT || "3000", 10);

app.use(express.json());
app.use(express.static("dist"));

// Initialize OpenAI service
if (process.env.OPENAI_API_KEY) {
  openaiService.initialize(process.env.OPENAI_API_KEY);
}

// Setup authentication and routes with database access
setupAuth(app);

async function startServer() {
  const httpServer = await registerRoutes(app);
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`Server running on port ${port}`);
  });
}

startServer().catch(console.error);