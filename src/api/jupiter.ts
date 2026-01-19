/**
 * Jupiter API Service
 * 
 * Interacts with Jupiter Aggregator v6 to get swap quotes.
 * Generates Deep Links for Phantom/Solflare to facilitate non-custodial signing.
 */

import fetch from 'node-fetch';
import logger from '../logger';

const JUP_API = 'https://quote-api.jup.ag/v6';
const SOL_MINT = 'So11111111111111111111111111111111111111112';

export interface JupiterQuote {
    inputMint: string;
    inAmount: string;
    outputMint: string;
    outAmount: string;
    otherAmountThreshold: string;
    swapMode: string;
    slippageBps: number;
    platformFee: any;
    priceImpactPct: string;
    routePlan: any[];
    contextSlot: number;
    timeTaken: number;
}

/**
 * Fetches a swap quote from Jupiter.
 * 
 * @param inputMint - Token to sell (default: SOL)
 * @param outputMint - Token to buy
 * @param amount - Amount in lamports (integer)
 * @param slippageBps - Slippage in basis points (default 100 = 1%)
 */
export async function getJupiterQuote(
    inputMint: string,
    outputMint: string,
    amount: number,
    slippageBps: number = 100
): Promise<JupiterQuote | null> {
    try {
        const url = `${JUP_API}/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps}`;
        const response = await fetch(url);

        if (!response.ok) {
            logger.warn(`Jupiter Quote failed: ${response.statusText}`);
            return null;
        }

        const data = (await response.json()) as JupiterQuote;
        return data;
    } catch (error) {
        logger.error('Error fetching Jupiter quote', { error });
        return null;
    }
}

/**
 * Generates a Phantom Deep Link or a Unified Link for the transaction.
 * Since we don't store keys, we can use Phantom's universal link format 
 * or generally just a URL that opens the app with the swap pre-filled 
 * IF the app supports it.
 * 
 * BETTER APPROACH FOR TELEGRAM:
 * Use Jupiter's official "Direct Link" format:
 * https://jup.ag/swap/{InputMint}-{OutputMint}?inAmount={Amount}
 * 
 * This opens the Jupiter UI with the swap ready (Non-Custodial, Safe).
 * Deep linking raw transactions is harder without an intermediary SDK 
 * and requires the user to trust the bot more. Using jup.ag is safest and easiest.
 */
export function getJupiterSwapUrl(
    inputMint: string,
    outputMint: string,
    amountUi: number // Amount in human-readable units (e.g. 0.5)
): string {
    // Determine input symbol for cleaner URL if possible, but mints are safer
    // e.g. https://jup.ag/swap/SOL-EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v?inAmount=0.5

    // We typically buy with SOL
    const from = inputMint === SOL_MINT ? 'SOL' : inputMint;

    return `https://jup.ag/swap/${from}-${outputMint}?inAmount=${amountUi}`;
}

/**
 * (Advanced) If we wanted to generate a transaction usage, we would need 
 * to fetch /swap instructions and then encode it. 
 * For this phase, the direct jup.ag link is robust and satisfies "One Click" context 
 * (One Click -> Opens Swap UI).
 */
