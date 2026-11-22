/** Prodigi — wall art, canvas and framed prints via the platform's Prodigi account. */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSecretStatus, saveSecret } from "@/lib/secretSettings";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle, ExternalLink, Frame, Loader2 } from "lucide-react";

type Env = "live" | "sandbox";
type Mode = "manual" | "auto";
const METHODS = ["Budget", "Standard", "Express", "Overnight"] as const;

const ProdigiSection = () => {
  const { toast } = useToast();
  const [key, setKey] = useState("");
  const [has, setHas] = useState(false);
  const [env, setEnv] = useState<Env>("live");
  const [mode, setMode] = useState<Mode>("manual");
  const [method, setMethod] = useState<string>("Standard");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("admin_settings").select("key, value")
        .in("key", ["prodigi_environment", "prodigi_fulfillment_mode", "prodigi_shipping_method"]);
      const get = (k: string) => data?.find((r: any) => r.key === k)?.value;
      const st = (await loadSecretStatus(["prodigi_api_key"])).prodigi_api_key;
      if (st.isSet) { setHas(true); setKey(st.hint || "••••"); }
      setEnv(get("prodigi_environment") === "sandbox" ? "sandbox" : "live");
      setMode(get("prodigi_fulfillment_mode") === "auto" ? "auto" : "manual");
      setMethod(METHODS.includes(get("prodigi_shipping_method") as any) ? get("prodigi_shipping_method")! : "Standard");
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const { error } = await supabase.from("admin_settings").upsert([
        { key: "prodigi_environment", value: env },
        { key: "prodigi_fulfillment_mode", value: mode },
        { key: "prodigi_shipping_method", value: method },
      ], { onConflict: "key" });
      if (error) throw error;
      const fresh = key && !key.startsWith("••");
      if (fresh) { await saveSecret("prodigi_api_key", key); setHas(true); setKey("••••••••" + key.trim().slice(-4)); }
      toast({ title: "Prodigi settings saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const test = async () => {
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("prodigi-fulfill", { body: { action: "test" } });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setVerified(true);
      toast({ title: "Prodigi connected", description: `${(data as any).environment === "sandbox" ? "Sandbox" : "Live"} key works.` });
    } catch (e: any) {
      setVerified(false);
      toast({ title: "Could not reach Prodigi", description: e?.message, variant: "destructive" });
    } finally { setTesting(false); }
  };

  const inputCls = "w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground";

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
            <Frame className="h-5 w-5 text-primary" />
          </div>
          <div>
            <div className="font-semibold text-foreground">Prodigi — wall art &amp; framed prints</div>
            <div className="text-xs text-muted-foreground">Prodigi prints and ships canvas, framed prints and posters worldwide</div>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${has ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>
          {has ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {has ? (verified ? "Connected · verified" : "Key saved") : "Not connected"}
        </span>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">API key (X-API-Key)</label>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)}
          onFocus={() => key.startsWith("••") && setKey("")}
          placeholder="Paste your Prodigi API key" className={`${inputCls} font-mono`} autoComplete="off" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Account</label>
            <select value={env} onChange={(e) => setEnv(e.target.value as Env)} className={inputCls}>
              <option value="live">Live — real orders, real charges</option>
              <option value="sandbox">Sandbox — test only</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Order submission</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className={inputCls}>
              <option value="manual">Manual — I press “Send to print partner”</option>
              <option value="auto">Automatic — send when the order is paid</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Shipping speed</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
              {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <a href="https://dashboard.prodigi.com/settings/api" target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            Get your API key <ExternalLink className="h-3 w-3" />
          </a>
          <div className="flex items-center gap-2">
            <button onClick={test} disabled={testing || !has} className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground disabled:opacity-50 inline-flex items-center gap-1.5">
              {testing && <Loader2 className="h-3 w-3 animate-spin" />} Test connection
            </button>
            <button onClick={save} disabled={saving} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
              {saving && <Loader2 className="h-3 w-3 animate-spin" />} Save
            </button>
          </div>
        </div>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup guide</div>
        <div>1. In Prodigi open <span className="text-foreground font-medium">Settings → API</span>, press Show key and copy it.</div>
        <div>2. Paste it above, pick <span className="text-foreground font-medium">Live</span> (or Sandbox for a sandbox key), press Save, then Test connection.</div>
        <div>3. Add a payment method in Prodigi <span className="text-foreground font-medium">Billing</span> so orders can be printed.</div>
        <div>4. Below, under <span className="text-foreground font-medium">Approved blank items</span>, choose Prodigi and add SKUs (e.g. GLOBAL-CFPM-16X20).</div>
        <div>5. Order updates and tracking arrive automatically — no webhook to set up in Prodigi.</div>
      </div>
    </div>
  );
};

export default ProdigiSection;
