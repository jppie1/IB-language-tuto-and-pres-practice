import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { openaiService } from "./openai";
import { z } from "zod";
import { validateApiKeySchema, sendMessageSchema, endSessionSchema, DifficultyLevel, type DiscussionExchange } from "@shared/schema";
import { setupAuth } from "./auth";
import { WebSocketServer, WebSocket } from 'ws';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import multer from 'multer';
import { randomBytes } from 'crypto';

// Define interface for tracked speech recognition clients
interface SpeechClient {
  ws: WebSocket;
  userId?: number;
  sessionId?: number;
  isListening: boolean;
  sequenceNumber?: number;
  audioChunks?: Buffer[];
}

// Create temp directory for audio files if needed
const tempDir = path.join(os.tmpdir(), 'whisper-audio');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Set up file upload storage for audio recordings
  const uploadStorage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, tempDir);
    },
    filename: (_req, file, cb) => {
      const randomId = randomBytes(8).toString('hex');
      cb(null, `${Date.now()}-${randomId}${path.extname(file.originalname)}`);
    },
  });
  
  const upload = multer({ 
    storage: uploadStorage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max file size
    fileFilter: (_req, file, cb) => {
      // Accept only audio files
      if (file.mimetype.startsWith('audio/')) {
        cb(null, true);
      } else {
        cb(new Error('Only audio files are allowed'));
      }
    }
  });
  
  // Set up authentication routes and middleware
  setupAuth(app);

  // Initialize OpenAI service with API key
  if (process.env.OPENAI_API_KEY) {
    openaiService.initialize(process.env.OPENAI_API_KEY);
    console.log("OpenAI service initialized with environment API key");
  }
  // Audio transcription endpoint for simple uploader
  app.post("/api/transcribe", upload.single('audio'), async (req: Request, res: Response) => {
    try {
      // Get difficulty level from the form data
      const difficultyLevel = req.body.difficultyLevel || 'b2';
      console.log(`[TRANSCRIPTION] Processing audio with difficulty level: ${difficultyLevel}`);
      
      // Check if file was uploaded
      if (!req.file) {
        return res.status(400).json({ error: "No audio file provided" });
      }
      
      // Check if OpenAI service is initialized
      if (!openaiService.isInitialized()) {
        return res.status(400).json({ error: "OpenAI API key not provided" });
      }
      
      console.log(`Processing audio file: ${req.file.originalname} (${req.file.size} bytes)`);
      
      // Get session ID if provided
      const sessionId = req.body.sessionId ? parseInt(req.body.sessionId, 10) : undefined;
      
      try {
        // Transcribe the audio file
        const transcription = await openaiService.transcribeAudioFile(req.file.path);
        
        console.log("Transcription successful:", transcription.substring(0, 100) + "...");
        
        // If a session ID was provided, save this as a user message
        if (sessionId) {
          try {
            // Create student message with the transcription
            await storage.createMessage({
              sessionId,
              content: transcription,
              isAI: false
            });
          } catch (error) {
            console.error("Error saving transcription to session:", error);
            // Continue even if there's an error saving to the session
          }
        }
        
        // Cleanup the file after processing
        fs.unlink(req.file.path, (err) => {
          if (err) console.error("Error deleting temporary audio file:", err);
        });
        
        return res.status(200).json({ 
          text: transcription,
          success: true
        });
      } catch (error) {
        console.error("Transcription error:", error);
        
        // Cleanup the file if there was an error
        fs.unlink(req.file.path, (err) => {
          if (err) console.error("Error deleting temporary audio file:", err);
        });
        
        return res.status(500).json({ 
          error: "Failed to transcribe audio", 
          details: error instanceof Error ? error.message : String(error)
        });
      }
    } catch (error) {
      console.error("Error processing audio upload:", error);
      return res.status(500).json({ error: "Failed to process audio upload" });
    }
  });
  
  // Check if environment API key is available
  app.get("/api/check-api-key", async (_req: Request, res: Response) => {
    try {
      // Check if the service is already initialized with the environment API key
      const isAvailable = openaiService.isInitialized();
      return res.status(200).json({ valid: isAvailable });
    } catch (error) {
      console.error("Error checking API key:", error);
      return res.status(500).json({ valid: false, error: "Failed to check API key" });
    }
  });

  // OpenAI API key validation
  app.post("/api/validate-api-key", async (req: Request, res: Response) => {
    try {
      const { apiKey } = validateApiKeySchema.parse(req.body);
      
      const isValid = await openaiService.validateAPIKey(apiKey);
      
      if (isValid) {
        return res.status(200).json({ valid: true, message: "API key is valid" });
      } else {
        return res.status(400).json({ valid: false, message: "Invalid API key" });
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      return res.status(500).json({ error: "Failed to validate API key" });
    }
  });

  // Create a new session
  app.post("/api/sessions", async (req: Request, res: Response) => {
    try {
      const { 
        topic, 
        customTopic, 
        customTopicId, 
        customTopicDescription, 
        customTopicQuestions,
        difficultyLevel,
        customInstructions,
        customQuestions
      } = req.body;
      
      if (!topic || typeof topic !== "string") {
        return res.status(400).json({ error: "Topic is required" });
      }
      
      // Check if this is a custom topic with instructions
      const isCustomTopic = topic.startsWith('Custom:') && customInstructions;
      
      // Use the logged in user if available, otherwise create/use an anonymous user
      let userId: number;
      
      if (req.isAuthenticated() && req.user) {
        userId = req.user.id;
      } else {
        // Create an anonymous user if one doesn't exist
        const existingUser = await storage.getUserByUsername("anonymous");
        if (!existingUser) {
          const user = await storage.createUser({
            username: "anonymous",
            password: "anonymous"
          });
          userId = user.id;
        } else {
          userId = existingUser.id;
        }
      }
      
      // Use the provided difficulty level or default to intermediate
      const sessionDifficultyLevel = difficultyLevel || DifficultyLevel.INTERMEDIATE;
      
      // Create session without the difficultyLevel for now
      const session = await storage.createSession({
        topic,
        userId
      });
      
      // Store difficulty level in global memory for this session
      (global as any)._sessionDifficultyLevels = (global as any)._sessionDifficultyLevels || {};
      (global as any)._sessionDifficultyLevels[session.id] = sessionDifficultyLevel;
      
      // Store custom instructions in global memory if provided
      if (isCustomTopic && customInstructions) {
        (global as any)._sessionCustomInstructions = (global as any)._sessionCustomInstructions || {};
        (global as any)._sessionCustomInstructions[session.id] = customInstructions;
        console.log(`Stored custom instructions for session ${session.id}`);
      }
      
      // Store custom questions in global memory if provided
      if (isCustomTopic && customQuestions && Array.isArray(customQuestions) && customQuestions.length > 0) {
        (global as any)._sessionCustomQuestions = (global as any)._sessionCustomQuestions || {};
        (global as any)._sessionCustomQuestions[session.id] = customQuestions;
        console.log(`Stored ${customQuestions.length} custom questions for session ${session.id}`);
      }
      
      // Generate initial prompt based on topic type (standard or custom)
      let initialPrompt;
      
      if (isCustomTopic) {
        // For topics with custom AI instructions
        console.log("Using custom AI instructions for session");
        // Get the custom questions if they exist
        const questions = ((global as any)._sessionCustomQuestions || {})[session.id];
        initialPrompt = await openaiService.generateInitialPrompt(
          topic,
          customInstructions, // Use the custom instructions as the description
          questions, // Pass the custom questions if they exist
          sessionDifficultyLevel
        );
      } else if (customTopic) {
        // For database-stored custom topics, use the provided description and questions
        initialPrompt = await openaiService.generateInitialPrompt(
          topic,
          customTopicDescription,
          Array.isArray(customTopicQuestions) ? customTopicQuestions : null,
          sessionDifficultyLevel
        );
      } else {
        // For standard IB topics
        initialPrompt = await openaiService.generateInitialPrompt(
          topic,
          null,
          null,
          sessionDifficultyLevel
        );
      }
      
      // Save AI's initial message
      const initialMessage = await storage.createMessage({
        sessionId: session.id,
        content: initialPrompt,
        isAI: true
      });
      
      return res.status(201).json({ 
        session, 
        initialMessage 
      });
    } catch (error) {
      console.error("Error creating session:", error);
      return res.status(500).json({ error: "Failed to create session" });
    }
  });

  // Handle AI teacher discussion about a literary extract analysis
  app.post("/api/literary-discussion", async (req: Request, res: Response) => {
    try {
      const { prompt, sessionId, extractId, transcript } = req.body;
      
      if (!prompt || !sessionId) {
        return res.status(400).json({ error: "Missing required parameters" });
      }
      
      if (!openaiService.isInitialized()) {
        return res.status(400).json({ error: "OpenAI API key not provided" });
      }
      
      // Fetch the discussion session and extract if needed
      const session = await storage.getDiscussionSession(sessionId);
      if (!session) {
        return res.status(404).json({ error: "Discussion session not found" });
      }
      
      let extract = null;
      if (extractId) {
        extract = await storage.getLiteraryExtract(extractId);
      }
      
      // Generate AI response using OpenAI
      const response = await openaiService.generateResponse(prompt, [], "intermediate");
      
      // Store the exchange in the database
      const exchange = await storage.createDiscussionExchange({
        sessionId: sessionId,
        question: prompt,
        response: response
      });
      
      return res.status(200).json({
        response,
        exchange
      });
    } catch (error) {
      console.error("Error in literary discussion:", error);
      return res.status(500).json({ error: "Failed to process request" });
    }
  });
  
  // Send a message in a conversation
  app.post("/api/messages", async (req: Request, res: Response) => {
    try {
      const { sessionId, message, topic, difficultyLevel, recovery, content, messageType, prompt, extractId, transcript } = req.body;
      
      // Handle literary discussion if specified
      if (messageType === 'literary-discussion') {
        // Redirect to the appropriate endpoint
        const discussionPrompt = prompt || "";
        
        if (!sessionId) {
          return res.status(400).json({ error: "Session ID is required" });
        }
        
        if (!openaiService.isInitialized()) {
          return res.status(400).json({ error: "OpenAI API key not provided" });
        }
        
        // Get the discussion session
        const session = await storage.getDiscussionSession(sessionId);
        if (!session) {
          return res.status(404).json({ error: "Discussion session not found" });
        }
        
        // Get the extract
        let extract = null;
        if (extractId) {
          extract = await storage.getLiteraryExtract(extractId);
        }
        
        // Generate teacher's response
        const teacherPrompt = `
You are an IB English B teacher having a discussion with a student based on their prepared speech about a literary extract.
The student's speech transcript: "${transcript || 'Not provided'}"

${extract ? `Literary extract:
Title: ${extract.title}
Author: ${extract.author}
Content: "${extract.content}"` : 'Literary extract information not available.'}

Your task is to engage in a thoughtful, academic discussion with the student about their analysis of the extract.
${discussionPrompt}

Respond as an encouraging but challenging English teacher. Ask follow-up questions that help the student
think more deeply about literary elements, language, and themes in the extract.
Keep your response focused and concise (around 100-150 words).
        `;
        
        // Generate AI response
        const response = await openaiService.generateResponse(teacherPrompt, [], "intermediate");
        
        // Store the exchange
        await storage.createDiscussionExchange({
          sessionId: parseInt(sessionId.toString()),
          question: discussionPrompt,
          response: response
        });
        
        return res.status(200).json({
          response,
          success: true
        });
      }
      
      // Regular conversation handling continues below
      // Support both 'message' and 'content' fields for compatibility
      const messageContent = message || content || "";
      
      if (!openaiService.isInitialized()) {
        return res.status(400).json({ error: "OpenAI API key not provided" });
      }
      
      // Special handling for recovery requests
      const isRecoveryRequest = recovery === true;
      
      let currentSessionId = sessionId;
      
      // If no sessionId is provided, create a new session
      if (!currentSessionId && topic) {
        // Use the logged in user if available, otherwise create/use an anonymous user
        let userId: number;
        
        if (req.isAuthenticated() && req.user) {
          userId = req.user.id;
        } else {
          // Create an anonymous user if one doesn't exist
          const existingUser = await storage.getUserByUsername("anonymous");
          if (!existingUser) {
            const user = await storage.createUser({
              username: "anonymous",
              password: "anonymous"
            });
            userId = user.id;
          } else {
            userId = existingUser.id;
          }
        }
        
        // Use the provided difficulty level or default to intermediate
        const sessionDifficultyLevel = difficultyLevel || DifficultyLevel.INTERMEDIATE;
        
        // Create session without the difficultyLevel for now
        const newSession = await storage.createSession({
          topic,
          userId
        });
        
        // Store difficulty level in global memory for this session
        (global as any)._sessionDifficultyLevels = (global as any)._sessionDifficultyLevels || {};
        (global as any)._sessionDifficultyLevels[newSession.id] = sessionDifficultyLevel;
        
        // Generate initial prompt based on difficulty level
        const initialPrompt = await openaiService.generateInitialPrompt(
          topic,
          null,
          null,
          sessionDifficultyLevel
        );
        
        // Save AI's initial message
        await storage.createMessage({
          sessionId: newSession.id,
          content: initialPrompt,
          isAI: true
        });
        
        currentSessionId = newSession.id;
      }
      
      if (!currentSessionId) {
        return res.status(400).json({ error: "SessionId or topic must be provided" });
      }
      
      // Get session to verify it exists
      const session = await storage.getSession(currentSessionId);
      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }
      
      // Create student message (using either message or content field)
      const studentMessage = await storage.createMessage({
        sessionId: currentSessionId,
        content: messageContent,
        isAI: false
      });
      
      // Get conversation history
      const allMessages = await storage.getMessagesBySessionId(currentSessionId);
      
      // Format messages for OpenAI
      const conversationHistory = allMessages.map(msg => ({
        role: msg.isAI ? "assistant" as const : "user" as const,
        content: msg.content
      }));
      
      // Get difficulty level from global store or use intermediate as default
      const sessionDifficultyLevel = ((global as any)._sessionDifficultyLevels || {})[currentSessionId] || DifficultyLevel.INTERMEDIATE;
      
      // Check if we have custom instructions and questions for this session
      const customInstructions = ((global as any)._sessionCustomInstructions || {})[currentSessionId];
      const customQuestions = ((global as any)._sessionCustomQuestions || {})[currentSessionId];
      
      // Special handling for recovery requests
      let aiResponseContent;
      
      if (isRecoveryRequest) {
        console.log("Processing recovery request for session:", currentSessionId);
        
        try {
          // For recovery requests, use a more robust approach with multiple retries
          let retryCount = 0;
          const maxRetries = 3;
          let lastError = null;
          
          while (retryCount < maxRetries) {
            try {
              // Generate a recovery-specific response
              aiResponseContent = await openaiService.generateResponse(
                "The conversation was interrupted. Please continue from where we left off with a brief response and a question.",
                conversationHistory,
                sessionDifficultyLevel
              );
              
              // If we got here, we succeeded
              console.log("Recovery response generated successfully after", retryCount, "retries");
              break;
            } catch (error) {
              console.error(`Recovery response generation failed (attempt ${retryCount+1}/${maxRetries}):`, error);
              lastError = error;
              retryCount++;
              
              // Wait before trying again (exponential backoff)
              if (retryCount < maxRetries) {
                const backoffTime = Math.min(1000 * Math.pow(2, retryCount), 8000);
                await new Promise(resolve => setTimeout(resolve, backoffTime));
              }
            }
          }
          
          // If all retries failed, use a fallback message
          if (!aiResponseContent) {
            console.log("All recovery attempts failed, using fallback response");
            aiResponseContent = "I apologize for the interruption. Let's continue our conversation. What were you saying about this topic?";
          }
        } catch (error) {
          console.error("Error during recovery process:", error);
          aiResponseContent = "Let's continue our discussion. Could you share more thoughts on this topic?";
        }
      } else {
        // Normal message processing
        if (customInstructions) {
          // If we have custom instructions, use them and the topic is custom
          console.log("Using custom instructions for response generation");
          
          // Create enhanced instructions that incorporate custom questions if available
          let enhancedInstructions = customInstructions;
          
          if (customQuestions && Array.isArray(customQuestions) && customQuestions.length > 0) {
            // Add the custom questions to the instructions with stronger emphasis
            enhancedInstructions += `\n\n!!!CRITICAL - CUSTOM QUESTIONS TO ASK!!!\nYou MUST prioritize asking these specific questions during the conversation. Choose the most appropriate one for the current context. DO NOT deviate from these questions unless specifically requested by the user:\n\n`;
            
            customQuestions.forEach((question, index) => {
              enhancedInstructions += `${index + 1}. ${question}\n`;
            });
            
            enhancedInstructions += `\nThe above questions MUST be your first priority - do not invent your own questions when these are available.`;
          }
          
          // Pass enhanced instructions as additional parameter
          aiResponseContent = await openaiService.generateResponse(
            messageContent,
            conversationHistory,
            sessionDifficultyLevel,
            enhancedInstructions
          );
        } else {
          // Standard response for regular topics
          aiResponseContent = await openaiService.generateResponse(
            messageContent,
            conversationHistory,
            sessionDifficultyLevel
          );
        }
      }
      
      // Save AI response
      const aiMessage = await storage.createMessage({
        sessionId: currentSessionId,
        content: aiResponseContent,
        isAI: true
      });
      
      return res.status(200).json({
        studentMessage,
        aiMessage,
        sessionId: currentSessionId
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error sending message:", error);
      return res.status(500).json({ error: "Failed to process message" });
    }
  });

  // End session and generate feedback
  app.post("/api/sessions/end", async (req: Request, res: Response) => {
    try {
      const { sessionId, feedbackMode } = endSessionSchema.parse(req.body);
      
      // Get session
      const session = await storage.getSession(sessionId);
      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }
      
      // Calculate duration
      const endTime = new Date();
      const duration = Math.floor((endTime.getTime() - session.startTime.getTime()) / 1000); // in seconds
      
      // Update session
      await storage.updateSession(sessionId, {
        endTime,
        duration
      });
      
      // Get conversation history
      const messages = await storage.getMessagesBySessionId(sessionId);
      
      if (messages.length < 2) {
        return res.status(400).json({ 
          error: "Conversation too short to generate feedback" 
        });
      }
      
      // Format messages for OpenAI
      const conversationHistory = messages.map(msg => ({
        role: msg.isAI ? "assistant" as const : "user" as const,
        content: msg.content
      }));
      
      console.log(`Generating feedback using ${feedbackMode} mode for session ${sessionId}`);
      
      // Generate feedback with the specified mode
      const aiFeedback = await openaiService.generateFeedback(
        conversationHistory,
        session.topic,
        feedbackMode
      );
      
      // Try to create feedback with practiceSuggestion
      let feedback;
      try {
        // First try to include the practiceSuggestion
        feedback = await storage.createFeedback({
          sessionId,
          grammar: aiFeedback.grammar,
          fluency: aiFeedback.fluency,
          vocabulary: aiFeedback.vocabulary,
          structure: aiFeedback.structure,
          overallAssessment: aiFeedback.overallAssessment,
          modelAnswer: aiFeedback.modelAnswer,
          practiceSuggestion: aiFeedback.practiceSuggestion
        });
      } catch (error) {
        console.error("Error creating feedback with practiceSuggestion:", error);
        
        // If it fails, fall back to creating without practiceSuggestion
        feedback = await storage.createFeedback({
          sessionId,
          grammar: aiFeedback.grammar,
          fluency: aiFeedback.fluency,
          vocabulary: aiFeedback.vocabulary,
          structure: aiFeedback.structure,
          overallAssessment: aiFeedback.overallAssessment,
          modelAnswer: aiFeedback.modelAnswer
        });
      }
      
      // Add the practiceSuggestion to the feedback in the response
      // even though it's not stored in the database
      return res.status(200).json({
        session: {
          ...session,
          endTime,
          duration
        },
        feedback: {
          ...feedback,
          practiceSuggestion: aiFeedback.practiceSuggestion || null
        },
        messages
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors });
      }
      console.error("Error ending session:", error);
      
      // Return a more specific error message to help with debugging
      const errorMessage = error instanceof Error ? error.message : String(error);
      return res.status(500).json({ 
        error: "Failed to end session and generate feedback",
        details: errorMessage 
      });
    }
  });

  // Get session data with messages and feedback
  app.get("/api/sessions/:id", async (req: Request, res: Response) => {
    try {
      const sessionId = parseInt(req.params.id);
      
      if (isNaN(sessionId)) {
        return res.status(400).json({ error: "Invalid session ID" });
      }
      
      const session = await storage.getSession(sessionId);
      if (!session) {
        return res.status(404).json({ error: "Session not found" });
      }
      
      // Optional: Add authorization check to ensure the user can access this session
      if (req.isAuthenticated() && req.user && req.user.id !== session.userId) {
        return res.status(403).json({ error: "You don't have permission to access this session" });
      }
      
      const messages = await storage.getMessagesBySessionId(sessionId);
      const feedback = await storage.getFeedbackBySessionId(sessionId);
      
      // Ensure feedback includes practiceSuggestion field (null if not in DB)
      return res.status(200).json({
        session,
        messages,
        feedback: feedback ? {
          ...feedback,
          practiceSuggestion: feedback.practiceSuggestion || null
        } : null
      });
    } catch (error) {
      console.error("Error getting session:", error);
      return res.status(500).json({ error: "Failed to get session data" });
    }
  });
  
  // Get all sessions for the logged in user
  app.get("/api/my-sessions", async (req: Request, res: Response) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ error: "You must be logged in to view your sessions" });
      }
      
      const userId = req.user!.id;
      const sessions = await storage.getSessionsByUserId(userId);
      
      return res.status(200).json({ sessions });
    } catch (error) {
      console.error("Error getting user sessions:", error);
      return res.status(500).json({ error: "Failed to get user sessions" });
    }
  });
  
  // Custom topics endpoints
  app.get("/api/custom-topics", async (req: Request, res: Response) => {
    try {
      // Your custom IB English B topics - hardcoded for deployment
      const hardcodedTopics = [
        {
          id: 1,
          name: "DP1 IB English B -How Do Young Adults Deal With Stress?",
          description: "Useful Phrases and Idioms: Transition Phrases: I would say / While / Despite / It depends / On the other hand / For example / As a result / In my opinion / For instance Instructions: Use this worksheet in small groups to discuss how young adults experience and respond to stress. All questions and examples are based on the article \"The Dangers of Long-Term Stress\" by Earl Hipp. This activity connects to the IB theme of 'Identities', especially the link between identity and health. How we deal with stress reflects our emotional awareness, lifestyle choices, and cultural expectations. Idioms: under pressure, at your limit, burn out, out of control, feel the weight of the world, get through the day",
          questions: [
            "1. What is long-term stress?",
            "2. Why don't many young people realize they're stressed?",
            "3. How do young people try to cope with stress?",
            "4. What does the article say about today's culture and stress?",
            "5. What are some signs that someone is under too much stress?",
            "6. Why is it important to understand your stress?"
          ]
        },
        {
          id: 2,
          name: "DP2 IB English B – Discussion Scaffold: Language and Identity",
          description: "IB English B – Discussion Scaffold: Language and Identity IB Theme: Identities Research Question: In what ways does language shape our identity? The model answers use different answer structures such as REE, PREP, Past-Now-Future, Compare–Contrast–Conclude, OSC, and Experience–Reflection–Lesson.",
          questions: [
            "1. Do you feel different when you speak a different language? (REE)",
            "Model Answer:",
            "2. Can speaking another language change how you think? (PREP)",
            "3. Do you act or behave differently depending on the language you",
            "4. Why might someone feel 'more free' in a second language? (OSC)",
            "5. How can language connect people to culture and tradition? (REE)",
            "6. Do you think you can lose part of your identity if you stop using your first language?",
            "7. What challenges do people face when speaking in a new language?"
          ]
        },
        {
          id: 3,
          name: "Identity - Learner Profiles",
          description: "Please ask the specific questions in any order",
          questions: [
            "1. What does \"identity\" mean to you? What are some things that make up your identity?",
            "2. What culture do you feel part of? What are some things that are special about that culture?",
            "3. What is your nationality? Has it influenced your identity?",
            "4. What is your background? What kind of family or education do you come from?",
            "5. What are some values that are important to you? Why?",
            "6. What is one experience that changed your life or taught you something?",
            "7. What does \"diversity\" mean to you? Have you seen or experienced diversity?",
            "8. What does it mean to be open-minded? Can you give an example?",
            "9. What is empathy? When did you feel empathy for someone?",
            "10. Why is inclusion important in schools or society?",
            "11. What is a global citizen? Do you think you are one?",
            "12. What are some of your personal qualities?",
            "13. Do you think you are an inquirer? What do you like to learn about?",
            "14. Have you ever been a risk-taker? What did you do?",
            "15. What makes someone a good communicator? Do you think you are one?"
          ]
        },
        {
          id: 4,
          name: "🌍 Exploring Cultural Impact",
          description: "Please ask the specific questions in any order",
          questions: [
            "Have you ever traveled to a different country? What was different from your own culture?",
            "What can we learn by living in another culture for a long time?",
            "Why is it sometimes difficult to adapt to another culture?",
            "Do you think people who travel become more open-minded? Why or why not?",
            "What are some challenges migrants face when moving to a new place?",
            "How would travelling to or living in another culture affect your world view?"
          ]
        },
        {
          id: 5,
          name: "Research Question B: To what extent does travelling improve our cultural tolerance?",
          description: "provide clear instruction on grammar and transistion phrases",
          questions: [
            "What does cultural tolerance mean to you?",
            "Have you ever met someone from a different country? How did you feel?",
            "What can we learn about people by traveling to their countries?",
            "Do you think it's easy or hard to understand people who live very differently from you? Why?",
            "Can travelling help reduce stereotypes or prejudice? How?",
            "What is the difference between being tolerant and just being polite?",
            "Can you still be tolerant without travelling? How?",
            "Are there any negative effects of tourism on local cultures?"
          ]
        },
        {
          id: 6,
          name: "Exploring Migration, Immigration, and Asylum",
          description: "Please ask the specific questions in any order",
          questions: [
            "What is migration? Can you give an example?",
            "How is immigration different from migration?",
            "Why do some people become asylum seekers?",
            "What kind of support do asylum seekers need when they arrive in a new country?",
            "Why is it important to understand the difference between migration and asylum seeking?",
            "What might be difficult about being an asylum seeker compared to a migrant or immigrant?",
            " How is migration different from immigration and asylum seeking?"
          ]
        }
      ];
      
      // Try to get custom topics from database and combine with hardcoded ones
      try {
        console.log('[API] Attempting to fetch custom topics from database...');
        const customTopics = await storage.getAllCustomTopics();
        console.log(`[API] Successfully fetched ${customTopics.length} custom topics from database`);
        
        // Convert database topics to match the hardcoded format
        const formattedCustomTopics = customTopics.map(topic => ({
          id: topic.id + 1000, // Offset IDs to avoid conflicts
          name: topic.name,
          description: topic.description,
          questions: topic.questions
        }));
        
        const allTopics = [...hardcodedTopics, ...formattedCustomTopics];
        console.log(`[API] Returning ${hardcodedTopics.length} hardcoded + ${customTopics.length} custom topics`);
        return res.status(200).json(allTopics);
      } catch (dbError) {
        console.error(`[API] Database error, returning ${hardcodedTopics.length} hardcoded topics only:`, dbError);
        return res.status(200).json(hardcodedTopics);
      }
    } catch (error) {
      console.error("Failed to fetch topics:", error);
      return res.status(500).json({ error: "Failed to fetch topics" });
    }
  });

  app.get("/api/custom-topics/:id", async (req: Request, res: Response) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      
      const topicId = parseInt(req.params.id);
      if (isNaN(topicId)) {
        return res.status(400).json({ error: "Invalid topic ID" });
      }
      
      const topic = await storage.getCustomTopic(topicId);
      
      if (!topic) {
        return res.status(404).json({ error: "Topic not found" });
      }
      
      return res.status(200).json({ topic });
    } catch (error) {
      console.error("Failed to fetch custom topic:", error);
      return res.status(500).json({ error: "Failed to fetch custom topic" });
    }
  });

  app.post("/api/custom-topics", async (req: Request, res: Response) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      
      if (!req.user!.isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }
      
      const userId = req.user!.id;
      const { name, description, questions } = req.body;
      
      // Validate required fields
      if (!name || typeof name !== 'string') {
        return res.status(400).json({ error: "Topic name is required" });
      }
      
      // Ensure questions is an array of strings
      let validatedQuestions: string[] = [];
      if (questions) {
        if (!Array.isArray(questions)) {
          return res.status(400).json({ error: "Questions must be an array" });
        }
        validatedQuestions = questions.filter(q => typeof q === 'string');
      }
      
      const topic = await storage.createCustomTopic({
        name,
        createdBy: userId,
        description: description || null,
        questions: validatedQuestions
      });
      
      return res.status(201).json({ topic });
    } catch (error) {
      console.error("Failed to create custom topic:", error);
      return res.status(500).json({ error: "Failed to create custom topic" });
    }
  });

  app.put("/api/custom-topics/:id", async (req: Request, res: Response) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      
      const frontendTopicId = parseInt(req.params.id);
      if (isNaN(frontendTopicId)) {
        return res.status(400).json({ error: "Invalid topic ID" });
      }
      
      // Convert frontend ID back to database ID (remove the +1000 offset)
      const databaseTopicId = frontendTopicId >= 1000 ? frontendTopicId - 1000 : frontendTopicId;
      
      const topic = await storage.getCustomTopic(databaseTopicId);
      
      if (!topic) {
        return res.status(404).json({ error: "Topic not found" });
      }
      
      // Topics are now shared among all users - no ownership check needed
      
      const { name, description, questions } = req.body;
      
      // Prepare update data
      const updateData: Record<string, any> = {};
      
      if (name !== undefined && typeof name === 'string') {
        updateData.name = name;
      }
      
      if (description !== undefined) {
        updateData.description = description;
      }
      
      if (questions !== undefined) {
        if (!Array.isArray(questions)) {
          return res.status(400).json({ error: "Questions must be an array" });
        }
        updateData.questions = questions.filter(q => typeof q === 'string');
      }
      
      const updatedTopic = await storage.updateCustomTopic(databaseTopicId, updateData);
      
      return res.status(200).json({ topic: updatedTopic });
    } catch (error) {
      console.error("Failed to update custom topic:", error);
      return res.status(500).json({ error: "Failed to update custom topic" });
    }
  });

  app.delete("/api/custom-topics/:id", async (req: Request, res: Response) => {
    try {
      if (!req.isAuthenticated()) {
        return res.status(401).json({ error: "Not authenticated" });
      }
      
      const frontendTopicId = parseInt(req.params.id);
      if (isNaN(frontendTopicId)) {
        return res.status(400).json({ error: "Invalid topic ID" });
      }
      
      // Convert frontend ID back to database ID (remove the +1000 offset)
      const databaseTopicId = frontendTopicId >= 1000 ? frontendTopicId - 1000 : frontendTopicId;
      
      const topic = await storage.getCustomTopic(databaseTopicId);
      
      if (!topic) {
        return res.status(404).json({ error: "Topic not found" });
      }
      
      // Topics are now shared among all users - no ownership check needed
      
      const success = await storage.deleteCustomTopic(databaseTopicId);
      
      if (success) {
        return res.status(200).json({ success: true });
      } else {
        return res.status(500).json({ error: "Failed to delete custom topic" });
      }
    } catch (error) {
      console.error("Failed to delete custom topic:", error);
      return res.status(500).json({ error: "Failed to delete custom topic" });
    }
  });

  const httpServer = createServer(app);
  
  // PREPARED SPEECH MODE ROUTES

  // Get all literary extracts
  app.get("/api/literary-extracts", async (req: Request, res: Response) => {
    try {
      const extracts = await storage.getAllLiteraryExtracts();
      return res.status(200).json(extracts);
    } catch (error) {
      console.error("Error fetching literary extracts:", error);
      return res.status(500).json({ error: "Failed to fetch literary extracts" });
    }
  });

  // Get a specific literary extract
  app.get("/api/literary-extracts/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const extract = await storage.getLiteraryExtract(id);
      
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      return res.status(200).json(extract);
    } catch (error) {
      console.error("Error fetching literary extract:", error);
      return res.status(500).json({ error: "Failed to fetch literary extract" });
    }
  });

  // Create a new literary extract
  app.post("/api/literary-extracts", async (req: Request, res: Response) => {
    try {
      // Validate required fields
      const { title, author, content, bookTitle } = req.body;
      
      if (!title || !author || !content || !bookTitle) {
        return res.status(400).json({ 
          error: "Missing required fields", 
          required: ["title", "author", "content", "bookTitle"] 
        });
      }

      // Optional fields
      const { pageReference, genre, curriculum, difficultyLevel, tags } = req.body;
      
      // Get user ID from authentication if available
      const createdBy = req.isAuthenticated() && req.user ? req.user.id : null;
      
      const extract = await storage.createLiteraryExtract({
        title,
        author,
        content,
        bookTitle,
        pageReference: pageReference || null,
        genre: genre || null,
        createdBy,
        curriculum: curriculum || null,
        difficultyLevel: difficultyLevel || null,
        tags: Array.isArray(tags) ? tags : null,
      });
      
      // If OpenAI API is available, analyze the extract for enhanced metadata
      if (openaiService.isInitialized()) {
        try {
          // Start an async process to analyze the extract, but don't wait for it to complete
          (async () => {
            try {
              // Here you would implement the AI analysis functions to identify:
              // - characters, themes, literary devices, symbols, global issues
              console.log(`Analyzing extract ${extract.id} asynchronously...`);
              
              // Example: analyze for characters, themes, etc. using OpenAI
              const analysisPrompt = `
              Analyze this literary extract and identify the following elements:
              1. Characters: List all characters mentioned
              2. Themes: Identify 3-5 main themes
              3. Literary devices: Identify all literary devices used
              4. Symbols: List any symbolic elements
              5. Global issues: Identify any global issues or contexts
              
              Extract:
              Title: ${extract.title}
              Author: ${extract.author}
              Content: ${extract.content}
              `;
              
              // Use the dedicated method instead of direct client access
              const analysis = await openaiService.generateAnalysis(analysisPrompt);
              
              if (!analysis) {
                throw new Error("Failed to generate analysis");
              }
              
              // Update the extract with the analysis results
              await storage.updateLiteraryExtract(extract.id, {
                characters: Array.isArray(analysis.characters) ? analysis.characters : [],
                themes: Array.isArray(analysis.themes) ? analysis.themes : [],
                literaryDevices: Array.isArray(analysis.literaryDevices) ? analysis.literaryDevices : [],
                symbols: Array.isArray(analysis.symbols) ? analysis.symbols : [],
                globalIssues: Array.isArray(analysis.globalIssues) ? analysis.globalIssues : [],
              });
              
              console.log(`Successfully analyzed extract ${extract.id}`);
            } catch (error) {
              console.error(`Error analyzing extract ${extract.id}:`, error);
            }
          })();
        } catch (error) {
          // Just log the error, don't fail the request
          console.error("Error initiating AI analysis:", error);
        }
      }
      
      return res.status(201).json(extract);
    } catch (error) {
      console.error("Error creating literary extract:", error);
      return res.status(500).json({ error: "Failed to create literary extract" });
    }
  });

  // Update a literary extract
  app.put("/api/literary-extracts/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const extract = await storage.getLiteraryExtract(id);
      
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      // Only allow updating by the creator or if creator is null
      if (extract.createdBy && req.isAuthenticated() && req.user && extract.createdBy !== req.user.id) {
        return res.status(403).json({ error: "You are not authorized to update this literary extract" });
      }
      
      // Fields that can be updated
      const {
        title, author, content, bookTitle, pageReference, 
        genre, curriculum, difficultyLevel, tags
      } = req.body;
      
      const updateData: Record<string, any> = {};
      if (title !== undefined) updateData.title = title;
      if (author !== undefined) updateData.author = author;
      if (content !== undefined) updateData.content = content;
      if (bookTitle !== undefined) updateData.bookTitle = bookTitle;
      if (pageReference !== undefined) updateData.pageReference = pageReference;
      if (genre !== undefined) updateData.genre = genre;
      if (curriculum !== undefined) updateData.curriculum = curriculum;
      if (difficultyLevel !== undefined) updateData.difficultyLevel = difficultyLevel;
      if (tags !== undefined) updateData.tags = Array.isArray(tags) ? tags : null;
      
      const updatedExtract = await storage.updateLiteraryExtract(id, updateData);
      
      return res.status(200).json(updatedExtract);
    } catch (error) {
      console.error("Error updating literary extract:", error);
      return res.status(500).json({ error: "Failed to update literary extract" });
    }
  });

  // Delete a literary extract
  app.delete("/api/literary-extracts/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const extract = await storage.getLiteraryExtract(id);
      
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      // Only allow deletion by the creator or if creator is null
      if (extract.createdBy && req.isAuthenticated() && req.user && extract.createdBy !== req.user.id) {
        return res.status(403).json({ error: "You are not authorized to delete this literary extract" });
      }
      
      const deleted = await storage.deleteLiteraryExtract(id);
      
      if (deleted) {
        return res.status(200).json({ message: "Literary extract deleted successfully" });
      } else {
        return res.status(500).json({ error: "Failed to delete literary extract" });
      }
    } catch (error) {
      console.error("Error deleting literary extract:", error);
      return res.status(500).json({ error: "Failed to delete literary extract" });
    }
  });

  // PREPARED SPEECH SESSION ROUTES

  // Start a new prepared speech session
  app.post("/api/prepared-speech-sessions", async (req: Request, res: Response) => {
    try {
      const { extractId, planningNotes } = req.body;
      
      if (!extractId) {
        return res.status(400).json({ error: "Extract ID is required" });
      }
      
      // Validate that the extract exists
      const extract = await storage.getLiteraryExtract(parseInt(extractId, 10));
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      // Get user ID from authentication if available
      const userId = req.isAuthenticated() && req.user ? req.user.id : null;
      
      const session = await storage.createPreparedSpeechSession({
        extractId: parseInt(extractId, 10),
        userId,
        planningNotes: planningNotes || null,
        transcript: null
      });
      
      return res.status(201).json(session);
    } catch (error) {
      console.error("Error creating prepared speech session:", error);
      return res.status(500).json({ error: "Failed to create prepared speech session" });
    }
  });

  // Get a specific prepared speech session
  app.get("/api/prepared-speech-sessions/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const session = await storage.getPreparedSpeechSession(id);
      
      if (!session) {
        return res.status(404).json({ error: "Prepared speech session not found" });
      }
      
      // Include the literary extract in the response
      const extract = await storage.getLiteraryExtract(session.extractId);
      
      // Include the feedback if it exists
      const feedback = await storage.getPreparedSpeechFeedbackBySessionId(id);
      
      return res.status(200).json({
        session,
        extract,
        feedback
      });
    } catch (error) {
      console.error("Error fetching prepared speech session:", error);
      return res.status(500).json({ error: "Failed to fetch prepared speech session" });
    }
  });

  // Update a prepared speech session (add transcript, end session)
  app.put("/api/prepared-speech-sessions/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const session = await storage.getPreparedSpeechSession(id);
      
      if (!session) {
        return res.status(404).json({ error: "Prepared speech session not found" });
      }
      
      // Only allow updates by the session owner or if owner is null
      if (session.userId && req.isAuthenticated() && req.user && session.userId !== req.user.id) {
        return res.status(403).json({ error: "You are not authorized to update this session" });
      }
      
      const { transcript, endTime, duration, planningNotes } = req.body;
      
      const updateData: Record<string, any> = {};
      if (transcript !== undefined) updateData.transcript = transcript;
      if (endTime !== undefined) updateData.endTime = endTime === true ? new Date() : endTime;
      if (duration !== undefined) updateData.duration = duration;
      if (planningNotes !== undefined) updateData.planningNotes = planningNotes;
      
      const updatedSession = await storage.updatePreparedSpeechSession(id, updateData);
      
      return res.status(200).json(updatedSession);
    } catch (error) {
      console.error("Error updating prepared speech session:", error);
      return res.status(500).json({ error: "Failed to update prepared speech session" });
    }
  });

  // Submit speech for feedback
  app.post("/api/prepared-speech-sessions/:id/feedback", async (req: Request, res: Response) => {
    try {
      const sessionId = parseInt(req.params.id, 10);
      const session = await storage.getPreparedSpeechSession(sessionId);
      
      if (!session) {
        return res.status(404).json({ error: "Prepared speech session not found" });
      }
      
      // Only allow feedback creation by the session owner or if owner is null
      if (session.userId && req.isAuthenticated() && req.user && session.userId !== req.user.id) {
        return res.status(403).json({ error: "You are not authorized to create feedback for this session" });
      }
      
      // Check if transcript exists
      if (!session.transcript) {
        return res.status(400).json({ error: "Session has no transcript to analyze" });
      }
      
      // Get the literary extract
      const extract = await storage.getLiteraryExtract(session.extractId);
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      // Check if OpenAI service is initialized
      if (!openaiService.isInitialized()) {
        return res.status(400).json({ error: "OpenAI API key not provided" });
      }
      
      try {
        // Generate IB rubric-based feedback using OpenAI
        const promptForGPT = `
        ## Task: Evaluate a student's prepared speech on a literary extract according to IB English B Individual Oral criteria.

        ## Literary Extract:
        Title: ${extract.title}
        Author: ${extract.author}
        Extract: ${extract.content.substring(0, 500)}${extract.content.length > 500 ? '...' : ''}

        ## Student's Speech Transcript:
        ${session.transcript}

        ## Criteria to evaluate:
        1. Criterion A: Language (phonology, vocabulary, grammatical structures) - 10 points
        2. Criterion B: Message (ideas, organization, audience awareness) - 10 points

        ## Feedback Instructions:
        - Assess the student's use of language (Criterion A).
        - Evaluate the content and organization of their message (Criterion B).
        - Identify strengths and weaknesses.
        - Suggest areas for improvement.
        - Provide a model answer example that demonstrates excellence in both criteria.

        Respond in JSON format with the following structure:
        {
          "languageFeedback": "Detailed feedback on language use.",
          "languageScore": 1-10,
          "messageFeedback": "Detailed feedback on message content and organization.",
          "messageScore": 1-10,
          "overallFeedback": "Overall assessment summary.",
          "strengthsAndWeaknesses": {
            "strengths": ["strength1", "strength2"],
            "weaknesses": ["weakness1", "weakness2"]
          },
          "improvementSuggestions": ["suggestion1", "suggestion2"],
          "modelAnswer": "A brief model response example."
        }
        `;

        // Get feedback from OpenAI using the dedicated method
        const feedbackContent = await openaiService.generatePreparedSpeechFeedback(promptForGPT);
        
        if (!feedbackContent) {
          return res.status(500).json({ error: "Failed to generate feedback" });
        }
        
        // Create feedback record
        const feedback = await storage.createPreparedSpeechFeedback({
          sessionId,
          languageFeedback: feedbackContent.languageFeedback,
          languageScore: feedbackContent.languageScore,
          messageFeedback: feedbackContent.messageFeedback,
          messageScore: feedbackContent.messageScore,
          overallFeedback: feedbackContent.overallFeedback,
          strengthsAndWeaknesses: feedbackContent.strengthsAndWeaknesses,
          improvementSuggestions: feedbackContent.improvementSuggestions,
          modelAnswer: feedbackContent.modelAnswer,
        });
        
        // Update session to mark it as ended
        if (!session.endTime) {
          await storage.updatePreparedSpeechSession(sessionId, {
            endTime: new Date()
          });
        }
        
        return res.status(201).json({ feedback });
      } catch (error) {
        console.error("Error generating feedback:", error);
        return res.status(500).json({ error: "Failed to generate feedback" });
      }
    } catch (error) {
      console.error("Error processing feedback request:", error);
      return res.status(500).json({ error: "Failed to process feedback request" });
    }
  });

  // Get user's prepared speech sessions
  app.get("/api/my-prepared-speech-sessions", async (req: Request, res: Response) => {
    try {
      // User must be authenticated
      if (!req.isAuthenticated() || !req.user) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      const userId = req.user.id;
      const sessions = await storage.getPreparedSpeechSessionsByUserId(userId);
      
      // For each session, get the extract title
      const sessionsWithDetails = await Promise.all(
        sessions.map(async (session) => {
          const extract = await storage.getLiteraryExtract(session.extractId);
          return {
            ...session,
            extractTitle: extract ? extract.title : "Unknown extract",
            extractAuthor: extract ? extract.author : "Unknown author",
          };
        })
      );
      
      return res.status(200).json(sessionsWithDetails);
    } catch (error) {
      console.error("Error fetching user's prepared speech sessions:", error);
      return res.status(500).json({ error: "Failed to fetch prepared speech sessions" });
    }
  });

  // DISCUSSION MODE ROUTES
  
  // Start a discussion session after a prepared speech
  app.get("/api/discussion-sessions", async (req: Request, res: Response) => {
    try {
      // If the user is authenticated, return their discussion sessions
      if (req.isAuthenticated() && req.user) {
        const userId = req.user.id;
        const discussionSessions = await storage.getUserDiscussionSessions(userId);
        return res.status(200).json(discussionSessions);
      }
      
      // Return empty array if not authenticated
      return res.status(200).json([]);
    } catch (error) {
      console.error("Error getting discussion sessions:", error);
      return res.status(500).json({ error: "Failed to retrieve discussion sessions" });
    }
  });

  app.post("/api/discussion-sessions", async (req: Request, res: Response) => {
    try {
      const { preparedSpeechId, difficultyLevel } = req.body;
      const level = difficultyLevel || 'b2'; // Default to B2 (Normal) if not provided
      
      if (!preparedSpeechId) {
        return res.status(400).json({ error: "Prepared speech ID is required" });
      }
      
      // Parse the ID properly
      const preparedSpeechIdNumber = parseInt(preparedSpeechId, 10);
      
      // Validate that the prepared speech session exists
      const preparedSpeech = await storage.getPreparedSpeechSession(preparedSpeechIdNumber);
      if (!preparedSpeech) {
        return res.status(404).json({ 
          error: "Prepared speech session not found", 
          code: "PREPARED_SPEECH_NOT_FOUND"
        });
      }
      
      // Handle missing transcript with a clearer warning and ensure we have something to work with
      if (!preparedSpeech.transcript || preparedSpeech.transcript.trim().length === 0) {
        console.log(`Warning: Creating discussion session for prepared speech ${preparedSpeechId} without transcript`);
        
        // Set a placeholder transcript so we have something to work with for generating questions
        preparedSpeech.transcript = "The student has analyzed the extract focusing on themes of social organization, power dynamics, and the breakdown of civilized behavior. The analysis discusses character development, symbolism, and literary techniques used by the author.";
      }
      
      // Check if a discussion session already exists for this prepared speech
      const existingDiscussion = await storage.getDiscussionSessionByPreparedSpeechId(preparedSpeechIdNumber);
      if (existingDiscussion) {
        return res.status(400).json({ 
          error: "A discussion session already exists for this prepared speech",
          discussionSessionId: existingDiscussion.id 
        });
      }
      
      // Create discussion session
      const session = await storage.createDiscussionSession({
        preparedSpeechId: preparedSpeechIdNumber
      });
      
      // Get the literary extract
      const extract = await storage.getLiteraryExtract(preparedSpeech.extractId);
      
      // Generate initial single discussion question using OpenAI if available
      if (openaiService.isInitialized() && extract) {
        try {
          // Generate contextual questions based on the speech and extract
          const hasTranscript = !!preparedSpeech.transcript && preparedSpeech.transcript.trim().length > 0;
          
          const promptForQuestions = `
          ## Task: Generate one initial ${hasTranscript ? 'contextual follow-up' : 'analytical'} question for an IB English B discussion.

          ## Literary Extract:
          Title: ${extract.title}
          Author: ${extract.author}
          Extract: ${extract.content.substring(0, 500)}${extract.content.length > 500 ? '...' : ''}

          ${hasTranscript ? `## Student's Speech Transcript:
          ${preparedSpeech.transcript}` : `## Note:
          The student's speech transcript is not available. Generate a question based only on the literary extract.`}

          ## Instructions:
          Generate 1 ${hasTranscript ? 'conversational follow-up' : 'simple, approachable'} question that:
          ${hasTranscript ? `1. Builds directly on key points from the student's speech transcript
          2. Is simple and direct, avoiding overly complex academic language
          3. Starts with phrases like "Tell me about...", "What do you think about...", or "How do you feel about..."
          4. Connects specifically to elements, characters, or themes mentioned in both the transcript and extract` : 
          `1. Focus on key themes and elements directly from the extract
          2. Ask about characters and their actions in a conversational way
          3. Start with phrases like "Tell me about...", "What do you think about...", or "How do you feel about..."
          4. Relate to specific scenes, quotes, or literary elements from the extract`}
          5. Are appropriate for intermediate language learners (CEFR B1-B2 level)
          6. Avoid using specialized literary terminology that might confuse students

          ## Output Format:
          Return ONLY the question text without any preamble, explanation, or JSON formatting.
          `;

          // Use the dedicated method for generating initial questions
          const initialQuestion = await openaiService.generateInitialDiscussionQuestion(promptForQuestions) || 
            "Can you elaborate on the main themes you identified in the extract?";
          
          console.log("Generated initial discussion question:", initialQuestion);
          
          // Create a single discussion exchange with the initial question
          await storage.createDiscussionExchange({
            sessionId: session.id,
            question: initialQuestion,
            response: null,
            transcript: null
          });
        } catch (error) {
          console.error("Error generating initial discussion question:", error);
          
          // Create a default question if generation fails
          const defaultQuestion = "Can you elaborate on the main themes you identified in this extract?";
          await storage.createDiscussionExchange({
            sessionId: session.id,
            question: defaultQuestion,
            response: null,
            transcript: null
          });
        }
      }
      
      // Get the exchanges we created
      const exchanges = await storage.getDiscussionExchangesBySessionId(session.id);
      
      return res.status(201).json({
        session,
        exchanges,
        preparedSpeech,
        extract
      });
    } catch (error) {
      console.error("Error creating discussion session:", error);
      return res.status(500).json({ error: "Failed to create discussion session" });
    }
  });

  // Get discussion session with all exchanges
  app.get("/api/discussion-sessions/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const session = await storage.getDiscussionSession(id);
      
      if (!session) {
        return res.status(404).json({ error: "Discussion session not found" });
      }
      
      // Get the prepared speech session
      const preparedSpeech = await storage.getPreparedSpeechSession(session.preparedSpeechId);
      if (!preparedSpeech) {
        return res.status(404).json({ error: "Prepared speech session not found" });
      }
      
      // Get all exchanges for this discussion
      const exchanges = await storage.getDiscussionExchangesBySessionId(id);
      
      // Get the literary extract
      const extract = await storage.getLiteraryExtract(preparedSpeech.extractId);
      
      // Get feedback if it exists
      const feedback = await storage.getDiscussionFeedbackBySessionId(id);
      
      return res.status(200).json({
        session,
        exchanges,
        preparedSpeech,
        extract,
        feedback
      });
    } catch (error) {
      console.error("Error fetching discussion session:", error);
      return res.status(500).json({ error: "Failed to fetch discussion session" });
    }
  });

  // Record response to a discussion question
  app.post("/api/discussion-exchanges/:id/response", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { response, transcript, difficultyLevel } = req.body;
      const level = difficultyLevel || 'b2'; // Default to B2 (Normal) if not provided
      
      console.log(`[DISCUSSION ENHANCEMENT] Processing response for exchange ${id} with difficulty level: ${level}`);
      
      if (!response && !transcript) {
        return res.status(400).json({ error: "Response or transcript is required" });
      }
      
      // Update with our new method
      const updateData: Partial<DiscussionExchange> = {};
      if (response) updateData.response = response;
      if (transcript) updateData.transcript = transcript;
      
      // Use our new updateDiscussionExchange method
      const updatedExchange = await storage.updateDiscussionExchange(id, updateData);
      
      if (!updatedExchange) {
        return res.status(404).json({ error: "Discussion exchange not found" });
      }
      
      console.log(`[DISCUSSION ENHANCEMENT] Updated exchange ${id} with response and transcript:`, updatedExchange);
      
      // Check if this is the last question in the session
      const exchange = await storage.getDiscussionExchange(id);
      if (!exchange) {
        return res.status(404).json({ error: "Discussion exchange not found" });
      }
      
      const sessionId = exchange.sessionId;
      const exchanges = await storage.getDiscussionExchangesBySessionId(sessionId);
      
      // Generate a follow-up question only if we haven't reached the limit (max 2 follow-up questions)
      console.log(`[DISCUSSION ENHANCEMENT] OpenAI service initialized? ${openaiService.isInitialized()}`);
      
      // In the IB English B format, we want to follow a pattern of:
      // 1. Main question
      // 2. 1-2 follow-up questions based on response
      // 3. Move to a new main question
      
      // Count consecutive questions in the current topic
      let newTopicNeeded = false;
      
      // Retrieve all exchanges to analyze the pattern
      const allExchanges = await storage.getDiscussionExchangesBySessionId(sessionId);
      
      if (allExchanges && allExchanges.length > 0) {
        // Simple approach: every third question should be a new main question
        // Check if this is the first exchange or if we've had 2 follow-ups already
        // Get the latest exchange with a response
        const latestExchangeWithResponse = [...allExchanges].reverse().find(ex => ex.response);
        
        // Check for potential follow-up based on content, not just count
        let hasSubstantialResponse = false;
        let containsInterestingContent = false;
        
        if (latestExchangeWithResponse && latestExchangeWithResponse.response) {
          const responseText = latestExchangeWithResponse.response;
          const wordCount = responseText.split(/\s+/).length;
          
          // Check if the response is substantial enough for a follow-up
          hasSubstantialResponse = wordCount >= 15;
          
          // Check if the response contains specific details or opinions that would be good for follow-up
          containsInterestingContent = 
            responseText.includes("because") || 
            responseText.includes("I think") || 
            responseText.includes("example") ||
            responseText.includes("such as") ||
            responseText.match(/\b(but|however|although|though|yet)\b/i) !== null;
            
          console.log(`[DISCUSSION ENHANCEMENT] Latest response: ${wordCount} words, substantial: ${hasSubstantialResponse}, interesting: ${containsInterestingContent}`);
        }
        
        // Normal pattern: every third exchange is a new topic, but we can override based on response quality
        if (allExchanges.length % 3 === 0) {
          // Time for a new main topic by default
          console.log(`[DISCUSSION ENHANCEMENT] We've had ${allExchanges.length} exchanges. Time for a new main topic.`);
          newTopicNeeded = true;
        } else if (!hasSubstantialResponse || !containsInterestingContent) {
          // If response wasn't substantial or interesting, switch to a new topic instead of forcing a follow-up
          console.log(`[DISCUSSION ENHANCEMENT] Response not suitable for follow-up. Switching to new topic.`);
          newTopicNeeded = true;
        } else {
          // Continue with follow-up questions
          console.log(`[DISCUSSION ENHANCEMENT] Follow-up #${allExchanges.length % 3} - continuing current topic with substantial response`);
        }
      }
      
      if (openaiService.isInitialized()) {
        try {
          // Get the session, prepared speech and extract
          const session = await storage.getDiscussionSession(sessionId);
          if (!session) {
            console.warn("Session not found when trying to generate follow-up");
            return res.status(200).json(updatedExchange);
          }
          
          const preparedSpeech = await storage.getPreparedSpeechSession(session.preparedSpeechId);
          if (!preparedSpeech || !preparedSpeech.transcript) {
            console.warn("Prepared speech or transcript not found");
            return res.status(200).json(updatedExchange);
          }
          
          const extract = await storage.getLiteraryExtract(preparedSpeech.extractId);
          if (!extract) {
            console.warn("Literary extract not found");
            return res.status(200).json(updatedExchange);
          }
          
          // Get all previous exchanges for context
          const previousExchanges = exchanges.map(ex => ({
            question: ex.question,
            response: ex.response || ""
          }));
          
          // Generate a follow-up question
          console.log("Generating follow-up question based on previous responses");
          // Add difficulty level information based on the parameter
          const languageLevel = level === 'b1' ? 'B1 (intermediate)' : 'B2 (upper intermediate)';
          
          // Define the question type - is this a fresh topic or a follow-up to existing exchange?
          const questionType = newTopicNeeded ? "new main question" : "follow-up question";
          console.log(`[DISCUSSION ENHANCEMENT] Generating a ${questionType}`);
          
          const promptForQuestion = `
          ## Task: Generate a contextual ${questionType} for an IB English B discussion.

          ## Literary Extract:
          Title: ${extract.title}
          Author: ${extract.author}
          Extract: ${extract.content.substring(0, 500)}${extract.content.length > 500 ? '...' : ''}

          ## Student's Speech Transcript:
          ${preparedSpeech.transcript}

          ## Previous Questions and Answers:
          ${previousExchanges.map(ex => `Q: ${ex.question}\nA: ${ex.response}`).join('\n\n')}

          ## Instructions:
          ${newTopicNeeded 
            ? `Generate 1 NEW MAIN QUESTION about a different aspect of the extract than previously discussed. Your question should open a new topic of conversation.` 
            : `Generate a CONVERSATIONAL RESPONSE followed by 1 NATURAL FOLLOW-UP QUESTION using EXACTLY this format (the format is critical):

RESPONSE: [Write 1-2 sentences directly responding to what the student just said about the extract. Show interest in their perspective, acknowledge specific points they made, and offer a brief insight.]

QUESTION: [Ask a single follow-up question that flows naturally from your response above. Keep it brief (10-15 words max).]

You MUST use this exact format with the RESPONSE: and QUESTION: labels, as this is how the system will process your output.`
          }
          
          The question should:
          1. ${newTopicNeeded 
              ? 'Introduce a NEW ASPECT of the literary extract not yet discussed' 
              : 'PICK UP on specific details, examples, opinions, or ideas the student just mentioned in their response. QUOTE a specific phrase they used if possible.'
            }
          2. Uses very simple language appropriate for a ${languageLevel} English speaker
          3. ${level === 'b1' ? 'Uses extremely basic vocabulary and simple sentence structures' : 'Uses straightforward vocabulary and clear sentence structures'}
          4. MUST reference specific elements, characters, or themes from the extract (like Simon, the Beast, the Lord of the Flies, fear, civilization vs. savagery, etc.)
          5. Is short (no more than 10-15 words)
          6. AVOIDS complex literary analysis unless the student has already demonstrated high proficiency
          7. NEVER asks a similar question to one already asked
          8. ${newTopicNeeded 
              ? 'Introduces a fresh perspective on the extract'
              : 'Ask about WHY or HOW something happens/works/matters based on what they just said, encouraging deeper reflection'
            }
          9. If the student's response is very brief, noncommittal, or indicates they didn't understand, shift to a slightly different but related aspect they might engage with better

          ${newTopicNeeded 
            ? 'Return ONLY the question text without any preamble, explanation or formatting.' 
            : 'For follow-up questions, format your response as follows:\n"RESPONSE: [Your brief conversational response acknowledging what they said]\nQUESTION: [Your natural follow-up question]"\n\nI will extract only the QUESTION part for the formal conversation, but the RESPONSE part helps create a more natural flow.'
          }
          `;
          
          // Add retries to ensure we get a question
          let aiResponse = null;
          let newQuestion = null;
          let retryCount = 0;
          const maxRetries = 3;
          let conversationalResponse = null;
          
          while (!newQuestion && retryCount < maxRetries) {
            console.log(`Attempting to generate ${questionType}...`);
            aiResponse = await openaiService.generateResponse(promptForQuestion, []);
            
            if (aiResponse) {
              if (!newTopicNeeded && aiResponse.includes("QUESTION:")) {
                // For follow-up questions, extract conversational response and question
                // Use a more robust pattern with global flag and multiline support
                console.log("DEBUG: Raw AI response:", aiResponse);
                
                // Use multiple extraction methods to ensure we get the response
                console.log("DEBUG: Extracting from raw response:", aiResponse);
                
                // Method 1: Simple line-based extraction
                const lines = aiResponse.split("\n").filter(line => line.trim() !== "");
                const responseLineIndex = lines.findIndex(line => line.trim().startsWith("RESPONSE:"));
                const questionLineIndex = lines.findIndex(line => line.trim().startsWith("QUESTION:"));
                
                // Method 2: Section-based extraction for multi-line responses
                const responseSectionMatch = aiResponse.match(/RESPONSE:([\s\S]*?)(?=QUESTION:|$)/i);
                const questionSectionMatch = aiResponse.match(/QUESTION:([\s\S]*?)(?=$)/i);
                
                let responsePart = null;
                let questionPart = null;
                
                // First try line-based extraction
                if (responseLineIndex >= 0) {
                  const responseLine = lines[responseLineIndex];
                  responsePart = [responseLine, responseLine.replace(/RESPONSE:\s*/i, "").trim()];
                  console.log("DEBUG: Extracted response using line method:", responsePart[1]);
                } 
                // Then try section-based extraction
                else if (responseSectionMatch && responseSectionMatch[1]) {
                  responsePart = [responseSectionMatch[0], responseSectionMatch[1].trim()];
                  console.log("DEBUG: Extracted response using section method:", responsePart[1]);
                }
                
                // First try line-based extraction for question
                if (questionLineIndex >= 0) {
                  const questionLine = lines[questionLineIndex];
                  questionPart = [questionLine, questionLine.replace(/QUESTION:\s*/i, "").trim()];
                  console.log("DEBUG: Extracted question using line method:", questionPart[1]);
                } 
                // Then try section-based extraction for question
                else if (questionSectionMatch && questionSectionMatch[1]) {
                  questionPart = [questionSectionMatch[0], questionSectionMatch[1].trim()];
                  console.log("DEBUG: Extracted question using section method:", questionPart[1]);
                }
                
                if (responsePart && responsePart[1]) {
                  conversationalResponse = responsePart[1].trim();
                  console.log("Extracted conversational response:", conversationalResponse);
                }
                
                if (questionPart && questionPart[1]) {
                  newQuestion = questionPart[1].trim();
                  console.log("Extracted question:", newQuestion);
                }
              } else {
                // For main questions or if format isn't followed
                newQuestion = aiResponse.trim();
              }
            }
            
            console.log(`${questionType} result:`, newQuestion ? "Success" : "Failed");
            
            if (!newQuestion) {
              console.log(`Failed to generate ${questionType} (attempt ${retryCount + 1}/${maxRetries}), retrying...`);
              retryCount++;
              
              // Short delay before retry
              await new Promise(resolve => setTimeout(resolve, 1000));
            }
          }
          
          // If we couldn't generate a question, use a fallback question
          if (!newQuestion) {
            console.log("[DISCUSSION ENHANCEMENT] Using fallback question after all generation attempts failed");
            
            // Pick one of several contextual fallback questions that reference the extract
            const fallbackQuestions = newTopicNeeded
              ? [
                  "What do you think about the island setting in this story?",
                  "How would you describe Ralph's character in this extract?",
                  "What does the Lord of the Flies represent in this story?",
                  "Why is Simon important in this extract?",
                  "What themes do you see in this extract?"
                ]
              : [
                  "What did you think about Simon in this extract?",
                  "Why do you think the Lord of the Flies spoke to Simon?",
                  "Do you find the Beast scary in this story?",
                  "How would you describe the island in this extract?",
                  "What do you think about Ralph's leadership in the story?"
                ];
            
            newQuestion = fallbackQuestions[Math.floor(Math.random() * fallbackQuestions.length)];
            console.log(`Using fallback ${questionType}:`, newQuestion);
          } else {
            console.log(`Successfully generated ${questionType} after`, retryCount > 0 ? `${retryCount} retries` : "first attempt");
          }
          
          // Debug the extracted conversational response
          console.log("➡️ DEBUG: Conversational response extracted:", conversationalResponse);
          
          // Generate a contextual introduction for main topic questions
          if (newTopicNeeded && !conversationalResponse) {
            // Simple intro messages for main questions to make them feel more natural
            const introOptions = [
              "Let's explore another aspect of this extract.",
              "Let's shift our focus to a different element of this text.",
              "Now, I'd like to ask you about another important aspect of this piece.",
              "Moving to another theme in this extract..."
            ];
            
            // Randomly select an intro
            const randomIntro = introOptions[Math.floor(Math.random() * introOptions.length)];
            conversationalResponse = randomIntro;
            
            console.log("➡️ DEBUG: Added intro for main question:", conversationalResponse);
          }
          
          // Create metadata JSON with the conversational response if available
          const metadata = JSON.stringify({
            conversationalResponse: conversationalResponse || null,
            questionType: newTopicNeeded ? 'main' : 'followup'
          });
          
          console.log("➡️ DEBUG: Metadata being stored:", metadata);
          
          // Create a new exchange with this question
          const newExchange = await storage.createDiscussionExchange({
            sessionId,
            question: newQuestion.trim(),
            response: null,
            transcript: null,
            metadata
          });
          
          console.log(`Generated new ${questionType}:`, newExchange);
          
          // Return the updated exchange with flags indicating a new question was created
          // and whether it's a new topic or follow-up
          return res.status(200).json({
            ...updatedExchange,
            newQuestionCreated: true,
            isNewTopic: newTopicNeeded, // Include flag to indicate if this is a new main question
            newQuestion: newExchange
          });
        } catch (error) {
          console.error("Error generating follow-up question:", error);
          // Create a simple fallback question related to the extract
          // Choose different fallback questions depending on whether we need a new topic or follow-up
          const fallbackQuestions = newTopicNeeded
            ? [
                "What do you think about the island setting in this story?",
                "Can you describe Ralph's character in your own words?",
                "What message do you think Golding is trying to convey?",
                "What themes did you notice in this extract?",
                "How would you explain the conflict between the boys?"
              ]
            : [
                "What do you think about the pig's head in this story?",
                "How do you feel about what happened to Simon?",
                "Do the boys remind you of people you know?",
                "What does the conch shell mean in the story?",
                "Why do you think the boys are afraid of the Beast?"
              ];
          
          const fallbackQuestion = fallbackQuestions[Math.floor(Math.random() * fallbackQuestions.length)];
          
          // Create a new exchange with the fallback question
          // Define the question type for this context
          const fallbackQuestionType = newTopicNeeded ? "new main question" : "follow-up question";
          console.log(`Using fallback ${fallbackQuestionType} due to generation failure`);
          
          // Generate a contextual introduction for fallback main questions
          let fallbackMetadata = null;
          if (newTopicNeeded) {
            // Simple intro messages for main questions to make them feel more natural
            const introOptions = [
              "Let's explore another aspect of this extract.",
              "Let's shift our focus to a different element of this text.",
              "Now, I'd like to ask you about another important aspect of this piece.",
              "Moving to another theme in this extract..."
            ];
            
            // Randomly select an intro
            const randomIntro = introOptions[Math.floor(Math.random() * introOptions.length)];
            
            // Create metadata with the intro as conversational response
            fallbackMetadata = JSON.stringify({
              conversationalResponse: randomIntro,
              questionType: 'main'
            });
            
            console.log("➡️ DEBUG: Added intro for fallback main question:", randomIntro);
          } else {
            // For follow-up questions, include some acknowledgment
            const followUpResponses = [
              "That's an interesting perspective.",
              "Thank you for sharing your thoughts.",
              "I see your point about that aspect of the story.",
              "That's a thoughtful observation."
            ];
            
            const randomResponse = followUpResponses[Math.floor(Math.random() * followUpResponses.length)];
            
            fallbackMetadata = JSON.stringify({
              conversationalResponse: randomResponse,
              questionType: 'followup'
            });
            
            console.log("➡️ DEBUG: Added response for fallback follow-up:", randomResponse);
          }
          
          const newExchange = await storage.createDiscussionExchange({
            sessionId,
            question: fallbackQuestion,
            response: null,
            transcript: null,
            metadata: fallbackMetadata
          });
          
          // Return the updated exchange with the fallback question
          return res.status(200).json({
            ...updatedExchange,
            newQuestionCreated: true,
            isNewTopic: newTopicNeeded, // Include flag for the client
            newQuestion: newExchange
          });
        }
      }
      
      // This case should never be reached with our retry logic and fallback,
      // but we'll keep it as a last resort
      return res.status(200).json(updatedExchange);
    } catch (error) {
      console.error("Error recording discussion response:", error);
      return res.status(500).json({ error: "Failed to record discussion response" });
    }
  });

  // End discussion session and generate feedback
  app.post("/api/discussion-sessions/:id/regenerate-questions", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { difficultyLevel } = req.body;
      const level = difficultyLevel || 'b2'; // Default to B2 (Normal) if not provided
      
      console.log(`[DISCUSSION ENHANCEMENT] Regenerating questions for session ${id} with difficulty level: ${level}`);
      
      const session = await storage.getDiscussionSession(id);
      
      if (!session) {
        return res.status(404).json({ error: "Discussion session not found" });
      }
      
      // Get the prepared speech session
      const preparedSpeech = await storage.getPreparedSpeechSession(session.preparedSpeechId);
      if (!preparedSpeech) {
        return res.status(404).json({ error: "Prepared speech session not found" });
      }
      
      // Get the literary extract
      const extract = await storage.getLiteraryExtract(preparedSpeech.extractId);
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      // Instead of deleting all exchanges, get existing ones for context
      const existingExchanges = await storage.getDiscussionExchangesBySessionId(id);
      
      // Generate new questions based on transcript
      console.log(`[DISCUSSION ENHANCEMENT] Regenerating questions for session ${id} with ${existingExchanges.length} existing exchanges`);
      if (openaiService.isInitialized() && preparedSpeech.transcript && extract) {
        try {
          // Create a prompt that uses existing exchanges for context
          const previousQA = existingExchanges
            .filter(ex => ex.response) // Only include exchanges with responses
            .map(ex => `Q: ${ex.question}\nA: ${ex.response}`)
            .join('\n\n');
          // Add difficulty level information - use the difficultyLevel parameter from request
          const difficultyLevel = req.body.difficultyLevel || 'b2';
          const languageLevel = difficultyLevel === 'b1' ? 'B1 (intermediate)' : 'B2 (upper intermediate)';
          
          const promptForQuestions = `
          ## Task: Generate a new follow-up question for an IB English B discussion.

          ## Literary Extract:
          Title: ${extract.title}
          Author: ${extract.author}
          Extract: ${extract.content.substring(0, 500)}${extract.content.length > 500 ? '...' : ''}

          ## Student's Speech Transcript:
          ${preparedSpeech.transcript}
          
          ${previousQA ? `## Previous Questions and Answers:\n${previousQA}\n` : ''}

          ## Language Level:
          The student is at ${languageLevel} level in English.

          ## Instructions:
          Generate 1 new question that:
          1. Is connected to the literary extract
          2. ${previousQA ? "Doesn't repeat any previous questions" : "Makes a good starting point for discussion"}
          3. Encourages deeper thinking about the extract's meaning and the author's intentions
          4. Is specific to the content of the extract, not generic
          5. ${difficultyLevel === 'b1' 
              ? "Uses simple language and vocabulary suitable for an intermediate (B1) English speaker" 
              : "Uses more varied vocabulary appropriate for an upper-intermediate (B2) English speaker"}
          6. ${previousQA ? "Directly references and explores the student's previous answer" : "Relates to ideas mentioned in the student's speech"}
          7. ${previousQA ? "Asks the student to explain, justify, or expand on something they just mentioned" : "Starts with phrases like 'What do you think about...'"}
          8. Uses questions like "Why do you think...", "Can you explain more about...", or "How would you interpret..."

          ## Output Format:
          Return ONLY the question text without any preamble, explanation, or JSON formatting.
          `;

          // Use new reliable method for generating questions with built-in retry
          let generatedQuestion = await openaiService.generateDiscussionQuestion(promptForQuestions);
          
          // If generation failed, use a fallback question
          if (!generatedQuestion) {
            console.log("[DISCUSSION ENHANCEMENT] Using fallback question after all generation attempts failed");
            
            // Pick one of several fallback questions based on extract content
            const fallbackQuestions = [
              `What parts of "${extract.title}" by ${extract.author} do you find most interesting or important?`,
              `How does the author make you feel when reading this extract?`,
              `What connections can you make between this extract and your own experiences or understanding?`,
              `How do you think the characters are feeling in this moment of the story?`,
              `What do you think the author wants readers to understand from this passage?`
            ];
            
            generatedQuestion = fallbackQuestions[Math.floor(Math.random() * fallbackQuestions.length)];
          }
          
          console.log("Generated discussion question:", generatedQuestion);
          
          // Create a single discussion exchange with the generated question
          await storage.createDiscussionExchange({
            sessionId: session.id,
            question: generatedQuestion,
            response: null,
            transcript: null
          });
          
          return res.status(200).json({ 
            success: true, 
            message: "Questions regenerated successfully" 
          });
          
        } catch (error) {
          console.error("Error regenerating discussion questions:", error);
          
          // Use fallback question even if the generation fails
          const fallbackQuestion = "What do you think is the main message of this literary extract?";
          
          console.log("Using fallback question due to error:", fallbackQuestion);
          
          // Create an introductory message
          const introOptions = [
            "Let's start with an important question about this extract.",
            "I'd like to begin our discussion with a fundamental question.",
            "Let's explore the core message of this literary piece.",
            "To begin our conversation about this extract..."
          ];
          
          // Randomly select an intro
          const randomIntro = introOptions[Math.floor(Math.random() * introOptions.length)];
          
          // Create metadata with the intro as conversational response
          const fallbackMetadata = JSON.stringify({
            conversationalResponse: randomIntro,
            questionType: 'main'
          });
          
          console.log("➡️ DEBUG: Added intro for regenerated fallback question:", randomIntro);
          
          // Create a new exchange with the fallback question
          const newExchange = await storage.createDiscussionExchange({
            sessionId: id,
            question: fallbackQuestion,
            response: null,
            transcript: null,
            metadata: fallbackMetadata
          });
          
          // Get updated session and exchanges
          const updatedSession = await storage.getDiscussionSession(id);
          const updatedExchanges = await storage.getDiscussionExchangesBySessionId(id);
          
          // Return success despite the error, since we used a fallback
          return res.status(200).json({
            session: updatedSession,
            exchanges: updatedExchanges,
            success: true,
            fallback: true
          });
        }
      } else {
        return res.status(400).json({ 
          error: "Cannot regenerate questions without transcript and OpenAI"
        });
      }
      
    } catch (error) {
      console.error("Error in regenerate-questions endpoint:", error);
      return res.status(500).json({ 
        error: "Server error",
        details: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });
  
  app.post("/api/discussion-sessions/:id/end", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const session = await storage.getDiscussionSession(id);
      
      if (!session) {
        return res.status(404).json({ error: "Discussion session not found" });
      }
      
      // Update session to mark it as ended
      const updatedSession = await storage.updateDiscussionSession(id, {
        endTime: new Date(),
        duration: req.body.duration || null
      });
      
      // Get all exchanges
      const exchanges = await storage.getDiscussionExchangesBySessionId(id);
      
      // Get the prepared speech session
      const preparedSpeech = await storage.getPreparedSpeechSession(session.preparedSpeechId);
      if (!preparedSpeech) {
        return res.status(404).json({ error: "Prepared speech session not found" });
      }
      
      // Get the literary extract
      const extract = await storage.getLiteraryExtract(preparedSpeech.extractId);
      if (!extract) {
        return res.status(404).json({ error: "Literary extract not found" });
      }
      
      // Check if OpenAI service is initialized
      if (!openaiService.isInitialized()) {
        return res.status(400).json({ error: "OpenAI API key not provided" });
      }
      
      // Generate feedback if possible
      let feedback = null;
      
      try {
        // Only generate feedback if we have exchanges with responses
        const exchangesWithResponses = exchanges.filter(ex => ex.response);
        
        if (exchangesWithResponses.length > 0) {
          console.log("[DISCUSSION FEEDBACK] Generating feedback for discussion session:", id);
          
          // Format the exchanges for the AI
          const formattedExchanges = exchangesWithResponses.map(ex => ({
            question: ex.question,
            response: ex.response || "[No response]"
          }));
          
          const difficultyLevel = req.body.difficultyLevel || 'b2';
          
          // Generate feedback using our new function
          const feedbackResult = await openaiService.generateDiscussionFeedback(
            formattedExchanges,
            difficultyLevel,
            extract.title,
            extract.author
          );
          
          if (feedbackResult) {
            // Store the feedback in the database
            const feedbackData = {
              sessionId: id,
              interactiveFeedback: feedbackResult.interactiveSkillsFeedback,
              interactiveScore: feedbackResult.interactiveSkillsScore,
              naturalFlow: feedbackResult.languageFeedback, // Use language feedback for natural flow
              criticalThinking: feedbackResult.messageFeedback, // Use message feedback for critical thinking
              vocabularyUsage: feedbackResult.languageFeedback,
              languageScore: feedbackResult.languageScore, // Language score (Criterion A)
              messageScore: feedbackResult.messageScore, // Message score (Criterion B2) - not stored directly in DB
              overallFeedback: feedbackResult.overallFeedback,
              improvementSuggestions: feedbackResult.areasForImprovement
            };
            
            feedback = await storage.createDiscussionFeedback(feedbackData);
            console.log("[DISCUSSION FEEDBACK] Successfully created feedback:", feedback.id);
            
            // Create a complete and consistent feedback object
            feedback = {
              id: feedback.id,
              sessionId: feedback.sessionId,
              // Use clear and consistent naming for all fields
              interactiveFeedback: feedbackResult.interactiveSkillsFeedback,
              interactiveScore: feedbackResult.interactiveSkillsScore,
              languageFeedback: feedbackResult.languageFeedback,
              languageScore: feedbackResult.languageScore,
              messageFeedback: feedbackResult.messageFeedback,
              messageScore: feedbackResult.messageScore,
              overallFeedback: feedbackResult.overallFeedback,
              strengths: feedbackResult.strengths,
              improvementSuggestions: feedbackResult.areasForImprovement
            };
            
            console.log("[CRITICAL DEBUG] Final feedback structure:", feedback);
          }
        }
      } catch (feedbackError) {
        console.error("[DISCUSSION FEEDBACK] Error generating feedback:", feedbackError);
        // Continue without feedback - non-critical error
      }
      
      // Log what we're sending back
      console.log("[DEBUG] End discussion response with feedback:", {
        feedbackPresent: !!feedback,
        feedbackId: feedback?.id,
        feedbackData: feedback
      });
      
      // Return the result with the feedback included
      return res.status(200).json({
        session: updatedSession,
        exchanges,
        preparedSpeech,
        extract,
        feedback
      });
    } catch (error) {
      console.error("Error ending discussion session:", error);
      return res.status(500).json({ error: "Failed to end discussion session" });
    }
  });
  
  // Set up WebSocket server for reliable speech recognition
  const speechClients: SpeechClient[] = [];
  const wss = new WebSocketServer({ 
    server: httpServer, 
    path: '/ws/speech',
    perMessageDeflate: {
      zlibDeflateOptions: {
        // See zlib defaults.
        chunkSize: 1024,
        memLevel: 7,
        level: 3
      },
      zlibInflateOptions: {
        chunkSize: 10 * 1024
      },
      // Other options settable:
      clientNoContextTakeover: true, // Defaults to negotiated value.
      serverNoContextTakeover: true, // Defaults to negotiated value.
      serverMaxWindowBits: 10, // Defaults to negotiated value.
      // Below options specified as default values.
      concurrencyLimit: 10, // Limits zlib concurrency for perf.
      threshold: 1024 // Size (in bytes) below which messages should not be compressed.
    }
  });

  // Setup heartbeat interval to detect broken connections
  function heartbeat(this: any) {
    this.isAlive = true;
  }
  
  const interval = setInterval(function ping() {
    wss.clients.forEach(function each(ws: WebSocket & { isAlive?: boolean }) {
      if ((ws as any).isAlive === false) {
        console.log("Terminating inactive WebSocket connection");
        return ws.terminate();
      }
      
      (ws as any).isAlive = false;
      ws.ping();
    });
  }, 30000);
  
  wss.on('close', function close() {
    clearInterval(interval);
  });

  wss.on('connection', (ws: WebSocket) => {
    console.log('New speech recognition client connected');
    
    // Setup heartbeat mechanism
    (ws as any).isAlive = true;
    ws.on('pong', heartbeat);
    
    // Add client to our tracked clients
    const client: SpeechClient = {
      ws,
      isListening: false
    };
    speechClients.push(client);

    // Send initial connection acknowledgment
    ws.send(JSON.stringify({
      type: 'connected',
      message: 'Connected to speech recognition service'
    }));

    // Handle incoming messages
    ws.on('message', async (message: string) => { // Make the handler async
      try {
        const data = JSON.parse(message.toString());
        
        // Handle different message types
        switch (data.type) {
          case 'start':
            // Start listening
            client.isListening = true;
            client.sessionId = data.sessionId;
            client.userId = data.userId;
            console.log(`Speech recognition started for session ${client.sessionId}`);
            
            ws.send(JSON.stringify({
              type: 'status',
              status: 'listening',
              message: 'Speech recognition started'
            }));
            break;
            
          case 'stop':
            // Stop listening
            client.isListening = false;
            console.log(`Speech recognition stopped for session ${client.sessionId}`);
            
            ws.send(JSON.stringify({
              type: 'status',
              status: 'stopped',
              message: 'Speech recognition stopped'
            }));
            break;
            
          case 'audio':
            // Process audio data
            if (client.isListening && data.audioData) {
              try {
                // Initialize audioChunks array if it doesn't exist
                if (!client.audioChunks) {
                  client.audioChunks = [];
                }
                
                // If userInput is provided, use it directly (fallback text input)
                if (data.userInput) {
                  console.log("Using provided user input as transcript:", data.userInput);
                  
                  // Send back the user's text input
                  ws.send(JSON.stringify({
                    type: 'transcript',
                    interim: false,
                    text: data.userInput,
                    confidence: 0.95
                  }));
                  
                  // Reset audio chunks since we used text input
                  client.audioChunks = [];
                } else if (data.audioData) {
                  // Process the audio chunk using Whisper API
                  try {
                    // Decode the base64 audio data
                    const audioBuffer = Buffer.from(data.audioData, 'base64');
                    console.log(`Received audio chunk: ${audioBuffer.length} bytes`);
                    
                    // Store the audio chunk
                    client.audioChunks.push(audioBuffer);
                    
                    // If we've received a finalized chunk and we have enough data accumulated, process it
                    // Or if we have a significant amount of audio data (65 chunks), process it regardless
                    // Using a larger chunk size dramatically improves transcription of longer sentences and complete thoughts
                    if ((data.finalized && client.audioChunks.length >= 2) || client.audioChunks.length >= 65) { // Increased from 50 to 65 chunks for capturing longer multi-sentence responses
                      console.log(`Processing ${client.audioChunks.length} audio chunks with Whisper API`);
                      
                      // Save the audio format being sent by checking if the client sent it
                      const audioFormat = data.audioFormat || 'webm';
                      console.log(`Using audio format from client: ${audioFormat}`);
                      
                      // Combine all audio chunks
                      const combinedAudio = Buffer.concat(client.audioChunks);
                      
                      // Simple check for silent audio (webm format may have headers so a truly empty buffer is unlikely)
                      // This helps avoid sending silent audio to Whisper which can cause hallucinations
                      if (combinedAudio.length < 1000) { // Less than 1KB is likely silence or noise
                        console.log("Audio appears to be mostly silence, skipping transcription");
                        ws.send(JSON.stringify({
                          type: 'transcript',
                          interim: false,
                          text: "",
                          confidence: 0
                        }));
                        
                        // Reset audio chunks and continue
                        client.audioChunks = [];
                        return;
                      }
                      
                      try {
                        // Use Whisper API to transcribe with format info
                        let transcript = await openaiService.transcribeAudio(combinedAudio, audioFormat);
                        
                        // More thorough filtering of false positives and prompt leakage
                        // First, check for any case where the transcript is a system prompt instead of actual speech
                        if (transcript.includes("conversation with a student speaking about academic topics") ||
                            transcript.includes("IB English B curriculum") ||
                            transcript.includes("Student speaking English") ||
                            transcript.includes("Transcribe") ||
                            transcript.includes("without adding any context text")) {
                          console.log("Detected prompt text in transcription, filtering out...");
                          transcript = "";
                        }
                        
                        // Additional filtering for common false positives
                        const commonFalsePositives = [
                          "Thanks for watching!",
                          "Thank you for watching!",
                          "Thanks for watching.",
                          "Thank you for watching.",
                          "Thanks for watching and don't forget to like and subscribe!",
                          "Thanks for watching and don't forget to like and subscribe.",
                          "Thank you for watching and don't forget to like and subscribe!",
                          "Thank you for watching and don't forget to like and subscribe.",
                          // The following are added to filter out potential prompt leakage
                          "Student speaking English on academic topics.",
                          "Transcribe the actual speech only.",
                          "This is a conversation with a student speaking about academic topics.",
                          "The student may discuss education, culture, technology, or other topics related to the IB English B curriculum.",
                          "Transcribe exactly what is being said without adding any context text."
                        ];
                        
                        // IMPORTANT: We're specifically preserving short legitimate phrases like "Thank you" or "Yes"
                        const validShortPhrases = [
                          "Thank you",
                          "Thanks",
                          "Yes",
                          "No",
                          "Maybe",
                          "Perhaps",
                          "Okay",
                          "Sure",
                          "I agree",
                          "I disagree",
                          "I'm not sure"
                        ];
                        
                        // Remove these phrases if they're standalone or at the beginning/end
                        commonFalsePositives.forEach(phrase => {
                          // Replace standalone phrases
                          if (transcript.trim() === phrase) {
                            transcript = "";
                          }
                          
                          // Remove from beginning of transcript
                          if (transcript.startsWith(phrase)) {
                            transcript = transcript.substring(phrase.length).trim();
                          }
                          
                          // Remove from end of transcript
                          if (transcript.endsWith(phrase)) {
                            transcript = transcript.substring(0, transcript.length - phrase.length).trim();
                          }
                        });
                        
                        // Check if this is a valid short phrase even if it matches some filter patterns
                        const trimmedTranscript = transcript.trim().toLowerCase();
                        const isValidShortPhrase = validShortPhrases.some(phrase => 
                          trimmedTranscript === phrase.toLowerCase() ||
                          trimmedTranscript === phrase.toLowerCase() + '.' ||
                          trimmedTranscript === phrase.toLowerCase() + '!'
                        );
                        
                        if ((transcript && transcript.trim().length > 0) || isValidShortPhrase) {
                          // Special handling for short phrases like "Thank you" which may be important responses
                          if (isValidShortPhrase) {
                            console.log("Detected valid short phrase:", trimmedTranscript);
                            // Find the matching phrase in its proper capitalization
                            const matchedPhrase = validShortPhrases.find(phrase => 
                              trimmedTranscript === phrase.toLowerCase() ||
                              trimmedTranscript === phrase.toLowerCase() + '.' ||
                              trimmedTranscript === phrase.toLowerCase() + '!'
                            );
                            // Use the properly capitalized version if found
                            if (matchedPhrase) {
                              transcript = matchedPhrase;
                            }
                          }
                          
                          // Send transcription back to client
                          ws.send(JSON.stringify({
                            type: 'transcript',
                            interim: false,
                            text: transcript,
                            confidence: 0.9
                          }));
                          
                          console.log("Whisper API transcription (filtered):", transcript);
                        } else {
                          // Send empty transcription if no text was detected
                          ws.send(JSON.stringify({
                            type: 'transcript',
                            interim: false,
                            text: "",
                            confidence: 0
                          }));
                          
                          console.log("No speech detected in audio");
                        }
                      } catch (transcriptionError) {
                        console.error("Error with Whisper transcription:", transcriptionError);
                        ws.send(JSON.stringify({
                          type: 'error',
                          message: 'Failed to transcribe audio'
                        }));
                      }
                      
                      // Reset audio chunks
                      client.audioChunks = [];
                    } else {
                      // Send interim empty transcript to acknowledge receipt
                      ws.send(JSON.stringify({
                        type: 'transcript',
                        interim: true,
                        text: "",
                        confidence: 0
                      }));
                      
                      console.log(`Audio chunk ${client.audioChunks.length} received, collecting more before processing`);
                    }
                  } catch (whisperError) {
                    console.error("Error transcribing with Whisper API:", whisperError);
                    // Just acknowledge receipt without providing fake text
                    ws.send(JSON.stringify({
                      type: 'transcript',
                      interim: true,
                      text: "",
                      confidence: 0
                    }));
                  }
                }
              } catch (error) {
                console.error("Error processing audio:", error);
                ws.send(JSON.stringify({
                  type: 'error',
                  message: 'Failed to process audio data'
                }));
              }
            }
            break;
          case 'reset':
            // Reset the client's audio buffer and state
            console.log(`Resetting speech recognition for session ${client.sessionId}`);
            client.audioChunks = [];
            
            // Acknowledge reset
            ws.send(JSON.stringify({
              type: 'status',
              status: 'reset',
              message: 'Speech recognition reset'
            }));
            break;
            
          case 'disconnect':
            // Client is intentionally disconnecting
            console.log(`Client disconnecting from session ${data.sessionId}, reason: ${data.reason || 'not specified'}`);
            // No need to respond, client is closing connection
            break;
            
          case 'init':
            // Initialize client with session information
            client.sessionId = data.sessionId;
            client.userId = data.userId;
            console.log(`Client initialized with session ${client.sessionId}`);
            
            // Acknowledge initialization
            ws.send(JSON.stringify({
              type: 'status',
              status: 'initialized',
              message: 'Client initialized with session data'
            }));
            break;
            
          default:
            // Handle ping message for connection keepalive
            if (data.type === 'ping') {
              // Send pong response to acknowledge ping
              ws.send(JSON.stringify({
                type: 'pong',
                timestamp: Date.now()
              }));
              return;
            }
            
            console.log(`Unknown message type: ${data.type}`);
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to process message'
        }));
      }
    });

    // Handle disconnection
    ws.on('close', () => {
      console.log('Speech recognition client disconnected');
      
      // Remove client from our tracked clients
      const index = speechClients.findIndex(c => c.ws === ws);
      if (index !== -1) {
        speechClients.splice(index, 1);
      }
    });

    // Handle errors
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });

  return httpServer;
}
