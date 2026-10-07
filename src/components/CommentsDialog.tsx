import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MessageSquare, Send, Heart, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "react-router-dom";

interface Props {
  open: boolean;
  productId: string;
  productTitle: string;
  onOpenChange: (v: boolean) => void;
}

export default function CommentsDialog({ open, productId, productTitle, onOpenChange }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState("");
  const [posting, setPosting] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("product_comments")
      .select("*")
      .eq("product_id", productId)
      .order("created_at", { ascending: false })
      .limit(100);
    const rows = (data as any[]) || [];
    const userIds = Array.from(new Set(rows.map((r) => r.user_id)));
    let profiles: Record<string, any> = {};
    if (userIds.length) {
      const { data: profs } = await (supabase as any).rpc("get_public_profiles", { _ids: userIds });
      (profs as any[] || []).forEach((p) => { profiles[p.id] = p; });
    }
    setComments(rows.map((r) => ({ ...r, profile: profiles[r.user_id] })));
    setLoading(false);
  };

  useEffect(() => { if (open) load(); /* eslint-disable-next-line */ }, [open, productId]);

  const submit = async () => {
    const text = body.trim();
    if (!text) return;
    if (!user) {
      toast({ title: "Sign in to comment", variant: "destructive" });
      return;
    }
    if (text.length > 1000) {
      toast({ title: "Comment too long", description: "Keep it under 1000 characters.", variant: "destructive" });
      return;
    }
    setPosting(true);
    const { error } = await supabase.from("product_comments").insert([{ product_id: productId, user_id: user.id, body: text }]);
    setPosting(false);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    setBody("");
    load();
  };

  const deleteOwn = async (id: string) => {
    if (!confirm("Delete this comment?")) return;
    const { error } = await supabase.from("product_comments").delete().eq("id", id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    load();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-6" onClick={() => onOpenChange(false)}>
      <div className="w-full md:max-w-lg bg-card border border-border md:rounded-2xl shadow-2xl flex flex-col max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-foreground" />
            <h3 className="text-sm font-semibold text-foreground line-clamp-1">Comments · {productTitle}</h3>
          </div>
          <button onClick={() => onOpenChange(false)} className="p-1 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading ? (
            <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
          ) : !comments.length ? (
            <div className="text-sm text-muted-foreground text-center py-8">Be the first to comment.</div>
          ) : comments.map((c) => (
            <div key={c.id} className="flex gap-3">
              <div className="h-8 w-8 rounded-full bg-secondary text-foreground flex items-center justify-center text-xs font-semibold shrink-0">
                {(c.profile?.display_name || "?").slice(0, 1).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">{c.profile?.display_name || "Anonymous"}</span>
                  <span className="text-[10px] text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</span>
                </div>
                <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap break-words">{c.body}</p>
                {user?.id === c.user_id && (
                  <button onClick={() => deleteOwn(c.id)} className="text-[10px] text-destructive hover:underline mt-1">Delete</button>
                )}
              </div>
            </div>
          ))}
        </div>

        <footer className="border-t border-border p-3 space-y-2">
          {!user ? (
            <Link to="/login" className="block text-center text-xs text-foreground border border-foreground py-3 uppercase tracking-[0.2em] hover:bg-foreground hover:text-background transition">Sign in to comment</Link>
          ) : (
            <div className="flex gap-2 items-end">
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={2}
                maxLength={1000}
                placeholder="Add a comment…"
                className="flex-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-foreground resize-none"
              />
              <button onClick={submit} disabled={posting || !body.trim()} className="h-10 px-4 rounded-xl bg-foreground text-background text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5">
                {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Post
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
