/**
 * Graph Module
 * 
 * Manages wallet relationship graphs and network analysis.
 * Phase 7: Wallet-to-wallet relationship graph.
 */

import logger from '../logger';

// Export wallet graph functions
export {
  updateGraph,
  getTopPairs,
  getGraphStats,
  clearGraph,
  type WalletEdge,
} from './walletGraph';

/**
 * Initializes the graph module.
 * Phase 7: Wallet graph ready.
 */
export async function init(): Promise<void> {
  logger.info('Graph module initialized');
}

/**
 * Closes graph resources gracefully.
 */
export async function close(): Promise<void> {
  logger.info('Closing graph resources...');
  // Graph is in-memory, no cleanup needed
}

