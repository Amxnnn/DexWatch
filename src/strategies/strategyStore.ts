/**
 * Strategy Store Module
 * 
 * Manages user-defined trading strategies.
 * Allows users to define criteria for alerts (e.g. only Whale wallets, min liquidity).
 */

import { getDb } from '../db/mongo';
import logger from '../logger';

const COLLECTION_NAME = 'strategies';

export interface StrategyRules {
    minConfidence: number;      // 0-100
    minLiquidityUsd: number;    // e.g. 10000
    allowedWalletTypes: string[]; // ['WHALE', 'SMART', 'FRESH']
    maxRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface UserStrategy {
    _id?: any;
    userId: string;
    name: string;
    rules: StrategyRules;
    isActive: boolean;
    createdAt: Date;
}

/**
 * Creates or updates a user strategy.
 */
export async function saveStrategy(userId: string, name: string, rules: StrategyRules): Promise<boolean> {
    const db = getDb();
    if (!db) return false;

    try {
        await db.collection(COLLECTION_NAME).updateOne(
            { userId, name },
            {
                $set: {
                    rules,
                    isActive: true, // Auto-activate on save/update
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
        logger.error('Failed to save strategy', { userId, name, error });
        return false;
    }
}

/**
 * Retrieves all strategies for a user.
 */
export async function getUserStrategies(userId: string): Promise<UserStrategy[]> {
    const db = getDb();
    if (!db) return [];

    try {
        const docs = await db.collection(COLLECTION_NAME).find({ userId }).toArray();
        return docs as unknown as UserStrategy[];
    } catch (error) {
        logger.error('Failed to get strategies', { userId, error });
        return [];
    }
}

/**
 * Gets a specific active strategy by name for checking.
 * (Or we could fetch all active strategies to check against signals)
 */
export async function getActiveStrategies(userId: string): Promise<UserStrategy[]> {
    const db = getDb();
    if (!db) return [];

    try {
        const docs = await db.collection(COLLECTION_NAME).find({ userId, isActive: true }).toArray();
        return docs as unknown as UserStrategy[];
    } catch (error) {
        logger.error('Failed to get active strategies', { userId, error });
        return [];
    }
}
