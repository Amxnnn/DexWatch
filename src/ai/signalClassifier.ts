/**
 * Signal Classifier Module
 * Phase 7 – Gemini-based signal classification (FAIL-SAFE)
 */

import { GoogleGenerativeAI } from '@google/generative-ai';

export type SignalStrength = 'HIGH' | 'MEDIUM' | 'LOW';

export interface SignalResult {
  strength: SignalStrength;
  explanation: string;
}

export interface SignalInput {
  walletType: string;
  confidence: number;
  dexPrograms: string[];
  txCount: number;
}

const GEMINI_TIMEOUT_MS = 2000;

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

const model = genAI
  ? genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    })
  : null;

/**
 * Main classifier
 */
export async function classifySignal(input: SignalInput): Promise<SignalResult> {
  // 🔹 Fallback if Gemini is not available
  if (!model) {
    return fallbackSignal(input);
  }

  try {
    const prompt = `
Wallet type: ${input.walletType}
Wallet confidence: ${input.confidence}
DEX programs: ${input.dexPrograms.join(', ')}
Wallet tx count: ${input.txCount}

Classify signal strength as HIGH, MEDIUM, or LOW.
Explain in one short sentence.
Respond ONLY in JSON:
{"strength":"HIGH|MEDIUM|LOW","explanation":"..."}
`;

    const result = await Promise.race([
      model.generateContent(prompt),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Gemini timeout')), GEMINI_TIMEOUT_MS)
      ),
    ]);

    const text = result.response.text();
    const parsed = JSON.parse(text);

    if (!parsed.strength || !parsed.explanation) {
      throw new Error('Invalid Gemini response');
    }

    return {
      strength: parsed.strength,
      explanation: parsed.explanation,
    };
  } catch (err) {
    return fallbackSignal(input);
  }
}

/**
 * Rule-based fallback (VERY IMPORTANT)
 */
function fallbackSignal(input: SignalInput): SignalResult {
  if (
    (input.walletType === 'WHALE' || input.walletType === 'SMART') &&
    input.confidence >= 0.6 &&
    input.txCount >= 3
  ) {
    return {
      strength: 'HIGH',
      explanation: 'High-confidence smart wallet activity',
    };
  }

  if (input.confidence >= 0.3) {
    return {
      strength: 'MEDIUM',
      explanation: 'Moderate on-chain activity',
    };
  }

  return {
    strength: 'LOW',
    explanation: 'Low-confidence or early activity',
  };
}
