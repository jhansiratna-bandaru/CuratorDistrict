import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Mail, Trash2, ExternalLink, Inbox, Gift, BookOpen, CalendarClock, Send, MessageCircle } from "lucide-react";

interface App {
  id: string; full_name: string; email: string; social_handle: string | null;
  niche: string | null; audience_size: string | null; message: string | null;
  status: string; created_at: string;
  phone?: string | null; country?: string | null; desired_shop_name?: string | null;
  instagram?: string | null; tiktok?: string | null; youtube?: string | null;
  pinterest?: string | null; website?: string | null;
  seller_type?: string | null; referral_code?: string | null; stage: string;
  next_follow_up_at?: string | null; follow_up_step: number; admin_notes?: string | null;
}
interface Ambassador { id: string; full_name: string; email: string; instagram: string | null; code: string; is_active: boolean; created_at: string }
interface Signup { id: string; email: string; full_name: string | null; guide: string; created_at: string }

const STAGES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "interested", label: "Interested" },
  { id: "setup", label: "Setting up shop" },
  { id: "live", label: "Shop live" },
  { id: "lost", label: "Not now" },
] as const;

/** Follow-up sequence: step index → days to wait before the next one. */
const SEQUENCE = [
  { label: "Welcome", wait: 2, subject: "Welcome to Curator District, {name}!", body: "Hi {name},\n\nThanks for applying to open your free shop on Curator District. I'd love to help you set it up personally — what's a good time for a quick 10-minute call this week?\n\nCurator District is a digital shopping mall for independent creators, boutique owners and product curators. Open your shop for free, connect with a community of similar sellers, promote your products, and grow together — with no complicated setup.\n\nWarmly,\nCurator District" },
  { label: "Check-in", wait: 4, subject: "Your free shop is ready to set up", body: "Hi {name},\n\nJust checking in — your Curator District shop can be live today. Reply with a few products you'd like to feature and we'll set everything up for you.\n\nCurator District" },
  { label: "Benefits", wait: 7, subject: "What curators get on Curator District", body: "Hi {name},\n\nA quick reminder of what's included, free:\n• Your own storefront, no code\n• Lower commissions\n• A social network of curators & sellers\n• Live shopping and networking events\n• Lifelong founding-curator perks\n\nShall we get you started?\n\nCurator District" },
  { label: "Last nudge", wait: 0, subject: "Still keen to open your shop, {name}?", body: "Hi {name},\n\nI don't want you to miss your founding-curator spot. If now isn't the right time, no problem — just reply and I'll check back later.\n\nCurator District" },
];

const fill = (t: string, a: App) => t.split("{name}").join(a.full_name.split(" ")[0]);
const isDue = (a: App) => a.stage !== "live" && a.stage !== "lost" && a.follow_up_step < SEQUENCE.length && !!a.next_follow_up_at && new Date(a.next_follow_up_at) <= new Date();

