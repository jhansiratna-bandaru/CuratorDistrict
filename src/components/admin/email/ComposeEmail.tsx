import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, Search, Send, TestTube2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { buildVars, fillTemplate, TEMPLATE_VARIABLES } from "@/lib/emailTemplate";
import EmailPreview from "./EmailPreview";
import { Audience, CATEGORY_LABELS, emailApi, EmailTemplate, Recipient, useEmailStatus, useEmailTemplates, useRecipients } from "./emailApi";

const AUDIENCES: { id: Audience; label: string }[] = [
  { id: "applicant", label: "Curator applicants" },
  { id: "curator", label: "Curators (shop owners)" },
  { id: "user", label: "Registered users" },
  { id: "subscriber", label: "Deal-alert subscribers" },
  { id: "custom", label: "Type an email address" },
];

export interface Draft { subject: string; heading: string; body: string; button_label: string; button_url: string; template_id: string | null }
export const emptyDraft: Draft = { subject: "", heading: "", body: "", button_label: "", button_url: "", template_id: null };

export default function ComposeEmail({ onOpenSetup, initial, template }: { onOpenSetup: () => void; initial?: { audience: Audience; recipient: Recipient } | null; template?: EmailTemplate | null }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: status } = useEmailStatus();
  const { data: templates = [] } = useEmailTemplates();
  const { data: lists, isLoading: loadingLists, error: listError } = useRecipients();
  const [audience, setAudience] = useState<Audience>(initial?.audience || "applicant");
  const [query, setQuery] = useState("");
  const [recipient, setRecipient] = useState<Recipient | null>(initial?.recipient || null);
  const [customEmail, setCustomEmail] = useState("");
  const [customName, setCustomName] = useState("");
  const [draft, setDraft] = useState<Draft>(template ? { subject: template.subject, heading: template.heading || "", body: template.body, button_label: template.button_label || "", button_url: template.button_url || "", template_id: template.id } : emptyDraft);
  const [sending, setSending] = useState<"send" | "test" | null>(null);
  const ready = Boolean(status?.sender_ready);

  const pool: Recipient[] = useMemo(() => {
    if (!lists) return [];
    return audience === "applicant" ? lists.applicants : audience === "curator" ? lists.curators : audience === "user" ? lists.users : audience === "subscriber" ? lists.subscribers : [];
  }, [lists, audience]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool.filter((r) => !q || `${r.name || ""} ${r.email} ${r.shop_name || ""}`.toLowerCase().includes(q)).slice(0, 40);
  }, [pool, query]);

  const to = audience === "custom" ? { email: customEmail.trim(), name: customName.trim() || null } : recipient;
  const vars = buildVars(to?.name, to?.email || "", {
    shop_name: (to as Recipient | null)?.shop_name || "",
    shop_url: (to as Recipient | null)?.shop_slug ? `${PUBLIC_SITE_URL}/shop/${(to as Recipient).shop_slug}` : "",
  });
  const set = (k: keyof Draft) => (e: any) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const applyTemplate = (id: string) => {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setDraft({ subject: t.subject, heading: t.heading || "", body: t.body, button_label: t.button_label || "", button_url: t.button_url || "", template_id: t.id });
  };

  const insertVar = (key: string) => setDraft((d) => ({ ...d, body: `${d.body}{{${key}}}` }));

  const send = async (test = false) => {
    const target = test ? { email: user?.email || "", name: "Test" } : to;
    if (!target?.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target.email)) { toast({ title: "Choose who to send this to", variant: "destructive" }); return; }
    if (!draft.subject.trim() || !draft.body.trim()) { toast({ title: "Add a subject and a message", variant: "destructive" }); return; }
    if (draft.button_url && !draft.button_url.startsWith("https://")) { toast({ title: "Button links must start with https://", variant: "destructive" }); return; }
    setSending(test ? "test" : "send");
    try {
      await emailApi.send({
        to: target.email, name: target.name, audience: test ? "test" : audience, template_id: draft.template_id,
        subject: draft.subject, heading: draft.heading || null, body: draft.body,
        button_label: draft.button_label || null, button_url: draft.button_url || null,
        vars: { shop_name: String(vars.shop_name || ""), shop_url: String(vars.shop_url || "") },
      });
      toast({ title: test ? `Test sent to ${target.email}` : `Email sent to ${target.email}` });
      if (!test) { setRecipient(null); setCustomEmail(""); setCustomName(""); }
    } catch (e: any) {
      toast({ title: "Not sent", description: e.message, variant: "destructive" });
    }
    qc.invalidateQueries({ queryKey: ["admin-email-messages"] });
    setSending(null);
  };

  const saveAsTemplate = async () => {
    if (!draft.subject.trim() || !draft.body.trim()) { toast({ title: "Add a subject and a message first", variant: "destructive" }); return; }
    const name = window.prompt("Template name", draft.subject.slice(0, 60));
    if (!name) return;
    const { error } = await supabase.from("admin_email_templates").insert({
      name: name.slice(0, 120), category: "general", subject: draft.subject, heading: draft.heading || null, body: draft.body,
      button_label: draft.button_label || null, button_url: draft.button_url || null, created_by: user?.id,
    });
    if (error) toast({ title: "Couldn't save template", description: error.message, variant: "destructive" });
    else { toast({ title: "Template saved" }); qc.invalidateQueries({ queryKey: ["admin-email-templates"] }); }
  };

  return (
    <div className="email-compose">
      <div className="email-compose-form">
        {!ready && (
          <div className="admin-notice">
            <p><strong>Sending isn't active yet.</strong> You can write emails and templates now; they'll deliver once sending is active.</p>
            <Button size="sm" variant="outline" onClick={onOpenSetup}>View email setup</Button>
          </div>
        )}

        <fieldset className="admin-fieldset">
          <legend>1. Who is it for?</legend>
          <Select value={audience} onValueChange={(v) => { setAudience(v as Audience); setRecipient(null); setQuery(""); }}>
            <SelectTrigger aria-label="Audience"><SelectValue /></SelectTrigger>
            <SelectContent>{AUDIENCES.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
          </Select>
          {audience === "custom" ? (
            <div className="grid sm:grid-cols-2 gap-2">
              <Input type="email" placeholder="name@example.com" value={customEmail} onChange={(e) => setCustomEmail(e.target.value)} aria-label="Recipient email" />
              <Input placeholder="Their name (optional)" value={customName} onChange={(e) => setCustomName(e.target.value)} aria-label="Recipient name" />
            </div>
          ) : recipient ? (
            <div className="email-chosen">
              <div className="min-w-0"><p className="text-foreground font-medium truncate">{recipient.name || recipient.email}</p><p className="text-xs text-muted-foreground truncate">{recipient.email}{recipient.shop_name ? ` · ${recipient.shop_name}` : ""}</p></div>
              <Button size="sm" variant="ghost" onClick={() => setRecipient(null)}>Change</Button>
            </div>
          ) : (
            <div className="email-picker">
              <div className="email-picker-search"><Search className="h-4 w-4 text-muted-foreground" /><input placeholder="Search by name, email or shop" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search recipients" /></div>
              {loadingLists ? <p className="admin-empty text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin inline" /> Loading people…</p>
                : listError ? <p className="admin-alert">{(listError as Error).message}</p>
                : filtered.length === 0 ? <p className="admin-empty text-muted-foreground">No one found.</p>
                : <ul>{filtered.map((r) => (
                    <li key={r.email}><button type="button" onClick={() => setRecipient(r)}>
                      <span className="text-foreground truncate">{r.name || r.email}</span>
                      <span className="text-xs text-muted-foreground truncate">{r.email}{r.shop_name ? ` · ${r.shop_name}` : ""}{r.stage ? ` · ${r.stage}` : ""}</span>
                    </button></li>))}</ul>}
              <p className="text-xs text-muted-foreground">{pool.length} people in this list. Each email goes to one person.</p>
            </div>
          )}
        </fieldset>

        <fieldset className="admin-fieldset">
          <legend>2. Write the message</legend>
          <Select value={draft.template_id || ""} onValueChange={applyTemplate}>
            <SelectTrigger aria-label="Start from a template"><SelectValue placeholder="Start from a template (optional)" /></SelectTrigger>
            <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name} · {CATEGORY_LABELS[t.category] || t.category}</SelectItem>)}</SelectContent>
          </Select>
          <Input placeholder="Subject" value={draft.subject} onChange={set("subject")} maxLength={200} aria-label="Subject" />
          <Input placeholder="Heading inside the email (optional)" value={draft.heading} onChange={set("heading")} maxLength={200} aria-label="Heading" />
          <Textarea placeholder="Your message…" value={draft.body} onChange={set("body")} rows={9} maxLength={10000} aria-label="Message" />
          <div className="email-vars"><span className="text-xs text-muted-foreground">Insert:</span>{TEMPLATE_VARIABLES.map((v) => <Button key={v.key} type="button" size="sm" variant="outline" onClick={() => insertVar(v.key)}>{v.label}</Button>)}</div>
          <div className="grid sm:grid-cols-2 gap-2">
            <Input placeholder="Button text (optional)" value={draft.button_label} onChange={set("button_label")} maxLength={60} aria-label="Button text" />
            <Input placeholder="https://… button link" value={draft.button_url} onChange={set("button_url")} aria-label="Button link" />
          </div>
        </fieldset>

        <div className="email-actions">
          <Button onClick={() => send(false)} disabled={!ready || sending !== null}>{sending === "send" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send email</Button>
          <Button variant="outline" onClick={() => send(true)} disabled={!ready || sending !== null}>{sending === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <TestTube2 className="h-4 w-4" />} Send me a test</Button>
          <Button variant="ghost" onClick={saveAsTemplate}><Save className="h-4 w-4" /> Save as template</Button>
        </div>
      </div>
      <div className="email-compose-preview">
        <EmailPreview to={to?.email} subject={fillTemplate(draft.subject, vars)} heading={fillTemplate(draft.heading, vars)}
          body={fillTemplate(draft.body, vars)} buttonLabel={draft.button_label} buttonUrl={draft.button_url} />
      </div>
    </div>
  );
}
