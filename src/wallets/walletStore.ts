/**
 * Wallet Store Module
 * 
 * Phase 5: Wallet intelligence store with classification.
 * Tracks wallet statistics and classifications.
 */

import logger from '../logger';
import { updateWalletStats } from './walletIntelligence';

/**
 * Wallet type classification.
 */
export type WalletType = 'UNKNOWN' | 'RETAIL' | 'WHALE' | 'SMART';

/**
 * Wallet statistics and intelligence data.
 */
export interface WalletStats {
  address: string;
  txCount: number;
  firstSeen: number;
  lastSeen: number;
  dexInteractionCount: number;
  walletType: WalletType;
  confidence: number; // 0-1
}

/**
 * Legacy interface for backward compatibility.
 * @deprecated Use WalletStats instead
 */
export interface WalletProfile {
  address: string;
  firstSeen: number;
  txCount: number;
  lastSeen: number;
}

// In-memory store for Phase 5
// TODO: Migrate to MongoDB in later phases if needed
const walletStore = new Map<string, WalletStats>();

/**
 * Updates or creates a wallet profile (legacy function).
 * 
 * @deprecated Use updateWalletStatsForTransaction instead
 * @param address - Wallet address
 * @param timestamp - Current timestamp
 */
export function updateWalletProfile(address: string, timestamp: number): void {
  updateWalletStatsForTransaction(address, timestamp, false);
}

/**
 * Gets a wallet profile by address (legacy function).
 * 
 * @deprecated Use getWalletStats instead
 * @param address - Wallet address
 * @returns Wallet profile or undefined if not found
 */
export function getWalletProfile(address: string): WalletProfile | undefined {
  const stats = getWalletStats(address);
  if (!stats) return undefined;

  return {
    address: stats.address,
    firstSeen: stats.firstSeen,
    txCount: stats.txCount,
    lastSeen: stats.lastSeen,
  };
}

/**
 * Updates wallet statistics for a transaction.
 * 
 * @param address - Wallet address
 * @param timestamp - Transaction timestamp
 * @param isDexTransaction - Whether this is a DEX transaction
 * @returns Updated WalletStats
 */
export function updateWalletStatsForTransaction(
  address: string,
  timestamp: number,
  isDexTransaction: boolean
): WalletStats {
  const existing = walletStore.get(address);
  // Map.get returns undefined if not found, but updateWalletStats expects null for new wallets
  const updated = updateWalletStats(existing || null, timestamp, isDexTransaction);
  updated.address = address; // Ensure address is set
  walletStore.set(address, updated);
  return updated;
}

/**
 * Gets wallet statistics by address.
 * 
 * @param address - Wallet address
 * @returns WalletStats or undefined if not found
 */
export function getWalletStats(address: string): WalletStats | undefined {
  return walletStore.get(address);
}

/**
 * Updates multiple wallet profiles at once (legacy function).
 * 
 * @deprecated Use updateWalletStatsForTransactions instead
 * @param addresses - Array of wallet addresses
 * @param timestamp - Current timestamp
 */
export function updateWalletProfiles(addresses: string[], timestamp: number): void {
  updateWalletStatsForTransactions(addresses, timestamp, false);
}

/**
 * Updates wallet statistics for multiple transactions.
 * 
 * @param addresses - Array of wallet addresses
 * @param timestamp - Transaction timestamp
 * @param isDexTransaction - Whether this is a DEX transaction
 */
export function updateWalletStatsForTransactions(
  addresses: string[],
  timestamp: number,
  isDexTransaction: boolean
): void {
  for (const address of addresses) {
    updateWalletStatsForTransaction(address, timestamp, isDexTransaction);
  }
}

/**
 * Gets statistics about the wallet store.
 */
export function getStoreStats(): { totalWallets: number; totalTransactions: number } {
  let totalTransactions = 0;

  for (const stats of walletStore.values()) {
    totalTransactions += stats.txCount;
  }

  return {
    totalWallets: walletStore.size,
    totalTransactions,
  };
}

/**
 * Gets the wallet store map (for internal use).
 */
export function getWalletStore(): Map<string, WalletStats> {
  return walletStore;
}

/**
 * Clears all wallet profiles (useful for testing).
 */
export function clearStore(): void {
  walletStore.clear();
  logger.debug('Wallet store cleared');
}

