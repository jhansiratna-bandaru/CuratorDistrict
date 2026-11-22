import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Send, Webhook, XCircle } from "lucide-react";
import { callStudio } from "./SendToStudioButton";

const Row = ({ name, secret, ok, children }: { name: string; secret: string; ok: boolean | null; children?: React.ReactNode }) => (
  <div className="bg-card rounded-2xl border border-border p-4 space-y-2">
    <div className="flex items-center justify-between gap-3">
      <p className="text-sm font-semibold text-foreground">{name}</p>
      {ok === null ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : ok ? (
        <span className="inline-flex items-center gap-1 text-xs text-primary"><CheckCircle2 className="h-4 w-4" /> Connected</span>
      ) : (
        <span className="inline-flex items-center gap-1 text-xs text-destructive"><XCircle className="h-4 w-4" /> Not configured</span>
      )}
    </div>
    <p className="text-[11px] text-muted-foreground">
      The URL is stored securely as the backend secret <code className="font-mono">{secret}</code> and is never shown here.
      {!ok && ok !== null && <> Add <code className="font-mono">{secret}</code> to secrets to enable it.</>}
    </p>
    {children}
  </div>
);

const ReelWebhooksTab = () => {
  const [status, setStatus] = useState<{ studio: boolean | null; make: boolean | null }>({ studio: null, make: null });
  const [testing, setTesting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    callStudio({ action: "status" }).then((r: any) => {
      if (r?.success === false) { setStatusError(r.message || "Couldn't check the connection"); return; }
      setStatus({ studio: !!r.studio_configured, make: !!r.make_configured });
    });
  }, []);

  const test = async () => {
    setTesting(true);
    const r = await callStudio({ action: "test" });
    setTesting(false);
    r.success ? toast.success(`Studio received the ping (status ${r.studio_status})`) : toast.error(r.message || "Test failed");
  };

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
          <Webhook className="h-5 w-5 text-primary" /> Reel studio
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Outgoing webhooks for Make and Raw to Reel Studio.</p>
        {statusError && <p className="admin-alert mt-2">{statusError}</p>}
      </div>

      <Row name="Raw to Reel Studio" secret="STUDIO_WEBHOOK_URL" ok={status.studio}>
        {status.studio === false && (
          <p className="text-xs text-destructive">Raw to Reel Studio webhook is not configured — add STUDIO_WEBHOOK_URL to secrets</p>
        )}
        <button onClick={test} disabled={testing || !status.studio}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary text-primary-foreground px-3 py-2 text-xs font-semibold disabled:opacity-50">
          {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Test webhook
        </button>
        <p className="text-[11px] text-muted-foreground">Send products from the product list or CD Ad Studio with “Send to Raw to Reel Studio”.</p>
      </Row>

      <Row name="Make (reel jobs)" secret="MAKE_REEL_WEBHOOK_URL" ok={status.make}>
        <p className="text-[11px] text-muted-foreground">Used when you ask the AI chat in Post & Publish to publish to Make.</p>
      </Row>
    </div>
  );
};

export default ReelWebhooksTab;
