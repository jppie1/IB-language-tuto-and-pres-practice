import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

// Force all environments to use the production database
const UNIFIED_DATABASE_URL = process.env.DATABASE_URL;

if (!UNIFIED_DATABASE_URL) {
  throw new Error("DATABASE_URL must be set for unified database access");
}

console.log(`[UNIFIED DB] Using database: ${UNIFIED_DATABASE_URL.substring(0, 40)}...`);

export const pool = new Pool({ 
  connectionString: UNIFIED_DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

export const db = drizzle({ client: pool, schema });

// Verify database connection and log table counts
async function verifyConnection() {
  try {
    const result = await pool.query('SELECT COUNT(*) as topic_count FROM custom_topics');
    console.log(`[UNIFIED DB] Connected - ${result.rows[0].topic_count} topics available`);
  } catch (error) {
    console.error('[UNIFIED DB] Connection verification failed:', error);
  }
}

verifyConnection();