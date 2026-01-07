/**
 * Redis Connection Module
 * 
 * Manages connection to Redis cache.
 * Phase 3: Real Redis connection for deduplication.
 */

import { createClient, RedisClientType } from 'redis';
import { getConfig } from '../config';
import logger from '../logger';

let redisClient: RedisClientType | null = null;
let isConnected = false;

/**
 * Initializes Redis connection.
 * Phase 3: Real connection implementation with fail-open behavior.
 */
export async function init(): Promise<void> {
  const config = getConfig();
  
  try {
    redisClient = createClient({
      url: config.redisUrl,
    });

    // Set up error handlers
    redisClient.on('error', (error) => {
      logger.warn('Redis connection error', { error: error.message });
      isConnected = false;
    });

    redisClient.on('connect', () => {
      logger.info('Redis connecting...');
    });

    redisClient.on('ready', () => {
      logger.info('✓ Redis connected');
      isConnected = true;
    });

    redisClient.on('reconnecting', () => {
      logger.warn('Redis reconnecting...');
      isConnected = false;
    });

    // Connect to Redis (fail-open: don't throw if connection fails)
    await redisClient.connect();
    
  } catch (error) {
    logger.warn('Failed to connect to Redis - continuing without deduplication', {
      error: error instanceof Error ? error.message : String(error),
    });
    isConnected = false;
    // Don't throw - fail-open behavior
  }
}

/**
 * Gets the Redis client instance.
 */
export function getClient(): RedisClientType | null {
  return redisClient && isConnected ? redisClient : null;
}

/**
 * Checks if Redis is connected and available.
 */
export function isAvailable(): boolean {
  return isConnected && redisClient !== null;
}

/**
 * Closes Redis connection gracefully.
 */
export async function close(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
      logger.info('Closing Redis connection...');
      isConnected = false;
    } catch (error) {
      logger.error('Error closing Redis connection', { error });
    } finally {
      redisClient = null;
    }
  }
}
