import { describe, expect, it } from "vitest";
import { cleanProductTitle } from "@/lib/productHelpers";

describe("cleanProductTitle", () => {
  it("drops the Amazon page start and department", () => {
    expect(cleanProductTitle("Amazon.com: Women's Linen Wide Leg Pants : Clothing, Shoes & Jewelry"))
      .toBe("Women's Linen Wide Leg Pants");
    expect(cleanProductTitle("Amazon.in : Ceramic Vase Set : Home & Kitchen")).toBe("Ceramic Vase Set");
  });

  it("keeps the Amazon start rule when there is no department", () => {
    expect(cleanProductTitle("Amazon.com: Ceramic Vase Set")).toBe("Ceramic Vase Set");
  });

  it("leaves normal titles alone, even with a colon", () => {
    expect(cleanProductTitle("Custom Pet Photo Blanket : Velveteen")).toBe("Custom Pet Photo Blanket : Velveteen");
    expect(cleanProductTitle("Spun Polyester Square Pillowcase")).toBe("Spun Polyester Square Pillowcase");
  });
});
