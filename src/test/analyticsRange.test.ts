import { describe, it, expect } from "vitest";
import { estimatedCommission, percentChange, resolveRange } from "@/lib/analyticsRange";

describe("analytics range helpers", () => {
  const now = new Date("2026-11-22T12:00:00Z");

  it("7 days starts exactly seven days back", () => {
    expect(resolveRange("7d", now).from).toBe("2026-11-15T12:00:00.000Z");
  });

  it("all time has no start date", () => {
    expect(resolveRange("all", now).from).toBeNull();
  });

  it("percent change compares with the previous period", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(5, 0)).toBeNull();
  });

  it("estimated commission applies the configured percentage", () => {
    expect(estimatedCommission(1000, 4)).toBe(40);
    expect(estimatedCommission(1000, 0)).toBe(0);
  });
});
