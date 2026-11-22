import { describe, expect, it } from "vitest";
import { mapAiSearchPayload } from "@/hooks/useData";

describe("mapAiSearchPayload", () => {
  it("keeps recommended collections when the model leaves plan empty", () => {
    const result = mapAiSearchPayload({
      intro: "Nothing beats the effortless comfort of a great hoodie.",
      budgetNote: "",
      collections: [
        {
          id: "51cca7e6",
          name: "Men's overall Fashion",
          why: "Versatile wardrobe essentials.",
          productIds: ["eb171ba5", "34b5738d"],
        },
      ],
      plan: [],
    });

    expect(result.plan).toHaveLength(1);
    expect(result.plan[0]).toEqual({
      title: "Men's overall Fashion",
      why: "Versatile wardrobe essentials.",
      productIds: ["eb171ba5", "34b5738d"],
    });
  });

  it("merges plan sections and collections, dropping groups with no products", () => {
    const result = mapAiSearchPayload({
      plan: [
        { title: "Desk & seating", why: "Work from anywhere.", productIds: ["a1"] },
        { title: "Empty", why: "Nothing here.", productIds: [] },
      ],
      collections: [{ name: "Reading corner", why: "Lights and seats.", productIds: ["c1", "c2"] }],
    });

    expect(result.plan.map((group) => group.title)).toEqual(["Desk & seating", "Reading corner"]);
  });

  it("returns no groups when the catalog has nothing suitable", () => {
    const result = mapAiSearchPayload({ intro: "Nothing suitable.", collections: [], plan: [] });
    expect(result.plan).toEqual([]);
    expect(result.intro).toBe("Nothing suitable.");
  });
});
