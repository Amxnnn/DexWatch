/**
 * Transaction Types
 * 
 * Defines normalized transaction structures for internal use.
 * Phase 2: Normalized DEX transaction format.
 */

/**
 * Normalized transaction representation.
 * Raw blockchain data is transformed into this format for consistent processing.
 */
export interface NormalizedTransaction {
  txHash: string;
  walletAddresses: string[];
  programIds: string[];
  blockTime: number;
  rawLog: any;
}

