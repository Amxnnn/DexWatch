
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getConfig } from '../config';
import logger from '../logger';
import { TokenData } from '../api/tokenData';

export interface StrategyAnalysis {
    action: 'BUY' | 'WAIT' | 'AVOID';
    strategyName: string;
    pattern: string;
    entry: string;
    targets: string[];
    stopLoss: string;
    confidence: number;
    reasoning: string;
    timeframe: string; // e.g. "Scalp (15m)" or "Swing (4h)"
}

let geminiClient: GoogleGenerativeAI | null = null;

function getGeminiClient(): GoogleGenerativeAI | null {
    if (geminiClient) return geminiClient;
    const config = getConfig();
    if (!config.geminiApiKey) return null;
    try {
        geminiClient = new GoogleGenerativeAI(config.geminiApiKey);
        return geminiClient;
    } catch (error) {
        logger.error('Failed to init Gemini', { error });
        return null;
    }
}

export async function analyzeTokenStrategy(token: TokenData): Promise<StrategyAnalysis> {
    const client = getGeminiClient();
    if (!client) {
        throw new Error('AI Client not available');
    }

    const config = getConfig();
    const model = client.getGenerativeModel({
        model: config.geminiModel || 'gemini-1.5-flash',
        generationConfig: { temperature: 0.4 }
    });

    const prompt = `
    You are an expert Crypto Technical Analyst. Analyze this token based on the provided market data.
    
    TOKEN: ${token.symbol} (${token.name})
    PRICE: ${token.priceUsd}
    LIQUIDITY: ${token.liquidity}
    MKT CAP: ${token.marketCap}
    FDV: ${token.fdv}
    
    PRICE CHANGES:
    5m: ${token.priceChange?.m5}%
    1h: ${token.priceChange?.h1}%
    6h: ${token.priceChange?.h6}%
    24h: ${token.priceChange?.h24}%
    
    TRANSACTIONS (Buys/Sells):
    5m: ${token.txns?.m5?.buys}/${token.txns?.m5?.sells}
    1h: ${token.txns?.h1?.buys}/${token.txns?.h1?.sells}
    24h: ${token.txns?.h24?.buys}/${token.txns?.h24?.sells}
    
    TASK:
    Identify the likely market structure and chart pattern based on these multiple timeframes.
    - If 5m is up, 1h is down -> Potential Reversal or Dead Cat Bounce?
    - If all green -> Strong Momentum / Breakout?
    - High volume (txns) + Price up -> Validated move.
    
    Generate a trading setup in JSON format ONLY.
    
    JSON SCHEMA:
    {
      "action": "BUY" | "WAIT" | "AVOID",
      "strategyName": "Name of the strategy (e.g. 'Momentum Breakout', 'Dip Reversal')",
      "pattern": "Likely Chart Pattern (e.g. 'Bull Flag', 'Double Bottom')",
      "entry": "Specific price or range (e.g. '$0.0012 - $0.0013')",
      "targets": ["Target 1", "Target 2"],
      "stopLoss": "Stop Loss Price",
      "confidence": number (0-100),
      "reasoning": "Concise analysis of why this setup was chosen (max 2 sentences)",
      "timeframe": "Recommended holding time (e.g. 'Scalp', 'Intraday')"
    }
  `;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
        return JSON.parse(cleanJson);
    } catch (error) {
        logger.error('Strategy Analysis Failed', { error });
        // Return a safe fallback
        return {
            action: 'WAIT',
            strategyName: 'Analysis Failed',
            pattern: 'Unknown',
            entry: 'N/A',
            targets: [],
            stopLoss: 'N/A',
            confidence: 0,
            reasoning: 'AI Service Temporarily Unavailable',
            timeframe: 'N/A'
        };
    }
}
