import { 
  users, sessions, messages, feedback, practiceTopics, 
  literaryExtracts, preparedSpeechSessions, preparedSpeechFeedback,
  discussionSessions, discussionExchanges, discussionFeedback, discussionSessionMetadata,
  customTopics,
  type User, type InsertUser, 
  type Session, type InsertSession, 
  type Message, type InsertMessage, 
  type Feedback, type InsertFeedback, 
  type PracticeTopic, type InsertPracticeTopic,
  type LiteraryExtract, type InsertLiteraryExtract,
  type PreparedSpeechSession, type InsertPreparedSpeechSession,
  type PreparedSpeechFeedback, type InsertPreparedSpeechFeedback,
  type DiscussionSession, type InsertDiscussionSession,
  type DiscussionExchange, type InsertDiscussionExchange,
  type DiscussionFeedback, type InsertDiscussionFeedback,
  type CustomTopic, type InsertCustomTopic
} from "@shared/schema";
import { db } from "./unified-db";
import { eq, asc, desc } from "drizzle-orm";

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Session methods
  createSession(session: InsertSession): Promise<Session>;
  getSession(id: number): Promise<Session | undefined>;
  getSessionsByUserId(userId: number): Promise<Session[]>;
  updateSession(id: number, data: Partial<Session>): Promise<Session | undefined>;
  
  // Message methods
  createMessage(message: InsertMessage): Promise<Message>;
  getMessagesBySessionId(sessionId: number): Promise<Message[]>;
  
  // Custom Topics methods
  createCustomTopic(topic: InsertCustomTopic): Promise<CustomTopic>;
  getCustomTopic(id: number): Promise<CustomTopic | undefined>;
  getAllCustomTopics(): Promise<CustomTopic[]>;
  updateCustomTopic(id: number, data: Partial<CustomTopic>): Promise<CustomTopic | undefined>;
  deleteCustomTopic(id: number): Promise<boolean>;
  
  // Feedback methods
  createFeedback(feedback: InsertFeedback): Promise<Feedback>;
  getFeedbackBySessionId(sessionId: number): Promise<Feedback | undefined>;
  
  // Literary Extract methods
  createLiteraryExtract(extract: InsertLiteraryExtract): Promise<LiteraryExtract>;
  getLiteraryExtract(id: number): Promise<LiteraryExtract | undefined>;
  getAllLiteraryExtracts(): Promise<LiteraryExtract[]>;
  getLiteraryExtractsByCreator(userId: number): Promise<LiteraryExtract[]>;
  updateLiteraryExtract(id: number, data: Partial<LiteraryExtract>): Promise<LiteraryExtract | undefined>;
  deleteLiteraryExtract(id: number): Promise<boolean>;
  
  // Prepared Speech Session methods
  createPreparedSpeechSession(session: InsertPreparedSpeechSession): Promise<PreparedSpeechSession>;
  getPreparedSpeechSession(id: number): Promise<PreparedSpeechSession | undefined>;
  getPreparedSpeechSessionsByUserId(userId: number): Promise<PreparedSpeechSession[]>;
  updatePreparedSpeechSession(id: number, data: Partial<PreparedSpeechSession>): Promise<PreparedSpeechSession | undefined>;
  
  // Prepared Speech Feedback methods
  createPreparedSpeechFeedback(feedback: InsertPreparedSpeechFeedback): Promise<PreparedSpeechFeedback>;
  getPreparedSpeechFeedbackBySessionId(sessionId: number): Promise<PreparedSpeechFeedback | undefined>;
  
  // Discussion Session methods
  createDiscussionSession(session: InsertDiscussionSession): Promise<DiscussionSession>;
  getDiscussionSession(id: number): Promise<DiscussionSession | undefined>;
  getDiscussionSessionByPreparedSpeechId(preparedSpeechId: number): Promise<DiscussionSession | undefined>;
  updateDiscussionSession(id: number, data: Partial<DiscussionSession>): Promise<DiscussionSession | undefined>;
  getUserDiscussionSessions(userId: number): Promise<DiscussionSession[]>;
  
  // Discussion Session Metadata methods
  getDiscussionSessionMetadata(sessionId: number, key: string): Promise<{value: string} | undefined>;
  setDiscussionSessionMetadata(sessionId: number, key: string, value: string): Promise<void>;
  
  // Discussion Exchange methods
  createDiscussionExchange(exchange: InsertDiscussionExchange): Promise<DiscussionExchange>;
  getDiscussionExchangesBySessionId(sessionId: number): Promise<DiscussionExchange[]>;
  deleteDiscussionExchangesBySessionId(sessionId: number): Promise<void>;
  updateDiscussionExchange(id: number, data: Partial<DiscussionExchange>): Promise<DiscussionExchange | undefined>;
  
  // Discussion Feedback methods
  createDiscussionFeedback(feedback: InsertDiscussionFeedback): Promise<DiscussionFeedback>;
  getDiscussionFeedbackBySessionId(sessionId: number): Promise<DiscussionFeedback | undefined>;
}

