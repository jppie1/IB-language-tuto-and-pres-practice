import { pgTable, text, serial, integer, boolean, timestamp, jsonb, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  isAdmin: boolean("is_admin").default(false).notNull(),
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

// Simple topics table for conversation practice
export const practiceTopics = pgTable("practice_topics", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  questions: text("questions").array().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertPracticeTopicSchema = createInsertSchema(practiceTopics).pick({
  title: true,
  description: true,
  questions: true,
});

export type InsertPracticeTopic = z.infer<typeof insertPracticeTopicSchema>;
export type PracticeTopic = typeof practiceTopics.$inferSelect;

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
  sessionId: z.number(),
  feedbackMode: z.enum(["full", "speed"]).optional().default("full")
});

export type EndSession = z.infer<typeof endSessionSchema>;

// Custom topics for conversation practice
export const customTopics = pgTable("custom_topics", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  questions: jsonb("questions").$type<string[]>().notNull(),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertCustomTopicSchema = createInsertSchema(customTopics).pick({
  name: true,
  description: true,
  questions: true,
  createdBy: true,
});

export type InsertCustomTopic = z.infer<typeof insertCustomTopicSchema>;
export type CustomTopic = typeof customTopics.$inferSelect;

// Literary extracts for prepared speech mode
export const literaryExtracts = pgTable("literary_extracts", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  author: text("author").notNull(),
  content: text("content").notNull(),
  pageReference: text("page_reference"),
  bookTitle: text("book_title").notNull(),
  genre: text("genre"),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  
  // Analysis fields (generated by AI)
  characters: jsonb("characters").$type<string[]>(),
  themes: jsonb("themes").$type<string[]>(),
  literaryDevices: jsonb("literary_devices").$type<string[]>(),
  symbols: jsonb("symbols").$type<string[]>(),
  globalIssues: jsonb("global_issues").$type<string[]>(),
  
  // For categorization
  tags: jsonb("tags").$type<string[]>(),
  curriculum: text("curriculum"), // e.g., "IB English B HL"
  difficultyLevel: text("difficulty_level"), // e.g., "standard", "higher"
});

export const insertLiteraryExtractSchema = createInsertSchema(literaryExtracts).omit({
  id: true,
  createdAt: true,
  characters: true,
  themes: true,
  literaryDevices: true,
  symbols: true,
  globalIssues: true,
});

export type InsertLiteraryExtract = z.infer<typeof insertLiteraryExtractSchema>;
export type LiteraryExtract = typeof literaryExtracts.$inferSelect;

// Prepared speech sessions
export const preparedSpeechSessions = pgTable("prepared_speech_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  extractId: integer("extract_id").references(() => literaryExtracts.id).notNull(),
  transcript: text("transcript"),
  startTime: timestamp("start_time").notNull().defaultNow(),
  endTime: timestamp("end_time"),
  duration: integer("duration"), // in seconds
  planningNotes: jsonb("planning_notes").$type<Record<string, string>>(), // Store planning notes for each section
});

export const insertPreparedSpeechSessionSchema = createInsertSchema(preparedSpeechSessions).omit({
  id: true,
  startTime: true,
  endTime: true,
  duration: true,
});

export type InsertPreparedSpeechSession = z.infer<typeof insertPreparedSpeechSessionSchema>;
export type PreparedSpeechSession = typeof preparedSpeechSessions.$inferSelect;

// Prepared speech feedback with IB rubric-based evaluation
export const preparedSpeechFeedback = pgTable("prepared_speech_feedback", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => preparedSpeechSessions.id).notNull(),
  
  // Criterion A: Language (phonology, vocabulary, grammatical structures)
  languageFeedback: text("language_feedback"),
  languageScore: integer("language_score"), // 1-10 score for Criterion A
  
  // Criterion B: Message (ideas, organization, audience awareness)
  messageFeedback: text("message_feedback"),
  messageScore: integer("message_score"), // 1-10 score for Criterion B
  
  // Overall feedback
  overallFeedback: text("overall_feedback"),
  strengthsAndWeaknesses: jsonb("strengths_weaknesses").$type<{ strengths: string[], weaknesses: string[] }>(),
  
  // Suggestions for improvement
  improvementSuggestions: jsonb("improvement_suggestions").$type<string[]>(),
  modelAnswer: text("model_answer"),
  
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertPreparedSpeechFeedbackSchema = createInsertSchema(preparedSpeechFeedback).omit({
  id: true,
  timestamp: true,
});

