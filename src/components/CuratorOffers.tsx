import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCurrency } from "@/hooks/useCurrency";
import { trackAffiliateClick } from "@/hooks/useData";
import { ExternalLink, Users, BadgeCheck } from "lucide-react";

interface Props {
  productId: string;
  listings: Array<{ affiliateUrl: string }>;
}

export interface CuratorOffer {
  listingId: string;
  productId: string;
  slug: string | null;
  price: number;
  originalPrice: number | null;
  affiliateUrl: string;
  inStock: boolean;
  ownerId: string | null;
  curatorName: string;
  shopSlug: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

const extractAsin = (urls: string[]): string | null => {
  for (const u of urls) {
    const m = u?.match(/(?:\/dp\/|\/gp\/product\/|\/product\/|[?&]asin=)([A-Z0-9]{10})/i);
    if (m) return m[1].toUpperCase();
  }
  return null;
};

export const useCuratorOffers = (productId: string, urls: string[]) => {
  const asin = extractAsin(urls);
  return useQuery({
    queryKey: ["curator-offers", asin, productId],
    enabled: !!asin,
    queryFn: async (): Promise<CuratorOffer[]> => {
      const { data } = await supabase
        .from("platform_listings")
        .select("id, price, original_price, affiliate_url, in_stock, product_id, products!inner(id, slug, owner_id, is_hidden)")
        .ilike("affiliate_url", `%${asin}%`);

      const rows = ((data as any[]) || []).filter((r) => r.products && !r.products.is_hidden);
      if (!rows.length) return [];

      const ownerIds = Array.from(new Set(rows.map((r) => r.products.owner_id).filter(Boolean)));
      let profiles: Record<string, any> = {};
      if (ownerIds.length) {
        const { data: profs } = await supabase
          .from("subadmin_profiles")
          .select("user_id, display_name, shop_slug, avatar_url, verified")
          .in("user_id", ownerIds);
        profiles = Object.fromEntries(((profs as any[]) || []).map((p) => [p.user_id, p]));
      }

      // one offer per curator — keep their cheapest listing
      const byCurator = new Map<string, CuratorOffer>();
      for (const r of rows) {
        const ownerId = r.products.owner_id ?? null;
        const prof = ownerId ? profiles[ownerId] : null;
        const offer: CuratorOffer = {
          listingId: r.id,
          productId: r.products.id,
          slug: r.products.slug ?? null,
          price: Number(r.price) || 0,
          originalPrice: r.original_price ? Number(r.original_price) : null,
          affiliateUrl: r.affiliate_url || "#",
          inStock: r.in_stock !== false,
          ownerId,
          curatorName: prof?.display_name || "Curator District",
          shopSlug: prof?.shop_slug ?? null,
          avatarUrl: prof?.avatar_url ?? null,
          verified: !!prof?.verified,
        };
        const key = ownerId ?? "main";
        const prev = byCurator.get(key);
        if (!prev || offer.price < prev.price) byCurator.set(key, offer);
      }
      return Array.from(byCurator.values()).sort((a, b) => a.price - b.price);
    },
  });
};

export default function CuratorOffers({ productId, listings }: Props) {
  const { formatPrice } = useCurrency();
  const { data: offers = [] } = useCuratorOffers(productId, listings.map((l) => l.affiliateUrl));

  if (offers.length < 2) return null;
  const best = offers[0].price;

  const go = async (o: CuratorOffer) => {
    await trackAffiliateClick(o.listingId, o.productId);
    if (o.affiliateUrl && o.affiliateUrl !== "#") window.open(o.affiliateUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <section className="mb-10">
      <div className="flex items-center gap-3 mb-4">
        <Users className="h-5 w-5 text-muted-foreground" />
        <div>
          <h2 className="font-display text-lg text-foreground">Offered by {offers.length} curators</h2>
          <p className="text-xs text-muted-foreground">Same product, listed by different shops — pick your curator.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {offers.map((o) => {
          const isBest = o.price === best;
          const isCurrent = o.productId === productId;
          return (
            <div
              key={o.listingId}
              className={`rounded-2xl border p-4 flex items-center gap-3 transition ${
                isBest ? "border-primary/50 bg-primary/5" : "border-border bg-card hover:border-foreground/30"
              }`}
            >
              <div className="h-11 w-11 rounded-full overflow-hidden bg-secondary shrink-0 flex items-center justify-center">
                {o.avatarUrl ? (
                  <img src={o.avatarUrl} alt={o.curatorName} className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <span className="text-xs font-semibold text-muted-foreground">{o.curatorName.slice(0, 2).toUpperCase()}</span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {o.shopSlug ? (
                    <Link to={`/shop/${o.shopSlug}`} className="text-sm font-medium text-foreground truncate hover:underline">
                      {o.curatorName}
                    </Link>
                  ) : (
                    <span className="text-sm font-medium text-foreground truncate">{o.curatorName}</span>
                  )}
                  {o.verified && <BadgeCheck className="h-3.5 w-3.5 text-primary shrink-0" />}
                </div>
                <div className="price-typography flex items-baseline gap-2 mt-0.5">
                  <span className={`text-base font-semibold ${isBest ? "text-primary" : "text-foreground"}`}>
                    {formatPrice(o.price)}
                  </span>
                  {o.originalPrice && o.originalPrice > o.price && (
                    <span className="text-[11px] text-muted-foreground line-through">{formatPrice(o.originalPrice)}</span>
                  )}
                  {isBest && (
                    <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">
                      Lowest
                    </span>
                  )}
                  {isCurrent && <span className="text-[10px] text-muted-foreground">· viewing</span>}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  onClick={() => go(o)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-3.5 py-2 rounded-full bg-foreground text-background hover:opacity-90 transition"
                >
                  Buy <ExternalLink className="h-3 w-3" />
                </button>
                {!isCurrent && (
                  <Link
                    to={`/product/${o.slug || o.productId}`}
                    className="text-[10px] text-center text-muted-foreground hover:text-foreground"
                  >
                    View page
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
