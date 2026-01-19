import TelegramBot from 'node-telegram-bot-api';
import { getConfig } from '../config';
import logger from '../logger';
import { linkWallet, getWallet, disconnectWallet } from '../db/userStore';
import { simulateTrade } from '../blockchain/simulation';
import { saveStrategy, getUserStrategies } from '../strategies/strategyStore';
import { backtestStrategy } from '../strategies/backtest';
import { logTradeIntent } from '../db/tradeHistory'; // Import History
import { PublicKey } from '@solana/web3.js';
import { broadcastSignal } from '../api/server';
import { analyzeTokenStrategy } from '../ai/strategyAnalyzer';
import { fetchTokenData } from '../api/tokenData';

// --- Types ---

export interface AlertData {
  tokenName: string;
  tokenSymbol: string;
  tokenAddress: string;
  txHash: string;
  type: 'BUY' | 'SELL';
  amountTraded: string;
  usdValue: string;
  liquidity: string;
  marketCap: string;
  tokenAge: string;

  volume24h: string;     // [NEW]
  dexName: string;       // [NEW]
  imageUrl?: string;     // [NEW]

  smartWalletsCount: number;
  walletConfidence: number;
  signalStrength: 'HIGH' | 'MEDIUM' | 'LOW';
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  riskScore: number; // [NEW] 0-10
  antiFomoStatus: string;
  antiFomoAllowed: boolean;

  // New Wallet Context
  walletAddress: string;
  walletType: string;
  walletTxCount: number;

  // AI Strategy Data
  strategyName: string;
  entryPrice: string;
  targetPrice: string;
  stopLoss: string;
  aiConfidence: number;
  explanation: string; // [NEW]
}

// --- Rate Limiter ---

class AlertRateLimiter {
  private lastAlertTime: number = 0;
  private minIntervalMs: number = 5000; // Reduced to 5s for Pro alerts to be faster

  canSend(): boolean {
    const now = Date.now();
    if (now - this.lastAlertTime >= this.minIntervalMs) {
      this.lastAlertTime = now;
      return true;
    }
    return false;
  }
}

const rateLimiter = new AlertRateLimiter();
let botInstance: TelegramBot | null = null;

// --- Helper Functions ---

function getBot(): TelegramBot | null {
  if (botInstance) return botInstance;
  const config = getConfig();
  if (!config.telegramBotToken) return null;

  botInstance = new TelegramBot(config.telegramBotToken, { polling: false });
  return botInstance;
}

function getRiskEmoji(level: 'LOW' | 'MEDIUM' | 'HIGH'): string {
  switch (level) {
    case 'LOW': return '🟢'; // Low risk is good
    case 'MEDIUM': return '⚠️';
    case 'HIGH': return '🔴';
    default: return '⚪';
  }
}

function escapeMarkdown(text: string): string {
  if (!text) return '';
  // Escaping all reserved characters for MarkdownV2
  return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, '\\$&');
}

// --- Main Alert Function ---

export async function sendTelegramAlert(data: AlertData) {
  const config = getConfig();
  if (!config.enableTelegramAlerts) return;
  if (!config.telegramChatId) {
    logger.warn('Telegram Chat ID missing');
    return;
  }

  if (!rateLimiter.canSend()) {
    logger.warn('[TELEGRAM] Rate limit hit, skipping alert', { txHash: data.txHash });
    return;
  }

  // Double check signal strength
  if (data.signalStrength !== 'HIGH' || !data.antiFomoAllowed) {
    return;
  }

  const bot = getBot();
  if (!bot) return;

  // Pro Trader Badge Logic
  const isProTrader = (data.walletType === 'SMART' || data.walletType === 'WHALE') &&
    data.aiConfidence >= 75 &&
    data.antiFomoAllowed;

  const header = isProTrader ? '🚨 *PRO TRADER ALERT*' : '🔔 *NEW SIGNAL*';
  const badge = isProTrader ? '🏆 *Pro Trader Signal*' : '';

  const riskEmoji = getRiskEmoji(data.riskLevel);
  const pairName = `${data.tokenSymbol} / SOL`;

  const message = `
${header}

${badge}

📊 *Signal:* ${data.signalStrength}
🧠 *Strategy:* ${data.strategyName}
🐋 *Wallet:* ${data.walletType}
💰 *Pair:* ${escapeMarkdown(pairName)}

📈 *Entry:* \`${escapeMarkdown(data.entryPrice)}\`
🎯 *Targets:* \`${escapeMarkdown(data.targetPrice)}\`
🛑 *Stop Loss:* \`${escapeMarkdown(data.stopLoss)}\`

⚠️ *Risk:* ${riskEmoji} ${data.riskLevel} \\(${data.riskScore}/10\\)
🔍 *Reason:* ${escapeMarkdown(data.explanation || 'AI Analysis Complete')}

*TOKEN METRICS*
💧 Liq: \`${escapeMarkdown(data.liquidity)}\`
📊 MC: \`${escapeMarkdown(data.marketCap)}\`
📈 Vol: \`${escapeMarkdown(data.volume24h)}\`
`.trim();

  const solscanUrl = `https://solscan.io/tx/${data.txHash}`;
  const chartUrl = `https://dexscreener.com/solana/${data.tokenAddress}`;

  // Inline Buttons as requested
  const keyboard = {
    inline_keyboard: [
      [
        { text: '📊 View Chart', url: chartUrl },
        { text: '🔍 View Tx', url: solscanUrl }
      ],
      [
        { text: '📋 Copy Token', callback_data: `copy_${data.tokenAddress}` },
        { text: '🚀 Quick Trade', callback_data: `trade_${data.tokenAddress}` }
      ],
      [
        { text: '🧠 Analyse Graph & Strategy', callback_data: `analyze_${data.tokenAddress}` }
      ]
    ]
  };

  const messageWithAddress = `${message}\n\n\`${escapeMarkdown(data.tokenAddress)}\``;

  try {
    if (data.imageUrl) {
      await bot.sendPhoto(config.telegramChatId, data.imageUrl, {
        caption: messageWithAddress,
        parse_mode: 'MarkdownV2',
        reply_markup: keyboard
      });
    } else {
      await bot.sendMessage(config.telegramChatId, messageWithAddress, {
        parse_mode: 'MarkdownV2',
        disable_web_page_preview: true,
        reply_markup: keyboard
      });
    }

    logger.info('[TELEGRAM][SENT]', { txHash: data.txHash, symbol: data.tokenSymbol, isPro: isProTrader });

    // Broadcast to Web Dashboard
    broadcastSignal(data);

  } catch (error) {
    logger.error('Failed to send Telegram alert', {
      error: error instanceof Error ? error.message : String(error)
    });
  }
}

