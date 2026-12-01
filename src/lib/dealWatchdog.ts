export const DEFAULT_PRICE_DROP_THRESHOLD = 15;

export function priceDropPercent(previousPrice: number, currentPrice: number): number {
  if (!Number.isFinite(previousPrice) || !Number.isFinite(currentPrice) || previousPrice <= 0 || currentPrice < 0 || currentPrice >= previousPrice) return 0;
  return Math.round(((previousPrice - currentPrice) / previousPrice) * 10000) / 100;
}

export function isSignificantPriceDrop(previousPrice: number, currentPrice: number, threshold = DEFAULT_PRICE_DROP_THRESHOLD): boolean {
  return priceDropPercent(previousPrice, currentPrice) >= Math.max(0, Math.min(100, threshold));
}

export function stockWatchdogKind(previous: boolean, current: boolean): "out_of_stock" | "back_in_stock" | null {
  if (previous === current) return null;
  return current ? "back_in_stock" : "out_of_stock";
}

export function normalizeDropThreshold(value: string | number | null | undefined): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_PRICE_DROP_THRESHOLD;
  return Math.max(0, Math.min(100, parsed));
}
