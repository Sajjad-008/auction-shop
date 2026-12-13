export interface FinePolicy {
  min: number;
  max: number;
}

export interface Fine {
  ratePercent: number;
  amount: number;
  suspend: boolean;
}

export const computeFine = (
  winningAmount: number,
  priorDefaults: number,
  policy: FinePolicy,
): Fine => {
  const ratePercent = priorDefaults <= 0 ? 10 : 20;
  const raw = Math.round((winningAmount * ratePercent) / 100);
  const bounded = Math.max(policy.min, Math.min(policy.max, raw));
  return {
    ratePercent,
    amount: Math.min(winningAmount, bounded),
    suspend: priorDefaults >= 2,
  };
};