// Database implementation of storage
export class DatabaseStorage implements IStorage {
  // User methods
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    // Explicitly specify only the fields that exist in the database
    const [session] = await db
      .insert(sessions)
      .values({
        topic: insertSession.topic,
        userId: insertSession.userId || null, // Ensure userId is never undefined
        startTime: new Date(),
        endTime: null,
        duration: null
        // difficultyLevel is not in the database yet, so don't include it
      })
      .returning();
    return session;
  }

  async getSession(id: number): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
    return session;
  }
  
  async getSessionsByUserId(userId: number): Promise<Session[]> {
    return await db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId))
      .orderBy(asc(sessions.startTime));
  }

  async updateSession(id: number, data: Partial<Session>): Promise<Session | undefined> {
    const [updatedSession] = await db
      .update(sessions)
      .set(data)
      .where(eq(sessions.id, id))
      .returning();
    return updatedSession;
  }

  // Message methods
  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const [message] = await db
      .insert(messages)
      .values({
        ...insertMessage,
        timestamp: new Date(),
      })
      .returning();
    return message;
  }

  async getMessagesBySessionId(sessionId: number): Promise<Message[]> {
    return await db
      .select()
      .from(messages)
      .where(eq(messages.sessionId, sessionId))
      .orderBy(asc(messages.timestamp));
  }

  // Feedback methods
  async createFeedback(insertFeedback: InsertFeedback): Promise<Feedback> {
    // Create feedback data excluding practiceSuggestion to avoid column not found error
    const feedbackData = {
      sessionId: insertFeedback.sessionId,
      // Ensure all feedback fields are never undefined
      grammar: insertFeedback.grammar || null,
      fluency: insertFeedback.fluency || null,
      vocabulary: insertFeedback.vocabulary || null,
      structure: insertFeedback.structure || null,
      overallAssessment: insertFeedback.overallAssessment || null,
      modelAnswer: insertFeedback.modelAnswer || null,
      timestamp: new Date(),
    };
    
    try {
      // Insert without practiceSuggestion field
      const [feedbackRecord] = await db
        .insert(feedback)
        .values(feedbackData)
        .returning();
        
      // Add practiceSuggestion to return object manually if needed
      if (insertFeedback.practiceSuggestion !== undefined) {
        return {
          ...feedbackRecord,
          practiceSuggestion: insertFeedback.practiceSuggestion
        };
      }
      
      return feedbackRecord;
    } catch (error) {
      console.error("Error creating feedback:", error);
      throw error;
    }
  }

  async getFeedbackBySessionId(sessionId: number): Promise<Feedback | undefined> {
    const [feedbackRecord] = await db
      .select()
      .from(feedback)
      .where(eq(feedback.sessionId, sessionId));
    return feedbackRecord;
  }

  // Custom Topic methods
  async createCustomTopic(insertTopic: InsertCustomTopic): Promise<CustomTopic> {
    // Create an object that only includes fields from the customTopics schema
    const topicData = {
      name: insertTopic.name,
      createdBy: insertTopic.createdBy,
      description: insertTopic.description || null,
      // Use spread operator to create a proper string array
      questions: Array.isArray(insertTopic.questions) ? 
        [...insertTopic.questions] : null,
    };
    
    const [topic] = await db
      .insert(customTopics)
      .values(topicData)
      .returning();
    return topic;
  }

  async getCustomTopic(id: number): Promise<CustomTopic | undefined> {
    console.log(`[DEBUG] Looking for custom topic with ID: ${id}`);
    const [topic] = await db
      .select()
      .from(customTopics)
      .where(eq(customTopics.id, id));
    console.log(`[DEBUG] Found topic:`, topic);
    return topic;
  }

  async getAllCustomTopics(): Promise<CustomTopic[]> {
    return await db
      .select()
      .from(customTopics)
      .orderBy(asc(customTopics.createdAt));
  }

  async updateCustomTopic(id: number, data: Partial<CustomTopic>): Promise<CustomTopic | undefined> {
    // Create an object that only includes fields from the customTopics schema
    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.questions !== undefined) updateData.questions = data.questions;
    
    // Add updatedAt
    updateData.updatedAt = new Date();
    
    const [updatedTopic] = await db
      .update(customTopics)
      .set(updateData)
      .where(eq(customTopics.id, id))
      .returning();
    return updatedTopic;
  }

  async deleteCustomTopic(id: number): Promise<boolean> {
    const [deletedTopic] = await db
      .delete(customTopics)
      .where(eq(customTopics.id, id))
      .returning();
    return !!deletedTopic;
  }

  // Literary Extract methods
  async createLiteraryExtract(insertExtract: InsertLiteraryExtract): Promise<LiteraryExtract> {
    const [extract] = await db
      .insert(literaryExtracts)
      .values({
        title: insertExtract.title,
        author: insertExtract.author,
        content: insertExtract.content,
        bookTitle: insertExtract.bookTitle,
        pageReference: insertExtract.pageReference || null,
        genre: insertExtract.genre || null,
        createdBy: insertExtract.createdBy || null,
        curriculum: insertExtract.curriculum || null,
        difficultyLevel: insertExtract.difficultyLevel || null,
        tags: Array.isArray(insertExtract.tags) ? [...insertExtract.tags] : null,
      })
      .returning();
    return extract;
  }

  async getLiteraryExtract(id: number): Promise<LiteraryExtract | undefined> {
    const [extract] = await db
      .select()
      .from(literaryExtracts)
      .where(eq(literaryExtracts.id, id));
    return extract;
  }

  async getAllLiteraryExtracts(): Promise<LiteraryExtract[]> {
    return await db
      .select()
      .from(literaryExtracts)
      .orderBy(asc(literaryExtracts.title));
  }

  async getLiteraryExtractsByCreator(userId: number): Promise<LiteraryExtract[]> {
    return await db
      .select()
      .from(literaryExtracts)
      .where(eq(literaryExtracts.createdBy, userId))
      .orderBy(asc(literaryExtracts.createdAt));
  }

  async updateLiteraryExtract(id: number, data: Partial<LiteraryExtract>): Promise<LiteraryExtract | undefined> {
    // Create an object that only includes fields that can be updated
    const updateData: Record<string, unknown> = {};
    
    // Basic fields
    if (data.title !== undefined) updateData.title = data.title;
    if (data.author !== undefined) updateData.author = data.author;
    if (data.content !== undefined) updateData.content = data.content;
    if (data.bookTitle !== undefined) updateData.bookTitle = data.bookTitle;
    if (data.pageReference !== undefined) updateData.pageReference = data.pageReference;
    if (data.genre !== undefined) updateData.genre = data.genre;
    if (data.curriculum !== undefined) updateData.curriculum = data.curriculum;
    if (data.difficultyLevel !== undefined) updateData.difficultyLevel = data.difficultyLevel;
    
    // Array fields
    if (data.tags !== undefined) updateData.tags = data.tags;
    if (data.characters !== undefined) updateData.characters = data.characters;
    if (data.themes !== undefined) updateData.themes = data.themes;
    if (data.literaryDevices !== undefined) updateData.literaryDevices = data.literaryDevices;
    if (data.symbols !== undefined) updateData.symbols = data.symbols;
    if (data.globalIssues !== undefined) updateData.globalIssues = data.globalIssues;
    
    const [updatedExtract] = await db
      .update(literaryExtracts)
      .set(updateData)
      .where(eq(literaryExtracts.id, id))
      .returning();
    
    return updatedExtract;
  }

  async deleteLiteraryExtract(id: number): Promise<boolean> {
    const [deletedExtract] = await db
      .delete(literaryExtracts)
      .where(eq(literaryExtracts.id, id))
      .returning();
    return !!deletedExtract;
  }

  // Prepared Speech Session methods
  async createPreparedSpeechSession(insertSession: InsertPreparedSpeechSession): Promise<PreparedSpeechSession> {
    const [session] = await db
      .insert(preparedSpeechSessions)
      .values({
        userId: insertSession.userId || null,
        extractId: insertSession.extractId,
        transcript: insertSession.transcript || null,
        planningNotes: insertSession.planningNotes || null,
        startTime: new Date(),
        endTime: null,
        duration: null,
      })
      .returning();
    return session;
  }

  async getPreparedSpeechSession(id: number): Promise<PreparedSpeechSession | undefined> {
    const [session] = await db
      .select()
      .from(preparedSpeechSessions)
      .where(eq(preparedSpeechSessions.id, id));
    return session;
  }

  async getPreparedSpeechSessionsByUserId(userId: number): Promise<PreparedSpeechSession[]> {
    return await db
      .select()
      .from(preparedSpeechSessions)
      .where(eq(preparedSpeechSessions.userId, userId))
      .orderBy(desc(preparedSpeechSessions.startTime));
  }

  async updatePreparedSpeechSession(id: number, data: Partial<PreparedSpeechSession>): Promise<PreparedSpeechSession | undefined> {
    const updateData: Record<string, unknown> = {};
    
    if (data.transcript !== undefined) updateData.transcript = data.transcript;
    if (data.endTime !== undefined) updateData.endTime = data.endTime;
    if (data.duration !== undefined) updateData.duration = data.duration;
    if (data.planningNotes !== undefined) updateData.planningNotes = data.planningNotes;
    
    const [updatedSession] = await db
      .update(preparedSpeechSessions)
      .set(updateData)
      .where(eq(preparedSpeechSessions.id, id))
      .returning();
    
    return updatedSession;
  }

  // Prepared Speech Feedback methods
  async createPreparedSpeechFeedback(insertFeedback: InsertPreparedSpeechFeedback): Promise<PreparedSpeechFeedback> {
    const [feedback] = await db
      .insert(preparedSpeechFeedback)
      .values({
        sessionId: insertFeedback.sessionId,
        languageFeedback: insertFeedback.languageFeedback || null,
        languageScore: insertFeedback.languageScore || null,
        messageFeedback: insertFeedback.messageFeedback || null,
        messageScore: insertFeedback.messageScore || null,
        overallFeedback: insertFeedback.overallFeedback || null,
        strengthsAndWeaknesses: insertFeedback.strengthsAndWeaknesses || null,
        improvementSuggestions: Array.isArray(insertFeedback.improvementSuggestions) 
          ? insertFeedback.improvementSuggestions 
          : null,
        modelAnswer: insertFeedback.modelAnswer || null,
      })
      .returning();
    
    return feedback;
  }

  async getPreparedSpeechFeedbackBySessionId(sessionId: number): Promise<PreparedSpeechFeedback | undefined> {
    const [feedback] = await db
      .select()
      .from(preparedSpeechFeedback)
      .where(eq(preparedSpeechFeedback.sessionId, sessionId));
    
    return feedback;
  }

  // Discussion Session methods
  async createDiscussionSession(insertSession: InsertDiscussionSession): Promise<DiscussionSession> {
    const [session] = await db
      .insert(discussionSessions)
      .values({
        preparedSpeechId: insertSession.preparedSpeechId,
        startTime: new Date(),
        endTime: null,
        duration: null,
      })
      .returning();
    
    return session;
  }

  async getDiscussionSession(id: number): Promise<DiscussionSession | undefined> {
    const [session] = await db
      .select()
      .from(discussionSessions)
      .where(eq(discussionSessions.id, id));
    
    return session;
  }

  async getDiscussionSessionByPreparedSpeechId(preparedSpeechId: number): Promise<DiscussionSession | undefined> {
    const [session] = await db
      .select()
      .from(discussionSessions)
      .where(eq(discussionSessions.preparedSpeechId, preparedSpeechId));
    
    return session;
  }

  async updateDiscussionSession(id: number, data: Partial<DiscussionSession>): Promise<DiscussionSession | undefined> {
    const updateData: Record<string, unknown> = {};
    
    if (data.endTime !== undefined) updateData.endTime = data.endTime;
    if (data.duration !== undefined) updateData.duration = data.duration;
    
    const [updatedSession] = await db
      .update(discussionSessions)
      .set(updateData)
      .where(eq(discussionSessions.id, id))
      .returning();
    
    return updatedSession;
  }
  
  async getUserDiscussionSessions(userId: number): Promise<DiscussionSession[]> {
    // First get the user's prepared speech sessions
    const preparedSessions = await this.getPreparedSpeechSessionsByUserId(userId);
    
    if (!preparedSessions.length) {
      return [];
    }
    
    // Get prepared speech session IDs
    const preparedSpeechIds = preparedSessions.map(session => session.id);
    
    // Get all discussion sessions that are associated with these prepared speech sessions
    const discussionSessions: DiscussionSession[] = [];
    
    for (const preparedSpeechId of preparedSpeechIds) {
      const discussionSession = await this.getDiscussionSessionByPreparedSpeechId(preparedSpeechId);
      if (discussionSession) {
        discussionSessions.push(discussionSession);
      }
    }
    
    return discussionSessions.sort((a, b) => 
      new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
    );
  }
  
  // Discussion Session Metadata methods
  async getDiscussionSessionMetadata(sessionId: number, key: string): Promise<{value: string} | undefined> {
    try {
      const [metadata] = await db
        .select({ value: discussionSessionMetadata.value })
        .from(discussionSessionMetadata)
        .where(eq(discussionSessionMetadata.sessionId, sessionId))
        .where(eq(discussionSessionMetadata.key, key));
      
      return metadata;
    } catch (error) {
      console.error(`Error retrieving metadata ${key} for session ${sessionId}:`, error);
      return undefined;
    }
  }
  
  async setDiscussionSessionMetadata(sessionId: number, key: string, value: string): Promise<void> {
    try {
      // Check if metadata already exists
      const existingMetadata = await this.getDiscussionSessionMetadata(sessionId, key);
      
      if (existingMetadata) {
        // Update existing metadata
        await db
          .update(discussionSessionMetadata)
          .set({ value, timestamp: new Date() })
          .where(eq(discussionSessionMetadata.sessionId, sessionId))
          .where(eq(discussionSessionMetadata.key, key));
      } else {
        // Create new metadata
        await db
          .insert(discussionSessionMetadata)
          .values({
            sessionId,
            key,
            value,
            timestamp: new Date()
          });
      }
    } catch (error) {
      console.error(`Error setting metadata ${key}=${value} for session ${sessionId}:`, error);
    }
  }

  // Discussion Exchange methods
  async createDiscussionExchange(insertExchange: InsertDiscussionExchange): Promise<DiscussionExchange> {
    const [exchange] = await db
      .insert(discussionExchanges)
      .values({
        sessionId: insertExchange.sessionId,
        question: insertExchange.question,
        response: insertExchange.response || null,
        transcript: insertExchange.transcript || null,
        metadata: insertExchange.metadata || null,
      })
      .returning();
    
    return exchange;
  }

  async getDiscussionExchange(id: number): Promise<DiscussionExchange | undefined> {
    const [exchange] = await db
      .select()
      .from(discussionExchanges)
      .where(eq(discussionExchanges.id, id));
    
    return exchange;
  }

  async getDiscussionExchangesBySessionId(sessionId: number): Promise<DiscussionExchange[]> {
    return await db
      .select()
      .from(discussionExchanges)
      .where(eq(discussionExchanges.sessionId, sessionId))
      .orderBy(asc(discussionExchanges.timestamp));
  }
  
  async deleteDiscussionExchangesBySessionId(sessionId: number): Promise<void> {
    await db
      .delete(discussionExchanges)
      .where(eq(discussionExchanges.sessionId, sessionId));
  }
  
  async updateDiscussionExchange(id: number, data: Partial<DiscussionExchange>): Promise<DiscussionExchange | undefined> {
    try {
      const updateData: Record<string, unknown> = {};
      
      if (data.response !== undefined) updateData.response = data.response;
      if (data.transcript !== undefined) updateData.transcript = data.transcript;
      
      const [updatedExchange] = await db
        .update(discussionExchanges)
        .set(updateData)
        .where(eq(discussionExchanges.id, id))
        .returning();
      
      return updatedExchange;
    } catch (error) {
      console.error("Error updating discussion exchange:", error);
      return undefined;
    }
  }

  // Discussion Feedback methods
  async createDiscussionFeedback(insertFeedback: InsertDiscussionFeedback): Promise<DiscussionFeedback> {
    // Create a properly typed object with all fields explicitly defined
    const [feedback] = await db
      .insert(discussionFeedback)
      .values({
        sessionId: insertFeedback.sessionId,
        interactiveFeedback: insertFeedback.interactiveFeedback || null,
        interactiveScore: insertFeedback.interactiveScore || null,
        naturalFlow: insertFeedback.naturalFlow || null,
        criticalThinking: insertFeedback.criticalThinking || null,
        vocabularyUsage: insertFeedback.vocabularyUsage || null,
        overallFeedback: insertFeedback.overallFeedback || null,
        improvementSuggestions: Array.isArray(insertFeedback.improvementSuggestions) 
          ? insertFeedback.improvementSuggestions 
          : null,
      })
      .returning();
    
    return feedback;
  }

  async getDiscussionFeedbackBySessionId(sessionId: number): Promise<DiscussionFeedback | undefined> {
    const [feedback] = await db
      .select()
      .from(discussionFeedback)
      .where(eq(discussionFeedback.sessionId, sessionId));
    
    return feedback;
  }
}

