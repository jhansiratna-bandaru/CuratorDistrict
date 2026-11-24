import { useState } from "react";
import { toast } from "sonner";
import { Clapperboard, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export async function callStudio(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("studio-webhook", { body });
  if (error) {
    // Show the function's own message (e.g. "Product not found") instead of a generic status error.
    let message = error.message;
    try {
      const payload = await (error as any).context?.json?.();
      if (payload?.message) message = payload.message;
    } catch { /* keep generic message */ }
    return { success: false, message } as any;
  }
  return data as { success: boolean; message?: string; studio_status?: number | null; not_configured?: boolean; studio_configured?: boolean; make_configured?: boolean };
}

const SendToStudioButton = ({ productId, aspect = "9:16", compact }: { productId: string; aspect?: string; compact?: boolean }) => {
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    const r = await callStudio({ action: "send", product_id: productId, brief, aspect_ratio: aspect });
    setBusy(false);
    if (r.success) {
      toast.success(`Sent to Raw to Reel Studio (status ${r.studio_status})`);
      setOpen(false);
      setBrief("");
    } else {
      toast.error(r.message || "Could not send to studio");
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          disabled={!productId}
          className={`inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary text-foreground font-semibold disabled:opacity-50 ${compact ? "px-2 py-1 text-[10px]" : "px-3 py-2 text-xs"}`}
        >
          <Clapperboard className="h-3.5 w-3.5" /> Send to Raw to Reel Studio
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2">
        <p className="text-xs font-semibold text-foreground">Brief (optional)</p>
        <textarea
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="e.g. Fast-paced unboxing, warm tones"
          className="w-full rounded-lg border border-border bg-background p-2 text-xs text-foreground outline-none"
        />
        <button
          onClick={send}
          disabled={busy}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground px-3 py-2 text-xs font-semibold disabled:opacity-50"
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {busy ? "Sending…" : "Send"}
        </button>
      </PopoverContent>
    </Popover>
  );
};

export default SendToStudioButton;
