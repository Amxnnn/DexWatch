/**
 * Signal Classifier Module
 * 
 * Phase 7: AI-based signal classification using Google Gemini API.
 * Generates signal strength and human-readable explanations for DEX transactions.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { getConfig } from '../config';
import logger from '../logger';
import { TokenData } from '../api/tokenData';

export interface SignalResult {
  strength: 'HIGH' | 'MEDIUM' | 'LOW';
  explanation: string;
  strategyName: string;
  entry: string;
  target: string;
  stopLoss: string;
  confidenceScore: number;
  riskScore: number; // 0-10
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface SignalInput {
  walletType: string;
  confidence: number;
  dexPrograms: string[];
  txCount: number;
  tokenData?: TokenData;
}

let geminiClient: GoogleGenerativeAI | null = null;
const AI_TIMEOUT_MS = 8000; // Increased timeout for detailed analysis

/**
 * Initializes Gemini client.
 */
function getGeminiClient(): GoogleGenerativeAI | null {
  if (geminiClient) {
    return geminiClient;
  }

  const config = getConfig();

  if (!config.geminiApiKey) {
    logger.warn('GEMINI_API_KEY not set - AI classification will use fallback rules');
    return null;
  }

  try {
    geminiClient = new GoogleGenerativeAI(config.geminiApiKey);
    return geminiClient;
  } catch (error) {
    logger.error('Failed to initialize Gemini client', { error });
    return null;
  }
}

/**
 * Helper to parse currency strings like "$1.23M" to numbers.
 */
function parseCurrency(value: string | undefined): number {
  if (!value) return 0;
  const multiplier = value.endsWith('B') ? 1e9 : value.endsWith('M') ? 1e6 : value.endsWith('K') ? 1e3 : 1;
  const num = parseFloat(value.replace(/[^0-9.]/g, ''));
  return num * multiplier;
}

/**
 * Deterministic Risk Score Calculation
 */
function calculateRiskScore(input: SignalInput): { score: number, level: 'LOW' | 'MEDIUM' | 'HIGH' } {
  let score = 5; // Start at Medium risk

  // 1. Wallet Confidence Impact
  if (input.confidence > 0.8) score -= 2; // Lower risk
  else if (input.confidence < 0.4) score += 2; // Higher risk

  // 2. Wallet Type Impact
  if (input.walletType === 'WHALE') score -= 1;
  if (input.walletType === 'SMART') score -= 1.5;

  // 3. Token Liquidity Impact (if available)
  if (input.tokenData) {
    const liq = parseCurrency(input.tokenData.liquidity);
    if (liq < 5000) score += 3; // Very low liquidity -> High Risk
    else if (liq < 50000) score += 1;
    else if (liq > 500000) score -= 1;

    // Volume Impact
    const vol = parseCurrency(input.tokenData.volume24h);
    if (vol < 1000) score += 2;
  }

  // Clamp score 1-10
  score = Math.max(1, Math.min(10, score));

  let level: 'LOW' | 'MEDIUM' | 'HIGH' = 'MEDIUM';
  if (score <= 3) level = 'LOW';
  else if (score >= 7) level = 'HIGH';

  return { score, level };
}

/**
 * Fallback classification rules when AI is unavailable.
 */
function fallbackClassification(input: SignalInput): SignalResult {
  const { walletType, confidence } = input;
  let strength: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
  let explanation = 'New or low-activity wallet';

  if ((walletType === 'WHALE' || walletType === 'SMART') && confidence > 0.6) {
    strength = 'HIGH';
    explanation = walletType === 'WHALE' ? 'High-volume wallet history' : 'Smart wallet pattern';
  } else if (confidence >= 0.3) {
    strength = 'MEDIUM';
    explanation = 'Moderate wallet pattern';
  }

  const risk = calculateRiskScore(input);

  // Simple heuristic targets
  const currentPrice = input.tokenData ? parseCurrency(input.tokenData.priceUsd) : 0;
  const priceDisplay = input.tokenData?.priceUsd || 'Market';

  return {
    strength,
    explanation,
    strategyName: strength === 'HIGH' ? 'Momentum Spike' : 'Retail Noise',
    entry: priceDisplay,
    target: currentPrice > 0 ? (currentPrice * 1.25).toFixed(6) : '+25%',
    stopLoss: currentPrice > 0 ? (currentPrice * 0.85).toFixed(6) : '-15%',
    confidenceScore: confidence * 100,
    riskScore: risk.score,
    riskLevel: risk.level
  };
}

