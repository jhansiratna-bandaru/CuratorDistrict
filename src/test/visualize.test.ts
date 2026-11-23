import { describe, expect, it } from "vitest";
import { visualizeCapability } from "@/lib/visualize";

describe("visualizeCapability", () => {
  it("offers Try On for things people wear", () => {
    expect(visualizeCapability("Gold Layered Necklace").tryOn).toBe(true);
    expect(visualizeCapability("Cotton T-Shirt", "Clothing, Shoes & Jewelry").tryOn).toBe(true);
  });

  it("does not offer Try On for blankets, boxes and pillowcases", () => {
    expect(visualizeCapability("Custom Pet Photo Blanket", "Clothing, Shoes & Jewelry").tryOn).toBe(false);
    expect(visualizeCapability("Wooden Jewelry Box").tryOn).toBe(false);
    expect(visualizeCapability("Spun Polyester Square Pillowcase", "Home", ["apparel"]).tryOn).toBe(false);
  });

  it("still offers View in Room for home items", () => {
    expect(visualizeCapability("Velveteen Plush Blanket", "Home").room).toBe(true);
  });
});