export type InsertPreparedSpeechFeedback = z.infer<typeof insertPreparedSpeechFeedbackSchema>;
export type PreparedSpeechFeedback = typeof preparedSpeechFeedback.$inferSelect;

// Discussion mode sessions that follow prepared speeches
export const discussionSessions = pgTable("discussion_sessions", {
  id: serial("id").primaryKey(),
  preparedSpeechId: integer("prepared_speech_id").references(() => preparedSpeechSessions.id).notNull(),
  startTime: timestamp("start_time").notNull().defaultNow(),
  endTime: timestamp("end_time"),
  duration: integer("duration"), // in seconds
});

// Discussion session metadata for tracking conversation state
export const discussionSessionMetadata = pgTable("discussion_session_metadata", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => discussionSessions.id).notNull(),
  key: text("key").notNull(), // metadata key (e.g., "topicCounter")
  value: text("value").notNull(), // metadata value
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertDiscussionSessionMetadataSchema = createInsertSchema(discussionSessionMetadata).omit({
  id: true,
  timestamp: true,
});

export type InsertDiscussionSessionMetadata = z.infer<typeof insertDiscussionSessionMetadataSchema>;
export type DiscussionSessionMetadata = typeof discussionSessionMetadata.$inferSelect;

export const insertDiscussionSessionSchema = createInsertSchema(discussionSessions).omit({
  id: true,
  startTime: true,
  endTime: true,
  duration: true,
});

export type InsertDiscussionSession = z.infer<typeof insertDiscussionSessionSchema>;
export type DiscussionSession = typeof discussionSessions.$inferSelect;

// Discussion questions and responses
export const discussionExchanges = pgTable("discussion_exchanges", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => discussionSessions.id).notNull(),
  question: text("question").notNull(),
  response: text("response"),
  transcript: text("transcript"),
  metadata: text("metadata"), // Store conversational response and other metadata
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertDiscussionExchangeSchema = createInsertSchema(discussionExchanges).omit({
  id: true,
  timestamp: true,
});

export type InsertDiscussionExchange = z.infer<typeof insertDiscussionExchangeSchema>;
export type DiscussionExchange = typeof discussionExchanges.$inferSelect;

// Discussion feedback with IB rubric evaluation 
export const discussionFeedback = pgTable("discussion_feedback", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id").references(() => discussionSessions.id).notNull(),
  
  // Criterion C: Interactive Skills - communication (6 marks)
  interactiveFeedback: text("interactive_feedback"),
  interactiveScore: integer("interactive_score"), // 1-6 score for Criterion C
  
  // Criterion A: Language (12 marks)
  languageScore: integer("language_score"), // 1-12 score for Criterion A
  
  // Criterion B2: Message - conversation (6 marks)
  messageScore: integer("message_score"), // 1-6 score for Criterion B2
  
  // Additional feedback categories (from previous schema)
  naturalFlow: text("natural_flow_feedback"),
  criticalThinking: text("critical_thinking_feedback"),
  vocabularyUsage: text("vocabulary_usage"),
  
  // Overall assessment
  overallFeedback: text("overall_feedback"),
  improvementSuggestions: jsonb("improvement_suggestions").$type<string[]>(),
  
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const insertDiscussionFeedbackSchema = createInsertSchema(discussionFeedback).omit({
  id: true,
  timestamp: true,
});

export type InsertDiscussionFeedback = z.infer<typeof insertDiscussionFeedbackSchema>;
export type DiscussionFeedback = typeof discussionFeedback.$inferSelect;
