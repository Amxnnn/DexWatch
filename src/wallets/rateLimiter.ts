/**
 * Rate Limiter Module
 * 
 * Phase 4: Redis-based rate limiting for wallet extraction.
 * Prevents 429 errors by limiting transaction fetches.
 */

import { getClient, isAvailable } from '../db/redis';
import logger from '../logger';

const RATE_LIMIT_KEY = 'rate:wallet_fetch';
const MAX_REQUESTS_PER_SECOND = 5;
const WINDOW_SECONDS = 1;

/**
 * Checks if a request can be made within the rate limit.
 * Uses Redis-based sliding window counter.
 * 
 * @returns true if request allowed, false if rate limited
 */
export async function checkRateLimit(): Promise<boolean> {
  // Fail-open: if Redis unavailable, allow request
  if (!isAvailable()) {
    return true;
  }

  const client = getClient();
  if (!client) {
    return true;
  }

  try {
    const currentSecond = Math.floor(Date.now() / 1000);
    const key = `${RATE_LIMIT_KEY}:${currentSecond}`;

    // Get current count for this second
    const currentCount = await client.get(key);
    const count = currentCount ? parseInt(currentCount, 10) : 0;

    if (count >= MAX_REQUESTS_PER_SECOND) {
      // Rate limit exceeded
      if (process.env.DEBUG === 'true') {
        logger.debug('Rate limit exceeded for wallet extraction', {
          currentCount: count,
          maxRequests: MAX_REQUESTS_PER_SECOND,
        });
      }
      return false;
    }

    // Increment counter and set TTL
    await client.incr(key);
    await client.expire(key, WINDOW_SECONDS + 1); // Add buffer for safety

    return true;
  } catch (error) {
    // Fail-open: log error but allow request
    logger.warn('Rate limit check failed - allowing request', {
      error: error instanceof Error ? error.message : String(error),
    });
    return true;
  }
}

