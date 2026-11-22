/**
 * Printify — print-on-demand fulfilment for own-store products.
 * Stores the API token, the selected shop and how orders are sent
 * (saved as a draft for review, or straight into production).
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSecretStatus, saveSecret } from "@/lib/secretSettings";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle, ExternalLink, Loader2, Shirt } from "lucide-react";

interface Shop {
  id: number | string;
  title: string;
  sales_channel?: string;
}

const PrintifySection = () => {
  const { toast } = useToast();
  const [token, setToken] = useState("");
  const [has, setHas] = useState(false);
  const [shopId, setShopId] = useState("");
  const [mode, setMode] = useState<"draft" | "auto">("draft");
  const [shops, setShops] = useState<Shop[]>([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["printify_shop_id", "printify_fulfillment_mode"]);
      const get = (k: string) => data?.find((r: any) => r.key === k)?.value;
      const st = (await loadSecretStatus(["printify_api_token"])).printify_api_token;
      if (st.isSet) {
        setHas(true);
        setToken(st.hint || "••••");
      }
      setShopId(get("printify_shop_id") || "");
      setMode((get("printify_fulfillment_mode") as any) === "auto" ? "auto" : "draft");
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const rows: { key: string; value: string }[] = [
        { key: "printify_shop_id", value: shopId.trim() },
        { key: "printify_fulfillment_mode", value: mode },
      ];
      const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      if (token && !token.startsWith("••")) await saveSecret("printify_api_token", token);
      if (token && !token.startsWith("••")) {
        setHas(true);
        setToken("••••••••" + token.trim().slice(-4));
      }
      toast({ title: "✅ Printify settings saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("printify-fulfill", { body: { action: "test" } });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const list = ((data as any)?.shops ?? []) as Shop[];
      setShops(list);
      if (list.length && !shopId) setShopId(String(list[0].id));
      toast({ title: "Printify connected", description: `${list.length} shop(s) found.` });
    } catch (e: any) {
      toast({ title: "Could not reach Printify", description: e?.message, variant: "destructive" });
    } finally {
      setTesting(false);
    }
  };

  const ready = has && !!shopId;

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary flex items-center justify-center">
            <Shirt className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <div className="font-semibold text-foreground">Printify — made-to-order products</div>
            <div className="text-xs text-muted-foreground">Shoppers upload their own design; Printify prints and ships it</div>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
 ready ? "bg-deal-green/15 text-deal-green" : "bg-secondary text-muted-foreground"
          }`}
        >
          {ready ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {ready ? "Connected" : "Not connected"}
        </span>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Personal access token</label>
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          onFocus={() => {
            if (token.startsWith("••")) setToken("");
          }}
          placeholder="Printify API token"
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Shop</label>
            {shops.length > 0 ? (
              <select
                value={shopId}
                onChange={(e) => setShopId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
              >
                <option value="">— Select a shop —</option>
                {shops.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.title} {s.sales_channel ? `· ${s.sales_channel}` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={shopId}
                onChange={(e) => setShopId(e.target.value)}
                placeholder="Shop ID (or press Test to fetch)"
                className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
              />
            )}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Order submission</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "draft" | "auto")}
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
            >
              <option value="draft">Draft — review before production</option>
              <option value="auto">Automatic — send to production on payment</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <a
            href="https://printify.com/app/account/api"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1"
          >
            Get your token <ExternalLink className="h-3 w-3" />
          </a>
          <div className="flex items-center gap-2">
            <button
              onClick={testConnection}
              disabled={testing}
              className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {testing && <Loader2 className="h-3 w-3 animate-spin" />} Test & fetch shops
            </button>
            <button
              onClick={save}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {saving && <Loader2 className="h-3 w-3 animate-spin" />} Save
            </button>
          </div>
        </div>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup guide</div>
        <div>1. In Printify open <span className="text-foreground font-medium">My profile → Connections</span> and create a personal access token.</div>
        <div>2. Paste it above, press <span className="text-foreground font-medium">Test &amp; fetch shops</span> and pick your shop.</div>
        <div>3. Choose whether paid orders are saved as drafts for your review, or sent to production automatically.</div>
        <div>4. Approve blank items below under <span className="text-foreground font-medium">Approved blank items</span>, then mark stores as Customizable in Sub-Admins.</div>
      </div>
    </div>
  );
};

export default PrintifySection;
