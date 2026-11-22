/** Printful — print-on-demand fulfilment via the platform's Printful account. */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSecretStatus, saveSecret } from "@/lib/secretSettings";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle, ExternalLink, Loader2, Printer } from "lucide-react";

const PrintfulSection = () => {
  const { toast } = useToast();
  const [token, setToken] = useState("");
  const [has, setHas] = useState(false);
  const [storeId, setStoreId] = useState("");
  const [mode, setMode] = useState<"draft" | "auto">("draft");
  const [stores, setStores] = useState<{ id: number; name: string; type?: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["printful_store_id", "printful_fulfillment_mode"]);
      const get = (k: string) => data?.find((r: any) => r.key === k)?.value;
      const st = (await loadSecretStatus(["printful_api_token"])).printful_api_token;
      if (st.isSet) { setHas(true); setToken(st.hint || "••••"); }
      setStoreId(get("printful_store_id") || "");
      setMode(get("printful_fulfillment_mode") === "auto" ? "auto" : "draft");
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const rows = [
        { key: "printful_store_id", value: storeId.trim() },
        { key: "printful_fulfillment_mode", value: mode },
      ];
      const fresh = token && !token.startsWith("••");
      const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      if (fresh) await saveSecret("printful_api_token", token);
      if (fresh) { setHas(true); setToken("••••••••" + token.trim().slice(-4)); }
      toast({ title: "Printful settings saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const test = async () => {
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("printful-fulfill", { body: { action: "test" } });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const list = (data as any)?.stores ?? [];
      setStores(list);
      if (list.length && !storeId) setStoreId(String(list[0].id));
      toast({ title: "Printful connected", description: `${list.length} store(s) found.` });
    } catch (e: any) {
      toast({ title: "Could not reach Printful", description: e?.message, variant: "destructive" });
    } finally { setTesting(false); }
  };

  const ready = has && !!storeId;
  const inputCls = "w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground";

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center">
            <Printer className="h-5 w-5 text-primary" />
          </div>
          <div>
            <div className="font-semibold text-foreground">Printful — made-to-order products</div>
            <div className="text-xs text-muted-foreground">Printful prints and ships custom items for customizable stores</div>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${ready ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>
          {ready ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {ready ? "Connected" : "Not connected"}
        </span>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Private token</label>
        <input type="password" value={token} onChange={(e) => setToken(e.target.value)}
          onFocus={() => token.startsWith("••") && setToken("")}
          placeholder="Printful private token" className={`${inputCls} font-mono`} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Store</label>
            {stores.length ? (
              <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className={inputCls}>
                <option value="">— Select a store —</option>
                {stores.map((s) => <option key={s.id} value={String(s.id)}>{s.name}{s.type ? ` · ${s.type}` : ""}</option>)}
              </select>
            ) : (
              <input value={storeId} onChange={(e) => setStoreId(e.target.value)} placeholder="Store ID (or press Test)" className={`${inputCls} font-mono`} />
            )}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Order submission</label>
            <select value={mode} onChange={(e) => setMode(e.target.value as any)} className={inputCls}>
              <option value="draft">Draft — review before production</option>
              <option value="auto">Automatic — send to production on order</option>
            </select>
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <a href="https://developers.printful.com/tokens" target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            Get your token <ExternalLink className="h-3 w-3" />
          </a>
          <div className="flex items-center gap-2">
            <button onClick={test} disabled={testing} className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground disabled:opacity-50 inline-flex items-center gap-1.5">
              {testing && <Loader2 className="h-3 w-3 animate-spin" />} Test & fetch stores
            </button>
            <button onClick={save} disabled={saving} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
              {saving && <Loader2 className="h-3 w-3 animate-spin" />} Save
            </button>
          </div>
        </div>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup guide</div>
        <div>1. Sign in at Printful and open <span className="text-foreground font-medium">Developers → Your tokens</span> (developers.printful.com/tokens).</div>
        <div>2. Create a private token with access to <span className="text-foreground font-medium">all stores</span> and the orders, products and stores permissions.</div>
        <div>3. In Printful, make sure you have a store of type <span className="text-foreground font-medium">"Manual order / API"</span>.</div>
        <div>4. Paste the token above, press <span className="text-foreground font-medium">Test &amp; fetch stores</span>, pick the store and Save.</div>
        <div>5. Add a billing method in Printful so orders can go into production.</div>
      </div>
    </div>
  );
};

export default PrintfulSection;