function createTimeoutPromise<T>(ms: number): Promise<T> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Operation timed out after ${ms}ms`)), ms);
  });
}

/**
 * Classifies signal strength using Gemini AI.
 */
export async function classifySignal(input: SignalInput): Promise<SignalResult> {
  const client = getGeminiClient();

  if (!client) {
    return fallbackClassification(input);
  }

  const config = getConfig();
  const risk = calculateRiskScore(input);

  // Updated Prompt for Pro Trader Strategy AI
  const systemPrompt = `You are a professional crypto trading analyst.
Analyze the transaction data and generate a PRO TRADER ALERT.

Classify into one of these strategies:
- Whale Accumulation (High volume buy by Whale)
- Smart Money Breakout (Smart wallet buying with momentum)
- Liquidity Sweep (Buying into dips)
- Momentum Spike (High activity/volume)
- Retail Noise (Low confidence, ignore or mark LOW)

Determine Entry, Targets (TP1, TP2), and Stop Loss prices based on the provided Current Price.
If Current Price is unknown, use percentages.

Return ONLY raw JSON. No markdown.
Schema:
{
  "strength": "HIGH" | "MEDIUM" | "LOW",
  "explanation": "Professional reasoning (under 15 words)",
  "strategyName": "Strategy Name",
  "entry": "Price or Range",
  "target": "Price or Levels",
  "stopLoss": "Price or Level",
  "confidenceScore": number (0-100)
}`;

  const priceInfo = input.tokenData
    ? `Token: ${input.tokenData.symbol}
       Price: ${input.tokenData.priceUsd}
       Liquidity: ${input.tokenData.liquidity}
       Volume: ${input.tokenData.volume24h}
       MC: ${input.tokenData.marketCap}`
    : "Token Data: Not available (estimate based on pattern)";

  const userPrompt = `Wallet Type: ${input.walletType}
Wallet Confidence: ${input.confidence}
DEX: ${input.dexPrograms.join(', ')}
Tx History: ${input.txCount}
${priceInfo}
Risk Score: ${risk.score}/10`;

  try {
    const model = client.getGenerativeModel({
      model: config.geminiModel,
      generationConfig: {
        temperature: 0.2, // Lower temperature to be precise
        maxOutputTokens: 250,
      },
    });

    const aiRequest = model.generateContent({
      contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
    });

    const response = await Promise.race([
      aiRequest,
      createTimeoutPromise<any>(AI_TIMEOUT_MS),
    ]);

    const responseText = response.response.text();
    // Clean code blocks if present
    const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();

    let parsed: any;
    try {
      parsed = JSON.parse(cleanJson);
    } catch (e) {
      // AI sometimes returns text outside json, try to find { }
      const match = cleanJson.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]);
      else throw e;
    }

    return {
      strength: parsed.strength?.toUpperCase() || 'LOW',
      explanation: parsed.explanation || 'Analyzed by AI',
      strategyName: parsed.strategyName || 'Algorithmic',
      entry: parsed.entry || (input.tokenData?.priceUsd || 'Market'),
      target: parsed.target || 'TBD',
      stopLoss: parsed.stopLoss || 'TBD',
      confidenceScore: parsed.confidenceScore || 50,
      riskScore: risk.score,
      riskLevel: risk.level
    };
  } catch (error) {
    logger.warn('AI Analysis failed, using fallback', { error: String(error) });
    return fallbackClassification(input);
  }
}
