/**
 * Transaction Filter Module
 * 
 * Phase 3: Eligibility filtering for DEX transactions.
 * Applies rules to determine if a transaction should be processed.
 */

import { NormalizedTransaction } from '../types/transaction';
import { getConfig } from '../config';
import logger from '../logger';

// ComputeBudget program ID - transactions with only this program are not meaningful DEX activity
const COMPUTE_BUDGET_PROGRAM_ID = 'ComputeBudget111111111111111111111111111111';

/**
 * Checks if a transaction is eligible for processing.
 * 
 * Eligibility rules:
 * 1. Must involve at least one known DEX program
 * 2. Must contain meaningful DEX activity (not just ComputeBudget)
 * 
 * @param tx - Normalized transaction to check
 * @returns true if eligible, false otherwise
 */
export function isEligibleTransaction(tx: NormalizedTransaction): boolean {
  const config = getConfig();

  // Rule 1: Must have at least one DEX program ID
  if (!tx.programIds || tx.programIds.length === 0) {
    if (process.env.DEBUG === 'true') {
      logger.debug('Transaction filtered: no program IDs', { txHash: tx.txHash });
    }
    return false;
  }

  // Rule 2: Must involve at least one known DEX program
  const hasDexProgram = tx.programIds.some(programId => 
    config.dexProgramIds.includes(programId)
  );

  if (!hasDexProgram) {
    if (process.env.DEBUG === 'true') {
      logger.debug('Transaction filtered: no DEX program', {
        txHash: tx.txHash,
        programIds: tx.programIds,
      });
    }
    return false;
  }

  // Rule 3: Must contain meaningful DEX activity
  // Filter out transactions where the only program is ComputeBudget
  const nonComputeBudgetPrograms = tx.programIds.filter(
    programId => programId !== COMPUTE_BUDGET_PROGRAM_ID
  );

  // Check if any non-ComputeBudget programs are DEX programs
  const hasNonComputeBudgetDexProgram = nonComputeBudgetPrograms.some(programId =>
    config.dexProgramIds.includes(programId)
  );

  if (!hasNonComputeBudgetDexProgram) {
    if (process.env.DEBUG === 'true') {
      logger.debug('Transaction filtered: ComputeBudget-only or no meaningful DEX activity', {
        txHash: tx.txHash,
        programIds: tx.programIds,
      });
    }
    return false;
  }

  // Transaction passed all eligibility checks
  return true;
}

