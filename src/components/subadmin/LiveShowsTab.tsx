import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { uniqueSlug, formatShowTime, showState } from "@/lib/liveCommunity";
import { Radio, Plus, Loader2, Trash2, Square, Play, ExternalLink, X } from "lucide-react";

/** datetime-local inputs expect local time, not UTC. */
const toLocalInput = (iso: string) => { const d = new Date(iso); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
import { Link } from "react-router-dom";

type Props = { ownerId: string; platform?: boolean };

const emptyForm = {
  title: "",
  description: "",
  cover_url: "",
  stream_url: "",
  replay_url: "",
  scheduled_at: "",
};

export default function LiveShowsTab({ ownerId, platform = false }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ ...emptyForm });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openShow, setOpenShow] = useState<string | null>(null);
  const [productQuery, setProductQuery] = useState("");

  const { data: shows } = useQuery({
    queryKey: ["curator-live-shows", ownerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("live_shows")
        .select("*")
        .eq("owner_id", ownerId)
        .order("scheduled_at", { ascending: false });
      if (error) throw error;
      const rows = data ?? [];
      const ids = rows.map((r: any) => r.id);
      const [{ data: pins }, { data: rsvps }, { data: msgs }] = await Promise.all([
        ids.length ? supabase.from("live_show_products").select("*").in("show_id", ids) : Promise.resolve({ data: [] as any[] }),
        ids.length ? supabase.from("live_show_rsvps").select("show_id").in("show_id", ids) : Promise.resolve({ data: [] as any[] }),
        ids.length ? supabase.from("live_show_messages").select("show_id").in("show_id", ids) : Promise.resolve({ data: [] as any[] }),
      ]);
      return rows.map((r: any) => ({
        ...r,
        pins: (pins ?? []).filter((p: any) => p.show_id === r.id).sort((a: any, b: any) => a.sort_order - b.sort_order),
        rsvps: (rsvps ?? []).filter((p: any) => p.show_id === r.id).length,
        messages: (msgs ?? []).filter((p: any) => p.show_id === r.id).length,
      }));
    },
  });

  const { data: myProducts } = useQuery({
    queryKey: ["curator-live-products", ownerId, platform ? "catalogue" : "own"],
    queryFn: async () => {
      let query = supabase
        .from("products")
        .select("id, title, image_url")
        .eq("is_hidden", false)
        .order("created_at", { ascending: false })
        .limit(platform ? 600 : 300);
      if (!platform) query = query.eq("owner_id", ownerId);
      const { data } = await query;
      return data ?? [];
    },
  });

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return (myProducts ?? []).filter((p: any) => !q || p.title.toLowerCase().includes(q)).slice(0, 40);
  }, [myProducts, productQuery]);

  const save = async () => {
    if (!form.title.trim() || !form.scheduled_at) return;
    setBusy(true);
    const payload: any = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      cover_url: form.cover_url.trim() || null,
      stream_url: form.stream_url.trim() || null,
      replay_url: form.replay_url.trim() || null,
      scheduled_at: new Date(form.scheduled_at).toISOString(),
    };
    const { error } = editingId
      ? await supabase.from("live_shows").update(payload).eq("id", editingId)
      : await supabase.from("live_shows").insert({ ...payload, owner_id: ownerId, is_platform: platform, slug: uniqueSlug(form.title) });
    setBusy(false);
    if (error) return toast({ title: "Couldn't save the show", description: error.message, variant: "destructive" });
    setForm({ ...emptyForm });
    setEditingId(null);
    qc.invalidateQueries({ queryKey: ["curator-live-shows", ownerId] });
    toast({ title: editingId ? "Show updated" : "Show scheduled" });
  };

  const refresh = () => qc.invalidateQueries({ queryKey: ["curator-live-shows", ownerId] });
  // Runs one change and tells the curator if it didn't save.
  const run = async (label: string, op: PromiseLike<{ error: any }>) => {
    const { error } = await op;
    if (error) toast({ title: `Couldn't ${label}`, description: error.message, variant: "destructive" });
    refresh();
    return !error;
  };

  const setStatus = async (show: any, status: string) => {
    const patch: any = { status };
    if (status === "live") patch.started_at = new Date().toISOString();
    if (status === "ended") patch.ended_at = new Date().toISOString();
    await run("update the show", supabase.from("live_shows").update(patch).eq("id", show.id));
  };

  const removeShow = async (show: any) => {
    if (!window.confirm(`Delete "${show.title}"? Its chat and reminders go too.`)) return;
    await run("delete the show", supabase.from("live_shows").delete().eq("id", show.id));
  };

  const addProduct = async (show: any, productId: string) => {
    if (show.pins.some((p: any) => p.product_id === productId)) return;
    await run("add the product", supabase.from("live_show_products").insert({ show_id: show.id, product_id: productId, sort_order: show.pins.length }));
  };

  const removeProduct = async (pinId: string) => {
    await run("remove the product", supabase.from("live_show_products").delete().eq("id", pinId));
  };

  const markOnAir = async (show: any, pinId: string) => {
    const off = await supabase.from("live_show_products").update({ is_on_air: false }).eq("show_id", show.id);
    if (off.error) { toast({ title: "Couldn't change the on-air product", description: off.error.message, variant: "destructive" }); return; }
    await run("put the product on air", supabase.from("live_show_products").update({ is_on_air: true }).eq("id", pinId));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="font-display text-lg text-foreground mb-4">{editingId ? "Edit show" : platform ? "Schedule a Curator District live show" : "Schedule a live show"}</p>
        <div className="grid md:grid-cols-2 gap-3">
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Show title"
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            type="datetime-local"
            value={form.scheduled_at}
            onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            value={form.cover_url}
            onChange={(e) => setForm({ ...form, cover_url: e.target.value })}
            placeholder="Cover image URL"
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            value={form.stream_url}
            onChange={(e) => setForm({ ...form, stream_url: e.target.value })}
            placeholder="Stream link (YouTube, Instagram, TikTok)"
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            value={form.replay_url}
            onChange={(e) => setForm({ ...form, replay_url: e.target.value })}
            placeholder="Replay link or video file (optional)"
            className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="What are you showing?"
            rows={2}
            className="md:col-span-2 rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="mt-4 flex gap-2">
          <button
            onClick={save}
            disabled={busy || !form.title.trim() || !form.scheduled_at}
            className="inline-flex items-center gap-2 rounded-full bg-foreground text-background px-5 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {editingId ? "Save changes" : "Schedule show"}
          </button>
          {editingId && (
            <button
              onClick={() => {
                setEditingId(null);
                setForm({ ...emptyForm });
              }}
              className="rounded-full border border-border px-5 py-2.5 text-sm text-muted-foreground"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {(shows ?? []).length === 0 && <p className="text-sm text-muted-foreground text-center py-10">No shows yet.</p>}
        {(shows ?? []).map((s: any) => {
          const state = showState(s);
          return (
            <div key={s.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-foreground flex items-center gap-2">
                    {state === "live" && <Radio className="h-4 w-4 text-destructive animate-pulse" />}
                    {s.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatShowTime(s.scheduled_at)} · {s.pins.length} items · {s.rsvps} reminders · {s.messages} messages
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/live/${s.slug}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground"
                  >
                    View <ExternalLink className="h-3 w-3" />
                  </Link>
                  {state !== "live" && state !== "ended" && (
                    <button onClick={() => setStatus(s, "live")} className="inline-flex items-center gap-1.5 rounded-full bg-destructive text-destructive-foreground px-3 py-1.5 text-xs">
                      <Play className="h-3 w-3" /> Go live
                    </button>
                  )}
                  {state === "live" && (
                    <button onClick={() => setStatus(s, "ended")} className="inline-flex items-center gap-1.5 rounded-full bg-foreground text-background px-3 py-1.5 text-xs">
                      <Square className="h-3 w-3" /> End show
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setEditingId(s.id);
                      setForm({
                        title: s.title,
                        description: s.description ?? "",
                        cover_url: s.cover_url ?? "",
                        stream_url: s.stream_url ?? "",
                        replay_url: s.replay_url ?? "",
                        scheduled_at: toLocalInput(s.scheduled_at),
                      });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground"
                  >
                    Edit
                  </button>
                  <button onClick={() => setOpenShow(openShow === s.id ? null : s.id)} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
                    Products
                  </button>
                  <button onClick={() => removeShow(s)} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {openShow === s.id && (
                <div className="mt-4 border-t border-border pt-4 grid md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-medium text-foreground mb-2">Shelf</p>
                    <div className="space-y-2">
                      {s.pins.length === 0 && <p className="text-xs text-muted-foreground">No products pinned yet.</p>}
                      {s.pins.map((pin: any) => {
                        const prod = (myProducts ?? []).find((p: any) => p.id === pin.product_id);
                        return (
                          <div key={pin.id} className="flex items-center gap-2 rounded-xl border border-border p-2">
                            {prod?.image_url && <img src={prod.image_url} alt="" className="h-9 w-9 rounded-lg object-cover" />}
                            <span className="flex-1 text-xs text-foreground line-clamp-1">{prod?.title ?? "Product"}</span>
                            <button
                              onClick={() => markOnAir(s, pin.id)}
                              className={`rounded-full px-2.5 py-1 text-[10px] ${pin.is_on_air ? "bg-destructive text-destructive-foreground" : "border border-border text-muted-foreground"}`}
                            >
                              {pin.is_on_air ? "On air" : "Set on air"}
                            </button>
                            <button onClick={() => removeProduct(pin.id)} aria-label="Remove product from show" className="p-2 -m-1 text-muted-foreground hover:text-destructive">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-foreground mb-2">Add products</p>
                    <input
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      placeholder={platform ? "Search the catalogue" : "Search your products"}
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                    />
                    <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-border border border-border rounded-xl">
                      {filteredProducts.map((p: any) => (
                        <button key={p.id} onClick={() => addProduct(s, p.id)} className="w-full flex items-center gap-2 p-2 text-left hover:bg-secondary/60">
                          {p.image_url && <img src={p.image_url} alt="" className="h-8 w-8 rounded-lg object-cover" />}
                          <span className="text-xs text-foreground line-clamp-1">{p.title}</span>
                        </button>
                      ))}
                      {filteredProducts.length === 0 && <p className="p-3 text-xs text-muted-foreground">No products found.</p>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
