import { describe, it, expect } from "vitest";
import { cleanProductTitle } from "@/lib/productTitle";

describe("cleanProductTitle", () => {
  it("strips Amazon prefix and trailing department", () => {
    expect(cleanProductTitle("Amazon.com: Levi's Men's 505 Jeans : Clothing, Shoes & Jewelry")).toBe("Levi's Men's 505 Jeans");
  });
  it("leaves normal titles alone", () => {
    expect(cleanProductTitle("Linen Throw Blanket")).toBe("Linen Throw Blanket");
  });
});
