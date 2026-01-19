/**
 * Configuration Module
 * 
 * Loads and validates environment variables.
 * Provides centralized access to application configuration.
 */

import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

export interface AppConfig {
  port: number;
  mongoUri: string;
  redisUrl: string;
  solanaRpcUrl: string;
  solanaWsUrl: string;
  dexProgramIds: string[];
  geminiApiKey: string;
  geminiModel: string;

  telegramBotToken: string;
  telegramChatId: string;
  enableTelegramAlerts: boolean;
  heliusApiKey: string;
}

/**
 * Default DEX program IDs on Solana mainnet.
 * These can be overridden via environment variables if needed.
 */
const DEFAULT_DEX_PROGRAM_IDS = [
  // Raydium AMM
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8',
  // Raydium CLMM
  'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK',
  // Orca Whirlpools
  'whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc',
  // Orca Swap V2
  '9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP',
];

/**
 * Loads configuration from environment variables.
 * Provides defaults where appropriate.
 * Validates required Solana URLs and fails if missing.
 */
export function loadConfig(): AppConfig {
  const solanaRpcUrl = process.env.SOLANA_RPC_URL;
  const solanaWsUrl = process.env.SOLANA_WS_URL;

  if (!solanaRpcUrl) {
    throw new Error('SOLANA_RPC_URL environment variable is required');
  }

  if (!solanaWsUrl) {
    throw new Error('SOLANA_WS_URL environment variable is required');
  }

  // Allow DEX program IDs to be overridden via env (comma-separated)
  const dexProgramIdsEnv = process.env.DEX_PROGRAM_IDS;
  const dexProgramIds = dexProgramIdsEnv
    ? dexProgramIdsEnv.split(',').map(id => id.trim()).filter(id => id.length > 0)
    : DEFAULT_DEX_PROGRAM_IDS;

  // Extract API Key from RPC URL (Helius/QuickNode usually put it in query param or path)
  // e.g. https://mainnet.helius-rpc.com/?api-key=XYZ
  let heliusApiKey = process.env.HELIUS_API_KEY || '';

  if (!heliusApiKey && solanaRpcUrl.includes('api-key=')) {
    try {
      const urlObj = new URL(solanaRpcUrl);
      heliusApiKey = urlObj.searchParams.get('api-key') || '';
    } catch (e) {
      // ignore invalid URL
    }
  }

  const config: AppConfig = {
    port: parseInt(process.env.PORT || '3000', 10),
    mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/cryptobot',
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    solanaRpcUrl,
    solanaWsUrl,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
    dexProgramIds,
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
    enableTelegramAlerts: process.env.ENABLE_TELEGRAM_ALERTS === 'true',
    heliusApiKey,
  };

  return config;
}

/**
 * Gets the application configuration.
 * Singleton pattern - configuration is loaded once.
 */
let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}

/**
 * Initializes the configuration module.
 * Loads and validates environment variables.
 */
export function init(): void {
  getConfig();
  console.log('✓ Config loaded');
  console.log('Telegram enabled:', getConfig().enableTelegramAlerts);
  console.log('Telegram chat id:', getConfig().telegramChatId);

}



