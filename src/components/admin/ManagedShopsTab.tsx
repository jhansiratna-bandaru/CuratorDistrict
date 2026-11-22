import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, Store } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAllShops, useManagedShopIds, saveManagedShopIds, useMainShop, saveMainShopSlug } from "@/hooks/useManagedShops";

export default function ManagedShopsTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: shops = [], isLoading, error: shopsError } = useAllShops();
  const { data: ids, isLoading: idsLoading, error: idsError } = useManagedShopIds();
  const [savingMain, setSavingMain] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const { data: mainShop } = useMainShop();
  const [mainSlug, setMainSlug] = useState("");
  useEffect(() => { if (mainShop) setMainSlug(mainShop.shop_slug); }, [mainShop]);

  const saveMain = async () => {
    if (!mainSlug) return;
    setSavingMain(true);
    try {
      await saveMainShopSlug(mainSlug);
      await qc.invalidateQueries({ queryKey: ["admin-main-shop"] });
      toast({ title: "Main shop saved" });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSavingMain(false);
    }
  };

  useEffect(() => { if (ids) setSelected(ids); }, [ids]);

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const save = async () => {
    setSaving(true);
    try {
      await saveManagedShopIds(selected);
      await qc.invalidateQueries({ queryKey: ["admin-managed-shop-ids"] });
      toast({ title: "Saved", description: `You now manage ${selected.length} shop(s).` });
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Managed shops</h2>
        <p className="text-sm text-muted-foreground">
          Pick the sub-shops you want to manage. They appear in the shop picker on Add Product, Products,
          own-store products and other pages where you add data.
        </p>
      </div>
      <div className="rounded-xl border border-border bg-card p-4 space-y-2">
        <p className="text-sm font-medium text-foreground">Main shop</p>
        <p className="text-xs text-muted-foreground">New admin products go here by default, and the “Edit shop” button opens it.</p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Main shop" value={mainSlug} onChange={(e) => setMainSlug(e.target.value)} className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground">
            <option value="">Choose a shop…</option>
            {shops.map((s) => <option key={s.user_id} value={s.shop_slug}>{s.display_name || s.shop_slug} (/{s.shop_slug})</option>)}
          </select>
          <button onClick={saveMain} disabled={!mainSlug || savingMain} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60">Save main shop</button>
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={() => setSelected(shops.map((s) => s.user_id))} className="px-3 py-1.5 rounded-lg border border-border text-sm">Select all</button>
        <button onClick={() => setSelected([])} className="px-3 py-1.5 rounded-lg border border-border text-sm">Clear</button>
      </div>
      {(shopsError || idsError) && <p className="admin-alert">Couldn't load your shops: {((shopsError || idsError) as Error).message}</p>}
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {shops.map((s) => (
            <label key={s.user_id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card cursor-pointer">
              <input type="checkbox" checked={selected.includes(s.user_id)} onChange={() => toggle(s.user_id)} />
              <Store className="w-4 h-4 text-muted-foreground" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{s.display_name || s.shop_slug}</p>
                <p className="text-xs text-muted-foreground">/{s.shop_slug} · {s.store_type === "own" ? "Own store" : "Affiliate"}{!s.is_active ? " · inactive" : ""}</p>
              </div>
            </label>
          ))}
        </div>
      )}
      <button onClick={save} disabled={saving || idsLoading || !!idsError || ids === undefined} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60">
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
      </button>
    </div>
  );
}
