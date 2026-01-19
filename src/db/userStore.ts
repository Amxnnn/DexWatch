/**
 * User Store Module
 * 
 * Manages user data storage in MongoDB.
 * Stores Telegram ID -> Solana Wallet mapping.
 */

import { getDb } from './mongo';
import logger from '../logger';

const COLLECTION_NAME = 'users';

export interface User {
    telegramId: string;
    walletAddress: string; // Solana public key
    createdAt: Date;
    updatedAt: Date;
}

/**
 * Links a wallet address to a Telegram user.
 * Upserts the user record.
 */
export async function linkWallet(telegramId: string, walletAddress: string): Promise<boolean> {
    const db = getDb();
    if (!db) {
        logger.warn('MongoDB not connected, cannot link wallet');
        return false;
    }

    try {
        await db.collection(COLLECTION_NAME).updateOne(
            { telegramId },
            {
                $set: {
                    walletAddress,
                    updatedAt: new Date()
                },
                $setOnInsert: {
                    createdAt: new Date()
                }
            },
            { upsert: true }
        );
        return true;
    } catch (error) {
        logger.error('Failed to link wallet', { telegramId, error });
        return false;
    }
}

/**
 * Retrieves the wallet address for a given Telegram user.
 */
export async function getWallet(telegramId: string): Promise<string | null> {
    const db = getDb();
    if (!db) return null;

    try {
        const user = await db.collection(COLLECTION_NAME).findOne({ telegramId });
        return user ? (user as any).walletAddress : null;
    } catch (error) {
        logger.error('Failed to get wallet', { telegramId, error });
        return null;
    }
}

/**
 * Removes a wallet link for a Telegram user.
 */
export async function disconnectWallet(telegramId: string): Promise<boolean> {
    const db = getDb();
    if (!db) return false;

    try {
        const result = await db.collection(COLLECTION_NAME).deleteOne({ telegramId });
        return result.deletedCount > 0;
    } catch (error) {
        logger.error('Failed to disconnect wallet', { telegramId, error });
        return false;
    }
}
