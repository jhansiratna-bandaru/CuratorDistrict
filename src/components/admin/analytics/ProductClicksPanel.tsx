import { useEffect, useState } from "react";
import { useProductClickCounts } from "@/hooks/useAdminAnalytics";
import { Panel } from "./AnalyticsParts";

const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";

/** Every product shoppers clicked, with 7-day, 30-day and all-time counts. */
export default function ProductClicksPanel() {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setSearch(text), 300);
    return () => window.clearTimeout(t);
  }, [text]);
  const { data = [], isLoading, error } = useProductClickCounts(search);

  return (
    <Panel
      title="Clicks per product"
      action={<input type="search" aria-label="Search products" placeholder="Search products" value={text} onChange={(e) => setText(e.target.value)}
        className="h-8 rounded-lg border border-border bg-card px-3 text-sm text-foreground" />}
    >
      <p className="text-xs text-muted-foreground mb-2">Shopper clicks on View Deal. Clicks by admins, by a shop on its own products and by bots are not counted.</p>
      {error && <p className="admin-alert">Couldn't load product clicks: {(error as Error).message}</p>}
      {isLoading ? <p className="admin-empty text-muted-foreground">Loading…</p> : data.length ? (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Product</th><th>Shop</th><th className="text-right">7 days</th><th className="text-right">30 days</th><th className="text-right">All time</th><th className="text-right">Last click</th></tr></thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.product_id}>
                  <td><div className="admin-cell-product">{p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <span className="admin-rank-img" />}<span className="text-foreground">{p.title}</span></div></td>
                  <td className="text-muted-foreground">{p.shop}</td>
                  <td className="text-right text-foreground">{p.clicks_7d}</td>
                  <td className="text-right text-foreground font-semibold">{p.clicks_30d}</td>
                  <td className="text-right text-foreground">{p.clicks_total}</td>
                  <td className="text-right text-muted-foreground">{shortDate(p.last_click)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="admin-empty text-muted-foreground">{search ? "No clicked products match that search." : "No shopper clicks yet."}</p>}
    </Panel>
  );
}
