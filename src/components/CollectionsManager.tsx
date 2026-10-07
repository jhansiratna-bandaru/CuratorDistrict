/**
 * CollectionsManager — CRUD panel for a shop owner's collections.
 * Used from the ShopEditor page (both admin and sub-admin). Optional
 * `ownerId` prop lets main admin edit collections for a specific curator;
 * otherwise it uses the currently authenticated user.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { Plus, Trash2, Loader2, FolderOpen, Pencil, Check, X } from "lucide-react";

type Collection = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string | null;
  cover_url: string | null;
  is_active: boolean;
  display_order: number;
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

export default function CollectionsManager({ ownerId }: { ownerId?: string }) {
  const { user } = useAuth();
  const effectiveOwner = ownerId || user?.id;
  const [items, setItems] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", description: "", cover_url: "" });
  const [slugTouched, setSlugTouched] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const load = async () => {
    if (!effectiveOwner) return;
    setLoading(true);
    const { data } = await supabase
      .from("collections" as any)
      .select("*")
      .eq("owner_id", effectiveOwner)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false });
    setItems((data as any) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveOwner]);

  const save = async () => {
    if (!form.name.trim() || !effectiveOwner) return;
    const payload: any = {
      owner_id: effectiveOwner,
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      description: form.description || null,
      cover_url: form.cover_url || null,
    };
    let err;
    if (editing) {
      ({ error: err } = await supabase.from("collections" as any).update(payload).eq("id", editing));
    } else {
      ({ error: err } = await supabase.from("collections" as any).insert(payload));
    }
    if (err) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
      return;
    }
    toast({ title: editing ? "Collection updated" : "Collection created" });
    setForm({ name: "", slug: "", description: "", cover_url: "" });
    setSlugTouched(false);
    setEditing(null);
    setShowForm(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this collection?")) return;
    const { error } = await supabase.from("collections" as any).delete().eq("id", id);
    if (error) return toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    load();
  };

  const startEdit = (c: Collection) => {
    setEditing(c.id);
    setSlugTouched(true);
    setForm({ name: c.name, slug: c.slug, description: c.description || "", cover_url: c.cover_url || "" });
    setShowForm(true);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs text-muted-foreground">
            Group products into curated collections (e.g. "Fall Essentials", "Under $25").
          </p>
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setSlugTouched(false);
            setForm({ name: "", slug: "", description: "", cover_url: "" });
            setShowForm((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" /> New
        </button>
      </div>

      {showForm && (
        <div className="mb-4 p-4 rounded-2xl border border-border bg-secondary/40 space-y-2">
          <input
            value={form.name}
            onChange={(e) =>
              setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : slugify(e.target.value) })
            }
            placeholder="Collection name"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
          />
          <div>
            <input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm({ ...form, slug: e.target.value });
              }}
              placeholder="URL slug (e.g. fall-essentials)"
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Used in the shop URL: ?collection={slugify(form.slug || form.name) || "your-slug"}
            </p>
          </div>

          <input
            value={form.cover_url}
            onChange={(e) => setForm({ ...form, cover_url: e.target.value })}
            placeholder="Cover image URL (optional)"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
          />
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Short description"
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm"
          />
          <div className="flex gap-2">
            <button
              onClick={save}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-foreground text-background text-xs font-semibold"
            >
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
          </div>
        </div>
      )}

      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      ) : items.length === 0 ? (
        <div className="text-center py-8 text-xs text-muted-foreground border border-dashed border-border rounded-2xl">
          <FolderOpen className="h-5 w-5 mx-auto mb-1.5 opacity-40" />
          No collections yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((c) => (
            <div key={c.id} className="flex items-center gap-3 p-3 rounded-2xl border border-border bg-card">
              <div className="h-12 w-12 rounded-xl bg-secondary overflow-hidden shrink-0">
                {c.cover_url && <img src={c.cover_url} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">/{c.slug}</p>
              </div>
              <button onClick={() => startEdit(c)} className="p-1.5 text-muted-foreground hover:text-foreground">
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button onClick={() => remove(c.id)} className="p-1.5 text-muted-foreground hover:text-destructive">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
