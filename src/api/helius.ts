/**
 * Helius API Service
 * 
 * Fetches enhanced transaction data from Helius to accurately identify
 * token swaps, amounts, and DEX sources.
 */

import fetch from 'node-fetch';
import { getConfig } from '../config';
import logger from '../logger';

export interface HeliusTokenTransfer {
    fromUserAccount: string;
    toUserAccount: string;
    amount: number;
    mint: string;
    tokenStandard: string;
}

export interface HeliusNativeTransfer {
    fromUserAccount: string;
    toUserAccount: string;
    amount: number;
}

export interface HeliusTransaction {
    description: string;
    type: string;
    source: string;
    fee: number;
    feePayer: string;
    signature: string;
    slot: number;
    timestamp: number;
    tokenTransfers: HeliusTokenTransfer[];
    nativeTransfers: HeliusNativeTransfer[];
    accountData: any[];
    transactionError: any;
    instructions: any[];
    events: any;
}

export interface ParsedSwapDetails {
    tokenMint: string;
    type: 'BUY' | 'SELL';
    amountToken: number;
    amountSol: number;
    dexName: string;
    valid: boolean;
}

const HELIUS_API_URL = 'https://api.helius.xyz/v0/transactions';

/**
 * Fetches enhanced transaction details from Helius.
 * 
 * @param signature - Transaction signature
 */
export async function fetchHeliusTransaction(signature: string): Promise<HeliusTransaction | null> {
    const config = getConfig();

    if (!config.heliusApiKey) {
        logger.debug('Helius API key missing, skipping enhanced parsing');
        return null;
    }

    try {
        const url = `${HELIUS_API_URL}?api-key=${config.heliusApiKey}`;

        // Helius expects POST for transaction parsing usually, but GET for parsed history?
        // Actually v0/transactions is POST with signatures array
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                transactions: [signature]
            })
        });

        if (!response.ok) {
            logger.warn(`Helius API failed: ${response.statusText}`);
            return null;
        }

        const json = (await response.json()) as HeliusTransaction[];

        if (!json || json.length === 0) {
            return null;
        }

        return json[0];

    } catch (error) {
        logger.error('Error fetching Helius transaction', {
            signature,
            error: error instanceof Error ? error.message : String(error)
        });
        return null;
    }
}

/**
 * Parses a Helius transaction to extract swap details.
 * Determines if it's a Buy or Sell and amounts.
 * 
 * @param tx - Helius Enhanced Transaction
 * @param walletAddress - The wallet address we are tracking (optional)
 */
export function parseHeliusSwap(tx: HeliusTransaction): ParsedSwapDetails | null {
    if (!tx || !tx.tokenTransfers) return null;

    // We need at least one token transfer
    if (tx.tokenTransfers.length === 0) return null;

    // Identify SOL (Native) vs Token
    // Heuristic:
    // BUY: SOL Out (Native Transfer), Token In (Token Transfer to user)
    // SELL: Token Out (Token Transfer from user), SOL In (Native Transfer)

    let solAmount = 0;
    let tokenAmount = 0;
    let tokenMint = '';
    let type: 'BUY' | 'SELL' = 'BUY'; // Default

    // Find the interesting token (not WSOL)
    const WSOL_MINT = 'So11111111111111111111111111111111111111112';
    const tokenTransfer = tx.tokenTransfers.find(t => t.mint !== WSOL_MINT);

    if (!tokenTransfer) {
        // Maybe it's a WSOL swap? Unlikely for our use case but possible.
        return null;
    }

    tokenMint = tokenTransfer.mint;
    tokenAmount = tokenTransfer.amount;

    // Determine direction based on fee payer (usually the initiator)
    // Or check native transfers: 
    // If feePayer sends SOL -> likely BUY
    // If feePayer receives SOL -> likely SELL

    const feePayer = tx.feePayer;

    // Check if fee payer received Token
    const receivedToken = tx.tokenTransfers.some(t => t.toUserAccount === feePayer && t.mint === tokenMint);

    if (receivedToken) {
        type = 'BUY';
        // Estimate SOL spent (sum of native transfers from user)
        solAmount = tx.nativeTransfers
            .filter(t => t.fromUserAccount === feePayer)
            .reduce((acc, t) => acc + t.amount, 0) / 1e9; // Lamports to SOL
    } else {
        type = 'SELL';
        // Estimate SOL received
        solAmount = tx.nativeTransfers
            .filter(t => t.toUserAccount === feePayer)
            .reduce((acc, t) => acc + t.amount, 0) / 1e9;
    }

    return {
        tokenMint,
        type,
        amountToken: tokenAmount,
        amountSol: solAmount,
        dexName: tx.source || 'Unknown',
        valid: true
    };
}
