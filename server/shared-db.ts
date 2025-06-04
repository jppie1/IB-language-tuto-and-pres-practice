import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "@shared/schema";

neonConfig.webSocketConstructor = ws;

// Ensure we use the same database connection for all environments
const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

console.log(`[DB] Connecting to database: ${DATABASE_URL.substring(0, 30)}...`);

export const pool = new Pool({ 
  connectionString: DATABASE_URL,
  // Force connection pooling settings for consistency
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

export const db = drizzle({ client: pool, schema });

// Test database connection on startup
pool.query('SELECT NOW() as current_time')
  .then(result => {
    console.log(`[DB] Connected successfully at ${result.rows[0].current_time}`);
  })
  .catch(error => {
    console.error('[DB] Connection failed:', error);
  });