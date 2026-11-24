import { Helmet } from "react-helmet-async";
import { useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { SlidersHorizontal, X, ArrowUpDown, Sparkles } from "lucide-react";
import BrandHeader from "@/components/BrandHeader";
import AiDiscoveryStrip from "@/components/AiDiscoveryStrip";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import CollectionProductGrid from "@/components/CollectionProductGrid";
import { useSearchProducts, useActiveBanners, useAiCatalogSearch, useProducts } from "@/hooks/useData";
import CategorySidebar from "@/components/CategorySidebar";
import { processProducts } from "@/lib/productHelpers";
import { motion, AnimatePresence } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";

type SortOption = "relevance" | "price-low" | "price-high" | "discount" | "newest";

const CardSkeleton = () => (
  <div className="flex flex-col">
    <Skeleton className="aspect-square rounded-2xl mb-3" />
    <Skeleton className="h-3.5 w-4/5 mb-1.5" />
    <Skeleton className="h-3 w-1/2 mb-2" />
    <Skeleton className="h-3 w-2/3 mb-2" />
    <Skeleton className="h-4 w-1/3" />
  </div>
);

const SearchResults = () => {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const category = searchParams.get("category") || "";
  const resultLabel = searchParams.get("label") || "";
  const searchIntent = (category || query).trim();

  const { data: catalogProducts, isLoading: isCatalogLoading } = useProducts();
  const aiSearch = useAiCatalogSearch(searchIntent);
  // The AI path can answer with an empty plan (nothing suitable) instead of failing;
  // in that case fall back to the catalog search so the page never shows zero results.
  const aiHasGroups = (aiSearch.data?.plan.length ?? 0) > 0;
  const { data: fallbackProducts, isLoading: isFallbackLoading } = useSearchProducts(
    searchIntent,
    searchIntent.length >= 2 && !aiSearch.isLoading && (aiSearch.isError || !aiHasGroups),
  );
  const { data: inlineBanners } = useActiveBanners("inline");

  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [minRating, setMinRating] = useState(0);
  const [minDiscount, setMinDiscount] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("relevance");

  const applyFiltersAndSort = (source: ReturnType<typeof processProducts>) => {
    let filtered = [...source];
    if (selectedPlatforms.length > 0) {
      filtered = filtered.filter((p) =>
        p.listings.some((l) => selectedPlatforms.includes(l.platform))
      );
    }
    if (minRating > 0) filtered = filtered.filter((p) => p.rating >= minRating);
    if (minDiscount > 0) filtered = filtered.filter((p) => p.discountPercent >= minDiscount);

    if (sortBy === "price-low") filtered.sort((a, b) => a.bestPrice - b.bestPrice);
    else if (sortBy === "price-high") filtered.sort((a, b) => b.bestPrice - a.bestPrice);
    else if (sortBy === "discount") filtered.sort((a, b) => b.discountPercent - a.discountPercent);
    else if (sortBy === "newest") {
      filtered.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }

    return filtered;
  };

  const catalog = useMemo(() => processProducts(catalogProducts || []), [catalogProducts]);
  const productMap = useMemo(() => new Map(catalog.map((product) => [product.id, product])), [catalog]);
  const groupedResults = useMemo(() => {
    if (!searchIntent || aiSearch.isError || !aiSearch.data) return [];
    return aiSearch.data.plan
      .map((group) => ({
        ...group,
        products: applyFiltersAndSort(
          group.productIds.flatMap((id) => {
            const product = productMap.get(id);
            return product ? [product] : [];
          }),
        ),
      }))
      .filter((group) => group.products.length > 0);
  }, [aiSearch.data, aiSearch.isError, minDiscount, minRating, productMap, searchIntent, selectedPlatforms, sortBy]);
  const fallbackResults = useMemo(() => {
    const source = searchIntent
      ? processProducts(fallbackProducts || [])
      : catalog;
    return applyFiltersAndSort(source);
  }, [catalog, fallbackProducts, minDiscount, minRating, searchIntent, selectedPlatforms, sortBy]);
  const results = groupedResults.length
    ? Array.from(new Map(groupedResults.flatMap((group) => group.products).map((product) => [product.id, product])).values())
    : fallbackResults;
  const isLoading = isCatalogLoading || (searchIntent.length >= 2 && aiSearch.isLoading) || isFallbackLoading;
  const showingAiGroups = groupedResults.length > 0 && !aiSearch.isError;

  const togglePlatform = (p: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
    );
  };

  const allPlatforms = ["Amazon", "Flipkart", "eBay", "Best Buy", "Walmart", "Apple"];
  const activeFilterCount =
    selectedPlatforms.length + (minRating > 0 ? 1 : 0) + (minDiscount > 0 ? 1 : 0);

  const chip = (active: boolean) =>
    `text-xs px-3.5 py-2 rounded-full border font-medium transition-all ${
      active
        ? "bg-primary text-primary-foreground border-primary shadow-warm"
        : "border-border text-muted-foreground hover:border-primary/60 hover:text-primary bg-background"
    }`;

  const FilterContent = () => (
    <div className="space-y-6">
      <div>
        <h4 className="text-[11px] font-bold text-foreground uppercase tracking-[0.14em] mb-3">Platforms</h4>
        <div className="flex flex-wrap gap-2">
          {allPlatforms.map((p) => (
            <button key={p} onClick={() => togglePlatform(p)} className={chip(selectedPlatforms.includes(p))}>
              {p}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-[11px] font-bold text-foreground uppercase tracking-[0.14em] mb-3">Rating</h4>
        <div className="flex gap-2 flex-wrap">
          {[0, 3, 4, 4.5].map((r) => (
            <button key={r} onClick={() => setMinRating(r)} className={chip(minRating === r)}>
              {r === 0 ? "All" : `${r}+ ★`}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h4 className="text-[11px] font-bold text-foreground uppercase tracking-[0.14em] mb-3">Discount</h4>
        <div className="flex gap-2 flex-wrap">
          {[0, 10, 20, 30, 50].map((d) => (
            <button key={d} onClick={() => setMinDiscount(d)} className={chip(minDiscount === d)}>
              {d === 0 ? "All" : `${d}%+`}
            </button>
          ))}
        </div>
      </div>

      {activeFilterCount > 0 && (
        <button
          onClick={() => { setSelectedPlatforms([]); setMinRating(0); setMinDiscount(0); }}
          className="text-xs font-semibold text-destructive hover:underline"
        >
          Clear all filters ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0 bg-background">
      <Helmet><title>All Products · Curator District</title></Helmet>
      <SideMenu />
      <BrandHeader />
      <AiDiscoveryStrip />
      <main className="flex-1 container mx-auto px-4 md:px-6 py-6 md:py-8">
        {/* Header */}
        <div className="flex items-end justify-between mb-6 gap-3 flex-wrap">
          <div>
            <p className="editorial-eyebrow text-primary mb-1.5">Discover</p>
            <h1 className="font-display text-2xl md:text-3xl text-foreground leading-tight">
               {resultLabel || (category ? category : query ? `Results for "${query}"` : "All Products")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {results.length} {results.length === 1 ? "product" : "products"} · {showingAiGroups ? "AI-curated for your search" : "curated & re-checked"}
            </p>
            {showingAiGroups && aiSearch.data?.intro && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">{aiSearch.data.intro}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2 bg-secondary/60 border border-border rounded-full px-3 py-1.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="text-xs bg-transparent text-foreground focus:outline-none font-medium pr-2"
              >
                <option value="relevance">Relevance</option>
                <option value="price-low">Price: Low → High</option>
                <option value="price-high">Price: High → Low</option>
                <option value="discount">Highest Discount</option>
                <option value="newest">Newest</option>
              </select>
            </div>

            <button
              onClick={() => setFiltersOpen(!filtersOpen)}
              className="flex items-center gap-1.5 text-xs font-semibold text-primary border border-primary/40 hover:bg-primary hover:text-primary-foreground px-4 py-2 rounded-full transition-colors"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 inline-flex items-center justify-center h-4 min-w-[16px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex gap-6 md:gap-8">
          <CategorySidebar />

          {filtersOpen && (
            <aside className="hidden md:block w-64 shrink-0">
              <div className="sticky top-24 bg-card rounded-2xl border border-border p-5 shadow-card">
                <div className="flex items-center justify-between mb-5">
                  <h3 className="font-display text-base text-foreground">Filters</h3>
                  <button onClick={() => setFiltersOpen(false)} aria-label="Hide filters" className="h-7 w-7 rounded-full hover:bg-secondary flex items-center justify-center">
                    <X className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>
                <FilterContent />
              </div>
            </aside>
          )}

          <AnimatePresence>
            {filtersOpen && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 md:hidden bg-foreground/30 backdrop-blur-sm"
                onClick={() => setFiltersOpen(false)}>
                <motion.div initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
                  transition={{ type: "spring", damping: 25, stiffness: 300 }}
                  className="absolute left-0 top-0 bottom-0 w-[85%] max-w-sm bg-card p-5 overflow-y-auto shadow-elegant"
                  onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-between items-center mb-5">
                    <h3 className="font-display text-lg text-foreground">Filters</h3>
                    <button onClick={() => setFiltersOpen(false)} className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center">
                      <X className="h-4 w-4 text-foreground" />
                    </button>
                  </div>
                  <FilterContent />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex-1 min-w-0">
            {isLoading ? (
              <div className="editorial-product-grid sidebar-product-grid">
                {[...Array(8)].map((_, i) => <CardSkeleton key={i} />)}
              </div>
            ) : showingAiGroups ? (
              <div className="space-y-12">
                {groupedResults.map((group) => (
                  <section key={group.title} aria-label={group.title}>
                    <div className="mb-5">
                      <p className="editorial-eyebrow mb-2 inline-flex items-center gap-1.5 text-primary">
                        <Sparkles className="h-3.5 w-3.5" /> AI-curated group
                      </p>
                      <h2 className="font-display text-2xl text-foreground md:text-3xl">{group.title}</h2>
                      {group.why && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{group.why}</p>}
                    </div>
                    <CollectionProductGrid products={group.products} sidebar />
                  </section>
                ))}
              </div>
            ) : results.length > 0 ? (
              <CollectionProductGrid products={results} banners={inlineBanners as any[]} sidebar />
            ) : (
              <div className="text-center py-24 border border-dashed border-border rounded-2xl bg-secondary/30">
                <p className="font-display text-lg text-foreground mb-2">No products found</p>
                <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                  Try a different search or clear your filters. Curators are constantly adding new picks.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
};

export default SearchResults;
