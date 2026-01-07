/**
 * Application Bootstrap
 * 
 * Main entry point for the crypto intelligence system.
 * Initializes all modules and handles graceful shutdown.
 */

import { init as initConfig } from './config';
import logger, { init as initLogger } from './logger';
import { init as initMongo, close as closeMongo } from './db/mongo';
import { init as initRedis, close as closeRedis } from './db/redis';
import { init as initSolana, initSolanaListener, close as closeSolana } from './blockchain/solana';
import { init as initScheduler, stop as stopScheduler } from './scheduler';
import { init as initAI, cleanup as cleanupAI } from './ai';
import { init as initGraph, close as closeGraph } from './graph';
import { init as initFilters } from './filters';
import { init as initWallets } from './wallets';
import { sendTelegramAlert } from './alerts/telegramAlert';

/**
 * Initializes all application modules in order.
 */
async function bootstrap(): Promise<void> {
  try {
    // 1. Load configuration
    initConfig();
    
    // 2. Initialize logger
    initLogger();
    
    // 3. Initialize database connections
    await initMongo();
    await initRedis();
    
    // 4. Initialize blockchain connection
    await initSolana();
    
    // 4a. Start Solana transaction listener (Phase 2)
    await initSolanaListener();
    
  
    // 6. Initialize feature modules
    await initScheduler();
    await initAI();
    await initGraph();
    await initFilters();
    await initWallets();
    
    logger.info('✓ System bootstrapped');
    
  }catch (error) {
    logger.error("Failed to bootstrap application", {
      error: error instanceof Error ? error.stack : JSON.stringify(error),
    });
    process.exit(1);
  }
  
}

/**
 * Gracefully shuts down all application modules.
 */
async function shutdown(): Promise<void> {
  logger.info('Shutting down gracefully...');
  
  try {
    // Close modules in reverse order
    await stopScheduler();
    await cleanupAI();
    await closeGraph();
    await closeSolana();
    await closeRedis();
    await closeMongo();
    
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error });
    process.exit(1);
  }
}

/**
 * Main application entry point.
 */
async function main(): Promise<void> {
  // Handle graceful shutdown
  process.on('SIGINT', () => {
    logger.info('Received SIGINT, shutting down...');
    shutdown();
  });
  
  process.on('SIGTERM', () => {
    logger.info('Received SIGTERM, shutting down...');
    shutdown();
  });
  
  // Handle uncaught errors
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', { promise, reason });
  });
  
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', { error });
    shutdown();
  });
  
  // Bootstrap the application
  await bootstrap();

  setTimeout(() => {
  sendTelegramAlert({
    txHash: 'TEST_TX_HASH',
    signalStrength: 'HIGH',
    explanation: 'Test alert – system working',
    reason: 'Manual test',
  });
}, 5000);
}

// Start the application
main().catch((error) => {
  logger.error('Fatal error in main:', { error });
  process.exit(1);
});

