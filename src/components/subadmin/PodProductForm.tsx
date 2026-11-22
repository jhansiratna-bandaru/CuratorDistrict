/**
 * Made-to-order product form for customizable stores: pick an allowed
 * blank (Printify / Printful), choose a design (library, upload, or let the
 * shopper upload) and publish. Orders route to the matching print partner.
 */
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Shirt, Upload, Check } from "lucide-react";
import { uploadDesignFile } from "@/components/admin/PrintOnDemandTab";
import { Button } from "@/components/ui/button";

type Provider = "printify" | "printful";
type CatalogueOption = { id: number; title: string; image?: string | null };

interface Props { ownerId: string; categories?: { id: string; name: string }[]; onDone?: () => void }

export default function PodProductForm({ ownerId, categories, onDone }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [blanks, setBlanks] = useState<any[]>([]);
  const [designs, setDesigns] = useState<any[]>([]);
  const [blankId, setBlankId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [designUrl, setDesignUrl] = useState<string | null>(null);
  const [shopperUpload, setShopperUpload] = useState(false);
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [catalogueMode, setCatalogueMode] = useState<"approved" | "all">("approved");
  const [provider, setProvider] = useState<Provider>("printify");
  const [catalogue, setCatalogue] = useState<CatalogueOption[]>([]);
  const [providers, setProviders] = useState<CatalogueOption[]>([]);
  const [catalogueBusy, setCatalogueBusy] = useState(false);
  const [catalogueError, setCatalogueError] = useState("");
  const [search, setSearch] = useState("");
  const [externalBlank, setExternalBlank] = useState<any>(null);
  const [printProvider, setPrintProvider] = useState("");
  const [loadedCatalogue, setLoadedCatalogue] = useState(false);

  const callCatalogue = async (p: Provider, body: Record<string, unknown>): Promise<CatalogueOption[]> => {
    const { data, error } = await supabase.functions.invoke(`${p}-fulfill`, { body });
    if (error) {
      const response = error.context;
      const details = response instanceof Response ? await response.clone().json().catch(() => null) : null;
      throw new Error(details?.error || error.message);
    }
    if (data?.error) throw new Error(data.error);
    return data?.items ?? [];
  };

  const browseCatalogue = async () => {
    setCatalogueBusy(true); setCatalogueError(""); setExternalBlank(null); setVariantId(""); setProviders([]); setPrintProvider(""); setCatalogue([]); setLoadedCatalogue(false);
    try {
      setCatalogue(await callCatalogue(provider, { action: provider === "printify" ? "blueprints" : "catalog" }));
      setLoadedCatalogue(true);
    } catch (e) { setCatalogueError(e instanceof Error ? e.message : "Could not load catalogue"); }
    finally { setCatalogueBusy(false); }
  };

  const pickCatalogueItem = async (item: CatalogueOption) => {
    setCatalogueBusy(true); setCatalogueError(""); setVariantId(""); setPrintProvider(""); setProviders([]);
    setExternalBlank({ id: null, provider, title: item.title, image_url: item.image, external_product_id: String(item.id), variants: [] });
    try {
      if (provider === "printify") setProviders(await callCatalogue(provider, { action: "providers", blueprint_id: item.id }));
      else {
        const variants = await callCatalogue(provider, { action: "variants", product_id: item.id });
        setExternalBlank((b: any) => b ? { ...b, variants } : b);
      }
    } catch (e) { setCatalogueError(e instanceof Error ? e.message : "Could not load options"); }
    finally { setCatalogueBusy(false); }
  };

  const pickPrintProvider = async (id: string) => {
    setPrintProvider(id); setVariantId(""); setCatalogueError("");
    setExternalBlank((b: any) => b ? { ...b, variants: [], print_provider_id: Number(id) } : b);
    if (!id || !externalBlank) return;
    setCatalogueBusy(true);
    try {
      const variants = await callCatalogue("printify", { action: "variants", blueprint_id: Number(externalBlank.external_product_id), provider_id: Number(id) });
      setExternalBlank((b: any) => b ? { ...b, variants } : b);
    } catch (e) { setCatalogueError(e instanceof Error ? e.message : "Could not load options"); }
    finally { setCatalogueBusy(false); }
  };

  const loadDesigns = async () => {
    const { data } = await supabase.from("pod_designs").select("*").order("created_at", { ascending: false });
    setDesigns(data ?? []);
  };
  useEffect(() => {
    supabase.from("pod_blanks").select("*").eq("is_active", true).order("created_at", { ascending: false }).then(({ data }) => setBlanks(data ?? []));
    supabase.from("subadmin_profiles").select("pod_catalogue_mode").eq("user_id", ownerId).maybeSingle().then(({ data }) => setCatalogueMode(data?.pod_catalogue_mode === "all" ? "all" : "approved"));
    loadDesigns();
  }, [ownerId]);

  const blank = useMemo(() => catalogueMode === "all" ? externalBlank : blanks.find((b) => b.id === blankId), [catalogueMode, externalBlank, blanks, blankId]);

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadDesignFile(file, ownerId);
      await supabase.from("pod_designs").insert({ owner_id: ownerId, title: file.name.replace(/\.[^.]+$/, ""), image_url: url } as any);
      setDesignUrl(url);
      loadDesigns();
    } catch (e: any) { toast({ title: "Upload failed", description: e.message, variant: "destructive" }); }
    setUploading(false);
  };

  const save = async () => {
    if (!blank || !variantId) { toast({ title: "Choose an item and option", variant: "destructive" }); return; }
    if (!(blank.variants ?? []).some((v: any) => String(v.id) === variantId)) { toast({ title: "Choose an available size / colour", variant: "destructive" }); return; }
    if (!designUrl && !shopperUpload) { toast({ title: "Pick a design or let shoppers upload one", variant: "destructive" }); return; }
    if (!title || !price) { toast({ title: "Title and price are required", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const isPrintify = blank.provider === "printify";
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) + "-" + Math.random().toString(36).slice(2, 6);
      const images = [designUrl, blank.image_url].filter(Boolean) as string[];
      const { data: prod, error } = await supabase.from("products").insert({
        title, short_description: desc || null, image_url: images[0] ?? null, image_urls: images,
        category_id: categoryId || null, slug, owner_id: ownerId, store_type: "own",
        pod_provider: blank.provider, pod_blank_id: blank.id, pod_design_url: designUrl,
        printify_enabled: isPrintify,
        printify_blueprint_id: isPrintify ? Number(blank.external_product_id) : null,
        printify_print_provider_id: isPrintify ? blank.print_provider_id : null,
        printify_variant_id: isPrintify ? Number(variantId) : null,
        printful_variant_id: blank.provider === "printful" ? Number(variantId) : null,
        prodigi_sku: blank.provider === "prodigi" ? variantId : null,
        allow_custom_design: shopperUpload,
        custom_design_note: shopperUpload ? note || null : null,
      } as any).select("id").single();
      if (error) throw error;

      let { data: plat } = await supabase.from("platforms").select("id").eq("name", "Own Store").maybeSingle();
      if (!plat) {
        const { data: created, error: pe } = await supabase.from("platforms").insert({ name: "Own Store", website_url: null } as any).select("id").single();
        if (pe) throw pe;
        plat = created;
      }
      const { error: le } = await supabase.from("platform_listings").insert({
        product_id: (prod as any).id, platform_id: (plat as any).id, price: Number(price),
        affiliate_url: null, in_stock: true, delivery_time: "Made to order",
      } as any);
      if (le) throw le;

      toast({ title: "Made-to-order product added" });
      setTitle(""); setDesc(""); setPrice(""); setDesignUrl(null); setShopperUpload(false); setVariantId(""); setBlankId("");
      setExternalBlank(null); setProviders([]); setPrintProvider("");
      qc.invalidateQueries({ queryKey: ["subadmin-products", ownerId] });
      qc.invalidateQueries({ queryKey: ["products"] });
      onDone?.();
    } catch (e: any) { toast({ title: "Failed", description: e.message, variant: "destructive" }); }
    setSaving(false);
  };

  const inputCls = "w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground";

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Shirt className="h-5 w-5 text-primary" />
        <div>
          <div className="font-semibold text-foreground">Customizable product</div>
          <div className="text-xs text-muted-foreground">Printed and shipped for you when someone orders.</div>
        </div>
      </div>

      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">1. Choose the item</label>
        {catalogueMode === "all" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <select aria-label="Print partner" value={provider} disabled={catalogueBusy} onChange={(e) => { setProvider(e.target.value as Provider); setCatalogue([]); setExternalBlank(null); setVariantId(""); setProviders([]); setPrintProvider(""); setCatalogueError(""); setLoadedCatalogue(false); }} className={inputCls}>
                <option value="printify">Printify</option><option value="printful">Printful</option>
              </select>
              <Button type="button" onClick={browseCatalogue} disabled={catalogueBusy}>{catalogueBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Browse all available</Button>
            </div>
            {catalogueError && <p role="alert" className="text-xs text-destructive">{catalogueError}</p>}
            {loadedCatalogue && catalogue.length === 0 && <p className="text-xs text-muted-foreground">No items are available from this print partner.</p>}
            {catalogue.length > 0 && !externalBlank && <>
              <input aria-label="Search catalogue" placeholder="Search items…" value={search} onChange={(e) => setSearch(e.target.value)} className={inputCls} />
              <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-4">
                {catalogue.filter((c) => c.title.toLowerCase().includes(search.toLowerCase())).map((c) => <Button key={c.id} variant="outline" disabled={catalogueBusy} onClick={() => pickCatalogueItem(c)} className="h-auto min-w-0 flex-col items-start whitespace-normal p-2 text-left">
                  {c.image && <img src={c.image} alt="" className="mb-1 h-20 w-full object-contain" />}
                  <span className="line-clamp-2 text-xs">{c.title}</span>
                </Button>)}
              </div>
              {!catalogue.some((c) => c.title.toLowerCase().includes(search.toLowerCase())) && <p className="text-xs text-muted-foreground">No matching items.</p>}
            </>}
            {externalBlank && <>
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-foreground">{externalBlank.title}</span><Button variant="ghost" disabled={catalogueBusy} onClick={() => { setExternalBlank(null); setVariantId(""); }}>Back</Button></div>
              {provider === "printify" && <select aria-label="Print provider" disabled={catalogueBusy} value={printProvider} onChange={(e) => pickPrintProvider(e.target.value)} className={inputCls}>
                <option value="">— Choose a print provider —</option>
                {providers.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>}
            </>}
          </div>
        ) : blanks.length === 0 ? (
          <p className="text-xs text-muted-foreground">No items are available yet. Ask the main admin to approve some.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {blanks.map((b) => (
              <button key={b.id} type="button" onClick={() => { setBlankId(b.id); setVariantId(""); }}
                className={`relative text-left rounded-xl border p-2 ${blankId === b.id ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
                {b.image_url && <img src={b.image_url} alt="" className="h-20 w-full object-contain" />}
                <div className="text-xs font-medium text-foreground line-clamp-2 mt-1">{b.title}</div>
              </button>
            ))}
          </div>
        )}
        {blank && (
          <select value={variantId} onChange={(e) => setVariantId(e.target.value)} className={`${inputCls} mt-2`}>
            <option value="">— Size / colour —</option>
            {(blank.variants ?? []).map((v: any) => <option key={v.id} value={v.id}>{v.title}</option>)}
          </select>
        )}
      </div>

      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">2. Design</label>
        <div className="flex flex-wrap gap-2">
          {designs.map((d) => (
            <button key={d.id} type="button" onClick={() => setDesignUrl(d.image_url)}
              className={`relative h-16 w-16 rounded-lg border bg-secondary p-1 ${designUrl === d.image_url ? "border-primary ring-2 ring-primary/30" : "border-border"}`}
              title={d.title + (d.owner_id ? "" : " (shared)")}>
              <img src={d.image_url} alt={d.title} className="h-full w-full object-contain" />
              {designUrl === d.image_url && <Check className="absolute top-0.5 right-0.5 h-3 w-3 text-primary" />}
            </button>
          ))}
          <label className="h-16 w-16 rounded-lg border border-dashed border-border flex flex-col items-center justify-center cursor-pointer text-[10px] text-muted-foreground">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </label>
        </div>
        {designUrl && <button type="button" onClick={() => setDesignUrl(null)} className="text-[11px] text-muted-foreground mt-1">Clear design</button>}
        <label className="flex items-center gap-2 text-sm text-foreground mt-2">
          <input type="checkbox" checked={shopperUpload} onChange={(e) => setShopperUpload(e.target.checked)} />
          Let shoppers upload their own design
        </label>
        {shopperUpload && <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Guidance for shoppers, e.g. PNG, 2000×2000 px" className={`${inputCls} mt-2`} />}
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground block">3. Details</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Product title *" className={inputCls} />
        <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Short description" className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Selling price *" className={inputCls} />
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
            <option value="">— Category —</option>
            {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      <Button onClick={save} disabled={saving || catalogueBusy} className="w-full py-3 text-sm font-semibold flex items-center justify-center gap-2">
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Add customizable product
      </Button>
    </div>
  );
}
