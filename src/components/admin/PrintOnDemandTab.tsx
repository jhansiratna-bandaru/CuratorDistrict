/**
 * Print on Demand — connect Printify / Printful, approve the blank items
 * customizable stores may sell, and keep a shared design library.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, Trash2, Upload, Search } from "lucide-react";
import PrintifySection from "@/components/admin/PrintifySection";
import PrintfulSection from "@/components/admin/PrintfulSection";
import LuluSection from "@/components/admin/LuluSection";
import ProdigiSection from "@/components/admin/ProdigiSection";

type Provider = "printify" | "printful" | "prodigi";
type Opt = { id: number | string; title: string; image?: string | null; brand?: string; price?: string };

export const uploadDesignFile = async (file: File, folder: string) => {
  const ext = file.name.split(".").pop() || "png";
  const path = `pod-designs/${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
  if (error) throw error;
  return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
};

const fnFor = (p: Provider) => `${p}-fulfill`;
const providerName = (p: string) => (p === "printify" ? "Printify" : p === "printful" ? "Printful" : "Prodigi");
const call = async (p: Provider, body: any) => {
  const { data, error } = await supabase.functions.invoke(fnFor(p), { body });
  if (error) throw error;
  if ((data as any)?.error) throw new Error((data as any).error);
  return ((data as any)?.items ?? []) as Opt[];
};

const BlankShortlist = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [provider, setProvider] = useState<Provider>("printify");
  const [catalog, setCatalog] = useState<Opt[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Opt | null>(null);
  const [providers, setProviders] = useState<Opt[]>([]);
  const [providerId, setProviderId] = useState("");
  const [variants, setVariants] = useState<Opt[]>([]);
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [sku, setSku] = useState("");

  const load = async () => {
    const { data } = await supabase.from("pod_blanks").select("*").order("created_at", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const resetPick = () => { setPicked(null); setProviders([]); setProviderId(""); setVariants([]); setChosen({}); };

  const loadCatalog = async () => {
    setBusy(true); resetPick();
    try { setCatalog(await call(provider, { action: provider === "printify" ? "blueprints" : "catalog" })); }
    catch (e: any) { toast({ title: "Could not load catalog", description: e.message, variant: "destructive" }); }
    setBusy(false);
  };

  // Prodigi has no browsable catalogue API: look up one SKU at a time.
  const lookupSku = async () => {
    if (!sku.trim()) return;
    setBusy(true); resetPick();
    try {
      const { data, error } = await supabase.functions.invoke("prodigi-fulfill", { body: { action: "lookup_sku", sku: sku.trim() } });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setPicked({ id: (data as any).product.sku, title: (data as any).product.title });
      setVariants((data as any).items ?? []);
    } catch (e: any) { toast({ title: "SKU lookup failed", description: e.message, variant: "destructive" }); }
    setBusy(false);
  };

  const pick = async (o: Opt) => {
    resetPick(); setPicked(o); setBusy(true);
    try {
      if (provider === "printify") setProviders(await call("printify", { action: "providers", blueprint_id: o.id }));
      else setVariants(await call("printful", { action: "variants", product_id: o.id }));
    } catch (e: any) { toast({ title: "Failed", description: e.message, variant: "destructive" }); }
    setBusy(false);
  };

  const pickProvider = async (id: string) => {
    setProviderId(id); setVariants([]); setChosen({});
    if (!id || !picked) return;
    setBusy(true);
    try { setVariants(await call("printify", { action: "variants", blueprint_id: picked.id, provider_id: Number(id) })); }
    catch (e: any) { toast({ title: "Failed", description: e.message, variant: "destructive" }); }
    setBusy(false);
  };

  const save = async () => {
    if (!picked) return;
    const vs = variants.filter((v) => chosen[v.id]).map((v) => ({ id: v.id, title: v.title, price: v.price ?? null }));
    if (!vs.length) { toast({ title: "Choose at least one size/colour", variant: "destructive" }); return; }
    const { error } = await supabase.from("pod_blanks").insert({
      provider, title: picked.title, image_url: picked.image ?? null,
      external_product_id: String(picked.id),
      print_provider_id: provider === "printify" ? Number(providerId) : null,
      variants: vs,
    } as any);
    if (error) { toast({ title: "Save failed", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Added to approved items" });
    resetPick(); load();
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this item from the shortlist?")) return;
    const { error } = await supabase.from("pod_blanks").delete().eq("id", id);
    if (error) toast({ title: "Couldn't remove", description: error.message, variant: "destructive" });
    load();
  };

  const filtered = catalog.filter((c) => c.title.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  const inputCls = "px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground";

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div>
        <div className="font-semibold text-foreground">Approved blank items</div>
        <div className="text-xs text-muted-foreground">Customizable stores can only choose from the items you approve here.</div>
      </div>

      <div className="flex flex-wrap gap-2">
        <select value={provider} onChange={(e) => { setProvider(e.target.value as Provider); setCatalog([]); resetPick(); }} className={inputCls}>
          <option value="printify">Printify</option>
          <option value="printful">Printful</option>
          <option value="prodigi">Prodigi</option>
        </select>
        {provider === "prodigi" ? (
          <>
            <input value={sku} onChange={(e) => setSku(e.target.value)} onKeyDown={(e) => e.key === "Enter" && lookupSku()}
              placeholder="Prodigi SKU, e.g. GLOBAL-CFPM-16X20" className={`${inputCls} flex-1 min-w-[200px] font-mono`} />
            <button onClick={lookupSku} disabled={busy || !sku.trim()} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
              {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />} Look up SKU
            </button>
          </>
        ) : (
        <button onClick={loadCatalog} disabled={busy} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} Browse catalog
        </button>
        )}
        {catalog.length > 0 && (
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search t-shirts, mugs…" className={`${inputCls} w-full pl-8`} />
          </div>
        )}
      </div>

      {catalog.length > 0 && !picked && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-80 overflow-y-auto">
          {filtered.map((c) => (
            <button key={c.id} onClick={() => pick(c)} className="text-left rounded-xl border border-border p-2 hover:bg-secondary">
              {c.image && <img src={c.image} alt="" className="h-20 w-full object-contain mb-1" />}
              <div className="text-xs font-medium text-foreground line-clamp-2">{c.title}</div>
              {c.brand && <div className="text-[10px] text-muted-foreground">{c.brand}</div>}
            </button>
          ))}
        </div>
      )}

      {picked && (
        <div className="rounded-xl border border-border p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-foreground">{picked.title}</div>
            <button onClick={resetPick} className="text-xs text-muted-foreground hover:text-foreground">Back</button>
          </div>
          {provider === "printify" && (
            <select value={providerId} onChange={(e) => pickProvider(e.target.value)} className={`${inputCls} w-full`}>
              <option value="">— Choose a print provider —</option>
              {providers.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          )}
          {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          {variants.length > 0 && (
            <>
              <div className="flex gap-2 text-xs">
                <button onClick={() => setChosen(Object.fromEntries(variants.map((v) => [v.id, true])))} className="text-primary">Select all</button>
                <button onClick={() => setChosen({})} className="text-muted-foreground">Clear</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-60 overflow-y-auto">
                {variants.map((v) => (
                  <label key={v.id} className="flex items-center gap-2 text-xs text-foreground">
                    <input type="checkbox" checked={!!chosen[v.id]} onChange={(e) => setChosen((c) => ({ ...c, [v.id]: e.target.checked }))} />
                    {v.title}{v.price ? ` · ${v.price}` : ""}
                  </label>
                ))}
              </div>
              <button onClick={save} className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold">Approve item</button>
            </>
          )}
        </div>
      )}

      <div className="divide-y divide-border rounded-xl border border-border">
        {rows.length === 0 && <div className="p-3 text-xs text-muted-foreground">No approved items yet.</div>}
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 p-3">
            {r.image_url ? <img src={r.image_url} alt="" className="h-10 w-10 object-contain rounded" /> : <div className="h-10 w-10 rounded bg-secondary" />}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-foreground truncate">{r.title}</div>
              <div className="text-[11px] text-muted-foreground">{providerName(r.provider)} · {(r.variants ?? []).length} options</div>
            </div>
            <button onClick={() => remove(r.id)} className="p-2 rounded-lg hover:bg-destructive/15 text-destructive"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
};

const DesignLibrary = () => {
  const { toast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const load = async () => {
    const { data } = await supabase.from("pod_designs").select("*").is("owner_id", null).order("created_at", { ascending: false });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, []);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        const url = await uploadDesignFile(f, "shared");
        const { error } = await supabase.from("pod_designs").insert({ owner_id: null, title: f.name.replace(/\.[^.]+$/, ""), image_url: url } as any);
        if (error) throw error;
      }
      toast({ title: "Designs added" }); load();
    } catch (e: any) { toast({ title: "Upload failed", description: e.message, variant: "destructive" }); }
    setUploading(false);
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-foreground">Shared design library</div>
          <div className="text-xs text-muted-foreground">Artwork every customizable store can use on its products.</div>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">
          {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />} Upload designs
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
        </label>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {rows.length === 0 && <div className="col-span-full text-xs text-muted-foreground">No shared designs yet.</div>}
        {rows.map((d) => (
          <div key={d.id} className="relative rounded-lg border border-border bg-secondary p-1">
            <img src={d.image_url} alt={d.title} className="h-20 w-full object-contain" />
            <div className="text-[10px] truncate text-foreground mt-1">{d.title}</div>
            <button aria-label={`Delete design ${d.title}`} onClick={async () => { if (!confirm(`Delete "${d.title}"?`)) return; const { error } = await supabase.from("pod_designs").delete().eq("id", d.id); if (error) toast({ title: "Couldn't delete", description: error.message, variant: "destructive" }); load(); }}
              className="absolute top-1 right-1 h-7 w-7 rounded-full bg-background/90 flex items-center justify-center text-destructive">
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function PrintOnDemandTab() {
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground">Print on demand</h2>
        <p className="text-sm text-muted-foreground">
          Connect Printify, Printful and Prodigi, approve the blank items stores can sell, and share designs. Mark a store as
          "Customizable" in Sub-Admins to give it these options when adding products.
        </p>
      </div>
      <PrintifySection />
      <PrintfulSection />
      <ProdigiSection />
      <LuluSection />
      <BlankShortlist />
      <DesignLibrary />
    </div>
  );
}
