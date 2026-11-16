import mongoose from 'mongoose';
import { config } from './env';

export interface DatabaseStatus {
  connected: boolean;
  state: 'disconnected' | 'connected' | 'connecting' | 'disconnecting' | 'unknown';
  host: string | null;
  name: string | null;
  error?: string | null;
}

let lastConnectionError: string | null = null;

const STATE_MAP: Record<number, DatabaseStatus['state']> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connect to MongoDB Atlas or local MongoDB using Mongoose.
 * Logs status updates and catches connection errors without halting the process.
 */
export async function connectDatabase(): Promise<void> {
  const { mongoUri } = config;

  // Mask credentials in connection string for safe console logging
  const maskedUri = mongoUri.replace(/(:\/\/)([^:@]+):([^@]+)@/, '$1***:***@');

  console.log(`[Database] Attempting connection to MongoDB: ${maskedUri}`);

  // Setup Mongoose connection event listeners
  mongoose.connection.on('connected', () => {
    lastConnectionError = null;
    console.log(`[Database] MongoDB connected successfully to host: ${mongoose.connection.host}`);
  });

  mongoose.connection.on('error', (err: Error) => {
    lastConnectionError = err.message;
    console.error(`[Database] MongoDB connection error: ${err.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[Database] MongoDB connection disconnected.');
  });

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s if Atlas cluster is unreachable
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    lastConnectionError = message;
    console.error(`[Database] Initial MongoDB connection failed: ${message}`);
    console.warn('[Database] The HTTP server will remain running. Check your MONGODB_URI in .env.');
  }
}

/**
 * Returns current MongoDB connection status.
 */
export function getDatabaseStatus(): DatabaseStatus {
  const readyState = mongoose.connection.readyState;
  const state = STATE_MAP[readyState] || 'unknown';
  const isConnected = readyState === 1;

  return {
    connected: isConnected,
    state,
    host: isConnected ? mongoose.connection.host : null,
    name: isConnected ? mongoose.connection.name : null,
    error: lastConnectionError,
  };
}

/**
 * Gracefully close the Mongoose connection on process termination.
 */
export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    console.log('[Database] Closing MongoDB connection...');
    await mongoose.connection.close();
    console.log('[Database] MongoDB connection closed.');
  }
}
