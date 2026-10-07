import { useRef, useState } from "react";
import { ImagePlus, Loader2, Video } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { uploadCommunityMedia, type UploadedMedia } from "@/lib/communityMedia";

interface Props {
  onUploaded: (items: UploadedMedia[]) => void;
  accept?: "all" | "image";
  multiple?: boolean;
  label?: string;
  compact?: boolean;
}

/** Upload photos or videos straight from the device — no links needed. */
const MediaUploadButton = ({ onUploaded, accept = "all", multiple = true, label = "Add photo or video", compact = false }: Props) => {
  const input = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const handle = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const done: UploadedMedia[] = [];
    for (const file of Array.from(files)) {
      try {
        done.push(await uploadCommunityMedia(file));
      } catch (e: any) {
        toast({ title: "Upload failed", description: e?.message, variant: "destructive" });
      }
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    if (done.length) onUploaded(done);
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple={multiple}
        accept={accept === "image" ? "image/*" : "image/*,video/*"}
        className="hidden"
        onChange={(e) => handle(e.target.files)}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className={
          compact
            ? "h-9 w-9 shrink-0 rounded-full border border-border text-muted-foreground hover:text-foreground flex items-center justify-center disabled:opacity-50"
            : "inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50"
        }
        aria-label={label}
        title={label}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : accept === "image" ? (
          <ImagePlus className="h-3.5 w-3.5" />
        ) : (
          <Video className="h-3.5 w-3.5" />
        )}
        {!compact && (busy ? "Uploading…" : label)}
      </button>
    </>
  );
};

export default MediaUploadButton;
