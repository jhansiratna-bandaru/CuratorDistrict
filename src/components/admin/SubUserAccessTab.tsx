import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PAGE_OPTIONS, ALWAYS_ALLOWED_PAGES } from "@/hooks/useSubadmin";
import { Loader2, Check, ShieldCheck, Store, Save, ChevronDown } from "lucide-react";

interface Row {
  user_id: string;
  display_name: string;
  shop_slug: string;
  store_type: "affiliate" | "own";
  allowed_pages: string[];
  is_active: boolean;
}

export default function SubUserAccessTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("subadmin_profiles")
      .select("user_id, display_name, shop_slug, store_type, allowed_pages, is_active")
      .order("display_name");
    if (error) { toast({ title: "Couldn't load shops", description: error.message, variant: "destructive" }); setLoading(false); return; }
    const list = ((data as any) ?? []) as Row[];
    setRows(list);
    setDraft(Object.fromEntries(list.map((r) => [r.user_id, r.allowed_pages ?? []])));
    setSelectedId((cur) => (cur && list.some((r) => r.user_id === cur) ? cur : list[0]?.user_id ?? ""));
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const toggle = (uid: string, pageId: string) => {
    if (ALWAYS_ALLOWED_PAGES.includes(pageId)) return;
    setDraft((d) => {
      const cur = d[uid] ?? [];
      return { ...d, [uid]: cur.includes(pageId) ? cur.filter((p) => p !== pageId) : [...cur, pageId] };
    });
  };

  const setAll = (uid: string, on: boolean) => {
    setDraft((d) => ({ ...d, [uid]: on ? PAGE_OPTIONS.map((p) => p.id) : [...ALWAYS_ALLOWED_PAGES] }));
  };

  const save = async (r: Row) => {
    setSavingId(r.user_id);
    const pages = Array.from(new Set([...(draft[r.user_id] ?? []), ...ALWAYS_ALLOWED_PAGES]));
    const { error } = await supabase.functions.invoke("manage-subadmin", {
      body: { action: "update", user_id: r.user_id, allowed_pages: pages },
    });
    setSavingId(null);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Access updated", description: `${r.display_name} now sees ${pages.length} pages.` });
    // Keep unsaved changes for other shops; only refresh the saved one.
    setRows((list) => list.map((x) => (x.user_id === r.user_id ? { ...x, allowed_pages: pages } : x)));
    setDraft((d) => ({ ...d, [r.user_id]: pages }));
  };

  const dirty = (r: Row) => {
    const a = [...(r.allowed_pages ?? [])].sort().join(",");
    const b = Array.from(new Set([...(draft[r.user_id] ?? []), ...ALWAYS_ALLOWED_PAGES])).sort().join(",");
    return a !== b;
  };

  if (loading) return <div className="flex items-center gap-2 text-muted-foreground text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Loading sub-users…</div>;

  const selected = rows.find((r) => r.user_id === selectedId) ?? null;
  const pages = selected ? draft[selected.user_id] ?? [] : [];
  const isOwn = selected?.store_type === "own";

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary" /> Shop access</h2>
        <p className="text-sm text-muted-foreground">Pick a store, then choose exactly which pages that curator sees in their dashboard.</p>
      </div>

      {rows.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-6 text-sm text-muted-foreground">No sub-users yet. Create one from the Shops page.</div>
      ) : (
        <div className="bg-card border border-border rounded-2xl p-4 md:p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-muted-foreground mb-1.5">Store</label>
            <div className="relative">
              <Store className="h-4 w-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full sm:max-w-md appearance-none bg-secondary border border-border rounded-xl pl-9 pr-9 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:border-primary"
              >
                {rows.map((r) => (
                  <option key={r.user_id} value={r.user_id}>
                    {r.display_name} — /shop/{r.shop_slug}{r.is_active ? "" : " (disabled)"}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-4 w-4 text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {selected && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-muted-foreground">
                  {isOwn ? "Own store" : "Affiliate store"}
                  {!selected.is_active && <span className="ml-2 text-[10px] font-bold uppercase tracking-wide bg-destructive/15 text-destructive px-2 py-0.5 rounded-full">Disabled</span>}
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setAll(selected.user_id, true)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-muted-foreground hover:text-foreground">Select all</button>
                  <button onClick={() => setAll(selected.user_id, false)} className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-secondary text-muted-foreground hover:text-foreground">Clear</button>
                  <button onClick={() => save(selected)} disabled={savingId === selected.user_id || !dirty(selected)}
                    className="text-xs font-semibold px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground inline-flex items-center gap-1.5 disabled:opacity-40">
                    {savingId === selected.user_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {PAGE_OPTIONS.map((p) => {
                  const locked = ALWAYS_ALLOWED_PAGES.includes(p.id);
                  const ownOnly = p.id === "orders" || p.id === "delivery";
                  const on = locked || pages.includes(p.id);
                  return (
                    <button key={p.id} type="button" onClick={() => toggle(selected.user_id, p.id)} disabled={locked}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition-colors ${
                        on ? "bg-primary/10 border-primary text-foreground" : "bg-secondary border-border text-muted-foreground hover:text-foreground"
                      } ${locked ? "opacity-70 cursor-default" : ""}`}>
                      <span className={`h-4 w-4 rounded-[5px] border flex items-center justify-center shrink-0 ${on ? "bg-primary border-primary" : "border-border"}`}>
                        {on && <Check className="h-3 w-3 text-primary-foreground" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{p.label}</span>
                        {locked && <span className="block text-[9px] uppercase tracking-wide text-muted-foreground">Always on</span>}
                        {ownOnly && !isOwn && <span className="block text-[9px] uppercase tracking-wide text-muted-foreground">Own stores only</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
