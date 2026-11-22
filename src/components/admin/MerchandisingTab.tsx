import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Trash2 } from "lucide-react";

const HOMEPAGE_TABS = [
  { id: "latest", label: "Latest Finds" },
  { id: "looks", label: "Looks" },
  { id: "popular", label: "Most Popular" },
  { id: "wellness", label: "Wellness" },
  { id: "for_you", label: "For You" },
  { id: "inspired", label: "Inspired" },
] as const;
const ACTIONS = ["pin", "feature", "exclude", "boost", "suppress"] as const;
type Props = { products?: any[]; userId?: string; isAdmin?: boolean };

/** Manual homepage controls. Product access is deliberately supplied by the caller; RLS remains authoritative. */
export default function MerchandisingTab({ products = [], userId, isAdmin = false }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<string>(HOMEPAGE_TABS[0].id);
  const [productId, setProductId] = useState("");
  const [action, setAction] = useState<string>("feature");
  const [priority, setPriority] = useState("0");
  const [reason, setReason] = useState("");
  const [active, setActive] = useState(true);
  const [rules, setRules] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const loadRules = async () => {
    setLoading(true);
    const { data, error } = await (supabase.from("home_merchandising_rules" as any) as any)
      .select("*").order("priority", { ascending: false }).order("created_at", { ascending: false });
    if (error) toast({ title: "Could not load merchandising rules", description: error.message, variant: "destructive" });
    setRules((data ?? []).filter((rule: any) => isAdmin || productMap.has(rule.product_id)));
    setLoading(false);
  };
  useEffect(() => { loadRules(); }, [products, isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveRule = async () => {
    if (!productId) {
      toast({ title: "Choose a product", variant: "destructive" });
      return;
    }
    setSaving(true);
    const payload = {
      product_id: productId, tab, action, priority: Number(priority) || 0,
      reason: reason.trim() || null, is_active: active, creator_id: userId,
    };
    if (!userId) {
      setSaving(false);
      toast({ title: "Sign in again to save this rule", variant: "destructive" });
      return;
    }
    const { error } = await (supabase.from("home_merchandising_rules" as any) as any).upsert(payload, {
      onConflict: "product_id,tab,action,creator_id",
    });
    setSaving(false);
    if (error) {
      toast({ title: "Could not save rule", description: error.message, variant: "destructive" });
      return;
    }
    toast(isAdmin
      ? { title: "Merchandising rule saved" }
      : { title: "Rule sent for review", description: "Curator District approves homepage placements before they go live." });
    setReason("");
    await queryClient.invalidateQueries({ queryKey: ["home-merchandising"] });
    await loadRules();
  };
  const setRuleActive = async (id: string, next: boolean) => {
    const { error } = await (supabase.from("home_merchandising_rules" as any) as any).update({ is_active: next }).eq("id", id);
    if (error) {
      toast({ title: "Could not update rule", description: error.message, variant: "destructive" });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["home-merchandising"] });
    await loadRules();
  };

  const removeRule = async (id: string) => {
    if (!window.confirm("Remove this merchandising rule?")) return;
    const { error } = await (supabase.from("home_merchandising_rules" as any) as any).delete().eq("id", id);
    if (error) toast({ title: "Could not remove rule", description: error.message, variant: "destructive" });
    else {
      setRules((current) => current.filter((rule) => rule.id !== id));
      await queryClient.invalidateQueries({ queryKey: ["home-merchandising"] });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Merchandising</h2>
        <p className="text-sm text-muted-foreground mt-1">Control which products appear in each homepage section.</p>
      </div>
      <div className="bg-card border border-border rounded-2xl p-4 md:p-5 space-y-4 max-w-3xl">
        {!isAdmin && (
          <p className="text-xs text-muted-foreground">New or changed placements are reviewed by Curator District before they appear on the homepage.</p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-xs font-medium text-muted-foreground">Product
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm text-foreground">
              <option value="">Select a catalog product</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">Homepage tab
            <select value={tab} onChange={(e) => setTab(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm text-foreground">
              {HOMEPAGE_TABS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">Control
            <select value={action} onChange={(e) => setAction(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm text-foreground">
              {ACTIONS.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-muted-foreground">Priority
            <input type="number" value={priority} onChange={(e) => setPriority(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm text-foreground" />
          </label>
        </div>
        <label className="text-xs font-medium text-muted-foreground block">Reason
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional internal note" className="mt-1 w-full rounded-xl border border-border bg-secondary px-3 py-2.5 text-sm text-foreground" />
        </label>
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active</label>
          <button onClick={saveRule} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save rule
          </button>
        </div>
      </div>
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border font-semibold text-foreground">Existing rules</div>
        {loading ? <div className="p-6 text-sm text-muted-foreground">Loading rules…</div> : !rules.length ? <div className="p-6 text-sm text-muted-foreground">No merchandising rules yet.</div> :
          <div className="divide-y divide-border">{rules.map((rule) => (
            <div key={rule.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1"><div className="font-medium text-sm text-foreground truncate">{productMap.get(rule.product_id)?.title || rule.product_id}</div>
                <div className="text-xs text-muted-foreground">{HOMEPAGE_TABS.find((item) => item.id === rule.tab)?.label || rule.tab} · {rule.action} · priority {rule.priority ?? 0}{rule.reason ? ` · ${rule.reason}` : ""}</div></div>
              <span className={`text-xs ${rule.is_active ? "text-deal-green" : "text-muted-foreground"}`}>{rule.is_active ? "Active" : isAdmin ? "Inactive" : "Inactive / in review"}</span>
              {isAdmin && (
                <button onClick={() => setRuleActive(rule.id, !rule.is_active)} className="rounded-lg border border-border px-2.5 py-1 text-xs text-foreground hover:bg-secondary">
                  {rule.is_active ? "Pause" : "Approve"}
                </button>
              )}
              <button onClick={() => removeRule(rule.id)} className="p-2 text-destructive hover:bg-secondary rounded-lg" aria-label="Remove rule"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}</div>}
      </div>
    </div>
  );
}