// Keep the in-memory storage for reference
class MemStorage implements IStorage {
  private users: Map<number, User>;
  private sessions: Map<number, Session>;
  private messages: Map<number, Message>;
  private feedbacks: Map<number, Feedback>;
  private customTopics: Map<number, CustomTopic>;
  private literaryExtracts: Map<number, LiteraryExtract>;
  private preparedSpeechSessions: Map<number, PreparedSpeechSession>;
  private preparedSpeechFeedbacks: Map<number, PreparedSpeechFeedback>;
  private discussionSessions: Map<number, DiscussionSession>;
  private discussionExchanges: Map<number, DiscussionExchange>;
  private discussionFeedbacks: Map<number, DiscussionFeedback>;
  private discussionSessionMetadata: Map<string, string>; // Format: "sessionId:key" -> "value"
  
  currentUserId: number;
  currentSessionId: number;
  currentMessageId: number;
  currentFeedbackId: number;
  currentTopicId: number;
  currentExtractId: number;
  currentPreparedSpeechSessionId: number;
  currentPreparedSpeechFeedbackId: number;
  currentDiscussionSessionId: number;
  currentDiscussionExchangeId: number;
  currentDiscussionFeedbackId: number;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    this.messages = new Map();
    this.feedbacks = new Map();
    this.customTopics = new Map();
    this.literaryExtracts = new Map();
    this.preparedSpeechSessions = new Map();
    this.preparedSpeechFeedbacks = new Map();
    this.discussionSessions = new Map();
    this.discussionExchanges = new Map();
    this.discussionFeedbacks = new Map();
    this.discussionSessionMetadata = new Map();
    
