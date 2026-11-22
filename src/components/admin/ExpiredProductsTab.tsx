import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Clock, RefreshCw, Save, AlertCircle, Package } from "lucide-react";

const KEYS = [
  "expiry_mode",
  "expiry_min_discount",
  "expiry_recheck_hours",
  "expiry_auto_restore",
];

const ExpiredProductsTab = () => {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"no_discount" | "out_of_stock">("no_discount");
  const [minDiscount, setMinDiscount] = useState("1");
  const [recheckHours, setRecheckHours] = useState("24");
  const [autoRestore, setAutoRestore] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [expired, setExpired] = useState<any[]>([]);

  const loadExpired = async () => {
    const { data, error } = await supabase
      .from("products")
      .select("id, title, image_url, expired_at, updated_at")
      .eq("is_hidden", true)
      .not("expired_at", "is", null)
      .order("expired_at", { ascending: false })
      .limit(50);
    if (error) { toast.error(`Couldn't load expired deals: ${error.message}`); return; }
    setExpired(data || []);
  };

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from("admin_settings").select("key, value").in("key", KEYS);
      if (error) toast.error(`Couldn't load expiry settings: ${error.message}`);
      (data || []).forEach((r: any) => {
        if (r.key === "expiry_mode") setMode((r.value || "no_discount") as any);
        if (r.key === "expiry_min_discount") setMinDiscount(r.value || "1");
        if (r.key === "expiry_recheck_hours") setRecheckHours(r.value || "24");
        if (r.key === "expiry_auto_restore") setAutoRestore(r.value !== "false");
      });
    })();
    loadExpired();
  }, []);

  const save = async () => {
    setSaving(true);
    const rows = [
      { key: "expiry_mode", value: mode },
      { key: "expiry_min_discount", value: String(Number(minDiscount) || 0) },
      { key: "expiry_recheck_hours", value: Number.isFinite(Number(recheckHours)) && Number(recheckHours) >= 0 ? String(Number(recheckHours)) : "24" },
      { key: "expiry_auto_restore", value: autoRestore ? "true" : "false" },
    ];
    const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success("Expiry settings saved");
  };

  const recheckNow = async () => {
    setRunning(true);
    const { data, error } = await supabase.functions.invoke("refresh-prices", {
      body: { force: true, include_expired: true, limit: 40 },
    });
    setRunning(false);
    if (error) toast.error(error.message);
    else {
      toast.success(`Checked ${(data as any)?.processed ?? 0} • restored ${(data as any)?.restored ?? 0} • expired ${(data as any)?.expired ?? 0}`);
      loadExpired();
    }
  };

  const restore = async (id: string) => {
    const { error } = await supabase.from("products").update({ is_hidden: false, expired_at: null } as any).eq("id", id);
    if (error) { toast.error(`Couldn't restore: ${error.message}`); return; }
    toast.success("Product restored");
    queryClient.invalidateQueries({ queryKey: ["products"] });
    loadExpired();
  };

  const hoursOptions = [
    { v: "12", l: "12 hours" },
    { v: "24", l: "1 day" },
    { v: "72", l: "3 days" },
    { v: "168", l: "7 days" },
    { v: "0", l: "Never (keep expired)" },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Expired deals</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Control when a product is treated as an expired deal and when its price is automatically re-checked.
        </p>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
        <div>
          <label className="text-sm font-medium text-foreground">Expire a product when…</label>
          <div className="grid gap-2 mt-2">
            <button
              onClick={() => setMode("no_discount")}
              className={`text-left px-4 py-3 rounded-xl border text-sm transition ${mode === "no_discount" ? "border-primary bg-primary/10" : "border-border bg-secondary"}`}
            >
              <span className="font-medium text-foreground">No discount available</span>
              <p className="text-xs text-muted-foreground mt-0.5">Product is hidden if the current price has no meaningful discount.</p>
            </button>
            <button
              onClick={() => setMode("out_of_stock")}
              className={`text-left px-4 py-3 rounded-xl border text-sm transition ${mode === "out_of_stock" ? "border-primary bg-primary/10" : "border-border bg-secondary"}`}
            >
              <span className="font-medium text-foreground">Only when unavailable</span>
              <p className="text-xs text-muted-foreground mt-0.5">Keep products live even at full price; hide only if the listing is gone.</p>
            </button>
          </div>
        </div>

        {mode === "no_discount" && (
          <div>
            <label className="text-sm font-medium text-foreground">Minimum discount to stay live (%)</label>
            <input
              type="number" min={0} max={90} value={minDiscount}
              onChange={(e) => setMinDiscount(e.target.value)}
              className="w-32 mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
            />
          </div>
        )}

        <div>
          <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" /> Keep marked expired for
          </label>
          <select
            value={recheckHours}
            onChange={(e) => setRecheckHours(e.target.value)}
            className="w-full sm:w-64 mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
          >
            {hoursOptions.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <p className="text-xs text-muted-foreground mt-1">
            After this period the price is fetched again automatically during the next refresh run.
          </p>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-foreground">
          <input type="checkbox" checked={autoRestore} onChange={(e) => setAutoRestore(e.target.checked)} className="h-4 w-4 accent-primary" />
          Automatically bring products back when a valid deal is found again
        </label>

        <div className="flex gap-2 pt-1">
          <button onClick={save} disabled={saving}
            className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50">
            <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save settings"}
          </button>
          <button onClick={recheckNow} disabled={running}
            className="inline-flex items-center gap-2 bg-secondary text-foreground px-4 py-2.5 rounded-xl text-sm font-semibold border border-border hover:bg-secondary/70 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${running ? "animate-spin" : ""}`} /> Re-check expired now
          </button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5 mb-3">
          <AlertCircle className="h-4 w-4 text-destructive" /> Currently expired ({expired.length})
        </h3>
        {expired.length === 0 ? (
          <p className="text-sm text-muted-foreground flex items-center gap-2"><Package className="h-4 w-4" /> No expired products.</p>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {expired.map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-2 rounded-xl bg-secondary">
                <img src={p.image_url || "/placeholder.svg"} alt={p.title} className="w-10 h-10 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-foreground truncate">{p.title}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Expired {p.expired_at ? new Date(p.expired_at).toLocaleString() : "—"}
                  </p>
                </div>
                <button onClick={() => restore(p.id)}
                  className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground">
                  Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExpiredProductsTab;
