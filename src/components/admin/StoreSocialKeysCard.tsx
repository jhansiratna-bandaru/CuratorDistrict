import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, KeyRound, Store, Check, Trash2 } from "lucide-react";

interface StoreRow {
  user_id: string;
  display_name: string;
  shop_slug: string;
}

interface KeyRow {
  owner_id: string;
  has_key: boolean;
  masked: string;
  updated_at: string;
}

/**
 * Admin card: connect a separate Zernio API key to each individual store.
 * Sub-admins never see the key — they only pick accounts on their own
 * "Social Accounts" page, which uses the key configured here.
 */
const StoreSocialKeysCard = () => {
  const { toast } = useToast();
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [keys, setKeys] = useState<Record<string, KeyRow>>({});
  const [selected, setSelected] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data: rows } = await supabase
      .from("subadmin_profiles")
      .select("user_id, display_name, shop_slug")
      .order("display_name");
    setStores((rows as any) || []);
    if (rows?.length && !selected) setSelected(rows[0].user_id);

    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "list_store_keys" },
    });
    const map: Record<string, KeyRow> = {};
    (data?.keys || []).forEach((k: KeyRow) => { map[k.owner_id] = k; });
    setKeys(map);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);
  useEffect(() => { setApiKey(""); }, [selected]);

  const save = async () => {
    if (!selected || !apiKey.trim()) {
      toast({ title: "Select a store and enter an API key", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "save_store_key", owner_id: selected, api_key: apiKey.trim() },
    });
    setSaving(false);
    if (data?.success) {
      toast({ title: "✅ Store connected", description: "This store now uses its own Zernio API key." });
      setApiKey("");
      load();
    } else {
      toast({ title: "Save failed", description: data?.message || "Try again", variant: "destructive" });
    }
  };

  const remove = async () => {
    if (!selected) return;
    setSaving(true);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "delete_store_key", owner_id: selected },
    });
    setSaving(false);
    if (data?.success) { toast({ title: "Connection removed" }); load(); }
  };

  const test = async () => {
    if (!selected) return;
    setTesting(true);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "list_accounts", owner_id: selected },
    });
    setTesting(false);
    toast({
      title: data?.success ? "✅ Connection works" : "Connection failed",
      description: data?.success
        ? `${data.accounts?.length || 0} account(s) linked to this store.`
        : data?.message || "Check the API key.",
      variant: data?.success ? undefined : "destructive",
    });
  };

  const current = keys[selected];

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <KeyRound className="h-4 w-4 text-primary" />
        </div>
        <div>
          <h3 className="text-base font-bold text-foreground">Per-store Zernio connections</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Pick a store, paste its own Zernio API key and save. That store's curator can then connect their
            social accounts from their dashboard — they never see the key.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading stores…</div>
      ) : (
        <>
          <div>
            <label className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">Store</label>
            <div className="relative">
              <Store className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
              >
                {stores.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.display_name} — /shop/{s.shop_slug}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs">
            {current?.has_key ? (
              <span className="inline-flex items-center gap-1.5 text-deal-green font-medium">
                <Check className="h-3.5 w-3.5" /> Connected ({current.masked})
              </span>
            ) : (
              <span className="text-muted-foreground">No key connected for this store yet.</span>
            )}
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">
              Zernio API key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={current?.has_key ? "Enter a new key to replace" : "Paste the store's Zernio API key"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={save}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save key
            </button>
            <button
              onClick={test}
              disabled={testing || !current?.has_key}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border text-sm font-medium disabled:opacity-40"
            >
              {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Test connection
            </button>
            {current?.has_key && (
              <button
                onClick={remove}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-destructive/40 text-destructive text-sm font-medium disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default StoreSocialKeysCard;
