import fetch from 'node-fetch';
import { getConfig } from '../config';
import logger from '../logger';

export async function sendTelegramAlert(input: {
  txHash: string;
  signalStrength: 'HIGH' | 'MEDIUM' | 'LOW';
  explanation: string;
  reason: string;
}) {
  const config = getConfig();

  if (!config.enableTelegramAlerts) return;
  if (!config.telegramBotToken || !config.telegramChatId) {
    logger.warn('Telegram config missing');
    return;
  }

  if (input.signalStrength !== 'HIGH') return;

  const message = `
🚨 *On-Chain Alert*

*Signal:* ${input.signalStrength}
*Reason:* ${input.explanation}

*Anti-FOMO:* ${input.reason}

🔗 https://solscan.io/tx/${input.txHash}
`.trim();

  const url = `https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: config.telegramChatId,
      text: message,
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(err);
  }

  logger.info('[TELEGRAM][ALERT_SENT]', { txHash: input.txHash });
}
