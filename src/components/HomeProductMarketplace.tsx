import { useEffect, useMemo, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import DealCard from "@/components/DealCard";
import InlineBannerCard from "@/components/InlineBannerCard";
import MarketTabSuggestions from "@/components/MarketTabSuggestions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveBanners, useHomeMerchandising, useHomeSpotlight, useProducts } from "@/hooks/useData";
import { useAuth } from "@/hooks/useAuth";
import { useWishlist } from "@/hooks/useWishlist";
import { processProducts } from "@/lib/productHelpers";
import { getRecentViews, type RecentView } from "@/lib/recentActivity";
import {
  marketTabs,
  selectCuratorLoved,
  selectRotatingSpotlight,
  selectMarketProducts,
  selectTabSuggestions,
  selectUnderFifty,
  selectMarketFeaturedProduct,
  type MarketTab,
} from "@/lib/homeMarketplace";

const SPOTLIGHT_STORAGE_KEY = "curator-district-home-spotlight";
const SPOTLIGHT_WINDOW_MS = 12 * 60 * 60 * 1000;

interface StoredSpotlight {
  productId: string;
  selectedAt: number;
}

interface HomeProductMarketplaceProps {
  beforeUnderFifty?: ReactNode;
}

const HomeProductMarketplace = ({ beforeUnderFifty }: HomeProductMarketplaceProps) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { ids: wishlistIds } = useWishlist();
  const [activeTab, setActiveTab] = useState<MarketTab>("Latest Finds");
  const [recent, setRecent] = useState<RecentView[]>(() => getRecentViews());
  const { data: rawProducts, isLoading, isError } = useProducts();
  const { data: banners } = useActiveBanners("inline");
  const { data: resolvedSpotlightId } = useHomeSpotlight();
  const { data: remoteMerchandising, isFetching: isMerchandisingFetching, isError: isMerchandisingError } =
    useHomeMerchandising(activeTab);
  const [storedSpotlight, setStoredSpotlight] = useState<StoredSpotlight | null>(() => {
    try {
      const value = window.localStorage.getItem(SPOTLIGHT_STORAGE_KEY);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  });

  const products = useMemo(() => processProducts((rawProducts || []) as any[]).filter((product) =>
    !product.isHidden &&
    (!product.expiredAt || new Date(product.expiredAt).getTime() > Date.now()) &&
    product.listings.some((listing) => listing.inStock !== false)
  ), [rawProducts]);
  const needsSignIn = activeTab === "For You" && !user;
  const tabProducts = useMemo(
    () => {
      if (needsSignIn) return [];
      if (activeTab !== "For You") return selectMarketProducts(products, activeTab, remoteMerchandising);
      return selectTabSuggestions(products, activeTab, {
        wishlistIds: Array.from(wishlistIds),
        recentIds: recent.map((view) => view.id),
        recentCategories: recent.map((view) => view.category || ""),
        recentBrands: recent.map((view) => view.brand || ""),
      }, products.length);
    },
    [activeTab, needsSignIn, products, recent, remoteMerchandising, wishlistIds],
  );

  useEffect(() => {
    const syncRecent = () => setRecent(getRecentViews());
    window.addEventListener("cd:recent-views", syncRecent);
    return () => window.removeEventListener("cd:recent-views", syncRecent);
  }, []);

  const featured = useMemo(() => {
    const now = Date.now();
    const tabFeatured = selectMarketFeaturedProduct(products, activeTab, remoteMerchandising);
    if (tabFeatured) return tabFeatured;
    if (activeTab !== "Latest Finds") return undefined;
    const refreshDue = !storedSpotlight || now - storedSpotlight.selectedAt >= SPOTLIGHT_WINDOW_MS;
    const resolved = resolvedSpotlightId
      ? tabProducts.find((product) => product.id === resolvedSpotlightId)
      : undefined;
    if (resolved) return resolved;
    if (!resolvedSpotlightId && storedSpotlight && !refreshDue) {
      const current = tabProducts.find((product) => product.id === storedSpotlight.productId);
      if (current) return current;
    }
    return selectRotatingSpotlight(tabProducts, {
      now,
      previousId: storedSpotlight?.productId,
      pinnedId: null,
      requireFreshCandidate: Boolean(storedSpotlight && refreshDue),
    });
  }, [activeTab, products, remoteMerchandising, resolvedSpotlightId, storedSpotlight, tabProducts]);

  useEffect(() => {
    if (activeTab !== "Latest Finds" || !featured || resolvedSpotlightId) return;
    const now = Date.now();
    const stillCurrent =
      storedSpotlight?.productId === featured.id &&
      now - storedSpotlight.selectedAt < SPOTLIGHT_WINDOW_MS;
    if (stillCurrent) return;
    const next = { productId: featured.id, selectedAt: now };
    try {
      window.localStorage.setItem(SPOTLIGHT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // The spotlight still works for this session when storage is unavailable.
    }
    setStoredSpotlight(next);
  }, [activeTab, featured, resolvedSpotlightId, storedSpotlight]);
  const standardProducts = useMemo(
    () => tabProducts.filter((p) => p.id !== featured?.id).slice(0, featured ? 8 : 10),
    [tabProducts, featured],
  );
  const underFifty = useMemo(
    () => selectUnderFifty(products).slice(0, 8),
    [products],
  );
  const curatorLoved = useMemo(() => selectCuratorLoved(products).slice(0, 5), [products]);
  const hasSponsoredSlot = Boolean(banners?.length);
  const useHeroComposition = Boolean(featured && standardProducts.length >= (hasSponsoredSlot ? 7 : 8));

  if (isLoading) {
    return (
      <section className="border-t border-border/60 py-16 md:py-24" aria-label="Product marketplace loading">
        <div className="px-6 md:px-12">
          <Skeleton className="mb-5 h-3 w-28" />
          <Skeleton className="mb-10 h-12 w-80 max-w-full" />
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-6">
            {[...Array(7)].map((_, i) => <Skeleton key={i} className={`aspect-[4/5] ${i === 2 ? "lg:col-span-2 lg:row-span-2" : ""}`} />)}
          </div>
        </div>
      </section>
    );
  }

  if (isError || !products.length) return null;

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === "ArrowRight" ? (index + 1) % marketTabs.length : event.key === "ArrowLeft" ? (index - 1 + marketTabs.length) % marketTabs.length : -1;
    if (next >= 0) {
      event.preventDefault();
      setActiveTab(marketTabs[next]);
      document.getElementById(`market-tab-${next}`)?.focus();
    }
  };

  return (
    <section id="editorial-feed" className="border-t border-border/60 py-16 md:py-24" aria-labelledby="marketplace-heading">
      <div className="home-content-inset">
        <div className="mb-8 flex items-end justify-between gap-6 md:mb-10">
          <div>
            <p className="editorial-eyebrow mb-2">This week</p>
            <h2 id="marketplace-heading" className="font-display text-4xl leading-[.9] tracking-tight md:text-6xl">
              Everyone’s <em className="font-normal italic">obsessed.</em>
            </h2>
            <p className="mt-3 text-sm text-muted-foreground md:text-[15px]">
              Curated finds. Real people. A more inspired you.
            </p>
          </div>
          <Link to="/search?q=" className="hidden shrink-0 rounded-md border border-foreground/40 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] transition-colors hover:bg-foreground hover:text-background md:block">View all products <span aria-hidden="true">→</span></Link>
        </div>

        <div role="tablist" aria-label="Browse curated products" className="scrollbar-hide mb-10 flex snap-x overflow-x-auto border-y border-foreground/20">
          {marketTabs.map((tab, index) => {
            const selected = activeTab === tab;
            return (
              <Button variant="ghost"
                key={tab}
                id={`market-tab-${index}`}
                role="tab"
                aria-selected={selected}
                aria-controls="market-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
                className={`home-market-tab shrink-0 snap-start px-6 py-3 text-[15px] transition-colors md:text-[16px] ${selected ? "my-1 rounded-full border border-foreground" : "border border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {tab}
              </Button>
            );
          })}
        </div>
        {isMerchandisingFetching && (
          <p className="mb-4 text-xs text-muted-foreground" role="status">Refreshing this edit…</p>
        )}
        {isMerchandisingError && (
          <p className="mb-4 text-xs text-muted-foreground" role="status">Showing a local edit.</p>
        )}

        <div key={activeTab} id="market-panel" role="tabpanel" aria-labelledby={`market-tab-${marketTabs.indexOf(activeTab)}`} className="animate-in fade-in duration-500">
          {needsSignIn ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center border border-foreground/20 px-6 py-14 text-center">
              <Lock className="h-6 w-6 text-primary" aria-hidden="true" />
              <h3 className="mt-4 font-display text-3xl">Sign in to see your personal edit</h3>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                Your recommendations use products you like, save, view and open to create a more personal selection.
              </p>
              <Button className="mt-6 rounded-full px-8 uppercase tracking-[0.16em]" onClick={() => navigate("/login")}>Sign in</Button>
            </div>
          ) : tabProducts.length === 0 ? (
            <div className="border border-foreground/20 px-6 py-16 text-center" role="status">
              <p className="font-display text-2xl">This edit is still taking shape.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                No matching products are available yet. Try another collection.
              </p>
            </div>
          ) : useHeroComposition ? (
          <div className="home-market-grid grid grid-cols-2 items-stretch gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-6">
            {standardProducts.slice(0, 2).map((product, index) => (
              <div key={product.id} className={`home-market-standard home-market-slot-${index + 1}`}>
                <DealCard product={product} index={index + 1} ownerId={product.ownerId} homePresentation="standard" />
              </div>
            ))}
            {featured && (
              <div className="home-market-feature lg:col-span-2 lg:row-span-2">
                <DealCard
                  product={featured}
                  ownerId={featured.ownerId}
                  showBadge={activeTab === "Latest Finds" ? "new" : null}
                  homePresentation="feature"
                />
              </div>
            )}
            {standardProducts.slice(2, 7).map((product, index) => (
              <div key={product.id} className={`home-market-standard home-market-slot-${index + 3}`}>
                <DealCard product={product} index={index + 3} ownerId={product.ownerId} homePresentation="standard" />
              </div>
            ))}
            {hasSponsoredSlot ? (banners || []).slice(0, 1).map((banner) => (
              <div key={banner.id} className="home-market-standard home-market-slot-8 hidden lg:block">
                <InlineBannerCard banner={banner as any} homePresentation />
              </div>
            )) : standardProducts.slice(7, 8).map((product) => (
              <div key={product.id} className="home-market-standard home-market-slot-8 hidden lg:block">
                <DealCard product={product} index={8} ownerId={product.ownerId} homePresentation="standard" />
              </div>
            ))}
          </div>
          ) : (
            <div className="home-market-standard-grid grid grid-cols-2 items-stretch gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-5">
              {tabProducts.slice(0, 10).map((product, index) => (
                <div key={product.id}>
                  <DealCard product={product} index={index} ownerId={product.ownerId} homePresentation="standard" />
                </div>
              ))}
            </div>
          )}
          {!needsSignIn && activeTab !== "For You" && <MarketTabSuggestions products={products} tab={activeTab} />}
        </div>

        {curatorLoved.length > 0 && (
          <section className="mt-20 border-t border-border/60 pt-12 md:mt-28" aria-labelledby="curator-loved-heading">
            <div className="mb-8">
              <p className="editorial-eyebrow mb-3">Curator shops</p>
              <h3 id="curator-loved-heading" className="font-display text-3xl md:text-5xl">
                Fresh from <em className="font-normal italic">their shelves.</em>
              </h3>
            </div>
            <div className="home-market-standard-grid grid grid-cols-2 items-stretch gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-5">
              {curatorLoved.map((product) => (
                <div key={product.id}>
                  <DealCard product={product} ownerId={product.ownerId} homePresentation="standard" />
                </div>
              ))}
            </div>
          </section>
        )}

        {beforeUnderFifty}

        {underFifty.length > 0 && (
          <section className="mt-20 border-t border-border/60 pt-12 md:mt-28" aria-labelledby="under-fifty-heading">
            <div className="mb-8">
              <div>
                <p className="editorial-eyebrow mb-3">Small pleasures</p>
                <h3 id="under-fifty-heading" className="font-display text-3xl md:text-5xl">Good finds, under $50.</h3>
              </div>
            </div>
            <div className="home-market-grid grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3 lg:grid-cols-6">
              {underFifty.slice(0, 6).map((product) => <DealCard key={product.id} product={product} ownerId={product.ownerId} homePresentation="standard" />)}
            </div>
          </section>
        )}
      </div>
    </section>
  );
};

export default HomeProductMarketplace;