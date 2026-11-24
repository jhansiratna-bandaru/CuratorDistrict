/** Display-only clean-up of scraped marketplace titles. Stored data is unchanged. */
const DEPARTMENTS = /\s*[:：|]\s*(Clothing, Shoes & Jewelry|Home & Kitchen|Electronics|Beauty & Personal Care|Toys & Games|Sports & Outdoors|Health & Household|Tools & Home Improvement|Kitchen & Dining|Office Products|Pet Supplies|Baby|Automotive|Books|Arts, Crafts & Sewing|Garden & Outdoor|Cell Phones & Accessories|Grocery & Gourmet Food|Patio, Lawn & Garden|Industrial & Scientific)\s*$/i;

export const cleanProductTitle = (title: string): string => {
  let t = (title || "").replace(/\s+/g, " ").trim();
  t = t.replace(/^Amazon(\.[a-z.]+)?\s*[:：\-–|]\s*/i, "");
  for (let i = 0; i < 2; i++) t = t.replace(DEPARTMENTS, "");
  return t.trim();
};
