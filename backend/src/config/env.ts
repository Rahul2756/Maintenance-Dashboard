import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export interface AppConfig {
  port: number;
  nodeEnv: string;
  mongoUri: string;
  corsOrigins: string[];
  jwtSecret: string;
  jwtExpiresIn: string;
}

const rawOrigins = process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000';
const corsOrigins = rawOrigins
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

const KNOWN_PLACEHOLDERS = [
  'dev_secret_key_nh334_jwt_token_must_be_configured_in_env',
  'your_jwt_secret_key_min_32_characters_long_random_string',
];

/**
 * Validates JWT_SECRET configuration according to the runtime environment.
 * In production mode:
 *  - Must be explicitly set (non-empty)
 *  - Must be at least 32 characters long
 *  - Must not match known development or placeholder strings
 *  - Fails fast without logging the secret value
 * In non-production mode:
 *  - Allows local development values and fallback
 */
export function validateJwtSecret(rawSecret: string | undefined, nodeEnv: string): string {
  const isProduction = nodeEnv === 'production';

  if (isProduction) {
    if (!rawSecret || rawSecret.trim().length === 0) {
      throw new Error(
        'FATAL: JWT_SECRET environment variable is mandatory in production mode. ' +
        'Please configure a secure, high-entropy random string (min 32 characters).'
      );
    }

    const trimmed = rawSecret.trim();

    if (trimmed.length < 32) {
      throw new Error(
        `FATAL: JWT_SECRET is too short for production (${trimmed.length} characters). ` +
        'A minimum of 32 characters is required to ensure cryptographic security.'
      );
    }

    const lower = trimmed.toLowerCase();
    const isKnownPlaceholder =
      KNOWN_PLACEHOLDERS.some(p => lower.includes(p.toLowerCase())) ||
      lower.includes('placeholder') ||
      lower.includes('dev_secret') ||
      lower.includes('your_jwt_secret') ||
      lower.includes('change_me') ||
      lower.includes('changeme');

    if (isKnownPlaceholder) {
      throw new Error(
        'FATAL: JWT_SECRET contains an insecure development or placeholder secret. ' +
        'You must configure a unique, high-entropy secret in production.'
      );
    }

    return trimmed;
  }

  // Development / Test fallback
  return rawSecret || 'dev_secret_key_nh334_jwt_token_must_be_configured_in_env';
}

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = validateJwtSecret(process.env.JWT_SECRET, nodeEnv);

export const config: AppConfig = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/nh334_maintenance',
  corsOrigins: corsOrigins.length > 0 ? corsOrigins : ['*'],
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
};
