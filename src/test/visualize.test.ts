import { describe, it, expect } from "vitest";
import { visualizeCapability } from "@/lib/visualize";

describe("Try On only for worn items", () => {
  it("no Try On for a blanket", () => expect(visualizeCapability("Custom Pet Photo Fleece Blanket", "Apparel").tryOn).toBe(false));
  it("no Try On for a pillowcase", () => expect(visualizeCapability("Spun Polyester Square Pillowcase").tryOn).toBe(false));
  it("no Try On for a gift box or mug", () => {
    expect(visualizeCapability("Jewelry Gift Box").tryOn).toBe(false);
    expect(visualizeCapability("Ceramic Mug").tryOn).toBe(false);
  });
  it("Try On for a dress", () => expect(visualizeCapability("Floral Summer Dress").tryOn).toBe(true));
});
