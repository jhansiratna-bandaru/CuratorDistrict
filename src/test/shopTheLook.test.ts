import { describe, expect, it } from "vitest";
import { lookSlug, toggleLookProduct, validateLookSelection } from "@/lib/shopTheLook";

const available = ["p1", "p2", "p3", "p4", "p5", "p6"];

describe("Shop the Look selection rules", () => {
  it("requires at least two products", () => {
    expect(validateLookSelection(["p1"], available)).toBe("Choose at least 2 products for this look.");
    expect(validateLookSelection(["p1", "p2"], available)).toBeNull();
  });

  it("allows no more than five products", () => {
    expect(validateLookSelection(available, available)).toBe("A look can contain up to 5 products.");
    expect(toggleLookProduct(available.slice(0, 5), "p6")).toEqual(available.slice(0, 5));
  });

  it("rejects products from another shop or hidden products", () => {
    expect(validateLookSelection(["p1", "outside"], available)).toBe("Every product must belong to the selected shop and be visible.");
  });

  it("keeps product IDs unique and removes a selected product on a second click", () => {
    expect(validateLookSelection(["p1", "p1"], available)).toBe("Each product can appear only once in a look.");
    expect(toggleLookProduct(["p1", "p2"], "p1")).toEqual(["p2"]);
  });

  it("creates a stable URL slug", () => {
    expect(lookSlug("Sunday Reset: Desk & Chair!")).toBe("sunday-reset-desk-chair");
  });
});
