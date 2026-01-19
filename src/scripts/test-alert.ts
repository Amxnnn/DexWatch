
/**
 * Test Script: Manual Telegram Alert
 * 
 * Usage: npx ts-node src/scripts/test-alert.ts
 */

import { sendTelegramAlert } from '../alerts/telegramAlert';
import { init as initConfig } from '../config';


async function main() {
    console.log('--- Starting Manual Alert Test ---');

    // 1. Initialize Config (loads .env)
    initConfig();

    console.log('Sending test alert...');

    try {
        await sendTelegramAlert({
            tokenName: 'Test Token',
            tokenSymbol: 'TEST',
            tokenAddress: 'So11111111111111111111111111111111111111112',
            txHash: '4pzG....TestHash',
            type: 'BUY',
            amountTraded: '123.45 SOL', // Explicitly simulate large trade
            usdValue: '$25,000',
            liquidity: '$500K',
            marketCap: '$1.2M',
            tokenAge: '3 days',
            volume24h: '$500K',
            dexName: 'Raydium',
            strategyName: 'Test Strategy',
            entryPrice: '$1.00',
            targetPrice: '$1.20',
            stopLoss: '$0.90',
            aiConfidence: 0.95,
            imageUrl: 'https://dd.dexscreener.com/ds-data/tokens/solana/So11111111111111111111111111111111111111112.png',
            smartWalletsCount: 2,
            walletConfidence: 0.95,
            signalStrength: 'HIGH', // Force HIGH to bypass filters
            riskLevel: 'LOW',
            antiFomoStatus: 'Manual Test passed',
            antiFomoAllowed: true,
            walletAddress: 'TestWallet...123',
            walletType: 'WHALE',
            walletTxCount: 55,
            riskScore: 2,
            explanation: 'Manual Test passed'
        });

        console.log('Alert function executed. Check your Telegram/Logs.');
    } catch (error) {
        console.error('Test failed:', error);
    }
}

main().catch(console.error);
