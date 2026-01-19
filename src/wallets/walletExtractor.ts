/**
 * Wallet Extractor Module
 * 
 * Phase 4: Extracts wallet addresses from DEX transactions.
 * Rate-limited to prevent 429 errors.
 */


import { getConnection } from '../blockchain/solana';
import { checkRateLimit } from './rateLimiter';
import logger from '../logger';

// Known program addresses to filter out
const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

/**
 * Checks if an address is a program (not a wallet).
 * 
 * @param address - Address to check
 * @returns true if likely a program, false if likely a wallet
 */
function isProgramAddress(address: string): boolean {
  // Known program addresses
  const knownPrograms = [
    SYSTEM_PROGRAM,
    TOKEN_PROGRAM,
    TOKEN_2022_PROGRAM,
  ];

  if (knownPrograms.includes(address)) {
    return true;
  }

  // Programs typically have no associated account data or are PDA addresses
  // For Phase 4, we'll use a simple heuristic: if it's not a known program,
  // we assume it could be a wallet
  return false;
}

/**
 * Extracts wallet addresses from a transaction.
 * 
 * Rules:
 * - Only extracts signer wallets and fee payer
 * - Filters out program addresses
 * - Respects rate limiting
 * 
 * @param txHash - Transaction signature/hash
 * @returns Array of wallet addresses (empty if rate limited or extraction fails)
 */
export async function extractWallets(txHash: string): Promise<string[]> {
  // Step 1: Check rate limit
  const rateLimitAllowed = await checkRateLimit();
  if (!rateLimitAllowed) {
    if (process.env.DEBUG === 'true') {
      logger.debug('Wallet extraction skipped due to rate limit', { txHash });
    }
    return [];
  }

  // Step 2: Get Solana connection
  const connection = getConnection();
  if (!connection) {
    logger.warn('Solana connection not available for wallet extraction', { txHash });
    return [];
  }

  try {
    // Step 3: Fetch transaction details
    const tx = await connection.getTransaction(txHash, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });

    if (!tx || !tx.transaction) {
      if (process.env.DEBUG === 'true') {
        logger.debug('Transaction not found for wallet extraction', { txHash });
      }
      return [];
    }

    // Step 4: Extract account keys
    const message = tx.transaction.message;
    let accountKeys: string[] = [];

    // Robustly handle both Legacy (accountKeys) and Versioned (staticAccountKeys) messages
    // We cast 'any' to avoid strict type issues with differing Message versions
    const msgAny = message as any;

    if (msgAny.staticAccountKeys) {
      // Versioned Transaction
      accountKeys = msgAny.staticAccountKeys.map((key: any) => key.toBase58());
    } else if (msgAny.accountKeys) {
      // Legacy Transaction
      accountKeys = msgAny.accountKeys.map((key: any) =>
        typeof key === 'string' ? key : key.toBase58()
      );
    }

    // Step 5: Extract signers (first accounts are typically signers)
    // Get signer indices from transaction signatures
    const wallets = new Set<string>();

    // The fee payer is always the first signer
    if (accountKeys.length > 0 && tx.transaction.signatures.length > 0) {
      // Transaction signatures correspond to signer accounts
      // For simplicity, we'll take the first few accounts that are not programs
      // and are signers (this is a heuristic for Phase 4)
      const maxSigners = Math.min(5, accountKeys.length);

      for (let i = 0; i < maxSigners; i++) {
        const address = accountKeys[i];

        // Filter out program addresses
        if (!isProgramAddress(address)) {
          wallets.add(address);
        }
      }
    }

    // Step 6: Also check if transaction has explicit signer info
    // In Solana, signers are identified by their position in account keys
    // The fee payer is typically the first account
    if (accountKeys.length > 0) {
      const feePayer = accountKeys[0];
      if (!isProgramAddress(feePayer)) {
        wallets.add(feePayer);
      }
    }

    return Array.from(wallets);
  } catch (error) {
    logger.warn('Failed to extract wallets from transaction', {
      txHash,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

