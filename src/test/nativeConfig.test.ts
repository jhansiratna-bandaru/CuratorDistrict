import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("native packaging configuration", () => {
  it("bundles release assets without the sandbox or cleartext server", async () => {
    vi.stubEnv("CAPACITOR_BUILD_MODE", "release");
    const { default: config } = await import("../../capacitor.config");
    expect(config.webDir).toBe("dist");
    expect(config.server).toBeUndefined();
  });
  it("keeps the provided identifier and development preview", async () => {
    vi.stubEnv("CAPACITOR_BUILD_MODE", "development");
    const { default: config } = await import("../../capacitor.config");
    expect(config.appId).toBe("app.lovable.d7502dcbe44842a298644f5b5865362d");
    expect(config.appName).toBe("clever-deal-hunt");
    expect(config.server?.url).toBe("https://d7502dcb-e448-42a2-9864-4f5b5865362d.lovableproject.com?forceHideBadge=true");
  });
});