/**
 * BrandsTab — admin CRUD for brands plus product assignment.
 */
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Loader2, Pencil, Check, X, Tag, Search, Sparkles, Eye } from "lucide-react";

type Brand = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  description: string | null;
  display_order: number;
  is_active: boolean;
  show_on_home: boolean;
};

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const emptyForm = { name: "", slug: "", logo_url: "", description: "", display_order: 0, is_active: true };

export default function BrandsTab() {
  const qc = useQueryClient();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [products, setProducts] = useState<{ id: string; title: string; brand_id: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [assignBrand, setAssignBrand] = useState<string>("");
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null);
  const [enhancingId, setEnhancingId] = useState<string | null>(null);

  /** Ask the AI to deblur / upscale a brand logo. Returns the new public URL. */
  const enhanceLogo = async (logoUrl: string, brandName: string) => {
    const { data, error } = await supabase.functions.invoke("ai-enhance-image", {
      body: {
        image_url: logoUrl,
        mode: "logo",
        title: `${brandName} brand logo`,
        prompt:
          "Deblur, denoise and upscale this brand logo to a crisp high-resolution version on a clean white background. Keep the exact same wordmark, symbol and colors.",
      },
    });
    if (error) throw new Error(error.message);
    if ((data as any)?.error) throw new Error((data as any).error);
    const url = (data as any)?.url;
    if (!url) throw new Error("No image returned");
    return url as string;
  };

  /** Enhance a saved brand's logo and persist it. */
  const enhanceBrandLogo = async (b: Brand) => {
    if (!b.logo_url) return toast({ title: "No logo to enhance", variant: "destructive" });
    setEnhancingId(b.id);
    try {
      const url = await enhanceLogo(b.logo_url, b.name);
      const { error } = await supabase.from("brands" as any).update({ logo_url: url }).eq("id", b.id);
      if (error) throw new Error(error.message);
      setBrands((prev) => prev.map((x) => (x.id === b.id ? { ...x, logo_url: url } : x)));
      qc.invalidateQueries({ queryKey: ["brands"] });
      setPreview({ name: b.name, url });
      toast({ title: "Logo enhanced" });
    } catch (e: any) {
      toast({ title: "Enhance failed", description: e.message, variant: "destructive" });
    } finally {
      setEnhancingId(null);
    }
  };

  /** Enhance the logo currently typed into the create/edit form. */
  const [formEnhancing, setFormEnhancing] = useState(false);
  const enhanceFormLogo = async () => {
    if (!form.logo_url) return;
    setFormEnhancing(true);
    try {
      const url = await enhanceLogo(form.logo_url, form.name || "brand");
      setForm((f) => ({ ...f, logo_url: url }));
      toast({ title: "Logo enhanced", description: "Save the brand to keep it." });
    } catch (e: any) {
      toast({ title: "Enhance failed", description: e.message, variant: "destructive" });
    } finally {
      setFormEnhancing(false);
    }
  };

  const load = async () => {
    setLoading(true);
    const [{ data: b }, { data: p }] = await Promise.all([
      supabase.from("brands" as any).select("*").order("display_order", { ascending: true }),
      (supabase.from("products") as any).select("id, title, brand_id").order("created_at", { ascending: false }).limit(400),
    ]);
    setBrands(((b as any) || []) as Brand[]);
    setProducts(((p as any) || []) as any[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    if (!form.name.trim()) return;
    const payload: any = {
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      logo_url: form.logo_url || null,
      description: form.description || null,
      display_order: Number(form.display_order) || 0,
      is_active: form.is_active,
    };
    const { error } = editing
      ? await supabase.from("brands" as any).update(payload).eq("id", editing)
      : await supabase.from("brands" as any).insert(payload);
    if (error) return toast({ title: "Save failed", description: error.message, variant: "destructive" });
    toast({ title: editing ? "Brand updated" : "Brand created" });
    setForm({ ...emptyForm });
    setEditing(null);
    setSlugTouched(false);
    setShowForm(false);
    qc.invalidateQueries({ queryKey: ["brands"] });
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this brand? Products keep existing but lose the brand.")) return;
    const { error } = await supabase.from("brands" as any).delete().eq("id", id);
    if (error) return toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    qc.invalidateQueries({ queryKey: ["brands"] });
    load();
  };

  /** Toggle whether the brand appears in the home page Brands section. */
  const toggleHome = async (id: string, next: boolean) => {
    setBrands((prev) => prev.map((b) => (b.id === id ? { ...b, show_on_home: next } : b)));
    const { error } = await supabase.from("brands" as any).update({ show_on_home: next }).eq("id", id);
    if (error) {
      setBrands((prev) => prev.map((b) => (b.id === id ? { ...b, show_on_home: !next } : b)));
      return toast({ title: "Update failed", description: error.message, variant: "destructive" });
    }
    qc.invalidateQueries({ queryKey: ["brands"] });
  };



  const setProductBrand = async (productId: string, brandId: string | null) => {
    const { error } = await (supabase.from("products") as any).update({ brand_id: brandId }).eq("id", productId);
    if (error) return toast({ title: "Update failed", description: error.message, variant: "destructive" });
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, brand_id: brandId } : p)));
  };

  /** Match every untagged product title against brand names and tag automatically. */
  const [autoTagging, setAutoTagging] = useState(false);
  const autoTag = async () => {
    if (!brands.length) return;
    setAutoTagging(true);
    const { data } = await (supabase.from("products") as any)
      .select("id, title, brand_id")
      .is("brand_id", null)
      .limit(2000);
    const rows = ((data as any) || []) as { id: string; title: string }[];
    let tagged = 0;
    for (const p of rows) {
      const t = (p.title || "").toLowerCase();
      const match = brands.find((b) => {
        const n = b.name.toLowerCase().trim();
        if (n.length < 3) return false;
        return new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(t);
      });
      if (!match) continue;
      const { error } = await (supabase.from("products") as any).update({ brand_id: match.id }).eq("id", p.id);
      if (!error) tagged++;
    }
    setAutoTagging(false);
    toast({ title: `Auto-tagged ${tagged} product${tagged === 1 ? "" : "s"}` });
    qc.invalidateQueries({ queryKey: ["products"] });
    load();
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => (q ? p.title.toLowerCase().includes(q) : true)).slice(0, 60);
  }, [products, search]);


  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" /> Brands
            </h3>
            <p className="text-xs text-muted-foreground">Tick a brand to show it in the home page Brands section.</p>
          </div>
          <button
            onClick={() => {
              setEditing(null);
              setForm({ ...emptyForm });
              setSlugTouched(false);
              setShowForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> New brand
          </button>
        </div>

        {showForm && (
          <div className="mb-4 p-4 rounded-2xl border border-border bg-secondary/40 grid sm:grid-cols-2 gap-2">
            <input
              value={form.name}
              onChange={(e) =>
                setForm((f) => ({ ...f, name: e.target.value, slug: slugTouched ? f.slug : slugify(e.target.value) }))
              }
              placeholder="Brand name"
              className="px-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
            <input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((f) => ({ ...f, slug: e.target.value }));
              }}
              placeholder="URL slug (e.g. kitchenaid)"
              className="px-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
            <div className="flex items-center gap-2">
              <input
                value={form.logo_url}
                onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))}
                placeholder="Logo URL"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-background border border-border text-sm"
              />
              <button
                type="button"
                disabled={!form.logo_url}
                onClick={() => form.logo_url && setPreview({ name: form.name || "Logo", url: form.logo_url })}
                title="Preview"
                className="h-9 w-9 shrink-0 rounded-lg border border-border bg-background overflow-hidden flex items-center justify-center disabled:opacity-40"
              >
                {form.logo_url ? (
                  <img src={form.logo_url} alt="" className="h-7 w-7 object-contain" />
                ) : (
                  <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                )}
              </button>
              <button
                type="button"
                disabled={!form.logo_url || formEnhancing}
                onClick={enhanceFormLogo}
                title="Enhance blurry logo"
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-secondary text-xs disabled:opacity-40"
              >
                {formEnhancing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Enhance
              </button>
            </div>
            <input
              type="number"
              value={form.display_order}
              onChange={(e) => setForm((f) => ({ ...f, display_order: Number(e.target.value) }))}
              placeholder="Display order"
              className="px-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Short description (optional)"
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
            <div className="sm:col-span-2 flex items-center gap-2">
              <button onClick={save} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold">
                <Check className="h-3.5 w-3.5" /> {editing ? "Update" : "Create"}
              </button>
              <button
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-border text-xs"
              >
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
              <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                />
                Active
              </label>
            </div>
          </div>
        )}

        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {brands.map((b) => (
              <div key={b.id} className="flex items-center gap-3 p-3 rounded-2xl border border-border bg-card">
                <input
                  type="checkbox"
                  checked={b.show_on_home !== false}
                  onChange={(e) => toggleHome(b.id, e.target.checked)}
                  title="Show in the home page Brands section"
                  className="h-4 w-4 shrink-0 accent-primary cursor-pointer"
                />
                <button
                  type="button"
                  disabled={!b.logo_url}
                  onClick={() => b.logo_url && setPreview({ name: b.name, url: b.logo_url })}
                  title="Preview logo"
                  className="group relative h-10 w-10 rounded-xl bg-secondary overflow-hidden shrink-0 flex items-center justify-center"
                >
                  {b.logo_url && <img src={b.logo_url} alt="" className="w-8 h-8 object-contain" />}
                  {b.logo_url && (
                    <span className="absolute inset-0 hidden group-hover:flex items-center justify-center bg-foreground/60">
                      <Eye className="h-3.5 w-3.5 text-background" />
                    </span>
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {b.name} {!b.is_active && <span className="text-[10px] text-muted-foreground">(hidden)</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    /brand/{b.slug} · {products.filter((p) => p.brand_id === b.id).length} products
                    {b.show_on_home === false && " · not on home"}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setEditing(b.id);
                    setSlugTouched(true);
                    setForm({
                      name: b.name,
                      slug: b.slug,
                      logo_url: b.logo_url || "",
                      description: b.description || "",
                      display_order: b.display_order,
                      is_active: b.is_active,
                    });
                    setShowForm(true);
                  }}
                  className="p-1.5 text-muted-foreground hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => enhanceBrandLogo(b)}
                  disabled={!b.logo_url || enhancingId === b.id}
                   title="Enhance blurry logo"
                  className="p-1.5 text-muted-foreground hover:text-primary disabled:opacity-30"
                >
                  {enhancingId === b.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                </button>
                <button onClick={() => remove(b.id)} className="p-1.5 text-muted-foreground hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="text-base font-semibold text-foreground mb-1">Assign products to brands</h3>
        <p className="text-xs text-muted-foreground mb-3">Pick a brand for each product. Changes save instantly.</p>
        <div className="flex items-center gap-2 mb-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
          </div>
          <select
            value={assignBrand}
            onChange={(e) => setAssignBrand(e.target.value)}
            className="px-3 py-2 rounded-lg bg-background border border-border text-sm"
          >
            <option value="">Bulk brand…</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            disabled={!assignBrand || !search.trim()}
            onClick={async () => {
              for (const p of filteredProducts) await setProductBrand(p.id, assignBrand);
              qc.invalidateQueries({ queryKey: ["products"] });
              toast({ title: `Assigned ${filteredProducts.length} products` });
            }}
            className="px-3 py-2 rounded-lg border border-border text-xs disabled:opacity-40"
          >
            Apply to results
          </button>
          <button
            disabled={autoTagging || !brands.length}
            onClick={autoTag}
            className="px-3 py-2 rounded-lg border border-border bg-secondary text-xs disabled:opacity-40 flex items-center gap-1.5"
          >
            {autoTagging ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Tag className="h-3.5 w-3.5" />}
            Auto-tag by name
          </button>
        </div>


        <div className="space-y-1.5 max-h-[480px] overflow-y-auto pr-1">
          {filteredProducts.map((p) => (
            <div key={p.id} className="flex items-center gap-3 p-2.5 rounded-xl border border-border bg-card">
              <p className="text-xs text-foreground flex-1 truncate">{p.title}</p>
              <select
                value={p.brand_id || ""}
                onChange={(e) => setProductBrand(p.id, e.target.value || null)}
                className="px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs"
              >
                <option value="">— No brand —</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {preview && (
        <div
          className="fixed inset-0 z-[100] bg-foreground/70 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setPreview(null)}
        >
          <div
            className="bg-background rounded-2xl border border-border max-w-lg w-full p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-foreground truncate">{preview.name}</p>
              <button onClick={() => setPreview(null)} className="p-1.5 text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl bg-secondary/50 border border-border p-6 flex items-center justify-center">
              <img src={preview.url} alt={preview.name} className="max-h-64 w-auto object-contain" />
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground break-all">{preview.url}</p>
          </div>
        </div>
      )}
    </div>
  );
}
