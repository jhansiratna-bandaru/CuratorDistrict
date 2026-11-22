import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, X, Plus, Trash2, Type, Scissors, Save } from "lucide-react";
import { editVideo, type TextOverlay } from "@/lib/videoEditor";

interface Props {
  productId: string;
  productTitle: string;
  videoUrl: string;
  onClose: () => void;
  onSaved: (newUrl: string) => void;
}

const newOverlay = (durationSec: number): TextOverlay => ({
  id: Math.random().toString(36).slice(2, 9),
  text: "Your text here",
  xPct: 50,
  yPct: 80,
  fontSize: 64,
  color: "#ffffff",
  bg: true,
  startSec: 0,
  endSec: durationSec,
});

export default function VideoEditModal({ productId, productTitle, videoUrl, onClose, onSaved }: Props) {
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [meta, setMeta] = useState<{ duration: number; width: number; height: number } | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [overlays, setOverlays] = useState<TextOverlay[]>([]);
  const [activeOverlayId, setActiveOverlayId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  const onLoaded = () => {
    const v = videoRef.current;
    if (!v) return;
    const d = v.duration || 10;
    setMeta({ duration: d, width: v.videoWidth || 720, height: v.videoHeight || 1280 });
    setTrimStart(0);
    setTrimEnd(d);
  };

  useEffect(() => {
    setOverlays([]);
    setActiveOverlayId(null);
    setProgress(0);
  }, [videoUrl]);

  const addOverlay = () => {
    if (!meta) return;
    const o = newOverlay(meta.duration);
    setOverlays((p) => [...p, o]);
    setActiveOverlayId(o.id);
  };

  const updateOverlay = (id: string, patch: Partial<TextOverlay>) => {
    setOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };
  const removeOverlay = (id: string) => {
    setOverlays((prev) => prev.filter((o) => o.id !== id));
    setActiveOverlayId((cur) => (cur === id ? null : cur));
  };

  const handleSave = async () => {
    if (!meta) return;
    setBusy(true);
    setProgress(0);
    try {
      const blob = await editVideo({
        videoUrl,
        videoWidth: meta.width,
        videoHeight: meta.height,
        videoDurationSec: meta.duration,
        startSec: trimStart,
        endSec: trimEnd,
        overlays,
        onProgress: setProgress,
      });
      const path = `${productId}/edit-${Date.now()}.mp4`;
      const { error: upErr } = await supabase.storage.from("ad-videos").upload(path, blob, { contentType: "video/mp4", upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(path);
      const newUrl = pub.publicUrl;
      const { error: dbErr } = await supabase
        .from("product_ad_videos")
        .update({ video_url: newUrl, status: "ready" })
        .eq("product_id", productId);
      if (dbErr) throw dbErr;
      toast({ title: "✅ Saved edited video" });
      onSaved(newUrl);
      onClose();
    } catch (e: any) {
      console.error("editVideo failed", e);
      toast({ title: "Edit failed", description: e?.message || "Unknown error", variant: "destructive" });
    }
    setBusy(false);
  };

  const active = overlays.find((o) => o.id === activeOverlayId) || null;

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl border border-border w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-elevated" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
          <div className="min-w-0">
            <h3 className="font-semibold text-foreground text-sm">Edit video</h3>
            <p className="text-[11px] text-muted-foreground truncate">{productTitle}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-md hover:bg-secondary"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-4">
          {/* Preview */}
          <div className="relative w-full max-w-[280px] mx-auto aspect-[9/16] rounded-xl overflow-hidden bg-foreground">
            <video
              ref={videoRef}
              src={videoUrl}
              onLoadedMetadata={onLoaded}
              controls
              playsInline
              className="w-full h-full object-contain"
            />
            {/* Overlay previews */}
            <div className="pointer-events-none absolute inset-0">
              {overlays.map((o) => (
                <div
                  key={o.id}
                  style={{
                    position: "absolute",
                    left: `${o.xPct}%`,
                    top: `${o.yPct}%`,
                    transform: "translate(-50%, -50%)",
                    fontSize: `${(o.fontSize / (meta?.height || 1280)) * 100}%`,
                  }}
                >
                  <span
                    style={{
                      color: o.color,
                      background: o.bg ? "rgba(0,0,0,0.55)" : "transparent",
                      padding: o.bg ? "0.2em 0.6em" : 0,
                      borderRadius: "0.5em",
                      fontWeight: 700,
                      textShadow: o.bg ? "none" : "0 2px 6px rgba(0,0,0,0.7)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {o.text || " "}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Trim */}
          {meta && (
            <div className="space-y-2 rounded-xl border border-border bg-secondary/40 p-3">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Scissors className="h-3.5 w-3.5 text-primary" /> Trim · {trimStart.toFixed(1)}s → {trimEnd.toFixed(1)}s ({(trimEnd - trimStart).toFixed(1)}s)
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-muted-foreground">Start</label>
                  <input
                    type="range"
                    min={0}
                    max={meta.duration}
                    step={0.1}
                    value={trimStart}
                    onChange={(e) => setTrimStart(Math.min(Number(e.target.value), trimEnd - 0.5))}
                    className="w-full accent-primary"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">End</label>
                  <input
                    type="range"
                    min={0}
                    max={meta.duration}
                    step={0.1}
                    value={trimEnd}
                    onChange={(e) => setTrimEnd(Math.max(Number(e.target.value), trimStart + 0.5))}
                    className="w-full accent-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Text overlays */}
          <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Type className="h-3.5 w-3.5 text-primary" /> Text overlays
              </label>
              <button onClick={addOverlay} disabled={!meta}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">
                <Plus className="h-3 w-3" /> Add text
              </button>
            </div>

            {overlays.length === 0 && (
              <p className="text-[11px] text-muted-foreground">No text overlays yet. Add a title, hook, or call-to-action.</p>
            )}

            {overlays.map((o) => (
              <div key={o.id} className={`rounded-lg border p-2.5 space-y-2 ${active?.id === o.id ? "border-primary bg-primary/5" : "border-border bg-background"}`}
                onClick={() => setActiveOverlayId(o.id)}>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={o.text}
                    onChange={(e) => updateOverlay(o.id, { text: e.target.value })}
                    placeholder="Text"
                    className="flex-1 px-2.5 py-1.5 rounded-md bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button onClick={(e) => { e.stopPropagation(); removeOverlay(o.id); }}
                    className="p-1.5 rounded-md text-destructive hover:bg-destructive/10">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[10px] text-muted-foreground">X position
                    <input type="range" min={0} max={100} value={o.xPct}
                      onChange={(e) => updateOverlay(o.id, { xPct: Number(e.target.value) })}
                      className="w-full accent-primary" />
                  </label>
                  <label className="text-[10px] text-muted-foreground">Y position
                    <input type="range" min={0} max={100} value={o.yPct}
                      onChange={(e) => updateOverlay(o.id, { yPct: Number(e.target.value) })}
                      className="w-full accent-primary" />
                  </label>
                  <label className="text-[10px] text-muted-foreground">Font size
                    <input type="range" min={20} max={Math.round((meta?.height || 1280) / 4)} value={o.fontSize}
                      onChange={(e) => updateOverlay(o.id, { fontSize: Number(e.target.value) })}
                      className="w-full accent-primary" />
                  </label>
                  <label className="text-[10px] text-muted-foreground flex items-center gap-1.5 mt-3">
                    Color
                    <input type="color" value={o.color}
                      onChange={(e) => updateOverlay(o.id, { color: e.target.value })}
                      className="h-6 w-10 rounded border border-border" />
                    <span className="ml-2 inline-flex items-center gap-1">
                      <input type="checkbox" checked={o.bg} onChange={(e) => updateOverlay(o.id, { bg: e.target.checked })} className="accent-primary" />
                      BG
                    </span>
                  </label>
                </div>
                {meta && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-muted-foreground">Show from {o.startSec.toFixed(1)}s
                      <input type="range" min={0} max={meta.duration} step={0.1} value={o.startSec}
                        onChange={(e) => updateOverlay(o.id, { startSec: Math.min(Number(e.target.value), o.endSec - 0.2) })}
                        className="w-full accent-primary" />
                    </label>
                    <label className="text-[10px] text-muted-foreground">Until {o.endSec.toFixed(1)}s
                      <input type="range" min={0} max={meta.duration} step={0.1} value={o.endSec}
                        onChange={(e) => updateOverlay(o.id, { endSec: Math.max(Number(e.target.value), o.startSec + 0.2) })}
                        className="w-full accent-primary" />
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>

          {busy && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-foreground flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              Encoding video… {progress}% (this happens in your browser, may take 20–60s)
            </div>
          )}

          <div className="flex gap-2 sticky bottom-0 bg-card pt-2">
            <button onClick={onClose} disabled={busy}
              className="flex-1 px-3 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground disabled:opacity-50">
              Cancel
            </button>
            <button onClick={handleSave} disabled={busy || !meta || (trimEnd - trimStart < 0.5)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save edits
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
