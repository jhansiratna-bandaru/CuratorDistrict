import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, Clock, Globe, Loader2, RefreshCw, ShieldCheck, Signature } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PageHeading, Panel } from "./analytics/AnalyticsParts";
import { saveAdminSetting, useAdminSetting, useEmailStatus } from "./email/emailApi";

export default function EmailSetupTab({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: status, isLoading, refetch, isFetching, error } = useEmailStatus();
  const { data: savedSig = "" } = useAdminSetting("email_signature");
  const { data: savedPrefs = "" } = useAdminSetting("email_alert_prefs");
  const [sig, setSig] = useState("");
  useEffect(() => setSig(savedSig), [savedSig]);

  let alertRecipient = "";
  try { alertRecipient = savedPrefs ? String(JSON.parse(savedPrefs).recipient || "") : ""; } catch { /* ignore */ }
  const on = Boolean(status?.sender_ready);

  const saveSig = async () => {
    try { await saveAdminSetting("email_signature", sig.trim().slice(0, 1000)); toast({ title: "Signature saved" }); qc.invalidateQueries({ queryKey: ["admin-setting", "email_signature"] }); }
    catch (e: any) { toast({ title: "Couldn't save", description: e.message, variant: "destructive" }); }
  };

  return (
    <div className="admin-stack">
      <PageHeading title="Email setup" description="Sending status, rules, alerts and your signature."
        actions={<Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Check again</Button>} />

      <div className="admin-grid-2-1">
        <Panel title="Sending status">
          {isLoading ? <p className="admin-empty text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline" /> Checking…</p> : error ? <p className="admin-alert">{(error as Error).message}</p> : (
            <ol className="setup-steps">
              <li className={on ? "setup-step setup-step--done" : "setup-step"}>
                {on ? <CheckCircle2 className="h-5 w-5 text-primary" /> : <Clock className="h-5 w-5 text-muted-foreground" />}
                <div>
                  <p className="text-foreground font-medium">{on ? "Sending is on" : "Sending is not active yet"}</p>
                  <p className="text-sm text-muted-foreground">{on
                    ? "Personal emails, templates and alert emails are delivered."
                    : "You can already write emails, design templates and save alert settings. Everything starts delivering as soon as sending is active."}</p>
                </div>
              </li>
              <li className={on && alertRecipient ? "setup-step setup-step--done" : "setup-step"}>
                {on && alertRecipient ? <CheckCircle2 className="h-5 w-5 text-primary" /> : <Bell className="h-5 w-5 text-muted-foreground" />}
                <div>
                  <p className="text-foreground font-medium">Automatic alerts</p>
                  <p className="text-sm text-muted-foreground">{alertRecipient
                    ? `New applications, paid orders and other switched-on alerts go to ${alertRecipient} the moment they happen.`
                    : "Add the address that should receive alerts in Emails & alerts → Alerts."}</p>
                </div>
              </li>
            </ol>
          )}
        </Panel>
        <Panel title="Sending rules">
          <ul className="setup-rules text-sm text-muted-foreground">
            <li><ShieldCheck className="h-4 w-4 text-primary" />Each email goes to one person — no bulk or promotional blasts.</li>
            <li><ShieldCheck className="h-4 w-4 text-primary" />Up to 50 personal emails per hour from the admin panel.</li>
            <li><ShieldCheck className="h-4 w-4 text-primary" />An unsubscribe link is added to every email automatically.</li>
            <li><Globe className="h-4 w-4 text-primary" />Sign-in and password emails keep working as they do today.</li>
          </ul>
          <Button className="mt-3" variant="outline" size="sm" onClick={() => onNavigate("emails")}>Go to Emails & alerts</Button>
        </Panel>
      </div>

      <Panel title="Email signature">
        <p className="text-sm text-muted-foreground mb-2"><Signature className="h-4 w-4 inline mr-1" />Added to the end of every email you send from the admin panel.</p>
        <Textarea rows={4} value={sig} onChange={(e) => setSig(e.target.value)} maxLength={1000} placeholder={"Warm regards,\nThe Curator District team"} aria-label="Email signature" />
        <Button className="mt-2" onClick={saveSig}>Save signature</Button>
      </Panel>
    </div>
  );
}
