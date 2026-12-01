import { Helmet } from "react-helmet-async";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { TrendingDown, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import MobileBottomNav from "@/components/MobileBottomNav";
import Footer from "@/components/Footer";
import DealCard from "@/components/DealCard";
import { Button } from "@/components/ui/button";
import { processProducts } from "@/lib/productHelpers";
import { useAuth } from "@/hooks/useAuth";
import { useWishlist } from "@/hooks/useWishlist";

type Drop = { product_id: string; previous_price: number | null; current_price: number | null; drop_percent: number | null; dropped_at: string };

export function usePriceDrops() {
  return useQuery({
    queryKey: ["public-price-drops"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("public_price_drops", { _days: 30, _limit: 60 });
      if (error) throw error;
      const drops = ((data ?? []) as Drop[]).sort((a, b) => b.dropped_at.localeCompare(a.dropped_at));
      if (!drops.length) return [];
      const { data: rows, error: pErr } = await supabase
        .from("products")
        .select("*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url, is_active))")
        .in("id", drops.map((d) => d.product_id));
      if (pErr) throw pErr;
      const byId = new Map(processProducts((rows ?? []) as any).map((p) => [p.id, p]));
      return drops.flatMap((d) => (byId.get(d.product_id) ? [{ drop: d, product: byId.get(d.product_id)! }] : []));
    },
  });
}

export default function PriceDropsPage() {
  const { data = [], isLoading, error } = usePriceDrops();
  const { user } = useAuth();
  const { isWishlisted } = useWishlist();
  const [params, setParams] = useSearchParams();
  const mine = params.get("view") === "tracked";
  const list = mine ? data.filter((d) => isWishlisted(d.product.id)) : data;

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <Helmet><title>Today's Price Drops · Curator District</title></Helmet>
      <SideMenu />
      <BrandHeader />
      <main className="px-4 py-8 md:px-8 md:py-12">
        <p className="editorial-eyebrow flex items-center gap-2 text-primary"><TrendingDown className="h-4 w-4" />Deal Club</p>
        <h1 className="mt-2 font-display text-4xl md:text-5xl text-foreground">Today's Price Drops</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Curated finds whose price just fell. Save an item with Track Price and its drops show up under “My tracked items”.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant={mine ? "outline" : "default"} size="sm" onClick={() => setParams({})}>All drops</Button>
          {user ? (
            <Button variant={mine ? "default" : "outline"} size="sm" onClick={() => setParams({ view: "tracked" })}><Bell className="mr-1 h-4 w-4" />My tracked items</Button>
          ) : (
            <Button variant="outline" size="sm" asChild><Link to="/login">Sign in to track prices</Link></Button>
          )}
        </div>
        {isLoading && <p className="mt-10 text-muted-foreground">Loading price drops…</p>}
        {error && <p className="mt-10 text-destructive">Couldn't load price drops. Please try again.</p>}
        {!isLoading && !error && list.length === 0 && (
          <p className="mt-10 text-muted-foreground">{mine ? "None of your tracked items has dropped in the last 30 days yet." : "No price drops in the last 30 days — check back soon."}</p>
        )}
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {list.map(({ drop, product }, i) => (
            <div key={product.id} className="relative">
              {drop.drop_percent != null && (
                <span className="absolute left-2 top-2 z-10 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">↓ {Math.round(Number(drop.drop_percent))}%</span>
              )}
              <DealCard product={product} index={i} />
            </div>
          ))}
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
