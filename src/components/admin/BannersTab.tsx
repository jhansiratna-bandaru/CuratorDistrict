import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  ExternalLink,
  ArrowUp,
  ArrowDown,
  Video,
  Link2,
  Pencil,
  Sparkles,

  Save,
  X,
} from "lucide-react";

type MediaType = "image" | "video" | "embed";

interface Banner {
  id: string;
  title: string;
  image_url: string | null;
  media_url: string | null;
  media_type: MediaType;
  link_url: string | null;
  is_active: boolean;
  display_order: number;
  placement: "header" | "hero" | "inline";
  created_at: string;
}

type Mode = "image" | "ai" | "video_upload" | "video_url";

const AI_BANNER_PRESETS = [
  "Luxury editorial studio banner: deep espresso gradient backdrop, warm rim lighting, soft marble plinth, product on the right",
  "Minimal ivory studio banner: soft daylight, subtle long shadow, clean negative space on the left",
  "Moody noir banner: black seamless backdrop, dramatic spotlight and gold reflections on the product",
  "Warm sunset banner: peach and amber gradient, glossy reflective surface, cinematic glow",
];

const BannersTab = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<Mode>("image");
  const [form, setForm] = useState({ title: "", link_url: "", media_url: "", placement: "hero_image" as "header" | "hero" | "inline" | "hero_image" });
  const [file, setFile] = useState<File | null>(null);
  const [aiPrompt, setAiPrompt] = useState(AI_BANNER_PRESETS[0]);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiPreview, setAiPreview] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ title: "", link_url: "", media_url: "" });
  const [savingEdit, setSavingEdit] = useState(false);

  const fileToDataUrl = (f: File) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(f);
    });

  const generateAiBanner = async () => {
    if (!file) {
      toast({ title: "Upload a product picture first", variant: "destructive" });
      return;
    }
    setAiGenerating(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const { data, error } = await supabase.functions.invoke("generate-banner", {
        body: { image_url: dataUrl, prompt: aiPrompt, title: form.title },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setAiPreview((data as any).url);
      toast({ title: "Banner created", description: "Review it, then save to add it to the homepage." });
    } catch (err: any) {
      toast({ title: "Could not create", description: err.message, variant: "destructive" });
    } finally {
      setAiGenerating(false);
    }
  };


  const startEdit = (b: Banner) => {
    setEditingId(b.id);
    setEditForm({
      title: b.title,
      link_url: b.link_url || "",
      media_url: b.media_type === "embed" ? (b.media_url || "") : "",
    });
  };

  const saveEdit = async () => {
    if (!editingId) return;
    setSavingEdit(true);
    const target = banners.find((x) => x.id === editingId);
    const patch: any = {
      title: editForm.title.trim(),
      link_url: editForm.link_url.trim() || null,
    };
    // Only allow updating the embedded URL for embed-type banners
    if (target?.media_type === "embed" && editForm.media_url.trim()) {
      patch.media_url = editForm.media_url.trim();
    }
    const { error } = await supabase.from("banners").update(patch).eq("id", editingId);
    setSavingEdit(false);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Banner updated" });
    setEditingId(null);
    await load();
    queryClient.invalidateQueries({ queryKey: ["banners"] });
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("banners")
      .select("*")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Failed to load banners", description: error.message, variant: "destructive" });
    } else {
      setBanners((data as Banner[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast({ title: "Title required", variant: "destructive" });
      return;
    }

    setUploading(true);
    try {
      let image_url: string | null = null;
      let media_url: string | null = null;
      let media_type: MediaType = "image";

      if (mode === "ai") {
        if (!aiPreview) {
          toast({ title: "Generate the banner first", variant: "destructive" });
          setUploading(false);
          return;
        }
        image_url = aiPreview;
        media_type = "image";
      } else if (mode === "image") {

        if (!file) {
          toast({ title: "Select an image", variant: "destructive" });
          setUploading(false);
          return;
        }
        const ext = file.name.split(".").pop() || "jpg";
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("banners").upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type,
        });
        if (upErr) throw upErr;
        image_url = supabase.storage.from("banners").getPublicUrl(path).data.publicUrl;
        media_type = "image";
      } else if (mode === "video_upload") {
        if (!file) {
          toast({ title: "Select a video file", variant: "destructive" });
          setUploading(false);
          return;
        }
        const ext = file.name.split(".").pop() || "mp4";
        const path = `videos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("banners").upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type,
        });
        if (upErr) throw upErr;
        media_url = supabase.storage.from("banners").getPublicUrl(path).data.publicUrl;
        media_type = "video";
      } else {
        // video_url (Instagram reel, YouTube, direct mp4, etc.)
        const url = form.media_url.trim();
        if (!url) {
          toast({ title: "Paste a video / reel URL", variant: "destructive" });
          setUploading(false);
          return;
        }
        media_url = url;
        // Direct video files = play inline; otherwise embed via iframe
        media_type = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url) ? "video" : "embed";
      }

      const nextOrder = (banners[banners.length - 1]?.display_order ?? -1) + 1;

      const { error: insErr } = await supabase.from("banners").insert({
        title: form.title.trim(),
        image_url,
        media_url,
        media_type,
        link_url: form.link_url.trim() || null,
        placement: form.placement,
        is_active: true,
        display_order: nextOrder,
      });
      if (insErr) throw insErr;

      toast({ title: "Banner added" });
      setForm({ title: "", link_url: "", media_url: "", placement: form.placement });
      setFile(null);
      setAiPreview(null);

      if (fileRef.current) fileRef.current.value = "";
      await load();
      queryClient.invalidateQueries({ queryKey: ["banners"] });
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const toggleActive = async (b: Banner) => {
    const { error } = await supabase.from("banners").update({ is_active: !b.is_active }).eq("id", b.id);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    await load();
    queryClient.invalidateQueries({ queryKey: ["banners"] });
  };

  const move = async (b: Banner, dir: -1 | 1) => {
    const idx = banners.findIndex((x) => x.id === b.id);
    const swap = banners[idx + dir];
    if (!swap) return;
    const results = await Promise.all([
      supabase.from("banners").update({ display_order: swap.display_order }).eq("id", b.id),
      supabase.from("banners").update({ display_order: b.display_order }).eq("id", swap.id),
    ]);
    const failed = results.find((r) => r.error);
    if (failed?.error) toast({ title: "Couldn't reorder", description: failed.error.message, variant: "destructive" });
    await load();
    queryClient.invalidateQueries({ queryKey: ["banners"] });
  };

  const remove = async (b: Banner) => {
    if (!confirm(`Delete banner "${b.title}"?`)) return;
    const { error } = await supabase.from("banners").delete().eq("id", b.id);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    // Remove the stored file only after the banner itself is gone.
    try {
      const stored = b.image_url || b.media_url;
      if (stored) {
        const path = new URL(stored).pathname.split("/banners/")[1];
        if (path) await supabase.storage.from("banners").remove([path]);
      }
    } catch {
      /* file cleanup is best-effort */
    }
    toast({ title: "Banner deleted" });
    await load();
    queryClient.invalidateQueries({ queryKey: ["banners"] });
  };

  const tabs: { id: Mode; label: string; icon: any }[] = [
    { id: "image", label: "Image", icon: ImageIcon },
    { id: "ai", label: "Create Banner", icon: Sparkles },
    { id: "video_upload", label: "Upload Video", icon: Video },
    { id: "video_url", label: "Reel / Video URL", icon: Link2 },
  ];


  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <ImageIcon className="h-6 w-6 text-primary" />
        <h2 className="text-2xl font-bold text-foreground">Banners</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        Promotional images, videos, or Instagram reels shown on the landing page.
      </p>

      <form
        onSubmit={handleSubmit}
        className="bg-card border border-border rounded-2xl p-5 mb-6 space-y-4"
      >
        <h3 className="font-semibold text-foreground">Add new banner</h3>

        {/* Mode tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setFile(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-secondary text-foreground border-border hover:bg-secondary/70"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Placement *</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {([
              { id: "hero_image", label: "Hero Image (rotating)", desc: "Right-side image on landing hero. Auto-rotates." },
              { id: "header", label: "Header (top)", desc: "Replaces homepage hero banner image" },
              { id: "hero", label: "Hero / Side rail", desc: "Top of page banner" },
              { id: "inline", label: "Between products", desc: "Card-sized inline ad" },
            ] as const).map((opt) => {
              const active = form.placement === opt.id;
              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setForm({ ...form, placement: opt.id as any })}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    active
                      ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                      : "border-border bg-secondary hover:border-primary/40"
                  }`}
                >
                  <div className="text-sm font-semibold text-foreground">{opt.label}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Title *</label>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Summer Sale Banner"
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Link URL (optional — where users go on click)
            </label>
            <input
              value={form.link_url}
              onChange={(e) => setForm({ ...form, link_url: e.target.value })}
              placeholder="https://example.com/promo"
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
            />
          </div>
        </div>

        {mode === "image" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Image *</label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground file:font-medium"
            />
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Recommended: 600×400 (side rail) or 1200×300 (mobile strip). Max ~2MB.
            </p>
          </div>
        )}

        {mode === "ai" && (
          <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Product picture *
              </label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setAiPreview(null);
                }}
                className="w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground file:font-medium"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Instructions for the banner
              </label>
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                rows={3}
                placeholder="e.g. luxury watch on a dark marble surface, warm spotlight"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {AI_BANNER_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAiPrompt(p)}
                    className="px-2.5 py-1 rounded-full border border-border bg-card text-[11px] text-muted-foreground hover:border-primary/50"
                  >
                    {p.split(":")[0]}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">
                The product is always kept as-is and placed on the right so the headline stays readable.
              </p>
            </div>

            <button
              type="button"
              onClick={generateAiBanner}
              disabled={aiGenerating}
              className="inline-flex items-center gap-2 bg-foreground text-background disabled:opacity-50 font-semibold px-4 py-2 rounded-xl text-sm"
            >
              {aiGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {aiGenerating ? "Creating banner..." : "Create banner"}
            </button>

            {aiPreview && (
              <div className="rounded-xl overflow-hidden border border-border">
                <img src={aiPreview} alt="Banner preview" className="w-full object-cover" />
              </div>
            )}
          </div>
        )}


        {mode === "video_upload" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Video file *</label>
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-primary file:text-primary-foreground file:font-medium"
            />
            <p className="text-[11px] text-muted-foreground mt-1.5">
              MP4 / WebM / MOV. Plays muted & looped on the homepage. Keep under ~15MB for fast loads.
            </p>
          </div>
        )}

        {mode === "video_url" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Reel / Video URL *
            </label>
            <input
              value={form.media_url}
              onChange={(e) => setForm({ ...form, media_url: e.target.value })}
              placeholder="https://www.instagram.com/reel/XXXX/  or  https://youtu.be/XXXX  or  direct .mp4"
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
            />
            <p className="text-[11px] text-muted-foreground mt-1.5">
              Supports Instagram reels, YouTube shorts/videos, and direct .mp4 links. Embedded reels open
              an Instagram player.
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={uploading}
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {uploading ? "Saving..." : "Save Banner"}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="font-semibold text-foreground">Existing banners ({banners.length})</h3>
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </div>
        ) : banners.length === 0 ? (
          <p className="text-sm text-muted-foreground">No banners yet — add your first above.</p>
        ) : (
          banners.map((b, idx) => (
            <div
              key={b.id}
              className="bg-card border border-border rounded-xl p-3 flex flex-col sm:flex-row gap-3 items-start sm:items-center"
            >
              <div className="w-full sm:w-32 h-20 rounded-lg border border-border overflow-hidden bg-secondary flex items-center justify-center text-muted-foreground">
                {b.media_type === "image" && b.image_url ? (
                  <img src={b.image_url} alt={b.title} className="w-full h-full object-cover" />
                ) : b.media_type === "video" && b.media_url ? (
                  <video src={b.media_url} muted className="w-full h-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center text-[10px] gap-1">
                    <Video className="h-5 w-5" />
                    <span>EMBED</span>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                {editingId === b.id ? (
                  <div className="space-y-2">
                    <input
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      placeholder="Title"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-sm text-foreground"
                    />
                    <input
                      value={editForm.link_url}
                      onChange={(e) => setEditForm({ ...editForm, link_url: e.target.value })}
                      placeholder="Click-through URL (optional)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground"
                    />
                    {b.media_type === "embed" && (
                      <input
                        value={editForm.media_url}
                        onChange={(e) => setEditForm({ ...editForm, media_url: e.target.value })}
                        placeholder="Reel / video URL"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground"
                      />
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground text-sm truncate">{b.title}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${b.is_active ? "bg-deal-green/15 text-deal-green" : "bg-muted text-muted-foreground"}`}>
                        {b.is_active ? "ACTIVE" : "HIDDEN"}
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary">{b.media_type}</span>
                      <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${b.placement === "header" ? "bg-primary/20 text-primary" : b.placement === "inline" ? "bg-accent/15 text-accent" : "bg-secondary text-muted-foreground"}`}>
                        {b.placement === "header" ? "Header" : b.placement === "inline" ? "Inline" : "Hero"}
                      </span>
                      <span className="text-[10px] text-muted-foreground">order: {b.display_order}</span>
                    </div>
                    {b.link_url && (
                      <a href={b.link_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 mt-1 truncate max-w-full">
                        <span className="truncate">{b.link_url}</span> <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {editingId === b.id ? (
                  <>
                    <button onClick={saveEdit} disabled={savingEdit} className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                      {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save
                    </button>
                    <button onClick={() => setEditingId(null)} className="p-2 rounded-lg hover:bg-secondary text-muted-foreground" aria-label="Cancel">
                      <X className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => move(b, -1)} disabled={idx === 0} className="p-2 rounded-lg hover:bg-secondary disabled:opacity-30 text-muted-foreground" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                    <button onClick={() => move(b, 1)} disabled={idx === banners.length - 1} className="p-2 rounded-lg hover:bg-secondary disabled:opacity-30 text-muted-foreground" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                    <button onClick={() => startEdit(b)} className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg bg-secondary hover:bg-secondary/70 text-foreground">
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button onClick={() => toggleActive(b)} className="text-xs font-semibold px-3 py-2 rounded-lg bg-secondary hover:bg-secondary/70 text-foreground">
                      {b.is_active ? "Hide" : "Show"}
                    </button>
                    <button onClick={() => remove(b)} className="p-2 rounded-lg hover:bg-destructive/15 text-destructive" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default BannersTab;
