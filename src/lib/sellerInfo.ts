/** One place for seller-facing facts so every page says the same thing. */
export const APPLICATION_REPLY_TIME = "1–2 days";
export const PRO_PRICE_LABEL = "From $99/mo";
/** Fees stay hidden until filled in. Never invent numbers here. */
export const SELLER_FEES: { commission: string | null; cardProcessing: string | null } = {
  commission: null,
  cardProcessing: null,
};
