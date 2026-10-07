import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MessageCircle, Link2, ShoppingCart, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  productPageUrl: string;
  amazonUrl?: string | null;
  whatsappRichText: string;
  productId?: string;
}

type Choice = "whatsapp" | "amazon" | "site";

const ShareDialog = ({
  open,
  onOpenChange,
  title,
  productPageUrl,
  amazonUrl,
  whatsappRichText,
  productId,
}: ShareDialogProps) => {
  const [copied, setCopied] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);

  const copyAndToast = async (text: string, key: Choice, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      toast.success(`${label} copied to clipboard`);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error("Couldn't copy — try again");
    }
  };

  /** Copies a short Curator District link (e.g. /l/product-name) that forwards to the store. */
  const copyDeeplink = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("deeplink", {
        body: { product_id: productId, url: amazonUrl || undefined, title },
      });
      const short = (data as any)?.short_url;
      if (error || !short) throw new Error("no link");
      await copyAndToast(short, "amazon", "Deal link");
    } catch {
      if (amazonUrl) await copyAndToast(amazonUrl, "amazon", "Deal link");
      else toast.error("Couldn't create the link — try again");
    } finally {
      setBusy(false);
    }
  };


  const handleWhatsapp = async () => {
    // Try native share for WhatsApp first; fall back to wa.me with prefilled text
    const waUrl = `https://wa.me/?text=${encodeURIComponent(whatsappRichText)}`;
    if (navigator.share) {
      try {
        const nativeText = whatsappRichText.replace(productPageUrl, "").replace(/\n?👉\s*$/g, "").trim();
        await navigator.share({ title, text: nativeText || title, url: productPageUrl });
        onOpenChange(false);
        return;
      } catch {
        /* user cancelled — fall through */
      }
    }
    window.open(waUrl, "_blank", "noopener,noreferrer");
    onOpenChange(false);
  };

  const options: {
    key: Choice;
    label: string;
    desc: string;
    icon: JSX.Element;
    accent: string;
    onClick: () => void;
    disabled?: boolean;
  }[] = [
    {
      key: "whatsapp",
      label: "Share on WhatsApp",
      desc: "Full message: title, price, savings, link & community.",
      icon: <MessageCircle className="h-5 w-5 text-white" strokeWidth={2.5} />,
      accent: "bg-[#25D366]",
      onClick: handleWhatsapp,
    },
    {
      key: "amazon",
      label: "Copy deal link",
      desc: amazonUrl || productId
        ? "Short Curator District link that opens the deal."
        : "No deal link available for this product.",
      icon: <ShoppingCart className="h-5 w-5 text-white" />,
      accent: "bg-[#FF9900]",
      disabled: (!amazonUrl && !productId) || busy,
      onClick: copyDeeplink,
    },

    {
      key: "site",
      label: "Copy product page link",
      desc: "Shareable Curator District product page (preview & gallery).",
      icon: <Link2 className="h-5 w-5 text-white" />,
      accent: "bg-primary",
      onClick: () => copyAndToast(productPageUrl, "site", "Product link"),
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <div className="gradient-navy-gold p-5 text-primary-foreground">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-primary-foreground">Share this deal</DialogTitle>
            <DialogDescription className="text-xs text-primary-foreground/80 line-clamp-2">
              {title}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="p-3 space-y-2 bg-card">
          {options.map((opt) => (
            <button
              key={opt.key}
              onClick={opt.onClick}
              disabled={opt.disabled}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-border hover:border-accent hover:bg-secondary/50 transition-all disabled:opacity-40 disabled:cursor-not-allowed text-left active:scale-[0.99]"
            >
              <div className={`${opt.accent} h-10 w-10 rounded-full flex items-center justify-center shrink-0 shadow-md`}>
                {copied === opt.key ? <Check className="h-5 w-5 text-white" /> : opt.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm text-foreground">{opt.label}</div>
                <div className="text-[11px] text-muted-foreground line-clamp-2">{opt.desc}</div>
              </div>
              {opt.key !== "whatsapp" && !opt.disabled && (
                <Copy className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ShareDialog;