// --- Initialization ---

/**
 * Initializes the Telegram Bot with polling enabled for interactive commands.
 * Handles /start command for health checks.
 */
export function initTelegramBot(): void {
  const config = getConfig();
  if (!config.telegramBotToken) {
    logger.warn('Telegram Bot Token not set, skipping initialization');
    return;
  }

  if (botInstance) {
    if ((botInstance as any)._polling) {
      logger.warn('Telegram bot already initialized with polling');
      return;
    }
  }

  try {
    botInstance = new TelegramBot(config.telegramBotToken, { polling: true });

    // Handle /start command
    botInstance.onText(/\/start/, (msg) => {
      const chatId = msg.chat.id;
      botInstance?.sendMessage(chatId, `
🤖 *Pro Trader Bot Active*

Waiting for high-confidence signals...

*Commands:*
/connect <address> - Link wallet for copy trading
/disconnect - Unlink wallet
/mywallet - Check status
/strategy create <name> - (Beta) Create custom strategy
`.trim(), { parse_mode: 'Markdown' });
    });

    // Handle /connect <wallet>
    botInstance.onText(/\/connect (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const walletAddress = match ? match[1] : null;

      if (!walletAddress) {
        botInstance?.sendMessage(chatId, 'Usage: /connect <wallet_address>');
        return;
      }

      try {
        new PublicKey(walletAddress); // Validate
      } catch (e) {
        botInstance?.sendMessage(chatId, '❌ Invalid Solana address.');
        return;
      }

      const success = await linkWallet(chatId.toString(), walletAddress);
      if (success) {
        botInstance?.sendMessage(chatId, `✅ Wallet linked: \`${walletAddress}\``, { parse_mode: 'Markdown' });
      } else {
        botInstance?.sendMessage(chatId, '❌ Failed to link wallet.');
      }
    });

    // Handle /disconnect
    botInstance.onText(/\/disconnect/, async (msg) => {
      const chatId = msg.chat.id;
      await disconnectWallet(chatId.toString());
      botInstance?.sendMessage(chatId, '✅ Wallet disconnected.');
    });

    // Handle /mywallet
    botInstance.onText(/\/mywallet/, async (msg) => {
      const chatId = msg.chat.id;
      const wallet = await getWallet(chatId.toString());
      if (wallet) {
        botInstance?.sendMessage(chatId, `👛 Linked: \`${wallet}\``, { parse_mode: 'Markdown' });
      } else {
        botInstance?.sendMessage(chatId, 'No wallet linked.');
      }
    });

    // Handle /strategy create (Simplified for Pro version)
    botInstance.onText(/\/strategy create (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const name = match ? match[1] : 'Default';
      // Fix: Add all required fields for StrategyRules
      await saveStrategy(chatId.toString(), name, {
        minConfidence: 80,
        allowedWalletTypes: ['SMART', 'WHALE'],
        minLiquidityUsd: 10000,
        maxRiskLevel: 'MEDIUM'
      });
      botInstance?.sendMessage(chatId, `✅ Strategy *${name}* created with PRO defaults.\n(Confidence > 80%, Smart/Whale only)`, { parse_mode: 'Markdown' });
    });

    // Handle /strategy list
    botInstance.onText(/\/strategy list/, async (msg) => {
      const chatId = msg.chat.id;
      const strats = await getUserStrategies(chatId.toString());

      if (strats.length === 0) {
        botInstance?.sendMessage(chatId, 'No strategies found. Use /strategy create <name>');
        return;
      }

      const list = strats.map(s => `🔹 *${s.name}* (${s.isActive ? 'Active' : 'Paused'})`).join('\n');
      botInstance?.sendMessage(chatId, `*Your Strategies:*\n\n${list}`, { parse_mode: 'Markdown' });
    });

    // Handle /backtest <name>
    botInstance.onText(/\/backtest (.+)/, async (msg, match) => {
      const chatId = msg.chat.id;
      const name = match ? match[1] : '';

      const strats = await getUserStrategies(chatId.toString());
      const target = strats.find(s => s.name === name);

      if (!target) {
        botInstance?.sendMessage(chatId, `❌ Strategy '${name}' not found.`);
        return;
      }

      botInstance?.sendMessage(chatId, '⏳ Running Pro Backtest...');
      const result = await backtestStrategy(target);

      botInstance?.sendMessage(chatId, `
📊 *Backtest Results: ${result.strategyName}*

🎯 Matches: \`${result.matches}/${result.totalSignals}\`
🏆 Win Rate: \`${result.simulatedWinRate}\`
💰 Est. PnL: \`${result.estimatedPnL}\`
`.trim(), { parse_mode: 'Markdown' });
    });

    // Handle Callback Queries (Buttons)
    botInstance.on('callback_query', async (query) => {
      const chatId = query.message?.chat.id;
      const data = query.data;

      if (!chatId || !data) return;

      if (data.startsWith('copy_')) {
        const addr = data.split('_')[1];
        botInstance?.answerCallbackQuery(query.id, { text: 'Address sent below' });
        botInstance?.sendMessage(chatId, `\`${addr}\``, { parse_mode: 'Markdown' });
      }
      else if (data.startsWith('trade_')) {
        const tokenAddress = data.split('_')[1];
        const userWallet = await getWallet(chatId.toString());

        if (!userWallet) {
          botInstance?.sendMessage(chatId, '⚠️ Link wallet first: /connect <address>');
          botInstance?.answerCallbackQuery(query.id);
          return;
        }

        logTradeIntent(chatId.toString(), tokenAddress, 1.0);
        botInstance?.sendMessage(chatId, `🔄 Simulating Pro Trade for ${tokenAddress}...`);
        await simulateTrade(tokenAddress, 1.0);
        botInstance?.answerCallbackQuery(query.id);
      }
      else if (data.startsWith('analyze_')) {
        const tokenAddress = data.split('_')[1];
        botInstance?.answerCallbackQuery(query.id, { text: '🔍 Analyzing market structure...' });
        const loadingMsg = await botInstance?.sendMessage(chatId, `⏳ **AI Analyzing Graph data for** \`${tokenAddress}\`...\n\nChecking price action, volume, and patterns across timeframes...`, { parse_mode: 'Markdown' });

        try {
          const tokenData = await fetchTokenData(tokenAddress);
          if (!tokenData) {
            botInstance?.editMessageText('❌ Failed to fetch latest token data.', { chat_id: chatId, message_id: loadingMsg?.message_id });
            return;
          }

          const analysis = await analyzeTokenStrategy(tokenData);

          const emoji = analysis.action === 'BUY' ? '🟢' : analysis.action === 'WAIT' ? '🟡' : '🔴';
          const report = `
${emoji} *AI STRATEGY REPORT*

📌 *Pattern:* ${analysis.pattern}
🧠 *Strategy:* ${analysis.strategyName}
🎯 *Confidence:* ${analysis.confidence}%

📉 *Entry:* \`${analysis.entry}\`
🎯 *Targets:* 
${analysis.targets.map(t => `• \`${t}\``).join('\n')}
🛑 *Stop Loss:* \`${analysis.stopLoss}\`

📝 *Reasoning:*
_${analysis.reasoning}_

⏳ *Timeframe:* ${analysis.timeframe}
`.trim();

          botInstance?.editMessageText(report, { chat_id: chatId, message_id: loadingMsg?.message_id, parse_mode: 'Markdown' });

        } catch (error) {
          logger.error('Analysis failed', { error });
          botInstance?.editMessageText('❌ AI Analysis failed. Please try again.', { chat_id: chatId, message_id: loadingMsg?.message_id });
        }
      }
    });

    // Error handling
    botInstance.on('polling_error', (error) => {
      const err = error as any;
      if (err.code !== 'EFATAL') {
        logger.debug(`Telegram polling error: ${err.code}`);
      } else {
        logger.error('Telegram fatal polling error', { error });
      }
    });

    logger.info('✓ Telegram Bot initialized (Polling enabled)');

  } catch (error) {
    logger.error('Failed to initialize Telegram bot', { error });
  }
}
