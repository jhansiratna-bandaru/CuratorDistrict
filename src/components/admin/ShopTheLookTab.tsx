import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Edit, Layers3, Plus, Search, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AdminPage, EmptyState, StatusPill } from "@/components/admin/ui/AdminKit";
import { Panel } from "@/components/admin/analytics/AnalyticsParts";
import { lookSlug, MAX_LOOK_PRODUCTS, toggleLookProduct, validateLookSelection } from "@/lib/shopTheLook";

type LookRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  cover_url: string | null;
  is_active: boolean;
  display_order: number;
  product_collections?: { product_id: string }[];
};

const blankForm = { name: "", slug: "", description: "", coverUrl: "", active: true, displayOrder: "0" };

export default function ShopTheLookTab({ products, ownerId }: { products: any[]; ownerId?: string | null }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(blankForm);
  const [slugTouched, setSlugTouched] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const availableProducts = useMemo(() => products
    .filter((p) => p.owner_id === ownerId && !p.is_hidden && !p.pod_group_id)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))), [products, ownerId]);
  const availableIds = useMemo(() => availableProducts.map((p) => p.id), [availableProducts]);
  const filteredProducts = useMemo(() => availableProducts.filter((p) => !search.trim() || p.title.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 60), [availableProducts, search]);

  const { data: looks = [], isLoading } = useQuery({
    queryKey: ["admin-shop-the-look", ownerId],
    enabled: !!ownerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collections")
        .select("id, name, slug, description, cover_url, is_active, display_order, product_collections(product_id)")
        .eq("owner_id", ownerId!)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as LookRow[];
    },
  });

  useEffect(() => {
    setShowForm(false);
    setEditingId(null);
    setSelectedIds([]);
    setForm(blankForm);
    setSearch("");
  }, [ownerId]);

  const startNew = () => {
    setEditingId(null);
    setForm({ ...blankForm, displayOrder: String(looks.length) });
    setSelectedIds([]);
    setSlugTouched(false);
    setShowForm(true);
  };

  const startEdit = (look: LookRow) => {
    setEditingId(look.id);
    setForm({ name: look.name, slug: look.slug, description: look.description || "", coverUrl: look.cover_url || "", active: look.is_active, displayOrder: String(look.display_order || 0) });
    setSelectedIds((look.product_collections || []).map((link) => link.product_id).filter((id) => availableIds.includes(id)));
    setSlugTouched(true);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const chooseProduct = (id: string) => {
    if (!selectedIds.includes(id) && selectedIds.length >= MAX_LOOK_PRODUCTS) {
      toast({ title: `A look can contain up to ${MAX_LOOK_PRODUCTS} products`, variant: "destructive" });
      return;
    }
    setSelectedIds((current) => toggleLookProduct(current, id));
  };

  const save = async () => {
    if (!ownerId) return toast({ title: "Choose a shop first", variant: "destructive" });
    if (!form.name.trim()) return toast({ title: "Give this look a name", variant: "destructive" });
    const selectionError = validateLookSelection(selectedIds, availableIds);
    if (selectionError) return toast({ title: selectionError, variant: "destructive" });

    setSaving(true);
    const payload = {
      owner_id: ownerId,
      name: form.name.trim(),
      slug: lookSlug(form.slug || form.name),
      description: form.description.trim() || null,
      cover_url: form.coverUrl.trim() || null,
      is_active: form.active,
      display_order: Number(form.displayOrder) || 0,
    };
    const result = editingId
      ? await supabase.from("collections").update(payload).eq("id", editingId).select("id").single()
      : await supabase.from("collections").insert(payload).select("id").single();
    if (result.error || !result.data) {
      setSaving(false);
      return toast({ title: "Couldn't save this look", description: result.error?.message || "No collection returned", variant: "destructive" });
    }

    const collectionId = result.data.id;
    const previousIds = editingId ? (looks.find((look) => look.id === editingId)?.product_collections || []).map((link) => link.product_id) : [];
    const removed = previousIds.filter((id) => !selectedIds.includes(id));
    const added = selectedIds.filter((id) => !previousIds.includes(id));
    if (removed.length) {
      const { error } = await supabase.from("product_collections").delete().eq("collection_id", collectionId).in("product_id", removed);
      if (error) {
        setSaving(false);
        return toast({ title: "Look saved, but old products couldn't be removed", description: error.message, variant: "destructive" });
      }
    }
    if (added.length) {
      const { error } = await supabase.from("product_collections").insert(added.map((product_id) => ({ collection_id: collectionId, product_id })));
      if (error) {
        setSaving(false);
        return toast({ title: "Look saved, but new products couldn't be added", description: error.message, variant: "destructive" });
      }
    }

    setSaving(false);
    setShowForm(false);
    setEditingId(null);
    await qc.invalidateQueries({ queryKey: ["admin-shop-the-look", ownerId] });
    await qc.invalidateQueries({ queryKey: ["shop-curated-collections", ownerId] });
    toast({ title: editingId ? "Look updated" : "Shop the Look published" });
  };

  const toggleActive = async (look: LookRow) => {
    const { error } = await supabase.from("collections").update({ is_active: !look.is_active }).eq("id", look.id);
    if (error) return toast({ title: "Couldn't change visibility", description: error.message, variant: "destructive" });
    await qc.invalidateQueries({ queryKey: ["admin-shop-the-look", ownerId] });
    await qc.invalidateQueries({ queryKey: ["shop-curated-collections", ownerId] });
  };

  const remove = async (look: LookRow) => {
    if (!window.confirm(`Delete “${look.name}”? Products will remain in the catalog.`)) return;
    const { error } = await supabase.from("collections").delete().eq("id", look.id);
    if (error) return toast({ title: "Couldn't delete this look", description: error.message, variant: "destructive" });
    await qc.invalidateQueries({ queryKey: ["admin-shop-the-look", ownerId] });
    await qc.invalidateQueries({ queryKey: ["shop-curated-collections", ownerId] });
    toast({ title: "Look deleted" });
  };

  return (
    <AdminPage
      title="Shop the Look"
      description="Build 2–5 product edits for a curator storefront. Each look opens its complete shoppable product set."
      actions={<Button onClick={showForm ? () => setShowForm(false) : startNew}>{showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{showForm ? "Close editor" : "New look"}</Button>}
    >
      {!ownerId ? <EmptyState title="Choose a shop" text="Use the shop picker above to choose where this look will appear." /> : (
        <>
          {showForm && (
            <Panel title={editingId ? "Edit look" : "Create a look"}>
              <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(320px,1.2fr)] gap-6">
                <div className="space-y-4">
                  <div className="admin-field"><label htmlFor="look-name" className="text-foreground">Look name</label><Input id="look-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : lookSlug(e.target.value) })} placeholder="Sunday reset desk" /></div>
                  <div className="admin-field"><label htmlFor="look-slug" className="text-foreground">URL slug</label><Input id="look-slug" value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value }); }} /></div>
                  <div className="admin-field"><label htmlFor="look-description" className="text-foreground">Description</label><textarea id="look-description" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Why these pieces work together" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground" /></div>
                  <div className="admin-field"><label htmlFor="look-cover" className="text-foreground">Cover image URL (optional)</label><Input id="look-cover" type="url" value={form.coverUrl} onChange={(e) => setForm({ ...form, coverUrl: e.target.value })} placeholder="Uses the first product photo when empty" /></div>
                  <div className="admin-field"><label htmlFor="look-order" className="text-foreground">Display order</label><Input id="look-order" type="number" min="0" value={form.displayOrder} onChange={(e) => setForm({ ...form, displayOrder: e.target.value })} /></div>
                  <div className="admin-switch-row"><span className="text-sm text-foreground">Visible on the shop</span><Switch checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} aria-label="Visible on the shop" /></div>
                  <div className="flex flex-wrap gap-2"><Button onClick={save} disabled={saving}><Check className="h-4 w-4" />{saving ? "Saving…" : editingId ? "Save changes" : "Publish look"}</Button><Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button></div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <p className="text-sm font-medium text-foreground">Choose products <span className="text-muted-foreground">({selectedIds.length}/5)</span></p>
                    <div className="relative w-48"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search this shop" aria-label="Search products for this look" className="pl-8" /></div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2 max-h-[520px] overflow-y-auto pr-1">
                    {filteredProducts.map((product) => {
                      const selected = selectedIds.includes(product.id);
                      return (
                        <button key={product.id} type="button" data-testid="look-product-option" aria-pressed={selected} onClick={() => chooseProduct(product.id)} className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${selected ? "border-primary bg-primary/10" : "border-border bg-secondary/40 hover:border-primary/50"}`}>
                          <img src={product.image_url || "/placeholder.svg"} alt="" className="h-12 w-12 rounded-lg object-contain bg-background shrink-0" />
                          <span className="min-w-0 flex-1 text-xs text-foreground line-clamp-2">{product.title}</span>
                          {selected && <Check className="h-4 w-4 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {!filteredProducts.length && <p className="text-sm text-muted-foreground py-6 text-center">No visible products match in this shop.</p>}
                </div>
              </div>
            </Panel>
          )}

          <Panel title={`Looks in this shop (${looks.length})`}>
            {isLoading ? <p className="admin-empty text-muted-foreground">Loading looks…</p> : looks.length === 0 ? (
              <EmptyState title="No looks yet" text="Create a 2–5 product edit and it will appear on this curator's storefront." icon={Layers3} action={<Button onClick={startNew}><Plus className="h-4 w-4" />Create the first look</Button>} />
            ) : (
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
                {looks.map((look) => {
                  const ids = (look.product_collections || []).map((link) => link.product_id);
                  const first = availableProducts.find((p) => ids.includes(p.id));
                  return (
                    <article key={look.id} className="rounded-2xl border border-border bg-secondary/30 overflow-hidden">
                      <img src={look.cover_url || first?.image_url || "/placeholder.svg"} alt="" className="aspect-[16/8] w-full object-cover bg-secondary" />
                      <div className="p-3">
                        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-medium text-foreground truncate">{look.name}</h3><p className="text-xs text-muted-foreground mt-0.5">{ids.length} products · /{look.slug}</p></div><StatusPill tone={look.is_active ? "good" : "neutral"}>{look.is_active ? "Live" : "Hidden"}</StatusPill></div>
                        <div className="flex flex-wrap gap-2 mt-3"><Button size="sm" variant="outline" onClick={() => startEdit(look)}><Edit className="h-3.5 w-3.5" />Edit</Button><Button size="sm" variant="ghost" onClick={() => toggleActive(look)}>{look.is_active ? "Hide" : "Show"}</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove(look)}><Trash2 className="h-3.5 w-3.5" />Delete</Button></div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Panel>
        </>
      )}
    </AdminPage>
  );
}
