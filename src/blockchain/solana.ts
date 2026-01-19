/**
 * Solana Blockchain Connection Module
 * 
 * Phase 2: Real-time transaction listener via WebSocket.
 * Detects and logs DEX swap transactions on Solana mainnet.
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { getConfig } from '../config';
import logger from '../logger';
import { NormalizedTransaction } from '../types/transaction';
import { isEligibleTransaction } from '../filters/transactionFilter';
import { isDuplicate } from '../filters/deduplicator';
import { extractWallets } from '../wallets/walletExtractor';
import { updateWalletStatsForTransactions, getWalletStore, getWalletStats } from '../wallets/walletStore';
import { getWalletTypeCounts } from '../wallets/walletIntelligence';
import { classifySignal, type SignalInput } from '../ai/signalClassifier';
import { fetchTokenData } from '../api/tokenData';
import { updateGraph, getTopPairs } from '../graph/walletGraph';
import { antiFomoCheck } from '../protection/antiFomo';
import { sendTelegramAlert } from '../alerts/telegramAlert';
import { fetchHeliusTransaction, parseHeliusSwap } from '../api/helius';

let connection: Connection | null = null;
let isListenerActive = false;
let reconnectTimeout: NodeJS.Timeout | null = null;
let logSubscriptionId: number | null = null;

const RECONNECT_DELAY_MS = 5000;
const MAX_RECONNECT_ATTEMPTS = 10;
let reconnectAttempts = 0;

// Phase 5: Wallet stats logging counter
let transactionCounter = 0;
const WALLET_STATS_LOG_INTERVAL = 50;

/**
 * Normalizes raw Solana transaction log data into internal format.
 */
function normalizeTransaction(
  signature: string,
  logMessages: string[],
  blockTime: number | null,
  accountKeys: string[]
): NormalizedTransaction {
  // Extract program IDs from log messages
  // Log messages often contain program invocations like "Program <id> invoke"
  const programIds = new Set<string>();

  for (const log of logMessages) {
    const programMatch = log.match(/Program (\w{32,44})/);
    if (programMatch) {
      programIds.add(programMatch[1]);
    }
  }

  // Extract wallet addresses from account keys (typically the first few accounts are signers/wallets)
  const walletAddresses = accountKeys.slice(0, Math.min(5, accountKeys.length));

  return {
    txHash: signature,
    walletAddresses,
    programIds: Array.from(programIds),
    blockTime: blockTime || Math.floor(Date.now() / 1000),
    rawLog: {
      logMessages,
      accountKeys,
    },
  };
}

/**
 * Fetches full transaction details to extract account keys.
 * Only called if we need wallet addresses (optional optimization).
 */
async function fetchTransactionDetails(signature: string): Promise<string[]> {
  if (!connection) {
    return [];
  }

  try {
    const tx = await connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });

    if (!tx || !tx.transaction) {
      return [];
    }

    // Extract account keys from transaction (handle both legacy and versioned messages)
    const message = tx.transaction.message;
    if ('accountKeys' in message) {
      // Legacy transaction
      return message.accountKeys.map((key: any) =>
        typeof key === 'string' ? key : key.pubkey.toBase58()
      );
    } else {
      // Versioned transaction - use getAccountKeys() method
      const accountKeys = message.getAccountKeys();
      return accountKeys.staticAccountKeys.map(key => key.toBase58());
    }
  } catch (error) {
    logger.debug(`Failed to fetch transaction details for ${signature}`, { error });
    return [];
  }
}

/**
 * Handles incoming transaction logs from Solana WebSocket.
 */
