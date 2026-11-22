import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Music, Search, Play, Pause, X, CheckCircle } from "lucide-react";

export type PostTrack = {
  id?: string;
  external_id?: string;
  title: string;
  artist?: string;
  audio_url: string;
  preview_url?: string;
  duration_seconds?: number | null;
  source: "upload" | "pixabay";
};

interface Props {
  selected: PostTrack | null;
  onSelect: (t: PostTrack | null) => void;
  onClose: () => void;
}

/** Pick a music track to attach to the story version of the post. */
export default function PostMusicPicker({ selected, onSelect, onClose }: Props) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"library" | "pixabay">("library");
  const [library, setLibrary] = useState<PostTrack[]>([]);
  const [pixabay, setPixabay] = useState<PostTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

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
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const filtered = library.filter((t) => {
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
            : data?.message || error?.message,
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
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingId === id) {
      setPlayingId(null);
      return;
    }
    const a = new Audio(url);
    a.play().catch(() => {});
    a.onended = () => setPlayingId(null);
    audioRef.current = a;
    setPlayingId(id);
  };

  const renderRow = (t: PostTrack) => {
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
        <button onClick={() => onSelect(t)} className="min-w-0 flex-1 text-left">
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
    <div
      className="fixed inset-0 z-[75] bg-foreground/70 flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-card rounded-2xl border border-border w-full max-w-xl max-h-[88vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Music className="h-4 w-4 text-primary" />
            <div>
              <h3 className="font-semibold text-foreground text-sm">Tag music</h3>
              <p className="text-[11px] text-muted-foreground">Posted as an Instagram Story with this track.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-secondary">
            <X className="h-4 w-4" />
          </button>
        </div>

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

        <div className="p-3 flex gap-2">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && tab === "pixabay") searchPixabay();
              }}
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

        <div className="px-3 pb-3 flex-1 overflow-y-auto space-y-1.5">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : tab === "library" ? (
            filtered.length === 0 ? (
              <div className="text-center text-xs text-muted-foreground py-8">
                No tracks yet. Upload some in <b>Admin → Integrations → Music library</b>.
              </div>
            ) : (
              filtered.map(renderRow)
            )
          ) : pixabay.length === 0 ? (
            <div className="text-center text-xs text-muted-foreground py-8">
              Search Pixabay's free royalty-free catalog above.
            </div>
          ) : (
            pixabay.map(renderRow)
          )}
        </div>

        <div className="flex items-center gap-2 p-3 border-t border-border">
          <div className="flex-1 min-w-0 text-[11px] text-muted-foreground truncate">
            {selected ? (
              <>
                Selected: <b className="text-foreground">{selected.title}</b>
              </>
            ) : (
              "No track tagged — the post publishes as a still."
            )}
          </div>
          {selected && (
            <button
              onClick={() => onSelect(null)}
              className="px-3 py-2 rounded-lg bg-secondary text-foreground text-xs font-semibold border border-border"
            >
              Remove
            </button>
          )}
          <button
            onClick={onClose}
            className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
