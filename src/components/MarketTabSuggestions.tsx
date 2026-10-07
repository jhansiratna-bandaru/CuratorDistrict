import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, Lock } from "lucide-react";
import DealCard from "@/components/DealCard";
import { useAuth } from "@/hooks/useAuth";
import { useWishlist } from "@/hooks/useWishlist";
import { useProductReach } from "@/hooks/useData";
import { getRecentViews, type RecentView } from "@/lib/recentActivity";
import { selectTabSuggestions, suggestionCopy, type MarketTab } from "@/lib/homeMarketplace";
import type { ProcessedProduct } from "@/lib/productHelpers";

interface MarketTabSuggestionsProps {
  products: ProcessedProduct[];
  tab: MarketTab;
}

/** AI-style suggestion shelf shown under the selected home category. */
const MarketTabSuggestions = ({ products, tab }: MarketTabSuggestionsProps) => {
  const { user } = useAuth();
  const { ids: wishlistIds } = useWishlist();
  const { data: reach } = useProductReach(30);
  const [recent, setRecent] = useState<RecentView[]>(() => getRecentViews());

  useEffect(() => {
    const sync = () => setRecent(getRecentViews());
    window.addEventListener("cd:recent-views", sync);
    return () => window.removeEventListener("cd:recent-views", sync);
  }, []);

  const copy = suggestionCopy[tab];
  const needsSignIn = tab === "For You" && !user;

  const suggestions = useMemo(() => {
    if (needsSignIn) return [];
    return selectTabSuggestions(products, tab, {
      reach,
      wishlistIds: Array.from(wishlistIds),
      recentIds: recent.map((view) => view.id),
      recentCategories: recent.map((view) => view.category || ""),
      recentBrands: recent.map((view) => view.brand || ""),
    });
  }, [needsSignIn, products, tab, reach, wishlistIds, recent]);

  if (!needsSignIn && suggestions.length === 0) return null;

  return (
    <section className="mt-10 border-t border-border/60 pt-8" aria-label={`${tab} suggestions`}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="editorial-eyebrow mb-1.5 inline-flex items-center gap-1.5 text-primary">
            <Sparkles className="h-3.5 w-3.5" /> Suggested for this edit
          </p>
          <h3 className="font-display text-2xl md:text-3xl">{copy.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{copy.why}</p>
        </div>
      </div>

      {needsSignIn ? (
        <div className="flex flex-col items-start gap-4 border border-dashed border-foreground/25 bg-secondary/30 px-6 py-10 text-left md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 text-primary" />
            <div>
              <p className="font-display text-xl text-foreground">Sign in for personal picks</p>
              <p className="mt-1 max-w-lg text-sm text-muted-foreground">
                We suggest products from what you've saved, viewed and clicked before. Sign in and this
                shelf becomes yours.
              </p>
            </div>
          </div>
          <Link
            to="/login"
            className="shrink-0 rounded-full bg-primary px-7 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-foreground transition-opacity hover:opacity-90"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 items-stretch gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-6">
          {suggestions.map((product, index) => (
            <DealCard
              key={product.id}
              product={product}
              index={index}
              ownerId={product.ownerId}
              homePresentation="standard"
            />
          ))}
        </div>
      )}
    </section>
  );
};

export default MarketTabSuggestions;