export default function CuratorAppsTab() {
  const { toast } = useToast();
  const [view, setView] = useState<"leads" | "ambassadors" | "guides">("leads");
  const [apps, setApps] = useState<App[]>([]);
  const [ambs, setAmbs] = useState<Ambassador[]>([]);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<string>("due");

  const load = async () => {
    setLoading(true);
    const [a, b, c] = await Promise.all([
      supabase.from("curator_applications").select("*").order("created_at", { ascending: false }),
      supabase.from("curator_ambassadors" as any).select("*").order("created_at", { ascending: false }),
      supabase.from("lead_magnet_signups" as any).select("*").order("created_at", { ascending: false }),
    ]);
    const failed = [a, b, c].find((r) => r.error);
    if (failed?.error) toast({ title: "Some outreach data didn't load", description: failed.error.message, variant: "destructive" });
    if (!a.error) setApps((a.data as any) || []);
    if (!b.error) setAmbs((b.data as any) || []);
    if (!c.error) setSignups((c.data as any) || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const patch = async (id: string, p: Record<string, any>, msg?: string) => {
    const { error } = await supabase.from("curator_applications").update(p as any).eq("id", id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    if (msg) toast({ title: msg });
    load();
  };

  const setStage = (a: App, stage: string) => {
    const status = stage === "live" ? "approved" : stage === "lost" ? "rejected" : "pending";
    patch(a.id, { stage, status }, `Moved to ${STAGES.find((s) => s.id === stage)?.label}`);
  };

  const sendFollowUp = (a: App) => {
    const step = SEQUENCE[Math.min(a.follow_up_step, SEQUENCE.length - 1)];
    window.open(`mailto:${a.email}?subject=${encodeURIComponent(fill(step.subject, a))}&body=${encodeURIComponent(fill(step.body, a))}`, "_blank");
    const next = a.follow_up_step + 1;
    patch(a.id, {
      follow_up_step: next,
      stage: a.stage === "new" ? "contacted" : a.stage,
      next_follow_up_at: next < SEQUENCE.length ? new Date(Date.now() + step.wait * 86400000).toISOString() : null,
    }, `"${step.label}" email opened — next follow-up scheduled`);
  };

  const whatsapp = (a: App) => {
    if (!a.phone) return;
    const text = fill(SEQUENCE[0].body, a).split("\n\nWarmly")[0];
    window.open(`https://wa.me/${a.phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`, "_blank");
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this lead?")) return;
    const { error } = await supabase.from("curator_applications").delete().eq("id", id);
    if (error) { toast({ title: "Couldn't delete", description: error.message, variant: "destructive" }); return; }
    load();
  };

  const refCounts = useMemo(() => {
    const m: Record<string, { total: number; live: number }> = {};
    apps.forEach((a) => { if (a.referral_code) { m[a.referral_code] ??= { total: 0, live: 0 }; m[a.referral_code].total++; if (a.stage === "live") m[a.referral_code].live++; } });
    return m;
  }, [apps]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { due: apps.filter(isDue).length, all: apps.length };
    STAGES.forEach((s) => (c[s.id] = apps.filter((a) => a.stage === s.id).length));
    return c;
  }, [apps]);

  const filtered = apps.filter((a) => filter === "all" ? true : filter === "due" ? isDue(a) : a.stage === filter);
  const thisWeek = apps.filter((a) => Date.now() - new Date(a.created_at).getTime() < 7 * 86400000).length;
  const conversion = apps.length ? Math.round((counts.live / apps.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground flex items-center gap-2"><Inbox className="h-5 w-5" /> Curator outreach</h2>
        <p className="text-xs text-muted-foreground mt-1">Move applicants from interest to an open shop. Track ambassadors and guide sign-ups.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[["New this week", thisWeek], ["Follow-ups due", counts.due], ["Setting up", counts.setup], ["Shops live", counts.live], ["Conversion", `${conversion}%`]].map(([l, v]) => (
          <div key={String(l)} className="bg-card border border-border rounded-2xl p-4">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
            <div className="text-2xl font-bold text-foreground mt-1">{v}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-1.5 bg-secondary rounded-xl p-1 w-fit">
        {([["leads", "Leads", Inbox], ["ambassadors", `Referrals (${ambs.length})`, Gift], ["guides", `Guide sign-ups (${signups.length})`, BookOpen]] as const).map(([id, l, Icon]) => (
          <button key={id} onClick={() => setView(id)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${view === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            <Icon className="h-3.5 w-3.5" /> {l}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
      ) : view === "leads" ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {[{ id: "due", label: "Follow-up due" }, ...STAGES, { id: "all", label: "All" }].map((s) => (
              <button key={s.id} onClick={() => setFilter(s.id)} className={`px-3 py-1.5 rounded-full text-xs font-medium border ${filter === s.id ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {s.label} <span className="opacity-60">({counts[s.id] ?? 0})</span>
              </button>
            ))}
          </div>
          {!filtered.length ? (
            <div className="bg-card border border-border rounded-2xl p-12 text-center text-sm text-muted-foreground">Nothing here.</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {filtered.map((a) => {
                const step = SEQUENCE[Math.min(a.follow_up_step, SEQUENCE.length - 1)];
                const done = a.follow_up_step >= SEQUENCE.length;
                return (
                  <div key={a.id} className="bg-card border border-border rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground">{a.full_name}</div>
                        <a href={`mailto:${a.email}`} className="text-xs text-primary inline-flex items-center gap-1 hover:underline"><Mail className="h-3 w-3" /> {a.email}</a>
                        {a.phone && <div className="text-xs text-muted-foreground">{a.phone}</div>}
                      </div>
                      <select value={a.stage} onChange={(e) => setStage(a, e.target.value)} className="text-xs px-2 py-1.5 rounded-lg bg-secondary border border-border text-foreground">
                        {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {a.seller_type && <div><span className="text-muted-foreground">Type:</span> {a.seller_type}</div>}
                      {a.desired_shop_name && <div><span className="text-muted-foreground">Shop:</span> {a.desired_shop_name}</div>}
                      {a.niche && <div><span className="text-muted-foreground">Niche:</span> {a.niche}</div>}
                      {a.audience_size && <div><span className="text-muted-foreground">Audience:</span> {a.audience_size}</div>}
                      {a.country && <div><span className="text-muted-foreground">Location:</span> {a.country}</div>}
                      {a.referral_code && <div><span className="text-muted-foreground">Referred by:</span> {ambs.find((m) => m.code === a.referral_code)?.full_name ?? a.referral_code}</div>}
                      <div><span className="text-muted-foreground">Applied:</span> {new Date(a.created_at).toLocaleDateString()}</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {([["Instagram", a.instagram, "https://instagram.com/"], ["TikTok", a.tiktok, "https://tiktok.com/@"], ["YouTube", a.youtube, ""], ["Pinterest", a.pinterest, ""], ["Website", a.website, ""]] as const)
                        .filter(([, v]) => !!v)
                        .map(([label, v, base]) => (
                          <a key={label} href={String(v).startsWith("http") ? String(v) : `${base || "https://"}${String(v).replace("@", "")}`} target="_blank" rel="noreferrer"
                            className="text-[10px] px-2 py-1 rounded-full bg-secondary text-foreground inline-flex items-center gap-1">{label} <ExternalLink className="h-2.5 w-2.5" /></a>
                        ))}
                    </div>
                    {a.message && <p className="text-xs text-foreground bg-secondary/50 rounded-lg p-2 whitespace-pre-wrap">{a.message}</p>}
                    <textarea defaultValue={a.admin_notes ?? ""} placeholder="Private notes…" rows={2}
                      onBlur={(e) => e.target.value !== (a.admin_notes ?? "") && patch(a.id, { admin_notes: e.target.value })}
                      className="w-full text-xs px-2.5 py-2 rounded-lg bg-background border border-border text-foreground" />
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {done ? "Follow-up sequence finished" : `Next: ${step.label} · step ${a.follow_up_step + 1}/${SEQUENCE.length}${a.next_follow_up_at ? ` · ${new Date(a.next_follow_up_at).toLocaleDateString()}` : ""}`}
                      {isDue(a) && <span className="ml-auto px-2 py-0.5 rounded-full bg-primary/15 text-primary font-semibold">Due</span>}
                    </div>
                    <div className="flex gap-2">
                      <button disabled={done} onClick={() => sendFollowUp(a)} className="flex-1 text-xs font-semibold bg-primary text-primary-foreground py-1.5 rounded-lg inline-flex items-center justify-center gap-1 disabled:opacity-40"><Send className="h-3 w-3" /> Open "{step.label}" email</button>
                      {a.phone && <button onClick={() => whatsapp(a)} className="text-xs font-semibold bg-secondary text-foreground px-3 py-1.5 rounded-lg inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" /> WhatsApp</button>}
                      <button onClick={() => remove(a.id)} aria-label="Delete lead" className="text-destructive p-1.5 hover:bg-destructive/10 rounded-lg"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : view === "ambassadors" ? (
        <div className="bg-card border border-border rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-muted-foreground text-xs"><tr><th className="text-left p-3">Name</th><th className="text-left p-3">Email</th><th className="text-left p-3">Code</th><th className="text-left p-3">Referrals</th><th className="text-left p-3">Shops live</th><th className="p-3"></th></tr></thead>
            <tbody>
              {ambs.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">No referrers yet. Share /referral.</td></tr>}
              {ambs.map((m) => (
                <tr key={m.id} className="border-t border-border">
                  <td className="p-3 text-foreground">{m.full_name}{m.instagram && <div className="text-xs text-muted-foreground">{m.instagram}</div>}</td>
                  <td className="p-3 text-muted-foreground">{m.email}</td>
                  <td className="p-3 font-mono text-xs">{m.code}</td>
                  <td className="p-3">{refCounts[m.code]?.total ?? 0}</td>
                  <td className="p-3 font-semibold text-foreground">{refCounts[m.code]?.live ?? 0}</td>
                  <td className="p-3 text-right"><button onClick={async () => { if (confirm("Remove ambassador?")) { const { error } = await supabase.from("curator_ambassadors" as any).delete().eq("id", m.id); if (error) toast({ title: "Couldn't remove", description: error.message, variant: "destructive" }); else load(); } }} className="text-destructive p-1.5"><Trash2 className="h-3.5 w-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-muted-foreground text-xs"><tr><th className="text-left p-3">Email</th><th className="text-left p-3">Name</th><th className="text-left p-3">Guide</th><th className="text-left p-3">Date</th><th className="text-left p-3">Applied?</th></tr></thead>
            <tbody>
              {signups.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No sign-ups yet.</td></tr>}
              {signups.map((s) => (
                <tr key={s.id} className="border-t border-border">
                  <td className="p-3"><a href={`mailto:${s.email}`} className="text-primary hover:underline">{s.email}</a></td>
                  <td className="p-3 text-muted-foreground">{s.full_name || "—"}</td>
                  <td className="p-3 text-foreground">{s.guide === "30-products" ? "30 Products to Curate" : "How to Start Selling"}</td>
                  <td className="p-3 text-muted-foreground">{new Date(s.created_at).toLocaleDateString()}</td>
                  <td className="p-3">{apps.some((a) => a.email.trim().toLowerCase() === String(s.email || "").trim().toLowerCase()) ? "Yes" : "Not yet"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
