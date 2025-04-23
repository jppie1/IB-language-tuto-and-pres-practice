import { users, sessions, messages, feedback, customTopics, type User, type InsertUser, type Session, type InsertSession, type Message, type InsertMessage, type Feedback, type InsertFeedback, type CustomTopic, type InsertCustomTopic } from "@shared/schema";
import { db } from "./db";
import { eq, asc } from "drizzle-orm";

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
  getCustomTopicsByUserId(userId: number): Promise<CustomTopic[]>;
  updateCustomTopic(id: number, data: Partial<CustomTopic>): Promise<CustomTopic | undefined>;
  deleteCustomTopic(id: number): Promise<boolean>;
  
  // Feedback methods
  createFeedback(feedback: InsertFeedback): Promise<Feedback>;
  getFeedbackBySessionId(sessionId: number): Promise<Feedback | undefined>;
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
    // Create a new object without the practiceSuggestion field to avoid DB errors
    const { practiceSuggestion, ...feedbackData } = insertFeedback;
    
    // Store the practiceSuggestion in modelAnswer if it exists
    // This is a workaround to avoid database migrations
    if (practiceSuggestion) {
      feedbackData.modelAnswer = `${feedbackData.modelAnswer || ''}\n\nPractice Suggestions:\n${practiceSuggestion}`;
    }
    
    const [feedbackRecord] = await db
      .insert(feedback)
      .values({
        ...feedbackData,
        // Ensure all feedback fields are never undefined
        grammar: feedbackData.grammar || null,
        fluency: feedbackData.fluency || null,
        vocabulary: feedbackData.vocabulary || null,
        structure: feedbackData.structure || null,
        overallAssessment: feedbackData.overallAssessment || null,
        modelAnswer: feedbackData.modelAnswer || null,
        practiceSuggestion: null, // Required field in the type
        timestamp: new Date(),
      })
      .returning();
    return feedbackRecord;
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
      userId: insertTopic.userId,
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
    const [topic] = await db
      .select()
      .from(customTopics)
      .where(eq(customTopics.id, id));
    return topic;
  }

  async getCustomTopicsByUserId(userId: number): Promise<CustomTopic[]> {
    return await db
      .select()
      .from(customTopics)
      .where(eq(customTopics.userId, userId))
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
}

// Keep the in-memory storage for reference
class MemStorage implements IStorage {
  private users: Map<number, User>;
  private sessions: Map<number, Session>;
  private messages: Map<number, Message>;
  private feedbacks: Map<number, Feedback>;
  private customTopics: Map<number, CustomTopic>;
  currentUserId: number;
  currentSessionId: number;
  currentMessageId: number;
  currentFeedbackId: number;
  currentTopicId: number;

  constructor() {
    this.users = new Map();
    this.sessions = new Map();
    this.messages = new Map();
    this.feedbacks = new Map();
    this.customTopics = new Map();
    this.currentUserId = 1;
    this.currentSessionId = 1;
    this.currentMessageId = 1;
    this.currentFeedbackId = 1;
    this.currentTopicId = 1;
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
    
    // Create a new object without the practiceSuggestion field to avoid errors
    const { practiceSuggestion, ...feedbackData } = insertFeedback;
    
    // Store the practiceSuggestion in modelAnswer if it exists
    // This is a workaround to avoid database migrations
    if (practiceSuggestion) {
      feedbackData.modelAnswer = `${feedbackData.modelAnswer || ''}\n\nPractice Suggestions:\n${practiceSuggestion}`;
    }
    
    const feedback: Feedback = {
      ...feedbackData,
      // Ensure all feedback fields are never undefined
      grammar: feedbackData.grammar || null,
      fluency: feedbackData.fluency || null,
      vocabulary: feedbackData.vocabulary || null,
      structure: feedbackData.structure || null,
      overallAssessment: feedbackData.overallAssessment || null,
      modelAnswer: feedbackData.modelAnswer || null,
      practiceSuggestion: null, // Required field in the type
      id,
      timestamp: new Date(),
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
      userId: insertTopic.userId,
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

  async getCustomTopicsByUserId(userId: number): Promise<CustomTopic[]> {
    return Array.from(this.customTopics.values())
      .filter(topic => topic.userId === userId)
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
}

// Use database storage
export const storage = new DatabaseStorage();
