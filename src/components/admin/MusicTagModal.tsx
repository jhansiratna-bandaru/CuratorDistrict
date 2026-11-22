import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Music, Search, Play, Pause, X, CheckCircle, Wand2 } from "lucide-react";
import { muxAudioOverVideo } from "@/lib/audioMuxer";

interface Props {
  productId: string;
  productTitle: string;
  videoUrl: string;
  onClose: () => void;
  onApplied: (newVideoUrl: string, track: any) => void;
}

type Track = {
  id?: string;
  external_id?: string;
  title: string;
  artist?: string;
  audio_url: string;
  preview_url?: string;
  duration_seconds?: number | null;
  source: "upload" | "pixabay";
};

export default function MusicTagModal({ productId, productTitle, videoUrl, onClose, onApplied }: Props) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"library" | "pixabay">("library");
  const [library, setLibrary] = useState<Track[]>([]);
  const [pixabay, setPixabay] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [selected, setSelected] = useState<Track | null>(null);
  const [muxing, setMuxing] = useState(false);
  const [muxStep, setMuxStep] = useState("");
  const [muxProgress, setMuxProgress] = useState(0);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("music_tracks")
        .select("*")
        .eq("source", "upload")
        .order("created_at", { ascending: false });
      setLibrary((data || []) as any);
      setLoading(false);
    })();
    return () => { audioRef.current?.pause(); };
  }, []);

  const filteredLibrary = library.filter((t) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (t.title || "").toLowerCase().includes(q) || (t.artist || "").toLowerCase().includes(q);
  });

  const searchPixabay = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("pixabay-music", {
        body: { action: "search", q: query, per_page: 30 },
      });
      if (error || !data?.success) {
        toast({
          title: "Pixabay search failed",
          description: data?.message?.includes("not configured")
            ? "Add your Pixabay API key in Admin → Integrations."
            : (data?.message || error?.message),
          variant: "destructive",
        });
        setPixabay([]);
      } else {
        setPixabay(data.tracks || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const togglePlay = (id: string, url: string) => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (playingId === id) { setPlayingId(null); return; }
    const a = new Audio(url);
    a.play().catch(() => {});
    a.onended = () => setPlayingId(null);
    audioRef.current = a;
    setPlayingId(id);
  };

  const apply = async () => {
    if (!selected) return;
    audioRef.current?.pause();
    setMuxing(true);
    setMuxProgress(0);
    try {
      // 1) Ensure pixabay track exists in our DB so we can reference it
      let trackRow = selected.id ? selected : null;
      if (!trackRow) {
        setMuxStep("Saving track…");
        const { data, error } = await supabase
          .from("music_tracks")
          .insert({
            title: selected.title,
            artist: selected.artist || null,
            audio_url: selected.audio_url,
            preview_url: selected.preview_url || null,
            duration_seconds: selected.duration_seconds || null,
            source: selected.source,
            external_id: selected.external_id || null,
          })
          .select()
          .single();
        if (error) throw error;
        trackRow = data as any;
      }

      // 2) Mux audio → video in browser
      setMuxStep("Loading audio engine…");
      const { blob } = await muxAudioOverVideo(videoUrl, selected.audio_url, {
        onProgress: (p) => { setMuxStep("Muxing audio over video…"); setMuxProgress(p); },
      });

      // 3) Upload muxed video back to storage
      setMuxStep("Uploading muxed video…");
      const path = `kling/${productId}-music-${Date.now()}.mp4`;
      const up = await supabase.storage.from("ad-videos").upload(path, blob, {
        contentType: "video/mp4",
        upsert: true,
      });
      if (up.error) throw up.error;
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(path);

      // 4) Persist on product_ad_videos
      setMuxStep("Saving…");
      const { data: existing, error: readErr } = await supabase
        .from("product_ad_videos")
        .select("id, video_url, original_video_url")
        .eq("product_id", productId)
        .maybeSingle();
      if (readErr) throw readErr;

      const originalUrl = existing?.original_video_url || existing?.video_url || videoUrl;

      const patch = {
        video_url: pub.publicUrl,
        original_video_url: originalUrl,
        music_track_id: trackRow!.id,
        music_audio_url: selected.audio_url,
      };
      const { error: saveErr } = existing
        ? await supabase.from("product_ad_videos").update(patch).eq("id", existing.id)
        : await supabase.from("product_ad_videos").insert({ product_id: productId, ...patch });
      if (saveErr) throw saveErr;

      toast({ title: "🎵 Music applied to video" });
      onApplied(pub.publicUrl, trackRow);
      onClose();
    } catch (e: any) {
      console.error(e);
      toast({ title: "Failed to tag music", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setMuxing(false);
    }
  };

  const renderRow = (t: Track) => {
    const id = t.id || t.external_id || t.audio_url;
    const isSelected = !!selected && (selected.id && t.id ? selected.id === t.id : selected.audio_url === t.audio_url);
    return (
      <div
        key={id}
        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors ${
          isSelected ? "border-primary bg-primary/10" : "border-border bg-background hover:border-primary/40"
        }`}
      >
        <button
          onClick={() => togglePlay(id!, t.preview_url || t.audio_url)}
          className="h-9 w-9 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0"
        >
          {playingId === id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button onClick={() => setSelected(t)} className="min-w-0 flex-1 text-left">
          <div className="text-xs font-semibold text-foreground truncate">{t.title}</div>
          <div className="text-[10px] text-muted-foreground truncate">
            {t.artist || "—"} {t.duration_seconds ? `· ${t.duration_seconds}s` : ""} · {t.source}
          </div>
        </button>
        {isSelected && <CheckCircle className="h-4 w-4 text-primary shrink-0" />}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-foreground/70 flex items-end sm:items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl border border-border w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <Music className="h-4 w-4 text-primary shrink-0" />
            <div className="min-w-0">
              <h3 className="font-semibold text-foreground text-sm">Tag music to video</h3>
              <p className="text-[11px] text-muted-foreground truncate">{productTitle}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary"><X className="h-4 w-4" /></button>
        </div>

        {muxing ? (
          <div className="p-8 flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <div className="text-sm font-semibold text-foreground">{muxStep}</div>
            {muxProgress > 0 && (
              <div className="w-full max-w-xs h-2 rounded-full bg-secondary overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${muxProgress}%` }} />
              </div>
            )}
            <p className="text-[11px] text-muted-foreground text-center max-w-xs">
              Muxing happens in your browser — first run downloads ~30 MB engine, then completes in a few seconds.
            </p>
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex gap-1 px-3 pt-3">
              {(["library", "pixabay"] as const).map((id) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    tab === id ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"
                  }`}
                >
                  {id === "library" ? "My library" : "Pixabay"}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="p-3 flex gap-2">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && tab === "pixabay") searchPixabay(); }}
                  placeholder={tab === "library" ? "Filter your tracks…" : "Search Pixabay (e.g. upbeat, cinematic)"}
                  className="w-full pl-8 pr-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground"
                />
              </div>
              {tab === "pixabay" && (
                <button
                  onClick={searchPixabay}
                  disabled={loading}
                  className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />} Search
                </button>
              )}
            </div>

            {/* Results */}
            <div className="px-3 pb-3 flex-1 overflow-y-auto space-y-1.5">
              {loading ? (
                <div className="flex items-center justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
              ) : tab === "library" ? (
                filteredLibrary.length === 0 ? (
                  <div className="text-center text-xs text-muted-foreground py-8">
                    No tracks in your library yet. Upload some in <b>Admin → Integrations → Music library</b>.
                  </div>
                ) : (
                  filteredLibrary.map(renderRow)
                )
              ) : pixabay.length === 0 ? (
                <div className="text-center text-xs text-muted-foreground py-8">
                  Search Pixabay's free royalty-free catalog above.
                </div>
              ) : (
                pixabay.map(renderRow)
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center gap-2 p-3 border-t border-border">
              <div className="flex-1 min-w-0 text-[11px] text-muted-foreground truncate">
                {selected ? <>Selected: <b className="text-foreground">{selected.title}</b></> : "Pick a track to tag onto the video."}
              </div>
              <button onClick={onClose} className="px-3 py-2 rounded-lg bg-secondary text-foreground text-xs font-semibold border border-border">
                Cancel
              </button>
              <button
                onClick={apply}
                disabled={!selected}
                className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <Wand2 className="h-3.5 w-3.5" /> Apply music
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
