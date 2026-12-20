import postgres from 'postgres';
import { errorForLog } from '../errors.ts';
import { requireEnv } from '../utils/env.ts';

/**
 * PostgreSQL connection using postgres.js
 * 
 * Features:
 * - Connection pooling (max 10 connections)
 * - Tagged template literals for safe queries
 * - Connection health checks
 * 
 * Usage:
 *   import { sql } from './db/client';
 *   const users = await sql`SELECT * FROM users`;
 */

const DATABASE_URL = requireEnv('DATABASE_URL');

/** Connection settings shared by the app client and the test fixture client. */
export const clientOptions = {
  max: 10,                // Maximum number of concurrent DB connections
  idle_timeout: 20,       // Close connections if idle for 20 seconds
  connect_timeout: 10,    // Fail if a connection can't be established within 10s
  max_lifetime: 60 * 30,  // Recycle connections after 30 minutes
  
  onnotice: () => {},     // Suppress notices in production
  transform: postgres.camel, // Transform snake_case to camelCase (optional)
  // PostgreSQL DATE is a business date, never a JavaScript timestamp.
  types: {
    date: {
      to: 1082,
      from: [1082],
      serialize: (value: string) => value,
      parse: (value: string) => value,
    },
    // PostgreSQL TIMESTAMPTZ is an exact instant, read as the ISO string the API sends.
    timestamptz: {
      to: 1184,
      from: [1184],
      serialize: (value: Date | string) => new Date(value).toISOString(),
      parse: (value: string) => new Date(value).toISOString(),
    },
  },
  
  // Connection error handling
  connection: {
    application_name: 'myapp_backend'
  }
};

export const sql = postgres(DATABASE_URL, clientOptions);

// Temporary compatibility helper: postgres.js TransactionSql loses callable
// signature in current typings, so cast through this utility in transaction code.
export function asTransactionSql(tx: unknown): typeof sql {
  return tx as unknown as typeof sql;
}

/**
 * Connection health check
 * Tests if the database is reachable and responsive
 */
export async function checkConnection(): Promise<boolean> {
  try {
    await sql`SELECT 1`;
    return true;
  } catch (error) {
    console.error('[Database] Error checking connection', errorForLog(error as Error));
    return false;
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  await sql.end({ timeout: 5 });
});

process.on('SIGINT', async () => {
  await sql.end({ timeout: 5 });
});
