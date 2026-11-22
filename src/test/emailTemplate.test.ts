import { describe, it, expect } from "vitest";
import { buildVars, fillTemplate } from "@/lib/emailTemplate";

describe("email template placeholders", () => {
  it("fills the recipient's first name", () => {
    expect(fillTemplate("Hi {{first_name}},", buildVars("Asha Rao", "a@x.com"))).toBe("Hi Asha,");
  });
  it("greets 'there' when the name is unknown", () => {
    expect(fillTemplate("Hi {{first_name}}", buildVars(null, "a@x.com"))).toBe("Hi there");
  });
  it("blanks unknown placeholders instead of showing them", () => {
    expect(fillTemplate("Shop: {{shop_name}}", buildVars("A", "a@x.com"))).toBe("Shop: ");
  });
});
