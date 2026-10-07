import { useState } from "react";
import { Megaphone } from "lucide-react";
import AiPostPreviewDialog from "@/components/admin/AiPostPreviewDialog";

interface Props {
  productId: string;
  /** compact = icon only (product row), full = labelled button */
  variant?: "compact" | "full";
}

const AiPostPublishButton = ({ productId, variant = "compact" }: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      {variant === "full" ? (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 transition-opacity"
        >
          <Megaphone className="h-3.5 w-3.5" />
          Post & Publish
        </button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          title="Post & Publish — review the image and caption, then post to Instagram / Pinterest / WhatsApp"
          className="text-muted-foreground hover:text-primary p-1.5 rounded-lg hover:bg-secondary transition-colors"
        >
          <Megaphone className="h-4 w-4" />
        </button>
      )}
      {open && <AiPostPreviewDialog productId={productId} onClose={() => setOpen(false)} />}
    </>
  );
};

export default AiPostPublishButton;
