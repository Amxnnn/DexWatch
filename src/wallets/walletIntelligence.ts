/**
 * Wallet Intelligence Module
 * 
 * Phase 5: Wallet classification and intelligence engine.
 * Classifies wallets into categories based on activity patterns.
 */

import { WalletStats, WalletType } from './walletStore';

/**
 * Classifies a wallet based on transaction activity.
 * 
 * Classification rules:
 * - WHALE: txCount >= 10
 * - SMART: dexInteractionCount >= 5
 * - RETAIL: txCount < 5
 * - UNKNOWN: default
 * 
 * Note: WHALE takes precedence over SMART
 * 
 * @param txCount - Total transaction count
 * @param dexInteractionCount - Number of DEX interactions
 * @returns WalletType classification
 */
export function classifyWallet(txCount: number, dexInteractionCount: number): WalletType {
  // WHALE: High transaction volume (takes precedence)
  if (txCount >= 10) {
    return 'WHALE';
  }

  // SMART: High DEX interaction count
  if (dexInteractionCount >= 5) {
    return 'SMART';
  }

  // RETAIL: Low transaction count
  if (txCount < 5) {
    return 'RETAIL';
  }

  // UNKNOWN: Default for wallets with moderate activity
  return 'UNKNOWN';
}

/**
 * Calculates confidence score for wallet classification.
 * Confidence increases with more observed transactions.
 * 
 * @param txCount - Total transaction count
 * @returns Confidence score (0-1)
 */
export function calculateConfidence(txCount: number): number {
  // Confidence = min(1, txCount / 20)
  // Caps at 1.0 when txCount >= 20
  return Math.min(1, txCount / 20);
}

/**
 * Updates wallet statistics with a new transaction.
 * 
 * @param stats - Current wallet stats (or null if new wallet)
 * @param timestamp - Transaction timestamp
 * @param isDexTransaction - Whether this is a DEX transaction
 * @returns Updated WalletStats
 */
export function updateWalletStats(
  stats: WalletStats | null,
  timestamp: number,
  isDexTransaction: boolean
): WalletStats {
  if (!stats) {
    // New wallet
    const newStats: WalletStats = {
      address: '', // Will be set by caller
      txCount: 1,
      firstSeen: timestamp,
      lastSeen: timestamp,
      dexInteractionCount: isDexTransaction ? 1 : 0,
      walletType: 'UNKNOWN',
      confidence: 0.05, // 1/20
    };

    // Classify the new wallet
    newStats.walletType = classifyWallet(newStats.txCount, newStats.dexInteractionCount);
    newStats.confidence = calculateConfidence(newStats.txCount);

    return newStats;
  }

  // Update existing wallet
  stats.txCount += 1;
  stats.lastSeen = timestamp;

  if (isDexTransaction) {
    stats.dexInteractionCount += 1;
  }

  // Reclassify based on updated counts
  stats.walletType = classifyWallet(stats.txCount, stats.dexInteractionCount);
  stats.confidence = calculateConfidence(stats.txCount);

  return stats;
}

/**
 * Gets aggregate wallet type counts.
 * 
 * @param walletStatsMap - Map of all wallet stats
 * @returns Object with counts per wallet type
 */
export function getWalletTypeCounts(
  walletStatsMap: Map<string, WalletStats>
): Record<WalletType, number> {
  const counts: Record<WalletType, number> = {
    UNKNOWN: 0,
    RETAIL: 0,
    WHALE: 0,
    SMART: 0,
  };

  for (const stats of walletStatsMap.values()) {
    counts[stats.walletType] += 1;
  }

  return counts;
}

