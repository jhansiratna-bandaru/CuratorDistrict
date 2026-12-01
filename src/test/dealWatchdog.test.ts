import { describe, expect, it } from "vitest";
import { isSignificantPriceDrop, normalizeDropThreshold, priceDropPercent, stockWatchdogKind } from "@/lib/dealWatchdog";

describe("Amazon deal watchdog rules", () => {
  it("flags a $100 to $85 price change at the default 15% threshold", () => {
    expect(priceDropPercent(100, 85)).toBe(15);
    expect(isSignificantPriceDrop(100, 85)).toBe(true);
  });

  it("does not flag a $100 to $86 change at the default 15% threshold", () => {
    expect(isSignificantPriceDrop(100, 86)).toBe(false);
  });

  it("never flags price increases or invalid missing prices", () => {
    expect(isSignificantPriceDrop(85, 100)).toBe(false);
    expect(isSignificantPriceDrop(0, 0)).toBe(false);
    expect(priceDropPercent(Number.NaN, 10)).toBe(0);
  });

  it("distinguishes stockouts, restocks, and unchanged availability", () => {
    expect(stockWatchdogKind(true, false)).toBe("out_of_stock");
    expect(stockWatchdogKind(false, true)).toBe("back_in_stock");
    expect(stockWatchdogKind(true, true)).toBeNull();
  });

  it("keeps the configured threshold between 0 and 100", () => {
    expect(normalizeDropThreshold("20")).toBe(20);
    expect(normalizeDropThreshold("150")).toBe(100);
    expect(normalizeDropThreshold("invalid")).toBe(15);
  });
});
