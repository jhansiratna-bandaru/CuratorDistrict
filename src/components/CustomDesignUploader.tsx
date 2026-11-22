/**
 * Lets a shopper upload their own artwork for a made-to-order product
 * and preview it over the blank item before adding it to the bag.
 */
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { Link, useLocation } from "react-router-dom";
import { Loader2, Upload, X } from "lucide-react";

interface Props {
  productImage: string;
  note?: string | null;
  artworkUrl: string | null;
  customText: string;
  onArtwork: (url: string | null) => void;
  onText: (value: string) => void;
}

const MAX_BYTES = 20 * 1024 * 1024;

const CustomDesignUploader = ({ productImage, note, artworkUrl, customText, onArtwork, onText }: Props) => {
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const { user } = useAuth();
  const location = useLocation();

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) {
      toast({ title: "Use a PNG, JPG or WEBP file", variant: "destructive" });
      return;
    }
    if (file.size > MAX_BYTES) {
      toast({ title: "That file is too large", description: "Please keep designs under 20 MB.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `custom-designs/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("product-images").getPublicUrl(path);
      onArtwork(data.publicUrl);
      toast({ title: "Design uploaded" });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e?.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
      <div>
        <p className="text-sm font-semibold text-foreground">Add your own design</p>
        <p className="text-xs text-muted-foreground">
          {note || "Upload a high-resolution PNG or JPG. We print exactly what you upload, so use the largest file you have."}
        </p>
      </div>

      <div className="flex items-start gap-4">
        <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary">
          <img src={productImage} alt="Product preview" className="h-full w-full object-contain" />
          {artworkUrl && (
            <img
              src={artworkUrl}
              alt="Your design"
              className="absolute left-1/2 top-1/2 h-1/2 w-1/2 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow"
            />
          )}
        </div>

        <div className="flex-1 space-y-2">
          {user ? (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {artworkUrl ? "Replace design" : "Upload design"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
          ) : (
            <Link
              to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}
              className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary"
            >
              <Upload className="h-4 w-4" /> Sign in to upload your design
            </Link>
          )}
          {artworkUrl && (
            <button
              onClick={() => onArtwork(null)}
              className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
            >
              <X className="h-3 w-3" /> Remove
            </button>
          )}
          <input
            value={customText}
            onChange={(e) => onText(e.target.value)}
            maxLength={120}
            placeholder="Optional text to print (name, message…)"
            className="w-full rounded-xl border border-border bg-secondary px-3 py-2 text-sm text-foreground"
          />
        </div>
      </div>
    </div>
  );
};

export default CustomDesignUploader;
