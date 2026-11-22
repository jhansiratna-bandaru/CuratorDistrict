import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Search, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmailPreview from "./EmailPreview";
import { useToast } from "@/hooks/use-toast";

const STATUS: Record<string, string> = { sent: "Sent", queued: "Sending", failed: "Not sent", draft: "Draft" };

export default function SentHistory() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<any>(null);
  const { data = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["admin-email-messages"],
    queryFn: async () => {
      const { data, error } = await supabase.from("admin_email_messages").select("*").order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      return data || [];
    },
  });
  const rows = data.filter((m: any) => !q || `${m.recipient_email} ${m.recipient_name || ""} ${m.subject}`.toLowerCase().includes(q.toLowerCase()));

  const remove = async (id: string) => {
    if (!window.confirm("Remove this entry from the history?")) return;
    const { error } = await supabase.from("admin_email_messages").delete().eq("id", id);
    if (error) { toast({ title: "Couldn't remove", description: error.message, variant: "destructive" }); return; }
    qc.invalidateQueries({ queryKey: ["admin-email-messages"] });
  };

  return (
    <div className="admin-stack">
      <div className="admin-toolbar">
        <div className="email-picker-search flex-1"><Search className="h-4 w-4 text-muted-foreground" /><input placeholder="Search by person or subject" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search history" /></div>
        <Button variant="outline" size="sm" onClick={() => refetch()} aria-label="Refresh"><RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /></Button>
      </div>
      {isLoading ? <p className="admin-empty text-muted-foreground">Loading…</p> : rows.length === 0 ? (
        <p className="admin-empty text-muted-foreground">No emails yet. Emails you send appear here.</p>
      ) : (
        <ul className="email-history">
          {rows.map((m: any) => (
            <li key={m.id}>
              <button type="button" onClick={() => setOpen(m)}>
                <span className={`admin-status admin-status--${m.status}`}>{STATUS[m.status] || m.status}</span>
                <span className="min-w-0"><strong className="text-foreground truncate block">{m.subject}</strong><span className="text-xs text-muted-foreground truncate block">{m.recipient_name ? `${m.recipient_name} · ` : ""}{m.recipient_email}{m.error ? ` · ${m.error}` : ""}</span></span>
                <time className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</time>
              </button>
              <Button size="icon" variant="ghost" aria-label="Remove entry" onClick={() => remove(m.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{STATUS[open?.status] || ""} · {open && new Date(open.created_at).toLocaleString()}</DialogTitle></DialogHeader>
          {open && <EmailPreview to={open.recipient_email} subject={open.subject} heading={open.heading} body={open.body} buttonLabel={open.button_label} buttonUrl={open.button_url} />}
          {open?.error && <p className="admin-alert">{open.error}</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