    this.currentUserId = 1;
    this.currentSessionId = 1;
    this.currentMessageId = 1;
    this.currentFeedbackId = 1;
    this.currentTopicId = 1;
    this.currentExtractId = 1;
    this.currentPreparedSpeechSessionId = 1;
    this.currentPreparedSpeechFeedbackId = 1;
    this.currentDiscussionSessionId = 1;
    this.currentDiscussionExchangeId = 1;
    this.currentDiscussionFeedbackId = 1;
  }

  // User methods
  async getUser(id: number): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = this.currentUserId++;
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  // Session methods
  async createSession(insertSession: InsertSession): Promise<Session> {
    const id = this.currentSessionId++;
    const session: Session = {
      ...insertSession,
      id,
      userId: insertSession.userId || null, // Ensure userId is never undefined
      startTime: new Date(),
      endTime: null,
      duration: null,
    };
    this.sessions.set(id, session);
    return session;
  }

  async getSession(id: number): Promise<Session | undefined> {
    return this.sessions.get(id);
  }
  
  async getSessionsByUserId(userId: number): Promise<Session[]> {
    return Array.from(this.sessions.values())
      .filter(session => session.userId === userId)
      .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  }

  async updateSession(id: number, data: Partial<Session>): Promise<Session | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    
    const updatedSession = { ...session, ...data };
    this.sessions.set(id, updatedSession);
    return updatedSession;
  }

  // Message methods
  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const id = this.currentMessageId++;
    const message: Message = {
      ...insertMessage,
      id,
      timestamp: new Date(),
    };
    this.messages.set(id, message);
    return message;
  }

  async getMessagesBySessionId(sessionId: number): Promise<Message[]> {
    return Array.from(this.messages.values())
      .filter(message => message.sessionId === sessionId)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  // Feedback methods
  async createFeedback(insertFeedback: InsertFeedback): Promise<Feedback> {
    const id = this.currentFeedbackId++;
    
    // Create a base feedback object with required fields
    const feedback: Feedback = {
      id,
      sessionId: insertFeedback.sessionId,
      timestamp: new Date(),
      // Ensure all feedback fields are never undefined
      grammar: insertFeedback.grammar || null,
      fluency: insertFeedback.fluency || null,
      vocabulary: insertFeedback.vocabulary || null,
      structure: insertFeedback.structure || null,
      overallAssessment: insertFeedback.overallAssessment || null,
      modelAnswer: insertFeedback.modelAnswer || null,
      practiceSuggestion: insertFeedback.practiceSuggestion || null
    };
    
    this.feedbacks.set(id, feedback);
    return feedback;
  }

  async getFeedbackBySessionId(sessionId: number): Promise<Feedback | undefined> {
    return Array.from(this.feedbacks.values())
      .find(feedback => feedback.sessionId === sessionId);
  }

  // Custom Topic methods
  async createCustomTopic(insertTopic: InsertCustomTopic): Promise<CustomTopic> {
    const id = this.currentTopicId++;
    const topic: CustomTopic = {
      name: insertTopic.name,
      createdBy: insertTopic.createdBy,
      id,
      description: insertTopic.description || null,
      questions: Array.isArray(insertTopic.questions) ? 
        [...insertTopic.questions] : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.customTopics.set(id, topic);
    return topic;
  }

  async getCustomTopic(id: number): Promise<CustomTopic | undefined> {
    return this.customTopics.get(id);
  }

  async getAllCustomTopics(): Promise<CustomTopic[]> {
    return Array.from(this.customTopics.values())
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async updateCustomTopic(id: number, data: Partial<CustomTopic>): Promise<CustomTopic | undefined> {
    const topic = this.customTopics.get(id);
    if (!topic) return undefined;
    
    const updatedTopic = { 
      ...topic, 
      ...data,
      updatedAt: new Date() 
    };
    this.customTopics.set(id, updatedTopic);
    return updatedTopic;
  }

  async deleteCustomTopic(id: number): Promise<boolean> {
    return this.customTopics.delete(id);
  }

  // Literary Extract methods
  async createLiteraryExtract(insertExtract: InsertLiteraryExtract): Promise<LiteraryExtract> {
    const id = this.currentExtractId++;
    const extract: LiteraryExtract = {
      id,
      title: insertExtract.title,
      author: insertExtract.author,
      content: insertExtract.content,
      bookTitle: insertExtract.bookTitle,
      pageReference: insertExtract.pageReference || null,
      genre: insertExtract.genre || null,
      createdBy: insertExtract.createdBy || null,
      curriculum: insertExtract.curriculum || null,
      difficultyLevel: insertExtract.difficultyLevel || null,
      tags: Array.isArray(insertExtract.tags) ? [...insertExtract.tags] : null,
      characters: null,
      themes: null,
      literaryDevices: null,
      symbols: null,
      globalIssues: null,
      createdAt: new Date(),
    };
    this.literaryExtracts.set(id, extract);
    return extract;
  }

  async getLiteraryExtract(id: number): Promise<LiteraryExtract | undefined> {
    return this.literaryExtracts.get(id);
  }

  async getAllLiteraryExtracts(): Promise<LiteraryExtract[]> {
    return Array.from(this.literaryExtracts.values())
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async getLiteraryExtractsByCreator(userId: number): Promise<LiteraryExtract[]> {
    return Array.from(this.literaryExtracts.values())
      .filter(extract => extract.createdBy === userId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async updateLiteraryExtract(id: number, data: Partial<LiteraryExtract>): Promise<LiteraryExtract | undefined> {
    const extract = this.literaryExtracts.get(id);
    if (!extract) return undefined;
    
    const updatedExtract = { ...extract, ...data };
    this.literaryExtracts.set(id, updatedExtract);
    return updatedExtract;
  }

  async deleteLiteraryExtract(id: number): Promise<boolean> {
    return this.literaryExtracts.delete(id);
  }

  // Prepared Speech Session methods
  async createPreparedSpeechSession(insertSession: InsertPreparedSpeechSession): Promise<PreparedSpeechSession> {
    const id = this.currentPreparedSpeechSessionId++;
    const session: PreparedSpeechSession = {
      id,
      userId: insertSession.userId || null,
      extractId: insertSession.extractId,
      transcript: insertSession.transcript || null,
      planningNotes: insertSession.planningNotes || null,
      startTime: new Date(),
      endTime: null,
      duration: null,
    };
    this.preparedSpeechSessions.set(id, session);
    return session;
  }

  async getPreparedSpeechSession(id: number): Promise<PreparedSpeechSession | undefined> {
    return this.preparedSpeechSessions.get(id);
  }

  async getPreparedSpeechSessionsByUserId(userId: number): Promise<PreparedSpeechSession[]> {
    return Array.from(this.preparedSpeechSessions.values())
      .filter(session => session.userId === userId)
      .sort((a, b) => b.startTime.getTime() - a.startTime.getTime()); // Newest first
  }

  async updatePreparedSpeechSession(id: number, data: Partial<PreparedSpeechSession>): Promise<PreparedSpeechSession | undefined> {
    const session = this.preparedSpeechSessions.get(id);
    if (!session) return undefined;
    
    const updatedSession = { ...session, ...data };
    this.preparedSpeechSessions.set(id, updatedSession);
    return updatedSession;
  }

  // Prepared Speech Feedback methods
  async createPreparedSpeechFeedback(insertFeedback: InsertPreparedSpeechFeedback): Promise<PreparedSpeechFeedback> {
    const id = this.currentPreparedSpeechFeedbackId++;
    
    // Properly handle array types with proper typing
    const strengthsAndWeaknesses = insertFeedback.strengthsAndWeaknesses ? {
      strengths: Array.isArray(insertFeedback.strengthsAndWeaknesses.strengths) 
        ? [...insertFeedback.strengthsAndWeaknesses.strengths] 
        : [],
      weaknesses: Array.isArray(insertFeedback.strengthsAndWeaknesses.weaknesses) 
        ? [...insertFeedback.strengthsAndWeaknesses.weaknesses] 
        : []
    } : null;
    
    const improvementSuggestions = Array.isArray(insertFeedback.improvementSuggestions) 
      ? [...insertFeedback.improvementSuggestions] 
      : null;
    
    const feedback: PreparedSpeechFeedback = {
      id,
      sessionId: insertFeedback.sessionId,
      languageFeedback: insertFeedback.languageFeedback || null,
      languageScore: insertFeedback.languageScore || null,
      messageFeedback: insertFeedback.messageFeedback || null,
      messageScore: insertFeedback.messageScore || null,
      overallFeedback: insertFeedback.overallFeedback || null,
      strengthsAndWeaknesses: strengthsAndWeaknesses,
      improvementSuggestions: improvementSuggestions,
      modelAnswer: insertFeedback.modelAnswer || null,
      timestamp: new Date(),
    };
    
    this.preparedSpeechFeedbacks.set(id, feedback);
    return feedback;
  }

  async getPreparedSpeechFeedbackBySessionId(sessionId: number): Promise<PreparedSpeechFeedback | undefined> {
    return Array.from(this.preparedSpeechFeedbacks.values())
      .find(feedback => feedback.sessionId === sessionId);
  }

  // Discussion Session methods
  async createDiscussionSession(insertSession: InsertDiscussionSession): Promise<DiscussionSession> {
    const id = this.currentDiscussionSessionId++;
    const session: DiscussionSession = {
      id,
      preparedSpeechId: insertSession.preparedSpeechId,
      startTime: new Date(),
      endTime: null,
      duration: null,
    };
    this.discussionSessions.set(id, session);
    return session;
  }

  async getDiscussionSession(id: number): Promise<DiscussionSession | undefined> {
    return this.discussionSessions.get(id);
  }

  async getDiscussionSessionByPreparedSpeechId(preparedSpeechId: number): Promise<DiscussionSession | undefined> {
    return Array.from(this.discussionSessions.values())
      .find(session => session.preparedSpeechId === preparedSpeechId);
  }

  async updateDiscussionSession(id: number, data: Partial<DiscussionSession>): Promise<DiscussionSession | undefined> {
    const session = this.discussionSessions.get(id);
    if (!session) return undefined;
    
    const updatedSession = { ...session, ...data };
    this.discussionSessions.set(id, updatedSession);
    return updatedSession;
  }
  
  // Discussion Session Metadata methods
  async getDiscussionSessionMetadata(sessionId: number, key: string): Promise<{value: string} | undefined> {
    const metadataKey = `${sessionId}:${key}`;
    const value = this.discussionSessionMetadata.get(metadataKey);
    return value ? { value } : undefined;
  }
  
  async setDiscussionSessionMetadata(sessionId: number, key: string, value: string): Promise<void> {
    const metadataKey = `${sessionId}:${key}`;
    this.discussionSessionMetadata.set(metadataKey, value);
  }
  
  async getUserDiscussionSessions(userId: number): Promise<DiscussionSession[]> {
    // First get the user's prepared speech sessions
    const preparedSessions = await this.getPreparedSpeechSessionsByUserId(userId);
    
    if (!preparedSessions.length) {
      return [];
    }
    
    // Get prepared speech session IDs
    const preparedSpeechIds = preparedSessions.map(session => session.id);
    
    // Find all discussion sessions related to these prepared speech sessions
    const discussionSessions = Array.from(this.discussionSessions.values())
      .filter(session => preparedSpeechIds.includes(session.preparedSpeechId))
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
    
    return discussionSessions;
  }

  // Discussion Exchange methods
  async createDiscussionExchange(insertExchange: InsertDiscussionExchange): Promise<DiscussionExchange> {
    const id = this.currentDiscussionExchangeId++;
    const exchange: DiscussionExchange = {
      id,
      sessionId: insertExchange.sessionId,
      question: insertExchange.question,
      response: insertExchange.response || null,
      transcript: insertExchange.transcript || null,
      metadata: insertExchange.metadata || null,
      timestamp: new Date(),
    };
    this.discussionExchanges.set(id, exchange);
    return exchange;
  }

  async getDiscussionExchangesBySessionId(sessionId: number): Promise<DiscussionExchange[]> {
    return Array.from(this.discussionExchanges.values())
      .filter(exchange => exchange.sessionId === sessionId)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }
  
  async deleteDiscussionExchangesBySessionId(sessionId: number): Promise<void> {
    // Find all exchange IDs that belong to this session
    const exchangeIdsToDelete = Array.from(this.discussionExchanges.values())
      .filter(exchange => exchange.sessionId === sessionId)
      .map(exchange => exchange.id);
    
    // Delete each exchange
    for (const id of exchangeIdsToDelete) {
      this.discussionExchanges.delete(id);
    }
  }
  
  async updateDiscussionExchange(id: number, data: Partial<DiscussionExchange>): Promise<DiscussionExchange | undefined> {
    const exchange = this.discussionExchanges.get(id);
    if (!exchange) return undefined;
    
    const updatedExchange: DiscussionExchange = {
      ...exchange,
      ...data
    };
    
    this.discussionExchanges.set(id, updatedExchange);
    return updatedExchange;
  }

  // Discussion Feedback methods
  async createDiscussionFeedback(insertFeedback: InsertDiscussionFeedback): Promise<DiscussionFeedback> {
    const id = this.currentDiscussionFeedbackId++;
    const feedback: DiscussionFeedback = {
      id,
      sessionId: insertFeedback.sessionId,
      interactiveFeedback: insertFeedback.interactiveFeedback || null,
      interactiveScore: insertFeedback.interactiveScore || null,
      naturalFlow: insertFeedback.naturalFlow || null,
      criticalThinking: insertFeedback.criticalThinking || null,
      vocabularyUsage: insertFeedback.vocabularyUsage || null,
      overallFeedback: insertFeedback.overallFeedback || null,
      improvementSuggestions: insertFeedback.improvementSuggestions || null,
      timestamp: new Date(),
    };
    this.discussionFeedbacks.set(id, feedback);
    return feedback;
  }

  async getDiscussionFeedbackBySessionId(sessionId: number): Promise<DiscussionFeedback | undefined> {
    return Array.from(this.discussionFeedbacks.values())
      .find(feedback => feedback.sessionId === sessionId);
  }
}

// Use database storage
export const storage = new DatabaseStorage();
