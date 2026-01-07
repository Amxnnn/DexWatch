/**
 * Wallet Graph Module
 * 
 * Phase 7: Wallet-to-wallet relationship graph.
 * Tracks wallets that appear together in transactions to detect coordinated behavior.
 */

import logger from '../logger';

/**
 * Edge representing a relationship between two wallets.
 */
export interface WalletEdge {
  walletA: string;
  walletB: string;
  coOccurrenceCount: number;
  lastSeen: number;
}

// In-memory graph storage
// Key format: "walletA:walletB" (sorted lexicographically for undirected graph)
const graphEdges = new Map<string, WalletEdge>();

/**
 * Creates a normalized edge key for an undirected graph.
 * Ensures walletA < walletB lexicographically for consistent lookup.
 */
function createEdgeKey(walletA: string, walletB: string): string {
  return walletA < walletB ? `${walletA}:${walletB}` : `${walletB}:${walletA}`;
}

/**
 * Updates the wallet graph with wallets that appear together in a transaction.
 * 
 * Rules:
 * - Undirected graph (A ↔ B same as B ↔ A)
 * - Ignore self-pairs (wallet to itself)
 * - Increment count when wallets appear in same transaction
 * 
 * @param wallets - Array of wallet addresses that appeared in the same transaction
 */
export function updateGraph(wallets: string[]): void {
  if (wallets.length < 2) {
    // Need at least 2 wallets to create an edge
    return;
  }

  const timestamp = Math.floor(Date.now() / 1000);

  // Create edges for all pairs (n choose 2)
  for (let i = 0; i < wallets.length; i++) {
    for (let j = i + 1; j < wallets.length; j++) {
      const walletA = wallets[i];
      const walletB = wallets[j];

      // Skip self-pairs (shouldn't happen with this logic, but safety check)
      if (walletA === walletB) {
        continue;
      }

      const edgeKey = createEdgeKey(walletA, walletB);
      const existing = graphEdges.get(edgeKey);

      if (existing) {
        // Update existing edge
        existing.coOccurrenceCount += 1;
        existing.lastSeen = timestamp;
      } else {
        // Create new edge
        graphEdges.set(edgeKey, {
          walletA,
          walletB,
          coOccurrenceCount: 1,
          lastSeen: timestamp,
        });
      }
    }
  }
}

/**
 * Gets top wallet pairs by co-occurrence count.
 * 
 * @param minCount - Minimum co-occurrence count to include in results
 * @returns Array of wallet edges sorted by count (descending)
 */
export function getTopPairs(minCount: number = 1): WalletEdge[] {
  const pairs: WalletEdge[] = [];

  for (const edge of graphEdges.values()) {
    if (edge.coOccurrenceCount >= minCount) {
      pairs.push(edge);
    }
  }

  // Sort by co-occurrence count (descending), then by last seen (descending)
  pairs.sort((a, b) => {
    if (b.coOccurrenceCount !== a.coOccurrenceCount) {
      return b.coOccurrenceCount - a.coOccurrenceCount;
    }
    return b.lastSeen - a.lastSeen;
  });

  return pairs;
}

/**
 * Gets statistics about the wallet graph.
 */
export function getGraphStats(): {
  totalEdges: number;
  totalPairs: number;
  topPairCount: number;
} {
  const topPairs = getTopPairs(2); // Pairs with at least 2 co-occurrences

  return {
    totalEdges: graphEdges.size,
    totalPairs: graphEdges.size,
    topPairCount: topPairs.length,
  };
}

/**
 * Clears the wallet graph (useful for testing).
 */
export function clearGraph(): void {
  graphEdges.clear();
  logger.debug('Wallet graph cleared');
}

