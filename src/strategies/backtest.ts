/**
 * Backtesting Engine
 * 
 * Simulates how a strategy would have performed based on 
 * historical signals or a mock dataset.
 */

import { UserStrategy } from './strategyStore';

export interface BacktestResult {
    strategyName: string;
    totalSignals: number;
    matches: number;
    simulatedWinRate: string; // e.g. "65%"
    estimatedPnL: string;     // e.g. "+15.2 SOL"
}

/**
 * Runs a backtest for a given strategy.
 * currently uses MOCK historical data as we build up real history.
 */
export async function backtestStrategy(strategy: UserStrategy): Promise<BacktestResult> {
    // Mock Data: Past 50 Signals
    // In reality, this would query a 'signals_history' collection.
    const mockHistory = [
        { type: 'SMART', confidence: 95, liquidity: 50000, outcome: 'WIN' },
        { type: 'WHALE', confidence: 80, liquidity: 1000000, outcome: 'WIN' },
        { type: 'FRESH', confidence: 40, liquidity: 5000, outcome: 'LOSS' },
        { type: 'SMART', confidence: 88, liquidity: 20000, outcome: 'WIN' },
        { type: 'UNKNOWN', confidence: 20, liquidity: 1000, outcome: 'LOSS' },
        // ... generate more logically
    ];

    // Repeat mock data to simulate volume
    const history = Array(10).fill(mockHistory).flat();

    let matches = 0;
    let wins = 0;
    let losses = 0;

    for (const signal of history) {
        // Check Rules
        if (signal.confidence < strategy.rules.minConfidence) continue;
        if (signal.liquidity < strategy.rules.minLiquidityUsd) continue;
        if (!strategy.rules.allowedWalletTypes.includes(signal.type)) continue;

        // Match found
        matches++;
        if (signal.outcome === 'WIN') wins++;
        else losses++;
    }

    const total = wins + losses;
    const winRate = total > 0 ? (wins / total * 100).toFixed(1) : '0.0';

    // Simple PnL: Assume 1 SOL bet per trade, 20% gain on win, 10% loss on loss?
    // Simply: Win +0.2 SOL, Loss -0.1 SOL
    const pnl = (wins * 0.2) - (losses * 0.1);

    return {
        strategyName: strategy.name,
        totalSignals: history.length,
        matches,
        simulatedWinRate: `${winRate}%`,
        estimatedPnL: `${pnl > 0 ? '+' : ''}${pnl.toFixed(2)} SOL`
    };
}
