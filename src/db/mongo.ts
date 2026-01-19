/**
 * MongoDB Connection Module
 * 
 * Manages connection to MongoDB database.
 * Phase 11: Real connection implementation.
 */

import { MongoClient, Db } from 'mongodb';
import { getConfig } from '../config';
import logger from '../logger';

let client: MongoClient | null = null;
let db: Db | null = null;

/**
 * Initializes MongoDB connection.
 */
export async function init(): Promise<void> {
  const config = getConfig();

  try {
    logger.info(`Connecting to MongoDB...`);

    client = new MongoClient(config.mongoUri);
    await client.connect();

    db = client.db(); // Connect to default database in URI

    logger.info('✓ Mongo connected');
  } catch (error) {
    logger.error('Failed to connect to MongoDB', { error });
    // Fail gracefully? Or throw? For now log and continue (features relying on DB will fail)
    // In production, might want to exit process.
  }
}

/**
 * Gets the MongoDB database instance.
 */
export function getDb(): Db | null {
  return db;
}

/**
 * Closes MongoDB connection gracefully.
 */
export async function close(): Promise<void> {
  if (client) {
    logger.info('Closing MongoDB connection...');
    await client.close();
    client = null;
    db = null;
  }
}

