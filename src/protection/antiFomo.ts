/**
 * Anti-FOMO Protection Engine
 *
 * Phase 8: Filters hype-driven or low-confidence signals.
 * This layer decides whether a signal should be allowed or blocked.
 */

export interface AntiFomoInput {
  signalStrength: 'HIGH' | 'MEDIUM' | 'LOW';
  walletConfidence: number; // 0–1
  walletType: string; // UNKNOWN | RETAIL | SMART | WHALE
  graphDegree: number; // number of related wallets
  recentTxCount: number; // recent txs in short window
}

export interface AntiFomoResult {
  allowed: boolean;
  reason: string;
}

/**
 * Anti-FOMO decision function
 */
export function antiFomoCheck(input: AntiFomoInput): AntiFomoResult {
  const {
    signalStrength,
    walletConfidence,
    walletType,
    graphDegree,
    recentTxCount,
  } = input;

  // ❌ Hard blocks (protective by default)

  if (signalStrength === 'LOW') {
    return {
      allowed: false,
      reason: 'Blocked: low AI signal strength',
    };
  }

  if (walletConfidence < 0.3) {
    return {
      allowed: false,
      reason: 'Blocked: low confidence wallet',
    };
  }

  if (walletType === 'UNKNOWN') {
    return {
      allowed: false,
      reason: 'Blocked: unknown wallet profile',
    };
  }

  if (recentTxCount <= 1) {
    return {
      allowed: false,
      reason: 'Blocked: single transaction noise',
    };
  }

  // ✅ Strong allow conditions

  if (
    signalStrength === 'HIGH' &&
    walletConfidence > 0.6 &&
    (walletType === 'SMART' || walletType === 'WHALE') &&
    (graphDegree >= 1 || recentTxCount >= 3)
  ) {
    return {
      allowed: true,
      reason: 'Allowed: repeated high-confidence smart activity',
    };
  }

  // ⚠️ Default conservative block

  return {
    allowed: false,
    reason: 'Blocked: insufficient conviction signals',
  };
}
