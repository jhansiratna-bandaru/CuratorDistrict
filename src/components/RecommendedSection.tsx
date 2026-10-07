import DealCard from "./DealCard";
import InlineBannerCard from "./InlineBannerCard";
import { useProducts, useActiveBanners } from "@/hooks/useData";
import { processProducts } from "@/lib/productHelpers";
import { weaveBanners } from "@/lib/bannerWeave";
import { ChevronRight, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";

const RecommendedSection = () => {
  const { data: rawProducts, isLoading } = useProducts();
  const { data: inlineBanners } = useActiveBanners("inline");
  const products = processProducts(rawProducts || [])
    .filter((p) => p.listings.length > 0)
    .slice(0, 8);
  const items = weaveBanners(products, inlineBanners as any, 4);

  if (isLoading) {
    return (
      <section className="py-5 md:py-8">
        <div className="container mx-auto px-4 md:px-6">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-5 w-5 text-primary" />
            <h2 className="text-base md:text-xl font-bold font-display text-foreground">Recommended</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-card rounded-2xl border border-border p-3">
                <Skeleton className="aspect-square rounded-xl mb-2" />
                <Skeleton className="h-4 w-3/4 mb-1.5" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (products.length === 0) return null;

  return (
    <section className="py-5 md:py-8">
      <div className="container mx-auto px-4 md:px-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base md:text-xl font-bold font-display text-foreground flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-primary/10">
              <Sparkles className="h-5 w-5 text-primary" />
            </div>
            Recommended For You
          </h2>
          <Link to="/search?q=" className="text-xs font-semibold text-primary flex items-center gap-0.5 hover:text-primary/80 transition-colors">
            Browse All <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-0">
          {items.map((item, i) =>
            item.kind === "product" ? (
              <DealCard key={item.key} product={item.data} index={i} />
            ) : (
              <InlineBannerCard key={item.key} banner={item.data} />
            ),
          )}
        </div>
      </div>
    </section>
  );
};

export default RecommendedSection;
