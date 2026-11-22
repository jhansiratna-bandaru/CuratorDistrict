import { useState } from "react";
import { Bell, FileText, History, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeading } from "./analytics/AnalyticsParts";
import ComposeEmail from "./email/ComposeEmail";
import TemplatesManager from "./email/TemplatesManager";
import SentHistory from "./email/SentHistory";
import AlertsPanel from "./email/AlertsPanel";
import { Audience, EmailTemplate, Recipient, useEmailStatus } from "./email/emailApi";

type Sub = "compose" | "templates" | "sent" | "alerts";
const SUBS: { id: Sub; label: string; icon: any }[] = [
  { id: "compose", label: "Compose", icon: PenLine },
  { id: "templates", label: "Templates", icon: FileText },
  { id: "sent", label: "Sent", icon: History },
  { id: "alerts", label: "Alerts", icon: Bell },
];

export default function EmailsTab({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [sub, setSub] = useState<Sub>("compose");
  const [seed, setSeed] = useState<{ key: number; audience?: Audience; recipient?: Recipient; template?: EmailTemplate } | null>(null);
  const { data: status } = useEmailStatus();

  return (
    <div className="admin-stack">
      <PageHeading title="Emails & alerts" description="Write personal emails to curators, applicants and customers, keep reusable templates, and see what needs attention."
        actions={<span className={status?.sender_ready ? "admin-status admin-status--sent" : "admin-status admin-status--draft"}>{status?.sender_ready ? "Sending on" : "Sending not set up"}</span>} />
      <div className="admin-subtabs" role="tablist">
        {SUBS.map((s) => (
          <Button key={s.id} role="tab" aria-selected={sub === s.id} variant="ghost" className={sub === s.id ? "admin-subtab admin-subtab--on" : "admin-subtab"} onClick={() => setSub(s.id)}>
            <s.icon className="h-4 w-4" />{s.label}
          </Button>
        ))}
      </div>
      {sub === "compose" && <ComposeEmail key={seed?.key || 0} onOpenSetup={() => onNavigate("email-setup")}
        initial={seed?.recipient ? { audience: seed.audience || "applicant", recipient: seed.recipient } : null} template={seed?.template || null} />}
      {sub === "templates" && <TemplatesManager onUse={(t) => { setSeed({ key: Date.now(), template: t }); setSub("compose"); }} />}
      {sub === "sent" && <SentHistory />}
      {sub === "alerts" && <AlertsPanel onNavigate={onNavigate} onReply={(r) => { setSeed({ key: Date.now(), audience: "applicant", recipient: r }); setSub("compose"); }} />}
    </div>
  );
}
