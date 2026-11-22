import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { activeFlashPrice, flashOptionPrice, type FlashSaleRule } from "../../supabase/functions/_shared/shop-checkout-rules";

type FlashSaleRow = FlashSaleRule & { product_id: string };

/** Live and upcoming flash sales (admin-scheduled). Checkout re-applies them server-side. */
export const useFlashSales = () =>
  useQuery({
    queryKey: ["flash-sales-live"],
    queryFn: async () => {
      const { data } = await supabase
        .from("flash_sales")
        .select("product_id, sale_price, starts_at, ends_at, is_active")
        .eq("is_active", true)
        .gt("ends_at", new Date().toISOString());
      return (data ?? []) as FlashSaleRow[];
    },
    staleTime: 60 * 1000,
  });

/** Ticks once a second while a countdown is visible. */
export const useNow = (enabled: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [enabled]);
  return now;
};

/**
 * Flash sale for an own-shop product: sale "From" price, end time and a per-option price helper.
 * regularPrice is the shopper-facing price (the "From" price for products with options).
 */
export const useFlashSale = (productId: string, regularPrice: number, isOwnStore: boolean) => {
  const { data } = useFlashSales();
  const rows = isOwnStore ? (data ?? []).filter((s) => s.product_id === productId) : [];
  const now = useNow(rows.length > 0);
  for (const row of rows) {
    const price = activeFlashPrice(regularPrice, row, now);
    if (price != null) return {
      price,
      endsAt: Date.parse(row.ends_at),
      remaining: Date.parse(row.ends_at) - now,
      optionPrice: (option: number) => flashOptionPrice(option, regularPrice, row, now) ?? option,
    };
  }
  return null;
};

export const formatCountdown = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};
