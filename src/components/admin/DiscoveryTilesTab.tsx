import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ImageIcon, Loader2, Pencil, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildDiscoveryQuery, isTileVisible, type DiscoveryKind, type DiscoveryTile } from "@/lib/discoveryTiles";

type FormState = {
  id: string | null;
  title: string;
  description: string;
  tagline: string;
  ai_hint: string;
  image_url: string;
  is_active: boolean;
  starts_on: string;
  ends_on: string;
};

const emptyForm: FormState = { id: null, title: "", description: "", tagline: "", ai_hint: "", image_url: "", is_active: true, starts_on: "", ends_on: "" };

const COPY: Record<DiscoveryKind, { name: string; plural: string; section: string; hintPlaceholder: string }> = {
  season: { name: "season", plural: "Seasons", section: "Browse by Season", hintPlaceholder: "e.g. warm layers, cozy home pieces, winter wellness and holiday gifts" },
  mood: { name: "mood", plural: "Moods", section: "Browse by Mood", hintPlaceholder: "e.g. gaming consoles, controllers, headsets and LED lighting" },
};

const DiscoveryTilesTab = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<DiscoveryKind>("season");
  const [form, setForm] = useState<FormState | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const copy = COPY[kind];

  const { data: tiles = [], isLoading, error: tilesError, refetch: refetchTiles } = useQuery({
    queryKey: ["admin-discovery-tiles", kind],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("home_discovery_tiles")
        .select("*")
        .eq("kind", kind)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as DiscoveryTile[];
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-discovery-tiles"] });
    queryClient.invalidateQueries({ queryKey: ["home-discovery-tiles"] });
  };

  const openForm = (tile?: DiscoveryTile) => {
    setFile(null);
    setPreview(tile?.image_url || null);
    setForm(tile ? {
      id: tile.id,
      title: tile.title,
      description: tile.description || "",
      tagline: tile.tagline || "",
      ai_hint: tile.ai_hint || "",
      image_url: tile.image_url || "",
      is_active: tile.is_active,
      starts_on: tile.starts_on || "",
      ends_on: tile.ends_on || "",
    } : { ...emptyForm });
  };

  const pickFile = (picked: File | undefined) => {
    if (!picked) return;
    if (!picked.type.startsWith("image/")) {
      toast({ title: "Please choose a picture", description: "JPG, PNG or WebP images work best.", variant: "destructive" });
      return;
    }
    if (picked.size > 8 * 1024 * 1024) {
      toast({ title: "Picture is too large", description: "Please use an image under 8 MB.", variant: "destructive" });
      return;
    }
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  const save = async () => {
    if (!form) return;
    const title = form.title.trim();
    if (!title) {
      toast({ title: `Give the ${copy.name} a name`, variant: "destructive" });
      return;
    }
    if (!file && !form.image_url) {
      toast({ title: "Upload a picture", description: `Every ${copy.name} needs a picture.`, variant: "destructive" });
      return;
    }
    if (form.starts_on && form.ends_on && form.ends_on < form.starts_on) {
      toast({ title: "Check the dates", description: "The end date must be on or after the start date.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      let image_url = form.image_url;
      if (file) {
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const path = `discovery/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("banners").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
        if (upErr) throw upErr;
        image_url = supabase.storage.from("banners").getPublicUrl(path).data.publicUrl;
      }
      const row = {
        kind,
        title,
        description: form.description.trim() || null,
        tagline: kind === "season" ? form.tagline.trim() || null : null,
        ai_hint: form.ai_hint.trim() || null,
        image_url,
        is_active: form.is_active,
        starts_on: kind === "season" ? form.starts_on || null : null,
        ends_on: kind === "season" ? form.ends_on || null : null,
      };
      if (form.id) {
        const { error } = await supabase.from("home_discovery_tiles").update(row).eq("id", form.id);
        if (error) throw error;
      } else {
        const nextOrder = tiles.reduce((max, tile) => Math.max(max, tile.display_order), 0) + 1;
        const { error } = await supabase.from("home_discovery_tiles").insert({ ...row, display_order: nextOrder });
        if (error) throw error;
      }
      toast({ title: form.id ? `${title} updated` : `${title} added`, description: "The homepage shows it right away." });
      setForm(null);
      refresh();
    } catch (error: any) {
      toast({ title: "Could not save", description: error?.message || "Please try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (tile: DiscoveryTile, value: boolean) => {
    const { error } = await supabase.from("home_discovery_tiles").update({ is_active: value }).eq("id", tile.id);
    if (error) toast({ title: "Could not update", description: error.message, variant: "destructive" });
    refresh();
  };

  const move = async (index: number, direction: -1 | 1) => {
    const other = tiles[index + direction];
    const current = tiles[index];
    if (!other || !current) return;
    const ordered = [...tiles];
    ordered[index] = other;
    ordered[index + direction] = current;
    const results = await Promise.all(
      ordered.map((tile, position) => supabase.from("home_discovery_tiles").update({ display_order: position + 1 }).eq("id", tile.id)),
    );
    const failed = results.find((result) => result.error);
    if (failed?.error) toast({ title: "Could not reorder", description: failed.error.message, variant: "destructive" });
    refresh();
  };

  const remove = async (tile: DiscoveryTile) => {
    if (!window.confirm(`Delete "${tile.title}"? It will disappear from the homepage.`)) return;
    const { error } = await supabase.from("home_discovery_tiles").delete().eq("id", tile.id);
    if (error) {
      toast({ title: "Could not delete", description: error.message, variant: "destructive" });
      return;
    }
    const storedPath = tile.image_url?.split("/storage/v1/object/public/banners/")[1];
    if (storedPath?.startsWith("discovery/")) await supabase.storage.from("banners").remove([decodeURIComponent(storedPath)]);
    toast({ title: `${tile.title} deleted` });
    refresh();
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-foreground">Seasons & moods</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Create the tiles shown in <strong>Browse by Season</strong> and <strong>Browse by Mood</strong> on the homepage.
            You only add a name and picture — AI picks and sorts matching products automatically, so there is nothing to link.
          </p>
        </div>
        <Button onClick={() => openForm()} className="gap-2"><Plus className="h-4 w-4" /> Add {copy.name}</Button>
      </div>

      <Tabs value={kind} onValueChange={(value) => setKind(value as DiscoveryKind)}>
        <TabsList>
          <TabsTrigger value="season">Seasons</TabsTrigger>
          <TabsTrigger value="mood">Browse by Mood</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
      ) : tilesError ? (
        <div className="admin-alert flex flex-wrap items-center gap-2">Couldn't load {copy.plural.toLowerCase()}: {(tilesError as Error).message} <Button size="sm" variant="outline" onClick={() => refetchTiles()}>Try again</Button></div>
      ) : tiles.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No {copy.plural.toLowerCase()} yet. The {copy.section} section stays hidden until you add one.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tiles.map((tile, index) => {
            const live = isTileVisible(tile);
            return (
              <div key={tile.id} className="flex min-w-0 gap-3 rounded-lg border border-border bg-card p-3">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-md bg-muted">
                  {tile.image_url ? <img src={tile.image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <ImageIcon className="m-auto mt-8 h-6 w-6 text-muted-foreground" />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-medium text-foreground">{tile.title}</p>
                    <Switch checked={tile.is_active} onCheckedChange={(value) => toggleActive(tile, value)} aria-label={`Show ${tile.title} on homepage`} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {live ? "Showing on homepage" : !tile.is_active ? "Hidden" : "Scheduled — outside its dates"}
                    {(tile.starts_on || tile.ends_on) && ` · ${tile.starts_on || "…"} → ${tile.ends_on || "…"}`}
                  </p>
                  {tile.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{tile.description}</p>}
                  <div className="mt-auto flex items-center gap-1 pt-2">
                    <Button size="icon" variant="ghost" className="h-8 w-8" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move earlier"><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" disabled={index === tiles.length - 1} onClick={() => move(index, 1)} aria-label="Move later"><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="ml-auto h-8 gap-1" onClick={() => openForm(tile)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => remove(tile)} aria-label={`Delete ${tile.title}`}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && !saving && setForm(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.id ? `Edit ${copy.name}` : `Add a ${copy.name}`}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Picture</Label>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-muted/40 text-sm text-muted-foreground hover:bg-muted"
                >
                  {preview ? <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex items-center gap-2"><Upload className="h-4 w-4" /> Upload a picture</span>}
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(event) => pickFile(event.target.files?.[0])} />
                {preview && <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="gap-1"><Upload className="h-3.5 w-3.5" /> Change picture</Button>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tile-title">Name</Label>
                <Input id="tile-title" value={form.title} maxLength={60} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder={kind === "season" ? "e.g. Cozy Winter" : "e.g. Game Zone"} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tile-description">Short description <span className="text-muted-foreground">(optional)</span></Label>
                <Textarea id="tile-description" rows={2} maxLength={160} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              </div>
              {kind === "season" && (
                <div className="space-y-1.5">
                  <Label htmlFor="tile-tagline">Small line at the bottom <span className="text-muted-foreground">(optional)</span></Label>
                  <Input id="tile-tagline" maxLength={60} value={form.tagline} onChange={(event) => setForm({ ...form, tagline: event.target.value })} placeholder="e.g. FASHION · HOME · GIFTS" />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="tile-hint" className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> What should AI look for? <span className="text-muted-foreground">(optional)</span></Label>
                <Textarea id="tile-hint" rows={2} maxLength={240} value={form.ai_hint} onChange={(event) => setForm({ ...form, ai_hint: event.target.value })} placeholder={copy.hintPlaceholder} />
                <p className="text-xs text-muted-foreground">
                  AI will search for: “{buildDiscoveryQuery({ kind, title: form.title || "…", description: form.description, ai_hint: form.ai_hint })}”
                </p>
              </div>
              {kind === "season" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="tile-start">Show from <span className="text-muted-foreground">(optional)</span></Label>
                    <Input id="tile-start" type="date" value={form.starts_on} onChange={(event) => setForm({ ...form, starts_on: event.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tile-end">Show until <span className="text-muted-foreground">(optional)</span></Label>
                    <Input id="tile-end" type="date" value={form.ends_on} onChange={(event) => setForm({ ...form, ends_on: event.target.value })} />
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <Label htmlFor="tile-active">Show on homepage</Label>
                <Switch id="tile-active" checked={form.is_active} onCheckedChange={(value) => setForm({ ...form, is_active: value })} />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving} className="gap-2">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DiscoveryTilesTab;
