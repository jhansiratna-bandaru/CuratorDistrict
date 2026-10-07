import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Store, ExternalLink, TrendingUp, Package } from "lucide-react";
import { Link } from "react-router-dom";

interface Sub { user_id: string; display_name: string; shop_slug: string; amazon_tag: string | null; is_active: boolean; }

export default function SubshopAnalyticsTab() {
  const [subs, setSubs] = useState<Sub[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [clicks, setClicks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<"7" | "30" | "all">("30");

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [s, p, c] = await Promise.all([
        supabase.from("subadmin_profiles").select("user_id, display_name, shop_slug, amazon_tag, is_active"),
        supabase.from("products").select("id, owner_id, title").not("owner_id", "is", null),
        supabase.from("affiliate_clicks").select("product_id, clicked_at, country_code").limit(5000).order("clicked_at", { ascending: false }),
      ]);
      setSubs((s.data as Sub[]) || []);
      setProducts((p.data as any[]) || []);
      setClicks((c.data as any[]) || []);
      setLoading(false);
    })();
  }, []);

  const cutoff = useMemo(() => {
    if (range === "all") return 0;
    return Date.now() - Number(range) * 86400000;
  }, [range]);

  const stats = useMemo(() => {
    const byOwner: Record<string, { products: any[]; clickIds: Set<string> }> = {};
    for (const s of subs) byOwner[s.user_id] = { products: [], clickIds: new Set() };
    const productOwner: Record<string, string> = {};
    for (const p of products) {
      if (!byOwner[p.owner_id]) continue;
      byOwner[p.owner_id].products.push(p);
      productOwner[p.id] = p.owner_id;
    }
    const filteredClicks = clicks.filter((c) => !cutoff || new Date(c.clicked_at).getTime() >= cutoff);
    const clicksByProduct: Record<string, number> = {};
    for (const c of filteredClicks) {
      const o = productOwner[c.product_id];
      if (!o) continue;
      byOwner[o].clickIds.add(c.product_id + "_" + c.clicked_at);
      clicksByProduct[c.product_id] = (clicksByProduct[c.product_id] || 0) + 1;
    }
    return subs.map((s) => {
      const o = byOwner[s.user_id];
      const totalClicks = filteredClicks.filter((c) => productOwner[c.product_id] === s.user_id).length;
      const topProducts = o.products
        .map((p) => ({ ...p, clicks: clicksByProduct[p.id] || 0 }))
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 5);
      return { sub: s, productCount: o.products.length, totalClicks, topProducts };
    }).sort((a, b) => b.totalClicks - a.totalClicks);
  }, [subs, products, clicks, cutoff]);

  if (loading) return <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading analytics…</div>;

  const grandClicks = stats.reduce((a, s) => a + s.totalClicks, 0);
  const grandProducts = stats.reduce((a, s) => a + s.productCount, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Sub-Shop Analytics</h2>
          <p className="text-xs text-muted-foreground mt-1">Click tracking and product activity per curator shop.</p>
        </div>
        <div className="flex gap-1.5 bg-secondary rounded-xl p-1">
          {(["7", "30", "all"] as const).map((r) => (
            <button key={r} onClick={() => setRange(r)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {r === "all" ? "All time" : `Last ${r}d`}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat icon={Store} label="Active shops" value={subs.filter((s) => s.is_active).length} />
        <Stat icon={Package} label="Total products" value={grandProducts} />
        <Stat icon={TrendingUp} label="Total clicks" value={grandClicks} />
      </div>

      {!stats.length ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center text-sm text-muted-foreground">
          No sub-shops yet.
        </div>
      ) : (
        <div className="space-y-3">
          {stats.map(({ sub, productCount, totalClicks, topProducts }) => (
            <div key={sub.user_id} className="bg-card border border-border rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-foreground">{sub.display_name}</h3>
                    {!sub.is_active && <span className="text-[10px] uppercase tracking-wider bg-destructive/10 text-destructive px-2 py-0.5 rounded-full">Disabled</span>}
                  </div>
                  <Link to={`/shop/${sub.shop_slug}`} className="text-xs text-primary inline-flex items-center gap-1 hover:underline">
                    /shop/{sub.shop_slug} <ExternalLink className="h-3 w-3" />
                  </Link>
                  {sub.amazon_tag && <p className="text-[10px] text-muted-foreground mt-0.5">Tag: <code>{sub.amazon_tag}</code></p>}
                </div>
                <div className="flex gap-4 text-right">
                  <div><div className="text-lg font-bold text-foreground">{productCount}</div><div className="text-[10px] uppercase tracking-wider text-muted-foreground">Products</div></div>
                  <div><div className="text-lg font-bold text-primary">{totalClicks}</div><div className="text-[10px] uppercase tracking-wider text-muted-foreground">Clicks</div></div>
                </div>
              </div>
              {topProducts.length > 0 && totalClicks > 0 && (
                <div className="border-t border-border pt-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Top products</div>
                  <div className="space-y-1">
                    {topProducts.filter((p) => p.clicks > 0).map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs">
                        <span className="text-foreground truncate flex-1 mr-3">{p.title}</span>
                        <span className="text-muted-foreground">{p.clicks} clicks</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <div className="bg-card border border-border rounded-2xl p-4">
      <div className="flex items-center gap-2 text-muted-foreground mb-1"><Icon className="h-4 w-4" /><span className="text-[10px] uppercase tracking-wider">{label}</span></div>
      <div className="text-2xl font-bold text-foreground">{value}</div>
    </div>
  );
}
