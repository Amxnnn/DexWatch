/**
 * Trade History Module
 * 
 * Tracks user trade intents (e.g. clicking "Buy" on Telegram).
 * Essential for analytics and potential future PnL tracking.
 */

import { getDb } from './mongo';
import logger from '../logger';

const COLLECTION_NAME = 'trade_history';

export interface TradeIntent {
    userId: string;
    tokenMint: string;
    amountSol: number;
    txHash?: string; // Filled if we were tracking on-chain execution, for now maybe just Intent ID
    timestamp: Date;
    status: 'CLICKED_BUY' | 'CONFIRMED' | 'CANCELLED';
}

/**
 * Logs a user's intent to trade.
 */
export async function logTradeIntent(userId: string, tokenMint: string, amountSol: number): Promise<boolean> {
    const db = getDb();
    if (!db) return false;

    try {
        const doc: TradeIntent = {
            userId,
            tokenMint,
            amountSol,
            timestamp: new Date(),
            status: 'CLICKED_BUY'
        };

        await db.collection(COLLECTION_NAME).insertOne(doc);
        return true;
    } catch (error) {
        logger.error('Failed to log trade intent', { userId, error });
        return false;
    }
}
