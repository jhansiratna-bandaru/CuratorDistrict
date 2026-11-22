import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Camera, Upload, Loader2, RefreshCw, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

export type VisualizeMode = "tryon" | "room";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: VisualizeMode;
  productImage: string;
  productTitle: string;
}

const COPY = {
  tryon: {
    title: "Try It On",
    hint: "Upload a clear, well-lit full-body photo of yourself. We'll show you wearing this piece.",
    cta: "Try it on me",
  },
  room: {
    title: "View in My Room",
    hint: "Upload a photo of your room. We'll place this piece into your space at realistic scale.",
    cta: "Place in my room",
  },
} as const;

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read that image"));
    r.readAsDataURL(file);
  });

export default function VisualizeDialog({ open, onOpenChange, mode, productImage, productTitle }: Props) {
  const [userImage, setUserImage] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const copy = COPY[mode];
  const { user } = useAuth();

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Please choose an image under 8MB");
      return;
    }
    try {
      setResult(null);
      setUserImage(await fileToDataUrl(file));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const generate = async () => {
    if (!userImage) return;
    setLoading(true);
    setResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("ai-visualize", {
        body: { mode, product_image_url: productImage, user_image: userImage, title: productTitle },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setResult((data as any).image);
    } catch (err) {
      toast.error((err as Error).message || "Could not create the preview");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setUserImage(null);
    setResult(null);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent
        className="max-w-lg p-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader className="px-5 pt-5 pb-3 border-b border-border">
          <DialogTitle className="font-display text-xl font-normal">{copy.title}</DialogTitle>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground mt-1">Preview · beta</p>
        </DialogHeader>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="flex items-center gap-3">
            <img
              src={productImage}
              alt={productTitle}
              className="h-16 w-16 object-cover bg-secondary/40 shrink-0"
            />
            <p className="text-[13px] text-foreground line-clamp-2">{productTitle}</p>
          </div>

          <div className="aspect-[4/5] w-full bg-secondary/30 flex items-center justify-center overflow-hidden">
            {loading ? (
              <div className="flex flex-col items-center gap-3 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-[11px] uppercase tracking-[0.2em]">Creating preview…</p>
              </div>
            ) : result ? (
              <img src={result} alt="Preview" className="w-full h-full object-contain" />
            ) : userImage ? (
              <img src={userImage} alt="Your photo" className="w-full h-full object-cover" />
            ) : (
              <p className="px-8 text-center text-[12px] text-muted-foreground leading-relaxed">{copy.hint}</p>
            )}
          </div>

          <input ref={uploadRef} type="file" accept="image/*" className="hidden" onChange={pick} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => uploadRef.current?.click()}
              className="flex items-center justify-center gap-2 py-2.5 border border-foreground/20 text-[10px] uppercase tracking-[0.2em] hover:bg-secondary/60 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" /> Upload
            </button>
            <button
              onClick={() => cameraRef.current?.click()}
              className="flex items-center justify-center gap-2 py-2.5 border border-foreground/20 text-[10px] uppercase tracking-[0.2em] hover:bg-secondary/60 transition-colors"
            >
              <Camera className="h-3.5 w-3.5" /> Camera
            </button>
          </div>

          {!user ? (
            <Link
              to="/login"
              className="block text-center py-3 bg-foreground text-background text-[10px] uppercase tracking-[0.22em] font-semibold"
            >
              Sign in to create your preview
            </Link>
          ) : (
          <div className="flex gap-2">
            <button
              onClick={generate}
              disabled={!userImage || loading}
              className="flex-1 py-3 bg-foreground text-background text-[10px] uppercase tracking-[0.22em] font-semibold disabled:opacity-40 transition-opacity"
            >
              {result ? "Regenerate" : copy.cta}
            </button>
            {result && (
              <>
                <a
                  href={result}
                  download="curator-district-preview.png"
                  className="px-4 flex items-center border border-foreground/20 hover:bg-secondary/60 transition-colors"
                  aria-label="Download preview"
                >
                  <Download className="h-4 w-4" />
                </a>
                <button
                  onClick={reset}
                  className="px-4 border border-foreground/20 hover:bg-secondary/60 transition-colors"
                  aria-label="Start over"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
          )}

          <p className="text-[10px] text-muted-foreground leading-relaxed">
            Previews are carefully composed approximations — colours, fit and scale may differ from the real product. Your photo is
            used only to create this preview.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
