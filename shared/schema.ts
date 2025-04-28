import { pgTable, text, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Conversation sessions
// Difficulty levels as an enum
export const DifficultyLevel = {
  BEGINNER: "beginner",
  INTERMEDIATE: "intermediate", 
  ADVANCED: "advanced",
  ADAPTIVE: "adaptive" // Will adjust based on student performance
} as const;

export type DifficultyLevelType = typeof DifficultyLevel[keyof typeof DifficultyLevel];

export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  topic: text("topic").notNull(),
  startTime: timestamp("start_time").notNull().defaultNow(),
  endTime: timestamp("end_time"),
  duration: integer("duration"), // in seconds
  // Remove difficultyLevel as it doesn't exist in the database yet
  userId: integer("user_id").references(() => users.id),
});

export const insertSessionSchema = createInsertSchema(sessions).pick({
  topic: true,
  userId: true,
});

export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessions.$inferSelect;

// Messages within a conversation
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => sessions.id).notNull(),
  content: text("content").notNull(),
  isAI: boolean("is_ai").notNull(), // true if AI message, false if student
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertMessageSchema = createInsertSchema(messages).pick({
  sessionId: true,
  content: true,
  isAI: true,
});

export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messages.$inferSelect;

// Custom topics and questions for conversation practice
export const customTopics = pgTable("custom_topics", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  userId: integer("user_id").references(() => users.id).notNull(),
  // Can store either an array of strings (legacy format) or an array of category objects
  // Categories will have the format: { name: string, questions: string[] }
  questions: jsonb("questions").$type<string[] | Array<{ name: string, questions: string[] }>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertCustomTopicSchema = createInsertSchema(customTopics).pick({
  name: true,
  description: true,
  userId: true,
  questions: true,
});

// Define a Question Category type for better typechecking
export interface QuestionCategory {
  name: string;
  questions: string[];
}

export type QuestionData = string[] | QuestionCategory[];

export type InsertCustomTopic = z.infer<typeof insertCustomTopicSchema>;
export type CustomTopic = typeof customTopics.$inferSelect;

export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => sessions.id).notNull(),
  grammar: text("grammar"),
  fluency: text("fluency"),
  vocabulary: text("vocabulary"),
  structure: text("structure"),
  overallAssessment: text("overall_assessment"),
  modelAnswer: text("model_answer"),
  practiceSuggestion: text("practice_suggestion"),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertFeedbackSchema = createInsertSchema(feedback).omit({
  id: true,
  timestamp: true,
});

export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
export type Feedback = typeof feedback.$inferSelect;

// For the API routes
export const validateApiKeySchema = z.object({
  apiKey: z.string().min(1, "API key is required")
});

export type ValidateApiKey = z.infer<typeof validateApiKeySchema>;

export const sendMessageSchema = z.object({
  sessionId: z.number().optional(),
  message: z.string().min(1, "Message cannot be empty"),
  topic: z.string().optional(),
  difficultyLevel: z.enum([
    DifficultyLevel.BEGINNER,
    DifficultyLevel.INTERMEDIATE,
    DifficultyLevel.ADVANCED,
    DifficultyLevel.ADAPTIVE
  ]).optional().default(DifficultyLevel.INTERMEDIATE),
  recovery: z.boolean().optional().default(false), // Flag to indicate if this is a recovery message
  content: z.string().optional() // For compatibility with message or content fields
});

export type SendMessage = z.infer<typeof sendMessageSchema>;

export const endSessionSchema = z.object({
  sessionId: z.number()
});

export type EndSession = z.infer<typeof endSessionSchema>;
