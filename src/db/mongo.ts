/**
 * MongoDB Connection Module
 * 
 * Manages connection to MongoDB database.
 * Phase 1: Connection stub only - no actual connection logic yet.
 */

import { getConfig } from '../config';
import logger from '../logger';

let mongoClient: any = null;

/**
 * Initializes MongoDB connection.
 * Phase 1: Mock connection only.
 */
export async function init(): Promise<void> {
  const config = getConfig();
  
  // Phase 1: Mock connection - actual connection will be implemented in later phases
  logger.info(`MongoDB connection stub initialized (URI: ${config.mongoUri})`);
  
  // Simulate connection delay
  await new Promise(resolve => setTimeout(resolve, 100));
  
  logger.info('✓ Mongo connected (mock)');
}

/**
 * Gets the MongoDB client instance.
 * Phase 1: Returns null as connection is not implemented.
 */
export function getClient(): any {
  return mongoClient;
}

/**
 * Closes MongoDB connection gracefully.
 */
export async function close(): Promise<void> {
  if (mongoClient) {
    logger.info('Closing MongoDB connection...');
    // Close logic will be implemented in later phases
  }
}

