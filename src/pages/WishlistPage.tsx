import { useEffect, useMemo, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useWishlist } from "@/hooks/useWishlist";
import { processProducts, type ProcessedProduct } from "@/lib/productHelpers";
import { useCurrency } from "@/hooks/useCurrency";
import BrandHeader from "@/components/BrandHeader";
import MobileBottomNav from "@/components/MobileBottomNav";
import SideMenu from "@/components/SideMenu";
import WishlistButton from "@/components/WishlistButton";
import { Heart, ExternalLink, TrendingDown, TrendingUp, Minus, Loader2 } from "lucide-react";
import { LineChart, Line, ResponsiveContainer, Tooltip, YAxis, XAxis } from "recharts";

interface PricePoint {
  date: string; // ISO day
  price: number;
}

const WishlistCard = ({ product }: { product: ProcessedProduct }) => {
  const { formatPrice } = useCurrency();
  const [history, setHistory] = useState<PricePoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const listingIds = product.listings.map((l) => l.id);
      let points: PricePoint[] = [];
      if (listingIds.length) {
        const { data } = await supabase
          .from("price_history")
          .select("price, recorded_at, listing_id")
          .in("listing_id", listingIds)
          .gte("recorded_at", since)
          .order("recorded_at", { ascending: true });

        // Reduce to MIN price per day across all listings (best deal that day)
        const byDay: Record<string, number> = {};
        (data || []).forEach((r: any) => {
          const day = new Date(r.recorded_at).toISOString().slice(0, 10);
          const p = Number(r.price);
          if (byDay[day] === undefined || p < byDay[day]) byDay[day] = p;
        });
        points = Object.entries(byDay).map(([date, price]) => ({ date, price }));
      }
      // Always include today's current best price as final point
      const todayKey = new Date().toISOString().slice(0, 10);
      if (product.bestPrice > 0) {
        const idx = points.findIndex((p) => p.date === todayKey);
        if (idx >= 0) points[idx].price = Math.min(points[idx].price, product.bestPrice);
        else points.push({ date: todayKey, price: product.bestPrice });
      }
      // Sort + ensure at least 2 points so the line shows
      points.sort((a, b) => a.date.localeCompare(b.date));
      if (points.length === 1 && product.bestPrice > 0) {
        const yest = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        points.unshift({ date: yest, price: points[0].price });
      }
      setHistory(points);
      setLoading(false);
    })();
  }, [product.id]);

  const stats = useMemo(() => {
    if (history.length === 0) return null;
    const prices = history.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const first = prices[0];
    const last = prices[prices.length - 1];
    const change = last - first;
    const pct = first > 0 ? Math.round((change / first) * 100) : 0;
    return { min, max, first, last, change, pct };
  }, [history]);

  const trendIcon = !stats || stats.change === 0 ? Minus : stats.change < 0 ? TrendingDown : TrendingUp;
  const TrendIconComp = trendIcon;
  const trendColor = !stats || stats.change === 0
    ? "text-muted-foreground"
    : stats.change < 0
      ? "text-green-600"
      : "text-rose-500";

  return (
    <div className="h-full overflow-hidden rounded-lg border border-[#E5E5E5] bg-white">
      <div className="flex gap-3 p-3 sm:p-4">
        <Link to={`/product/${product.id}`} className="shrink-0">
          <img
            src={product.image}
            alt={product.title}
            className="h-20 w-20 rounded-lg border border-[#E5E5E5] bg-white object-contain sm:h-24 sm:w-24"
            onError={(e) => { (e.target as HTMLImageElement).src = "/placeholder.svg"; }}
          />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            <Link to={`/product/${product.id}`} className="flex-1 min-w-0">
              <h3 className="text-sm font-semibold text-foreground line-clamp-2 leading-snug hover:text-primary transition-colors">
                {product.title}
              </h3>
            </Link>
            <WishlistButton productId={product.id} />
          </div>
          <div className="price-typography flex items-baseline gap-2 mt-1.5 flex-wrap">
            <span className="text-lg font-extrabold text-foreground">{formatPrice(product.bestPrice)}</span>
            {product.originalPrice > product.bestPrice && (
              <span className="text-xs text-muted-foreground line-through">{formatPrice(product.originalPrice)}</span>
            )}
            {product.discountPercent > 0 && (
              <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-foreground">-{product.discountPercent}%</span>
            )}
          </div>
          {stats && (
            <div className={`flex items-center gap-1 mt-1 text-[11px] font-semibold ${trendColor}`}>
              <TrendIconComp className="h-3 w-3" />
              {stats.change === 0
                ? "Stable last 30 days"
                : `${stats.change < 0 ? "Down" : "Up"} ${Math.abs(stats.pct)}% (30d)`}
              <span className="text-muted-foreground font-normal ml-1">
                · low {formatPrice(stats.min)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Chart */}
      <div className="h-28 bg-[#F7F7F5] px-2 pb-2">
        {loading ? (
          <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
            <Loader2 className="h-3 w-3 animate-spin mr-1" /> Loading price history…
          </div>
        ) : history.length < 2 ? (
          <div className="h-full flex items-center justify-center text-muted-foreground text-[11px]">
            Not enough price history yet — we'll record drops over time.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <XAxis dataKey="date" hide />
              <YAxis domain={["dataMin - 1", "dataMax + 1"]} hide />
              <Tooltip
                contentStyle={{
                  background: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 10,
                  fontSize: 11,
                }}
                labelFormatter={(d) => new Date(d as string).toLocaleDateString()}
                formatter={(v: any) => [formatPrice(Number(v)), "Price"]}
              />
              <Line
                type="monotone"
                dataKey="price"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={{ r: 2 }}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="flex gap-2 border-t border-[#E5E5E5] bg-[#F7F7F5] p-3">
        <Link
          to={`/product/${product.id}`}
          className="flex-1 rounded-lg border border-[#E5E5E5] bg-white py-2 text-center text-xs font-bold text-foreground transition-colors hover:bg-[#EEEEEB]"
        >
          Compare prices
        </Link>
        {product.listings[0]?.affiliateUrl && (
          <a
            href={product.listings[0].affiliateUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-center text-xs font-bold text-accent-foreground transition-opacity hover:opacity-90"
          >
            <ExternalLink className="h-3 w-3" /> Buy now
          </a>
        )}
      </div>
    </div>
  );
};

const WishlistPage = () => {
  const { user, loading: authLoading } = useAuth();
  const { ids, loading: wlLoading } = useWishlist();
  const [products, setProducts] = useState<ProcessedProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const idArr = Array.from(ids);
      if (idArr.length === 0) {
        setProducts([]);
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("products")
        .select("*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))")
        .in("id", idArr);
      setProducts(processProducts((data as any) || []));
      setLoading(false);
    })();
  }, [user, ids]);

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen bg-background">
      <><SideMenu /><BrandHeader /><MobileBottomNav /></>
      <div className="container mx-auto px-4 py-6 md:py-10 max-w-5xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-rose-500/10 flex items-center justify-center">
            <Heart className="h-5 w-5 fill-rose-500 text-rose-500" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold text-foreground">My Wishlist</h1>
            <p className="text-xs text-muted-foreground">
              Track 30-day price trends on the deals you love.
            </p>
          </div>
        </div>

        {loading || wlLoading ? (
          <div className="py-16 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" /> Loading wishlist…
          </div>
        ) : products.length === 0 ? (
          <div className="bg-card rounded-3xl border border-border shadow-card p-10 text-center">
            <Heart className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-foreground mb-1">Your wishlist is empty</h2>
            <p className="text-sm text-muted-foreground mb-5">
              Tap the ❤️ on any deal to start tracking its price.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 gradient-teal text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:opacity-90 transition-all"
            >
              Browse deals
            </Link>
          </div>
        ) : (
          <div className="editorial-product-grid">
            {products.map((p) => <WishlistCard key={p.id} product={p} />)}
          </div>
        )}
      </div>
    </div>
  );
};

export default WishlistPage;
