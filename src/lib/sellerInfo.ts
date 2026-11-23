/**
 * Seller-facing facts used on the curator landing, apply and contact pages.
 * Keep them here so every page says the same thing.
 */

/** How long we take to answer a shop application. Shown on every seller page. */
export const APPLICATION_REPLY_TIME = "1–2 days";

/**
 * Fees shown in the "What it costs" box on /curators.
 * A row stays hidden while its value is null, so nothing goes live until it's filled in.
 */
export const SELLER_FEES: {
  /** e.g. "0% for founding brands" */
  commission: string | null;
  /** e.g. "2.9% + 30¢ per sale" */
  cardProcessing: string | null;
} = {
  commission: null,
  cardProcessing: null,
};

/** Monthly price of the optional Pro plan, as listed on /pricing. */
export const PRO_PLAN_PRICE = "$20 a month";
