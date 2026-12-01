import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownRight, Check, ExternalLink, PackageCheck, RefreshCw, Save, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AiPostPublishButton from "@/components/admin/AiPostPublishButton";
import { AdminPage, EmptyState, StatusPill, SubTabs } from "@/components/admin/ui/AdminKit";
import { Kpi, Panel } from "@/components/admin/analytics/AnalyticsParts";
import { normalizeDropThreshold } from "@/lib/dealWatchdog";

type Filter = "all" | "price_drop" | "stock" | "new";
type WatchdogEvent = {
  id: string;
  product_id: string;
  kind: "price_drop" | "out_of_stock" | "back_in_stock";
  previous_price: number | null;
  current_price: number | null;
  drop_percent: number | null;
  status: "new" | "reviewed" | "featured" | "dismissed";
  created_at: string;
  products?: { title?: string; image_url?: string; slug?: string; is_featured?: boolean; tags?: string[] } | null;
  platform_listings?: { affiliate_url?: string; platforms?: { name?: string } | null } | null;
};

const price = (value: number | null) => value === null || value === undefined ? "—" : Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function DealWatchdogTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [threshold, setThreshold] = useState("15");
  const [schedule, setSchedule] = useState("daily");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busyId, setBusyId] = useState("");

  const { data: settings = [] } = useQuery({
    queryKey: ["deal-watchdog-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("admin_settings").select("key, value").in("key", ["price_drop_threshold", "price_refresh_schedule"]);
      if (error) throw error;
      return data || [];
    },
  });
  useEffect(() => {
    const savedThreshold = settings.find((s) => s.key === "price_drop_threshold")?.value;
    const savedSchedule = settings.find((s) => s.key === "price_refresh_schedule")?.value;
    if (savedThreshold !== undefined) setThreshold(savedThreshold);
    if (savedSchedule) setSchedule(savedSchedule);
  }, [settings]);

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["deal-watchdog-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deal_watchdog_events")
        .select("*, products(title, image_url, slug, is_featured, tags), platform_listings(affiliate_url, platforms(name))")
        .order("created_at", { ascending: false })
        .limit(150);
      if (error) throw error;
      return (data || []) as unknown as WatchdogEvent[];
    },
  });

  const visible = useMemo(() => events.filter((event) => {
    const matchesFilter = filter === "all" || (filter === "stock" ? event.kind !== "price_drop" : filter === "new" ? event.status === "new" : event.kind === filter);
    const matchesSearch = !search.trim() || event.products?.title?.toLowerCase().includes(search.trim().toLowerCase());
    return matchesFilter && matchesSearch;
  }), [events, filter, search]);

  const saveSettings = async () => {
    setSaving(true);
    const { error } = await supabase.from("admin_settings").upsert([
      { key: "price_drop_threshold", value: String(normalizeDropThreshold(threshold)) },
      { key: "price_refresh_schedule", value: schedule },
    ], { onConflict: "key" });
    setSaving(false);
    if (error) return toast({ title: "Couldn't save watchdog settings", description: error.message, variant: "destructive" });
    setThreshold(String(normalizeDropThreshold(threshold)));
    qc.invalidateQueries({ queryKey: ["deal-watchdog-settings"] });
    toast({ title: "Watchdog settings saved" });
  };

  const checkNow = async () => {
    setChecking(true);
    const { data, error } = await supabase.functions.invoke("refresh-prices", { body: { force: true, include_expired: true, limit: 30 } });
    setChecking(false);
    if (error) return toast({ title: "Price check failed", description: error.message, variant: "destructive" });
    await qc.invalidateQueries({ queryKey: ["deal-watchdog-events"] });
    toast({ title: "Price check finished", description: `${data?.processed ?? 0} products checked · ${data?.updated ?? 0} listings updated${data?.errors ? ` · ${data.errors} errors` : ""}` });
  };

  const setStatus = async (event: WatchdogEvent, status: WatchdogEvent["status"]) => {
    setBusyId(event.id);
    if (status === "featured") {
      const { error } = await supabase.from("products").update({ is_featured: true }).eq("id", event.product_id);
      if (error) {
        setBusyId("");
        return toast({ title: "Couldn't feature this deal", description: error.message, variant: "destructive" });
      }
    }
    const { error } = await supabase.from("deal_watchdog_events").update({ status }).eq("id", event.id);
    setBusyId("");
    if (error) return toast({ title: "Couldn't update the event", description: error.message, variant: "destructive" });
    await qc.invalidateQueries({ queryKey: ["deal-watchdog-events"] });
    toast({ title: status === "featured" ? "Deal featured on the storefront" : status === "dismissed" ? "Event dismissed" : "Event marked reviewed" });
  };

  const priceDrops = events.filter((e) => e.kind === "price_drop").length;
  const stockouts = events.filter((e) => e.kind === "out_of_stock").length;
  const fresh = events.filter((e) => e.status === "new").length;
  const hotDeals = events.filter((e) => e.kind === "price_drop" && e.products?.tags?.includes("Hot Deal")).length;

  return (
    <AdminPage
      title="Deal watchdog"
      description="Amazon price drops and real availability changes, ready for review and promotion."
      actions={<Button onClick={checkNow} disabled={checking}><RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />{checking ? "Checking prices…" : "Check prices now"}</Button>}
    >
      <div className="admin-kpi-grid">
        <Kpi label="Recent price drops" value={priceDrops} icon={ArrowDownRight} hint="Latest 150 events" />
        <Kpi label="Needs review" value={fresh} icon={Sparkles} />
        <Kpi label="Stockouts" value={stockouts} icon={AlertTriangle} />
        <Kpi label="Hot Deal tags" value={hotDeals} icon={PackageCheck} />
      </div>

      <Panel title="Watchdog settings">
        <div className="admin-form-grid admin-form-grid--3">
          <div className="admin-field">
            <label htmlFor="drop-threshold" className="text-foreground">Hot Deal price drop (%)</label>
            <Input id="drop-threshold" type="number" min="0" max="100" step="0.5" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            <p className="text-muted-foreground">A drop at or above this percentage creates an event and adds the Hot Deal tag.</p>
          </div>
          <div className="admin-field">
            <label htmlFor="watchdog-schedule" className="text-foreground">Automatic price checks</label>
            <Select value={schedule} onValueChange={setSchedule}>
              <SelectTrigger id="watchdog-schedule"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Off</SelectItem>
                <SelectItem value="twice_daily">Every 12 hours</SelectItem>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-muted-foreground">Failed or blocked checks never create a stockout.</p>
          </div>
          <div className="admin-field admin-field--full">
            <Button onClick={saveSettings} disabled={saving} className="w-fit"><Save className="h-4 w-4" />{saving ? "Saving…" : "Save watchdog settings"}</Button>
          </div>
        </div>
      </Panel>

      <Panel title="Watchdog activity" action={<Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" aria-label="Search watchdog products" className="w-full sm:w-56" />}>
        <SubTabs value={filter} onChange={(value) => setFilter(value as Filter)} tabs={[
          { id: "all", label: "All", count: events.length },
          { id: "new", label: "New", count: fresh },
          { id: "price_drop", label: "Price drops", count: priceDrops },
          { id: "stock", label: "Stock", count: events.filter((e) => e.kind !== "price_drop").length },
        ]} />
        {isLoading ? <p className="admin-empty text-muted-foreground">Loading watchdog activity…</p> : visible.length === 0 ? (
          <EmptyState title="No matching watchdog events" text="Run a price check after changing the threshold or wait for the next scheduled check." />
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((event) => {
              const product = event.products;
              const platform = event.platform_listings?.platforms?.name || "Amazon";
              return (
                <li key={event.id} className="py-4 flex flex-col lg:flex-row lg:items-center gap-3">
                  <img src={product?.image_url || "/placeholder.svg"} alt="" className="h-16 w-16 rounded-xl border border-border bg-secondary object-contain shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground line-clamp-2">{product?.title || "Product"}</p>
                      <StatusPill tone={event.kind === "price_drop" ? "good" : event.kind === "out_of_stock" ? "bad" : "info"}>
                        {event.kind === "price_drop" ? `${Number(event.drop_percent || 0).toFixed(1)}% off` : event.kind === "out_of_stock" ? "Out of stock" : "Back in stock"}
                      </StatusPill>
                      {product?.tags?.includes("Hot Deal") && <StatusPill tone="warn">Hot Deal</StatusPill>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {platform} · {event.kind === "price_drop" ? `${price(event.previous_price)} → ${price(event.current_price)}` : `Current price ${price(event.current_price)}`} · {new Date(event.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button asChild size="sm" variant="outline"><a href={`/product/${product?.slug || event.product_id}`} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" />View</a></Button>
                    {event.kind === "price_drop" && <AiPostPublishButton productId={event.product_id} variant="full" />}
                    {event.kind === "price_drop" && !product?.is_featured && <Button size="sm" variant="secondary" disabled={busyId === event.id} onClick={() => setStatus(event, "featured")}><Sparkles className="h-3.5 w-3.5" />Feature</Button>}
                    {event.status === "new" && <Button size="sm" variant="ghost" disabled={busyId === event.id} onClick={() => setStatus(event, "reviewed")}><Check className="h-3.5 w-3.5" />Reviewed</Button>}
                    {event.status !== "dismissed" && <Button size="sm" variant="ghost" disabled={busyId === event.id} onClick={() => setStatus(event, "dismissed")}>Dismiss</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </AdminPage>
  );
}
