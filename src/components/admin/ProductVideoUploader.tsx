import { useState } from "react";
import { Film, Loader2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PRODUCT_VIDEO_MAX_COUNT, PRODUCT_VIDEO_MAX_MB, PRODUCT_VIDEO_TYPES, validateProductVideo, videoPreviewSrc } from "@/lib/productVideos";

interface Props {
  videos: string[];
  onChange: (videos: string[]) => void;
}

/** Upload product videos (any aspect ratio) next to the product photos. */
const ProductVideoUploader = ({ videos, onChange }: Props) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const added: string[] = [];
    try {
      for (const [i, file] of Array.from(files).entries()) {
        const problem = validateProductVideo(file, videos.length + added.length);
        if (problem) { toast({ title: file.name, description: problem, variant: "destructive" }); continue; }
        setProgress(`${i + 1}/${files.length}`);
        const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
        const path = `videos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await supabase.storage.from("product-images").upload(path, file, {
          contentType: file.type, cacheControl: "31536000", upsert: false,
        });
        if (error) throw error;
        added.push(supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl);
      }
      if (added.length) {
        onChange([...videos, ...added]);
        toast({ title: `Uploaded ${added.length} video${added.length > 1 ? "s" : ""}` });
      }
    } catch (e: any) {
      toast({ title: "Video upload failed", description: e?.message || "Please try again.", variant: "destructive" });
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5 text-primary" /> Product Videos {videos.length ? `(${videos.length})` : ""}
        </label>
        <label className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 ${busy || videos.length >= PRODUCT_VIDEO_MAX_COUNT ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}>
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} {busy ? `Uploading ${progress}` : "Upload video"}
          <input type="file" accept={PRODUCT_VIDEO_TYPES.join(",")} multiple className="hidden" disabled={busy}
            onChange={(e) => { upload(e.target.files); e.currentTarget.value = ""; }} />
        </label>
      </div>
      {videos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 pt-1.5 pr-1.5">
          {videos.map((url) => (
            <div key={url} className="relative shrink-0">
              <video src={videoPreviewSrc(url)} muted playsInline preload="metadata"
                className="h-24 w-auto max-w-[10rem] min-w-[3.5rem] rounded-lg border border-border bg-background object-contain" />
              <button type="button" onClick={() => onChange(videos.filter((v) => v !== url))}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shadow-md" title="Remove video">
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      <p className="text-[10px] text-muted-foreground">
        Any shape works — portrait, square or landscape. Shown on the product page with the photos. MP4 recommended, up to {PRODUCT_VIDEO_MAX_MB} MB, {PRODUCT_VIDEO_MAX_COUNT} videos max.
      </p>
    </div>
  );
};

export default ProductVideoUploader;
