/**
 * AI Module
 * 
 * Handles AI-powered reasoning and analysis.
 * Phase 6: Signal classification with AI.
 */

import logger from '../logger';
import { getConfig } from '../config';

// Export signal classifier
export { classifySignal, type SignalResult, type SignalInput } from './signalClassifier';

/**
 * Initializes the AI module.
 * Phase 6: AI signal classification ready.
 */
export async function init(): Promise<void> {
  const config = getConfig();
  
  if (config.geminiApiKey) {
    logger.info(`AI module initialized with Google Gemini (model: ${config.geminiModel})`);
  } else {
    logger.info('AI module initialized (fallback mode - no API key)');
  }
}

/**
 * Cleans up AI resources gracefully.
 */
export async function cleanup(): Promise<void> {
  logger.info('Cleaning up AI resources...');
  // Cleanup logic will be implemented in later phases
}

