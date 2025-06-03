import { 
  users, sessions, messages, feedback,
  literaryExtracts, preparedSpeechSessions, preparedSpeechFeedback,
  discussionSessions, discussionExchanges, discussionFeedback, discussionSessionMetadata,
  type User, type InsertUser, 
  type Session, type InsertSession, 
  type Message, type InsertMessage, 
  type Feedback, type InsertFeedback, 
  type LiteraryExtract, type InsertLiteraryExtract,
  type PreparedSpeechSession, type InsertPreparedSpeechSession,
  type PreparedSpeechFeedback, type InsertPreparedSpeechFeedback,
  type DiscussionSession, type InsertDiscussionSession,
  type DiscussionExchange, type InsertDiscussionExchange,
  type DiscussionFeedback, type InsertDiscussionFeedback
} from "@shared/schema";
import { db } from "./db";
import { eq, asc, desc } from "drizzle-orm";
import session from "express-session";
import connectPg from "connect-pg-simple";

const PostgresSessionStore = connectPg(session);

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
  
  // Feedback methods
  createFeedback(feedback: InsertFeedback): Promise<Feedback>;
  getFeedbackBySessionId(sessionId: number): Promise<Feedback | undefined>;
  
  sessionStore: session.SessionStore;
}

export class DatabaseStorage implements IStorage {
  sessionStore: session.SessionStore;

  constructor() {
    const { pool } = require('./db');
    this.sessionStore = new PostgresSessionStore({ 
      pool, 
      createTableIfMissing: true 
    });
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values({
        ...insertUser,
        isAdmin: false
      })
      .returning();
    return user;
  }

  // Session methods
  async createSession(session: InsertSession): Promise<Session> {
    const [newSession] = await db
      .insert(sessions)
      .values(session)
      .returning();
    return newSession;
  }

  async getSession(id: number): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
    return session || undefined;
  }

  async getSessionsByUserId(userId: number): Promise<Session[]> {
    return await db.select().from(sessions).where(eq(sessions.userId, userId)).orderBy(desc(sessions.startTime));
  }

  async updateSession(id: number, data: Partial<Session>): Promise<Session | undefined> {
    const [session] = await db
      .update(sessions)
      .set(data)
      .where(eq(sessions.id, id))
      .returning();
    return session || undefined;
  }

  // Message methods
  async createMessage(message: InsertMessage): Promise<Message> {
    const [newMessage] = await db
      .insert(messages)
      .values(message)
      .returning();
    return newMessage;
  }

  async getMessagesBySessionId(sessionId: number): Promise<Message[]> {
    return await db.select().from(messages).where(eq(messages.sessionId, sessionId)).orderBy(asc(messages.timestamp));
  }

  // Feedback methods
  async createFeedback(feedback: InsertFeedback): Promise<Feedback> {
    const [newFeedback] = await db
      .insert(feedback)
      .values(feedback)
      .returning();
    return newFeedback;
  }

  async getFeedbackBySessionId(sessionId: number): Promise<Feedback | undefined> {
    const [feedback] = await db.select().from(feedback).where(eq(feedback.sessionId, sessionId));
    return feedback || undefined;
  }
}

export const storage = new DatabaseStorage();