import { useEffect, useState } from "react";
import { Download, Link2, MousePointerClick, Percent, RefreshCw, Users } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { estimatedCommission, resolveRange, RangeId } from "@/lib/analyticsRange";
import { useAdminAnalytics, useCommissionPercent } from "@/hooks/useAdminAnalytics";
import ProductClicksPanel from "./analytics/ProductClicksPanel";
import { BarList, Kpi, PageHeading, Panel, RangePicker, TrendChart, countryName, flag, money } from "./analytics/AnalyticsParts";

export default function ClickAnalyticsTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [range, setRange] = useState<RangeId>("30d");
  const [cf, setCf] = useState("");
  const [ct, setCt] = useState("");
  const { from, to } = resolveRange(range, new Date(), cf, ct);
  const { data, isLoading, error, refetch, isFetching } = useAdminAnalytics(from, to);
  const { data: savedPct = 4 } = useCommissionPercent();
  const [pct, setPct] = useState(String(savedPct));
  const [exporting, setExporting] = useState(false);
  useEffect(() => setPct(String(savedPct)), [savedPct]);

  const pctNum = Number(pct) || 0;
  const commission = estimatedCommission(Number(data?.clicked_value || 0), pctNum);

  const saveRate = async () => {
    if (!(pctNum >= 0 && pctNum <= 100)) { toast({ title: "Enter a rate between 0 and 100", variant: "destructive" }); return; }
    const { error: e } = await supabase.from("admin_settings").upsert({ key: "est_commission_percent", value: String(pctNum) }, { onConflict: "key" });
    if (e) toast({ title: "Couldn't save rate", description: e.message, variant: "destructive" });
    else { toast({ title: "Commission rate saved" }); qc.invalidateQueries({ queryKey: ["admin-setting", "est_commission_percent"] }); }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const rows: any[] = [];
      for (let page = 0; page < 50; page++) {
        let q = supabase.from("affiliate_clicks")
          .select("clicked_at, country_code, region, category_name, platform_listings(price, platforms(name), products(title))")
          .lt("clicked_at", to).order("clicked_at", { ascending: false }).range(page * 1000, page * 1000 + 999);
        if (from) q = q.gte("clicked_at", from);
        const { data: chunk, error: e } = await q;
        if (e) throw e;
        rows.push(...(chunk || []));
        if (!chunk || chunk.length < 1000) break;
      }
      const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = ["Time,Product,Platform,Price,Category,Country,Region",
        ...rows.map((r) => [r.clicked_at, r.platform_listings?.products?.title, r.platform_listings?.platforms?.name, r.platform_listings?.price, r.category_name, r.country_code, r.region].map(esc).join(","))].join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url; a.download = `deal-clicks-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
      toast({ title: `Downloaded ${rows.length} clicks` });
    } catch (e: any) {
      toast({ title: "Export failed", description: e.message, variant: "destructive" });
    }
    setExporting(false);
  };

  return (
    <div className="admin-stack">
      <PageHeading title="Click analytics" description="Every time a shopper taps View Deal, it is counted here — by product, store, category and country. Admin and bot clicks are left out."
        actions={<>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={exporting}><Download className="h-3.5 w-3.5" /> {exporting ? "Preparing…" : "Export CSV"}</Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /></Button>
        </>} />
      <RangePicker value={range} onChange={setRange} from={cf} to={ct} onFrom={setCf} onTo={setCt} />
      {error && <p className="admin-alert">Couldn't load click data: {(error as Error).message}</p>}

      <div className="admin-kpi-grid">
        <Kpi label="Deal clicks" icon={MousePointerClick} loading={isLoading} value={(data?.clicks ?? 0).toLocaleString()} current={data?.clicks} previous={data?.prev_clicks} hint="vs previous period" />
        <Kpi label="Click rate" icon={Users} loading={isLoading} value={`${data?.visitors ? ((data.clicks / data.visitors) * 100).toFixed(1) : "0.0"}%`} hint={`${(data?.visitors ?? 0).toLocaleString()} visitors`} />
        <Kpi label="Est. commission" icon={Percent} loading={isLoading} value={money(commission)} hint={`${pctNum}% of ${money(Number(data?.clicked_value || 0))} clicked`} />
        <Kpi label="Share-link clicks" icon={Link2} loading={isLoading} value={(data?.business?.deep_link_clicks ?? 0).toLocaleString()} hint="All time, Curator District links" />
      </div>

      <Panel title="Clicks over time">
        <TrendChart data={data?.series || []} bucket={data?.bucket || "day"} series={[{ key: "clicks", label: "Deal clicks", color: "hsl(var(--primary))" }]} />
      </Panel>

      <div className="admin-grid-2">
        <Panel title="By category"><BarList rows={data?.categories || []} /></Panel>
        <Panel title="By store"><BarList rows={data?.platforms || []} /></Panel>
        <Panel title="By country"><BarList rows={data?.click_countries || []} format={(c) => `${flag(c)}  ${countryName(c)}`} /></Panel>
        <Panel title="By curator shop"><BarList rows={data?.shops || []} /></Panel>
      </div>

      <Panel title="Top products">
        {data?.top_products?.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>#</th><th>Product</th><th className="text-right">Clicks</th><th className="text-right">Est. commission</th></tr></thead>
              <tbody>
                {data.top_products.map((p, i) => (
                  <tr key={(p.id || "x") + i}>
                    <td className="text-muted-foreground">{i + 1}</td>
                    <td><div className="admin-cell-product">{p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <span className="admin-rank-img" />}<span className="text-foreground">{p.title}</span></div></td>
                    <td className="text-right text-foreground font-semibold">{p.clicks}</td>
                    <td className="text-right text-muted-foreground">{money(estimatedCommission(Number(p.value), pctNum))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="admin-empty text-muted-foreground">No deal clicks in this period yet.</p>}
      </Panel>

      <ProductClicksPanel />

      <Panel title="Commission estimate">
        <div className="admin-inline-form">
          <label htmlFor="commission-rate" className="text-muted-foreground">Average commission rate (%)</label>
          <input id="commission-rate" type="number" min={0} max={100} step={0.5} value={pct} onChange={(e) => setPct(e.target.value)} />
          <Button size="sm" onClick={saveRate}>Save rate</Button>
        </div>
        <p className="text-xs text-muted-foreground mt-2">An estimate only — actual earnings come from each store's affiliate report.</p>
      </Panel>
    </div>
  );
}
