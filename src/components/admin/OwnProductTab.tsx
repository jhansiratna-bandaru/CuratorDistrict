/**
 * OwnProductTab — add products the store sells itself (no Amazon / affiliate link).
 * Creates a product with store_type = "own" so the storefront shows "Buy Now"
 * and routes buyers through the cart, delivery charges and order management.
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Package, Upload, X, Sparkles } from "lucide-react";
import BrandSelect from "@/components/BrandSelect";
import CollectionSelect, { linkProductToCollection } from "@/components/CollectionSelect";

interface Props {
  ownerId: string;
}

const blank = {
  title: "",
  short_description: "",
  full_description: "",
  price: "",
  original_price: "",
  category_id: "",
  brand_id: "",
  collection_id: "",
  slug: "",
  in_stock: true,
  printify_enabled: false,
  allow_custom_design: false,
  printify_blueprint_id: "",
  printify_print_provider_id: "",
  printify_variant_id: "",
  custom_design_note: "",
};

const OwnProductTab = ({ ownerId }: Props) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ ...blank });
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState<null | "title" | "description">(null);
  const [salesTone, setSalesTone] = useState<"editorial" | "direct" | "friendly">("editorial");
  const [salesArticleBusy, setSalesArticleBusy] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ["categories", "own-product-form"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("id, name").order("name");
      return data ?? [];
    },
  });

  const set = (k: keyof typeof blank, v: any) => setForm((f) => ({ ...f, [k]: v }));

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop() || "jpg";
        const path = `own/${ownerId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage
          .from("product-images")
          .upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        const { data: pub } = supabase.storage.from("product-images").getPublicUrl(path);
        urls.push(pub.publicUrl);
      }
      setImages((prev) => [...prev, ...urls]);
      toast({ title: `${urls.length} image(s) uploaded` });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    }
    setUploading(false);
  };

  const aiRewrite = async (mode: "title" | "description") => {
    if (!form.title) {
      toast({ title: "Add a title first", variant: "destructive" });
      return;
    }
    setAiBusy(mode);
    try {
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: { mode, title: form.title, description: form.short_description },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const result = ((data as any)?.result || "").trim();
       if (!result) throw new Error("Empty Assistant response");
      setForm((f) => (mode === "title" ? { ...f, title: result } : { ...f, short_description: result }));
    } catch (e: any) {
       toast({ title: "Assistant failed", description: e.message, variant: "destructive" });
    }
    setAiBusy(null);
  };

  const generateSalesArticle = async () => {
    if (!form.title.trim()) {
      toast({ title: "Add a title first", variant: "destructive" });
      return;
    }
    const tones = {
      editorial: "premium editorial, persuasive, sophisticated, and factual",
      direct: "direct, benefit-led, persuasive, and factual",
      friendly: "a warm, trustworthy curator recommendation that remains factual",
    };
    setSalesArticleBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: {
          mode: "description",
          title: form.title,
          description: form.full_description || form.short_description,
          tone: tones[salesTone],
          instruction: "Write 80 to 110 words for a highlighted ecommerce product card. Use only supplied product facts, focus on shopper benefits, avoid unsupported claims, and return one polished paragraph.",
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const result = ((data as any)?.result || "").trim();
       if (!result) throw new Error("Empty Assistant response");
      set("full_description", result);
      toast({ title: "Sales article generated", description: "Review or edit it before saving." });
    } catch (error: any) {
       toast({ title: "Article generation failed", description: error.message, variant: "destructive" });
    } finally {
      setSalesArticleBusy(false);
    }
  };

  const save = async () => {
    if (!form.title || !form.price) {
      toast({ title: "Title and price are required", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const slug = form.slug
        ? form.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-")
        : form.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

      const { data: prod, error: pErr } = await supabase
        .from("products")
        .insert({
          title: form.title,
          short_description: form.short_description || null,
          full_description: form.full_description || null,
          image_url: images[0] ?? null,
          image_urls: images,
          category_id: form.category_id || null,
          brand_id: form.brand_id || null,
          slug,
          owner_id: ownerId,
          store_type: "own",
          printify_enabled: form.printify_enabled,
          allow_custom_design: form.printify_enabled && form.allow_custom_design,
          printify_blueprint_id: form.printify_blueprint_id ? Number(form.printify_blueprint_id) : null,
          printify_print_provider_id: form.printify_print_provider_id ? Number(form.printify_print_provider_id) : null,
          printify_variant_id: form.printify_variant_id ? Number(form.printify_variant_id) : null,
          custom_design_note: form.custom_design_note || null,
        } as any)
        .select("id")
        .single();
      if (pErr) throw pErr;

      // A pseudo-platform row keeps pricing consistent with the rest of the catalog.
      let { data: plat } = await supabase.from("platforms").select("id").eq("name", "Own Store").maybeSingle();
      if (!plat) {
        const { data: created, error: platErr } = await supabase
          .from("platforms")
          .insert({ name: "Own Store", website_url: null } as any)
          .select("id")
          .single();
        if (platErr) throw platErr;
        plat = created;
      }

      const { error: lErr } = await supabase.from("platform_listings").insert({
        product_id: (prod as any).id,
        platform_id: (plat as any).id,
        price: Number(form.price),
        original_price: form.original_price ? Number(form.original_price) : null,
        affiliate_url: null,
        in_stock: form.in_stock,
        delivery_time: "As per delivery zone",
      } as any);
      if (lErr) throw lErr;

      await linkProductToCollection((prod as any).id, form.collection_id || null);

      toast({ title: "Own-store product added" });
      setForm({ ...blank });
      setImages([]);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    }
    setSaving(false);
  };

  const inputCls =
    "w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground";

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <Package className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">Own-store products</h2>
          <p className="text-sm text-muted-foreground">
            Products you sell and ship yourself — no Amazon link. Buyers check out on-site, delivery charges come
            from your zones and orders land in the Orders page.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Product title *</label>
          <div className="flex gap-2">
            <input className={inputCls} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Handwoven cotton throw" />
            <button
              onClick={() => aiRewrite("title")}
              disabled={aiBusy !== null}
              className="px-3 rounded-xl border border-border text-xs text-muted-foreground hover:text-foreground shrink-0"
               title="Rewrite title with Assistant"
            >
              {aiBusy === "title" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Short description</label>
          <div className="flex gap-2">
            <textarea
              className={inputCls}
              rows={2}
              value={form.short_description}
              onChange={(e) => set("short_description", e.target.value)}
            />
            <button
              onClick={() => aiRewrite("description")}
              disabled={aiBusy !== null}
              className="px-3 rounded-xl border border-border text-xs text-muted-foreground hover:text-foreground shrink-0"
               title="Rewrite description with Assistant"
            >
              {aiBusy === "description" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-muted-foreground">Full description / highlighted sales article</label>
            <div className="flex items-center gap-2">
              <select value={salesTone} onChange={(event) => setSalesTone(event.target.value as typeof salesTone)} className="rounded-lg border border-border bg-secondary px-2 py-1 text-[11px] text-foreground">
                <option value="editorial">Premium editorial</option>
                <option value="direct">Direct benefits</option>
                <option value="friendly">Curator friendly</option>
              </select>
              <button type="button" onClick={generateSalesArticle} disabled={salesArticleBusy || !form.title.trim()} className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground disabled:opacity-50">
                {salesArticleBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                {form.full_description ? "Regenerate" : "Generate"}
              </button>
            </div>
          </div>
          <textarea className={inputCls} rows={5} value={form.full_description} onChange={(e) => set("full_description", e.target.value)} />
           <p className="mt-1 text-[10px] text-muted-foreground">Assistant writes 80–110 words. Edit freely before saving.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Selling price *</label>
            <input className={inputCls} type="number" value={form.price} onChange={(e) => set("price", e.target.value)} placeholder="1499" />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Compare-at price</label>
            <input className={inputCls} type="number" value={form.original_price} onChange={(e) => set("original_price", e.target.value)} placeholder="1999" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
            <select className={inputCls} value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
              <option value="">— No category —</option>
              {(categories as any[] | undefined)?.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <BrandSelect value={form.brand_id} onChange={(v) => set("brand_id", v)} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <CollectionSelect ownerId={ownerId} value={form.collection_id} onChange={(v) => set("collection_id", v)} />
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">URL slug</label>
            <input className={inputCls} value={form.slug} onChange={(e) => set("slug", e.target.value)} placeholder="auto from title" />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={form.in_stock} onChange={(e) => set("in_stock", e.target.checked)} />
          In stock
        </label>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Product images</label>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-sm cursor-pointer hover:bg-secondary">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Upload images
            <input type="file" accept="image/*" multiple hidden onChange={(e) => handleUpload(e.target.files)} />
          </label>
          {images.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {images.map((url) => (
                <div key={url} className="relative h-20 w-20 rounded-lg overflow-hidden border border-border">
                  <img src={url} alt="Product" className="h-full w-full object-cover" />
                  <button
                    onClick={() => setImages((p) => p.filter((u) => u !== url))}
                    className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-background/90 flex items-center justify-center"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border p-4 space-y-3">
          <label className="flex items-center gap-2 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={form.printify_enabled}
              onChange={(e) => set("printify_enabled", e.target.checked)}
            />
            Made to order via Printify
          </label>
          <p className="text-xs text-muted-foreground">
            Printify prints and ships this item for you. Copy the blank item, print provider and variant numbers from
            your Printify catalog.
          </p>

          {form.printify_enabled && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Blank item (blueprint)</label>
                  <input className={inputCls} value={form.printify_blueprint_id} onChange={(e) => set("printify_blueprint_id", e.target.value)} placeholder="6" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Print provider</label>
                  <input className={inputCls} value={form.printify_print_provider_id} onChange={(e) => set("printify_print_provider_id", e.target.value)} placeholder="29" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Variant</label>
                  <input className={inputCls} value={form.printify_variant_id} onChange={(e) => set("printify_variant_id", e.target.value)} placeholder="18100" />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={form.allow_custom_design}
                  onChange={(e) => set("allow_custom_design", e.target.checked)}
                />
                Let shoppers upload their own design
              </label>

              {form.allow_custom_design && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Upload guidance shown to shoppers</label>
                  <input className={inputCls} value={form.custom_design_note} onChange={(e) => set("custom_design_note", e.target.value)} placeholder="PNG with a transparent background, at least 2000 × 2000 px" />
                </div>
              )}
            </div>
          )}
        </div>

        <button
          onClick={save}
          disabled={saving}
          className="w-full py-3 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Add product to store
        </button>
      </div>
    </div>
  );
};

export default OwnProductTab;
