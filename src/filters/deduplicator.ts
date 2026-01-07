/**
 * Deduplicator Module
 * 
 * Phase 3: Redis-based transaction deduplication.
 * Prevents processing the same transaction multiple times within a time window.
 */

import { getClient, isAvailable } from '../db/redis';
import logger from '../logger';

const DEDUP_TTL_SECONDS = 60;
const REDIS_KEY_PREFIX = 'dedup:tx:';

/**
 * Checks if a transaction hash has already been processed.
 * Uses Redis with TTL-based locking (60 second window).
 * 
 * If Redis is unavailable, returns false (fail-open behavior).
 * 
 * @param txHash - Transaction signature/hash to check
 * @returns true if duplicate, false if new transaction
 */
export async function isDuplicate(txHash: string): Promise<boolean> {
  // Fail-open: if Redis unavailable, don't deduplicate
  if (!isAvailable()) {
    return false;
  }

  const client = getClient();
  if (!client) {
    return false;
  }

  try {
    const key = `${REDIS_KEY_PREFIX}${txHash}`;
    
    // Try to set the key - if it already exists, it's a duplicate
    const result = await client.setNX(key, '1');
    
    if (!result) {
      // Key already exists - this is a duplicate
      return true;
    }

    // Set TTL for the key (60 seconds)
    await client.expire(key, DEDUP_TTL_SECONDS);
    
    // This is a new transaction
    return false;
  } catch (error) {
    // Fail-open: log error but continue processing
    logger.warn('Redis deduplication check failed - allowing transaction', {
      txHash,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Marks a transaction as processed (optional explicit marking).
 * Usually called automatically by isDuplicate().
 */
export async function markAsProcessed(txHash: string): Promise<void> {
  if (!isAvailable()) {
    return;
  }

  const client = getClient();
  if (!client) {
    return;
  }

  try {
    const key = `${REDIS_KEY_PREFIX}${txHash}`;
    await client.setEx(key, DEDUP_TTL_SECONDS, '1');
  } catch (error) {
    logger.debug('Failed to mark transaction as processed', {
      txHash,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