async function handleTransactionLog(
  signature: string,
  _slot: number,
  err: any,
  logs: string[] | undefined,
  blockTime: number | null | undefined
): Promise<void> {
  try {
    if (err) {
      // Transaction failed, skip it
      return;
    }

    if (!logs || logs.length === 0) {
      return;
    }

    // Extract program IDs from logs first to check if it's a DEX transaction
    const programIds = new Set<string>();
    for (const log of logs) {
      const programMatch = log.match(/Program (\w{32,44})/);
      if (programMatch) {
        programIds.add(programMatch[1]);
      }
    }

    const config = getConfig();

    // Quick check: does this transaction involve any DEX program?
    const involvesDexProgram = Array.from(programIds).some(id =>
      config.dexProgramIds.includes(id)
    );

    if (!involvesDexProgram) {
      return; // Not a DEX transaction, skip
    }

    // Fetch account keys for wallet addresses (optional - can be slow for high volume)
    const accountKeys = await fetchTransactionDetails(signature);

    const normalizedTx = normalizeTransaction(
      signature,
      logs,
      blockTime || null,
      accountKeys
    );

    // Phase 3: Apply filtering pipeline
    // Step 1: Check for duplicates
    const isDup = await isDuplicate(normalizedTx.txHash);
    if (isDup) {
      if (process.env.DEBUG === 'true') {
        logger.debug('Transaction filtered: duplicate', { txHash: normalizedTx.txHash });
      }
      return;
    }

    // Step 2: Check eligibility rules
    if (!isEligibleTransaction(normalizedTx)) {
      // Filtered out - already logged in filter function if DEBUG mode
      return;
    }

    // Phase 4: Extract wallets (best-effort, rate-limited)
    const extractedWallets = await extractWallets(normalizedTx.txHash);

    // Phase 5: Update wallet statistics with intelligence classification
    if (extractedWallets.length > 0) {
      // This is a DEX transaction, so isDexTransaction = true
      updateWalletStatsForTransactions(extractedWallets, normalizedTx.blockTime, true);

      // Update normalized transaction with extracted wallets
      normalizedTx.walletAddresses = extractedWallets;
    }

    // Phase 7: Update wallet relationship graph
    if (extractedWallets.length >= 2) {
      updateGraph(extractedWallets);
    }

    // Phase 6: AI signal classification (Pro Trader Pipeline)
    // Use the first wallet's stats for classification (or aggregate if multiple)
    if (extractedWallets.length > 0) {
      // Get stats for the primary wallet (first one, typically the fee payer)
      const primaryWalletStats = getWalletStats(extractedWallets[0]);

      if (primaryWalletStats) {

        // 🛑 STEP A: Early Pre-Filter (Smart Quota Management)
        // Optimization: Only use AI for High Value targets to avoid Rate Limits (429)
        // RETAIL: Only analyze if VERY high confidence (> 0.8)
        // SMART/WHALE: Always analyze
        if (primaryWalletStats.walletType === 'RETAIL' && primaryWalletStats.confidence < 0.8) {
          if (process.env.DEBUG === 'true') logger.debug('Skipping Retail Noise (Low Confidence)', { txHash: normalizedTx.txHash });
          return;
        }

        // 🔍 STEP B: Fetch Context Data (Token & Swap Details) using Helius & DexScreener
        let tokenMint = 'So11111111111111111111111111111111111111112'; // Default SOL
        let swapType: 'BUY' | 'SELL' = 'BUY';
        let amountTraded = '0';
        let dexName = 'Unknown DEX';
        let tokenData = null;

        try {
          // 1. Parse Transaction (Helius or Heuristic)
          // Try fetching from Helius first for accurate swap data
          try {
            const heliusTx = await fetchHeliusTransaction(normalizedTx.txHash);
            if (heliusTx) {
              const parsed = parseHeliusSwap(heliusTx);
              if (parsed) {
                tokenMint = parsed.tokenMint;
                swapType = parsed.type;
                amountTraded = `${parsed.amountToken.toLocaleString()} (${parsed.amountSol.toFixed(2)} SOL)`;
                dexName = parsed.dexName;
              }
            }
          } catch (hErr) {
            // Fallback to heuristic: Check log accounts
            if (normalizedTx.rawLog.accountKeys && normalizedTx.rawLog.accountKeys.length > 2) {
              tokenMint = normalizedTx.rawLog.accountKeys[normalizedTx.rawLog.accountKeys.length - 1];
            }
            // Try to guess DEX from program ID
            if (normalizedTx.programIds.length > 0) {
              const pid = normalizedTx.programIds[0];
              if (pid.startsWith('JUP')) dexName = 'Jupiter';
              else if (pid.startsWith('R')) dexName = 'Raydium';
              else if (pid.startsWith('whir')) dexName = 'Orca';
            }
          }

          // 2. Fetch Token Market Data (Price, Vol, Liq)
          // We need this for the AI to determine Targets/StopLoss
          tokenData = await fetchTokenData(tokenMint);
          if (tokenData && dexName === 'Unknown DEX' && tokenData.dexId) {
            dexName = tokenData.dexId.charAt(0).toUpperCase() + tokenData.dexId.slice(1);
          }

        } catch (dataErr) {
          logger.warn('Failed to fetch context data', { error: String(dataErr) });
        }

        // 🧠 STEP C: AI Classification with Full Context
        const signalInput: SignalInput = {
          walletType: primaryWalletStats.walletType,
          confidence: primaryWalletStats.confidence,
          dexPrograms: normalizedTx.programIds,
          txCount: primaryWalletStats.txCount,
          tokenData: tokenData || undefined
        };

        // Classify signal (async, non-blocking)
        classifySignal(signalInput)
          .then(async signal => {

            // 🔥 STEP D: Anti-FOMO Protection
            const antiFomoResult = antiFomoCheck({
              signalStrength: signal.strength,
              walletConfidence: primaryWalletStats.confidence,
              walletType: primaryWalletStats.walletType,
              graphDegree: extractedWallets.length >= 2 ? extractedWallets.length - 1 : 0,
              recentTxCount: primaryWalletStats.txCount,
            });

            logger.info('[AI][SIGNAL]', {
              txHash: normalizedTx.txHash,
              strength: signal.strength,
              strategy: signal.strategyName,
              risk: signal.riskLevel
            });

            // 🚫 Gate: Only proceed if Anti-FOMO allows or it's a High Quality signal
            // For Pro Alerts, we only alert on HIGH strength
            if (signal.strength !== 'HIGH' || !antiFomoResult.allowed) {
              return;
            }

            // 🚨 STEP E: Send Pro Trader Alert
            // We focus on the primary wallet that triggered the signal
            const triggeringWallet = extractedWallets[0] || 'Unknown';

            await sendTelegramAlert({
              tokenName: tokenData?.name || 'Unknown Token',
              tokenSymbol: tokenData?.symbol || 'TOKEN',
              tokenAddress: tokenMint,
              txHash: normalizedTx.txHash,
              type: swapType,
              amountTraded: amountTraded,
              usdValue: tokenData?.priceUsd || '???',
              liquidity: tokenData?.liquidity || 'Unknown',
              marketCap: tokenData?.marketCap || 'Unknown',
              tokenAge: tokenData?.age || 'Unknown',

              // Rich Data
              volume24h: tokenData?.volume24h || 'N/A',
              dexName: dexName,
              imageUrl: tokenData?.imageUrl,

              smartWalletsCount: extractedWallets.length,
              walletConfidence: signal.confidenceScore / 100, // Normalized
              signalStrength: signal.strength,

              // Risk Engine Results
              riskLevel: signal.riskLevel,
              riskScore: signal.riskScore,

              antiFomoStatus: antiFomoResult.reason,
              antiFomoAllowed: antiFomoResult.allowed,

              // Wallet Context
              walletAddress: triggeringWallet,
              walletType: primaryWalletStats.walletType,
              walletTxCount: primaryWalletStats.txCount,

              // AI Strategy & Trading Plan
              strategyName: signal.strategyName,
              entryPrice: signal.entry,
              targetPrice: signal.target,
              stopLoss: signal.stopLoss,
              explanation: signal.explanation,
              aiConfidence: signal.confidenceScore
            });

          })
          .catch(error => {
            logger.error('Failed to classify signal', {
              txHash: normalizedTx.txHash,
              error: error instanceof Error ? error.message : String(error),
            });
          });

      }
    }

    // Transaction passed all filters - log it
    logger.info('[SOLANA][DEX_TX][WALLETS]', {
      txHash: normalizedTx.txHash,
      walletCount: normalizedTx.walletAddresses.length,
      programs: normalizedTx.programIds,
      blockTime: normalizedTx.blockTime,
    });

    // Phase 5 & 7: Log wallet type counts and graph stats every N transactions
    transactionCounter += 1;
    if (transactionCounter >= WALLET_STATS_LOG_INTERVAL) {
      const walletStore = getWalletStore();
      const typeCounts = getWalletTypeCounts(walletStore);

      logger.info('[WALLET][STATS]', {
        walletTypeCounts: typeCounts,
        totalWallets: walletStore.size,
      });

      // Phase 7: Log top wallet pairs
      const topPairs = getTopPairs(2); // Pairs with at least 2 co-occurrences
      const topPairsForLog = topPairs.slice(0, 10).map(pair => ({
        walletA: pair.walletA,
        walletB: pair.walletB,
        count: pair.coOccurrenceCount,
      }));

      logger.info('[GRAPH][STATS]', {
        topPairs: topPairsForLog,
      });

      transactionCounter = 0; // Reset counter
    }

    // If debug mode is enabled, log full details including wallet addresses
    if (process.env.DEBUG === 'true') {
      logger.debug('Full transaction data with wallets', {
        transaction: normalizedTx,
        wallets: normalizedTx.walletAddresses,
      });
    }
  } catch (error) {
    logger.error('Error processing transaction log', {
      signature,
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

/**
 * Subscribes to Solana transaction logs via WebSocket.
 */
async function subscribeToLogs(): Promise<void> {
  if (!connection) {
    throw new Error('Solana connection not initialized');
  }

  const config = getConfig();

  try {
    // Subscribe to logs for all DEX programs
    // We use a filter that matches any of our DEX program IDs
    const subscriptionPromises = config.dexProgramIds.map(programId => {
      return connection!.onLogs(
        new PublicKey(programId),
        async (logs, context) => {
          // Handle asynchronously to avoid blocking the subscription
          // Note: Context doesn't have blockTime directly - will use current time if needed
          handleTransactionLog(
            logs.signature,
            context.slot,
            logs.err,
            logs.logs,
            null // blockTime not available in Context - will use current time in normalizeTransaction
          ).catch(error => {
            logger.error('Async error in transaction handler', { error, signature: logs.signature });
          });
        },
        'confirmed' // Subscribe to confirmed transactions
      );
    });

    // Wait for all subscriptions to be established
    const subscriptionIds = await Promise.all(subscriptionPromises);
    logSubscriptionId = subscriptionIds[0]; // Store first subscription ID for cleanup

    isListenerActive = true;
    reconnectAttempts = 0; // Reset reconnect attempts on successful connection

    logger.info(`Solana WebSocket listener active. Subscribed to ${config.dexProgramIds.length} DEX programs`);
    logger.info(`DEX Programs: ${config.dexProgramIds.join(', ')}`);
  } catch (error) {
    logger.error('Failed to subscribe to Solana logs', { error });
    throw error;
  }
}

/**
 * Attempts to reconnect the WebSocket connection with exponential backoff.
 */
export async function attemptReconnect(): Promise<void> {
  if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    logger.error('Max reconnect attempts reached. Stopping reconnection attempts.');
    return;
  }

  reconnectAttempts++;
  const delay = RECONNECT_DELAY_MS * reconnectAttempts;

  logger.warn(`Attempting to reconnect Solana WebSocket (attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS}) in ${delay}ms...`);

  reconnectTimeout = setTimeout(async () => {
    try {
      await initializeWebSocket();
    } catch (error) {
      logger.error('Reconnection failed', { error });
      attemptReconnect();
    }
  }, delay);
}

/**
 * Initializes the WebSocket connection (without subscribing to logs).
 */
async function initializeWebSocket(): Promise<void> {
  const config = getConfig();

  try {
    if (connection) {
      await close();
    }

    // ✅ MUST use HTTP RPC URL
    connection = new Connection(config.solanaRpcUrl, 'confirmed');

    logger.info('✓ Solana connection established (RPC + internal WebSocket)');
  } catch (error) {
    logger.error('Failed to initialize Solana connection', { error });
    throw error;
  }
}


/**
 * Initializes Solana blockchain connection.
 * Phase 2: Sets up WebSocket connection (listener started separately via initSolanaListener).
 */
export async function init(): Promise<void> {
  const config = getConfig();

  logger.info(`Initializing Solana connection (RPC: ${config.solanaRpcUrl}, WS: ${config.solanaWsUrl})`);

  // Initialize WebSocket connection (listener will be started separately)
  await initializeWebSocket();
}

/**
 * Initializes the Solana transaction listener.
 * Called separately from init() to allow sequential initialization.
 * Subscribes to DEX transaction logs via WebSocket.
 */
export async function initSolanaListener(): Promise<void> {
  if (isListenerActive) {
    logger.warn('Solana listener is already active');
    return;
  }

  if (!connection) {
    // If connection not initialized, initialize it first
    await initializeWebSocket();
  }

  await subscribeToLogs();
  logger.info('✓ Solana listener active');
}

/**
 * Gets the Solana connection instance.
 */
export function getConnection(): Connection | null {
  return connection;
}

/**
 * Checks if the listener is currently active.
 */
export function isActive(): boolean {
  return isListenerActive;
}

/**
 * Closes Solana connection gracefully.
 */
export async function close(): Promise<void> {
  isListenerActive = false;

  // Clear reconnect timeout if active
  if (reconnectTimeout) {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  if (connection && logSubscriptionId !== null) {
    try {
      // Remove all log subscriptions
      await connection.removeOnLogsListener(logSubscriptionId);
      logSubscriptionId = null;
      logger.info('Unsubscribed from Solana logs');
    } catch (error) {
      logger.error('Error unsubscribing from Solana logs', { error });
    }
  }

  if (connection) {
    logger.info('Closing Solana connection...');
    connection = null;
  }
}


