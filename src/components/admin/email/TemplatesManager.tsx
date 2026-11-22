import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Edit, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { buildVars, fillTemplate, TEMPLATE_VARIABLES } from "@/lib/emailTemplate";
import EmailPreview from "./EmailPreview";
import { CATEGORY_LABELS, EmailTemplate, useEmailTemplates } from "./emailApi";

type Form = Omit<EmailTemplate, "id" | "updated_at"> & { id?: string };
const blank: Form = { name: "", category: "curator_outreach", subject: "", heading: "", body: "", button_label: "", button_url: "" };
const sample = buildVars("Asha Rao", "asha@example.com", { shop_name: "Asha's Finds", shop_url: "https://example.com/shop/ashas-finds" });

export default function TemplatesManager({ onUse }: { onUse: (t: EmailTemplate) => void }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: templates = [], isLoading } = useEmailTemplates();
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const list = templates.filter((t) => filter === "all" || t.category === filter);
  const set = (k: keyof Form) => (e: any) => setForm((f) => f && ({ ...f, [k]: e.target.value }));

  const save = async () => {
    if (!form) return;
    if (!form.name.trim() || !form.subject.trim() || !form.body.trim()) { toast({ title: "Name, subject and message are required", variant: "destructive" }); return; }
    if (form.button_url && !form.button_url.startsWith("https://")) { toast({ title: "Button links must start with https://", variant: "destructive" }); return; }
    setSaving(true);
    const row = {
      name: form.name.trim(), category: form.category, subject: form.subject.trim(), heading: form.heading?.trim() || null,
      body: form.body, button_label: form.button_label?.trim() || null, button_url: form.button_url?.trim() || null,
    };
    const { error } = form.id
      ? await supabase.from("admin_email_templates").update(row).eq("id", form.id)
      : await supabase.from("admin_email_templates").insert({ ...row, created_by: user?.id });
    setSaving(false);
    if (error) { toast({ title: "Couldn't save", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Template saved" });
    setForm(null);
    qc.invalidateQueries({ queryKey: ["admin-email-templates"] });
  };

  const remove = async (t: EmailTemplate) => {
    if (!window.confirm(`Delete the "${t.name}" template?`)) return;
    const { error } = await supabase.from("admin_email_templates").delete().eq("id", t.id);
    if (error) toast({ title: "Couldn't delete", description: error.message, variant: "destructive" });
    else qc.invalidateQueries({ queryKey: ["admin-email-templates"] });
  };

  return (
    <div className="admin-stack">
      <div className="admin-toolbar">
        <div className="admin-range-chips">
          {["all", ...Object.keys(CATEGORY_LABELS)].map((c) => (
            <Button key={c} size="sm" variant="ghost" aria-pressed={filter === c} className={filter === c ? "admin-chip admin-chip--on" : "admin-chip"} onClick={() => setFilter(c)}>
              {c === "all" ? "All" : CATEGORY_LABELS[c]}
            </Button>
          ))}
        </div>
        <Button size="sm" onClick={() => setForm({ ...blank })}><Plus className="h-4 w-4" /> New template</Button>
      </div>

      {isLoading ? <p className="admin-empty text-muted-foreground">Loading templates…</p> : list.length === 0 ? (
        <p className="admin-empty text-muted-foreground">No templates here yet.</p>
      ) : (
        <div className="email-template-grid">
          {list.map((t) => (
            <article key={t.id} className="email-template-card">
              <span className="admin-tag">{CATEGORY_LABELS[t.category] || t.category}</span>
              <h4 className="text-foreground">{t.name}</h4>
              <p className="text-sm text-muted-foreground line-clamp-1">{t.subject}</p>
              <p className="text-xs text-muted-foreground line-clamp-3 whitespace-pre-line">{t.body}</p>
              <div className="email-template-actions">
                <Button size="sm" onClick={() => onUse(t)}>Use</Button>
                <Button size="sm" variant="outline" aria-label={`Edit ${t.name}`} onClick={() => setForm({ ...t })}><Edit className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" aria-label={`Duplicate ${t.name}`} onClick={() => setForm({ ...t, id: undefined, name: `${t.name} (copy)` })}><Copy className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" aria-label={`Delete ${t.name}`} onClick={() => remove(t)}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? "Edit template" : "New template"}</DialogTitle></DialogHeader>
          {form && (
            <div className="email-compose">
              <div className="email-compose-form">
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input placeholder="Template name" value={form.name} onChange={set("name")} maxLength={120} aria-label="Template name" />
                  <Select value={form.category} onValueChange={(v) => setForm((f) => f && ({ ...f, category: v }))}>
                    <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(CATEGORY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <Input placeholder="Subject" value={form.subject} onChange={set("subject")} maxLength={200} aria-label="Subject" />
                <Input placeholder="Heading (optional)" value={form.heading || ""} onChange={set("heading")} maxLength={200} aria-label="Heading" />
                <Textarea rows={10} placeholder="Message" value={form.body} onChange={set("body")} maxLength={10000} aria-label="Message" />
                <div className="email-vars"><span className="text-xs text-muted-foreground">Insert:</span>{TEMPLATE_VARIABLES.map((v) => (
                  <Button key={v.key} type="button" size="sm" variant="outline" onClick={() => setForm((f) => f && ({ ...f, body: `${f.body}{{${v.key}}}` }))}>{v.label}</Button>))}</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input placeholder="Button text (optional)" value={form.button_label || ""} onChange={set("button_label")} maxLength={60} aria-label="Button text" />
                  <Input placeholder="https://… button link" value={form.button_url || ""} onChange={set("button_url")} aria-label="Button link" />
                </div>
              </div>
              <div className="email-compose-preview">
                <EmailPreview to="asha@example.com" subject={fillTemplate(form.subject, sample)} heading={fillTemplate(form.heading || "", sample)} body={fillTemplate(form.body, sample)} buttonLabel={form.button_label} buttonUrl={form.button_url} />
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save template"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
