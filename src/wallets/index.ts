/**
 * Wallets Module
 * 
 * Phase 5: Wallet extraction and intelligence with classification.
 */

import logger from '../logger';

// Export wallet extraction
export { extractWallets } from './walletExtractor';

// Export wallet store
export {
  updateWalletProfile,
  getWalletProfile,
  updateWalletProfiles,
  updateWalletStatsForTransaction,
  updateWalletStatsForTransactions,
  getWalletStats,
  getStoreStats,
  getWalletStore,
  clearStore,
  type WalletProfile,
  type WalletStats,
  type WalletType,
} from './walletStore';

// Export wallet intelligence
export {
  classifyWallet,
  calculateConfidence,
  updateWalletStats,
  getWalletTypeCounts,
} from './walletIntelligence';

/**
 * Initializes the wallets module.
 * Phase 4: Wallet extraction and profiling ready.
 */
export async function init(): Promise<void> {
  logger.info('Wallets module initialized');
}

