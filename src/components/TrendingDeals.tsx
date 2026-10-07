import { useRef } from "react";
import DealCard from "./DealCard";
import InlineBannerCard from "./InlineBannerCard";
import { useProducts, useActiveBanners } from "@/hooks/useData";
import { processProducts } from "@/lib/productHelpers";
import { weaveBanners } from "@/lib/bannerWeave";
import { ChevronRight, ChevronLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";

const TrendingDeals = () => {
  const { data: rawProducts, isLoading } = useProducts();
  const { data: inlineBanners } = useActiveBanners("inline");
  const scrollRef = useRef<HTMLDivElement>(null);

  const products = processProducts(rawProducts || [])
    .filter((p) => p.listings.length > 0)
    .sort((a, b) => (a.isHidden ? 1 : 0) - (b.isHidden ? 1 : 0))
    .slice(0, 12);
  const items = weaveBanners(products, inlineBanners as any, 4);

  const scroll = (dir: "left" | "right") => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({ left: dir === "left" ? -320 : 320, behavior: "smooth" });
    }
  };

  if (isLoading) {
    return (
      <section className="py-16 md:py-20">
        <div className="w-full px-6 md:px-12">
          <Skeleton className="h-8 w-48 mb-6" />
          <div className="flex gap-5 overflow-hidden">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="w-[200px] shrink-0">
                <Skeleton className="aspect-[4/5] mb-3" />
                <Skeleton className="h-4 w-3/4 mb-2" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (products.length === 0) return null;

  return (
    <section id="editorial-feed" className="py-16 md:py-24 border-t border-border/60">
      <div className="w-full px-6 md:px-12">
        <div className="flex items-end justify-between mb-10 md:mb-14">
          <div>
            <p className="editorial-eyebrow mb-3">This Week</p>
            <h2 className="font-display text-3xl md:text-5xl text-foreground leading-[1] tracking-tight">
              Everyone's <em className="italic font-normal">obsessed</em>.
            </h2>
          </div>
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={() => scroll("left")}
              aria-label="Scroll left"
              className="h-10 w-10 flex items-center justify-center rounded-full border border-foreground/40 hover:bg-foreground hover:text-background transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => scroll("right")}
              aria-label="Scroll right"
              className="h-10 w-10 flex items-center justify-center rounded-full border border-foreground/40 hover:bg-foreground hover:text-background transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <Link
              to="/search?q="
              className="ml-3 text-[11px] uppercase tracking-[0.22em] font-semibold text-foreground border-b border-foreground pb-1 hover:opacity-70"
            >
              View all
            </Link>
          </div>
        </div>
        <div
          ref={scrollRef}
          className="flex gap-0 overflow-x-auto scrollbar-hide snap-x-mandatory pb-2 md:grid md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 md:overflow-x-visible"
        >
          {items.map((item, i) =>
            item.kind === "product" ? (
              <DealCard key={item.key} product={item.data} index={i} ownerId={item.data.ownerId} showBadge={i === 0 ? "new" : null} />
            ) : (
              <InlineBannerCard key={item.key} banner={item.data} />
            ),
          )}
        </div>
        <div className="mt-6 md:hidden flex justify-center">
          <Link
            to="/search?q="
            className="inline-block px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition"
          >
            View all
          </Link>
        </div>
      </div>
    </section>
  );
};

export default TrendingDeals;
