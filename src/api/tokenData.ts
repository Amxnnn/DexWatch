/**
 * Token Data API Module
 * 
 * Fetches real-time token information from DexScreener API.
 * Uses Redis for caching to respect rate limits and improve performance.
 */

import fetch from 'node-fetch';
import logger from '../logger';
import { getClient, isAvailable } from '../db/redis';

export interface TokenData {
    name: string;
    symbol: string;
    priceUsd: string;
    volume24h: string;
    liquidity: string;
    marketCap: string;
    fdv: string;
    pairAddress: string;
    age: string; // approximate based on pair creation
    url: string;
    imageUrl?: string;
    dexId?: string; // e.g., 'raydium', 'orca'
    priceChange?: {
        m5: number;
        h1: number;
        h6: number;
        h24: number;
    };
    txns?: {
        m5: { buys: number; sells: number };
        h1: { buys: number; sells: number };
        h24: { buys: number; sells: number };
    };
}

const CACHE_TTL_SEC = 60; // 1 minute cache
const CACHE_PREFIX = 'token:data:';

/**
 * Formats a number as a currency string.
 */
function formatCurrency(value: number): string {
    if (value >= 1_000_000_000) {
        return `$${(value / 1_000_000_000).toFixed(2)}B`;
    }
    if (value >= 1_000_000) {
        return `$${(value / 1_000_000).toFixed(2)}M`;
    }
    if (value >= 1_000) {
        return `$${(value / 1_000).toFixed(1)}K`;
    }
    return `$${value.toFixed(4)}`;
}

/**
 * Fetches token data from DexScreener with Redis caching.
 * 
 * @param tokenAddress - The contract address of the token (CA)
 */
export async function fetchTokenData(tokenAddress: string): Promise<TokenData | null> {
    // 1. Try Cache (Redis)
    if (isAvailable()) {
        try {
            const client = getClient();
            if (client) {
                const cached = await client.get(`${CACHE_PREFIX}${tokenAddress}`);
                if (cached) {
                    return JSON.parse(cached);
                }
            }
        } catch (error) {
            logger.warn('Redis cache get failed', { error: (error as Error).message });
        }
    }

    try {
        // 2. Fetch from API
        const url = `https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`;
        const response = await fetch(url);

        if (!response.ok) {
            logger.warn(`DexScreener API failed: ${response.statusText}`);
            return null;
        }

        const json = (await response.json()) as any;

        if (!json.pairs || json.pairs.length === 0) {
            logger.info('No pairs found on DexScreener for token', { tokenAddress });
            return null;
        }

        // Sort pairs by liquidity to find the main one
        const pairs = json.pairs.sort((a: any, b: any) => b.liquidity?.usd - a.liquidity?.usd);
        const mainPair = pairs[0];

        const data: TokenData = {
            name: mainPair.baseToken.name,
            symbol: mainPair.baseToken.symbol,
            priceUsd: formatCurrency(parseFloat(mainPair.priceUsd)),
            volume24h: formatCurrency(mainPair.volume.h24),
            liquidity: formatCurrency(mainPair.liquidity.usd),
            marketCap: formatCurrency(mainPair.fdv),
            fdv: formatCurrency(mainPair.fdv),
            pairAddress: mainPair.pairAddress,
            age: new Date(mainPair.pairCreatedAt).toLocaleDateString(),
            url: mainPair.url,
            imageUrl: mainPair.info?.imageUrl,
            dexId: mainPair.dexId,
            priceChange: {
                m5: mainPair.priceChange?.m5 || 0,
                h1: mainPair.priceChange?.h1 || 0,
                h6: mainPair.priceChange?.h6 || 0,
                h24: mainPair.priceChange?.h24 || 0,
            },
            txns: {
                m5: { buys: mainPair.txns?.m5?.buys || 0, sells: mainPair.txns?.m5?.sells || 0 },
                h1: { buys: mainPair.txns?.h1?.buys || 0, sells: mainPair.txns?.h1?.sells || 0 },
                h24: { buys: mainPair.txns?.h24?.buys || 0, sells: mainPair.txns?.h24?.sells || 0 },
            }
        };

        // 3. Save to Cache (Redis)
        if (isAvailable()) {
            try {
                const client = getClient();
                if (client) {
                    await client.set(
                        `${CACHE_PREFIX}${tokenAddress}`,
                        JSON.stringify(data),
                        { EX: CACHE_TTL_SEC }
                    );
                }
            } catch (error) {
                logger.warn('Redis cache set failed', { error: (error as Error).message });
            }
        }

        return data;

    } catch (error) {
        logger.error('Error fetching token data', {
            tokenAddress,
            error: error instanceof Error ? error.message : String(error)
        });
        return null;
    }
}
