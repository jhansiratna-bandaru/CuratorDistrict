import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Check, X, RotateCcw, Ban } from "lucide-react";
import { callVideoAds } from "@/lib/videoAds";

/** Admin view of seller video ads: usage, voice-credit approval, human QA and pulling bad videos. */
export default function VideoAdsAdminTab() {
  const { toast } = useToast();
  const [runs, setRuns] = useState<any[]>([]);
  const [shops, setShops] = useState<Record<string, string>>({});
  const [sellers, setSellers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await callVideoAds({ action: "admin_list" });
      setRuns(res.runs || []);
      setShops(Object.fromEntries((res.shops || []).map((s: any) => [s.user_id, s.display_name])));
      setSellers(res.sellers || []);
    } catch (e: any) {
      toast({ title: e.message, variant: "destructive" });
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const act = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try { await callVideoAds(body); toast({ title: done }); await load(); } catch (e: any) { toast({ title: e.message, variant: "destructive" }); }
    setBusy(false);
  };

  const all = runs.flatMap((r) => r.video_ad_items || []);
  const count = (s: string[]) => all.filter((i: any) => s.includes(i.status)).length;
  const sellerCount = new Set(runs.map((r) => r.seller_id)).size;
  const credits = runs.reduce((n, r) => n + (r.voice_credits_used || 0), 0);

  if (loading) return <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h2 className="text-xl font-bold text-foreground">Seller video ads</h2>
        <p className="text-sm text-muted-foreground">
          A seller's first run waits for you: approve the ElevenLabs credits and check every video. Once you pass it, the seller is trusted:
          later runs start by themselves while they stay under their monthly credit cap, and videos that pass the automatic checks go straight to them.
          Over the cap, or flagged by the checks, it comes back to you.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[["Sellers", sellerCount], ["Videos made", count(["qa", "ready", "approved", "posted"])], ["Approved", count(["approved", "posted"])], ["Posted", count(["posted"])], ["Voice credits used", credits]].map(([l, v]) => (
          <div key={l as string} className="bg-card border border-border rounded-2xl p-4">
            <div className="text-xs text-muted-foreground">{l}</div>
            <div className="text-2xl font-bold text-foreground">{(v as number).toLocaleString()}</div>
          </div>
        ))}
      </div>

      {sellers.length > 0 && (
        <section className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h3 className="font-semibold text-foreground">Sellers</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground text-left">
                <tr>
                  <th className="py-2 pr-4 font-medium">Seller</th><th className="py-2 pr-4 font-medium">Trusted</th>
                  <th className="py-2 pr-4 font-medium">This week</th><th className="py-2 pr-4 font-medium">Video credits / week</th>
                  <th className="py-2 pr-4 font-medium">Runs / week</th><th className="py-2 pr-4 font-medium">Free until</th>
                  <th className="py-2 pr-4 font-medium">ElevenLabs this month</th><th className="py-2 pr-4 font-medium">ElevenLabs cap / month</th>
                  <th className="py-2 pr-4 font-medium"><span className="sr-only">Grant</span></th>
                </tr>
              </thead>
              <tbody>
                {sellers.map((s) => (
                  <tr key={s.seller_id} className="border-t border-border">
                    <td className="py-2 pr-4 text-foreground">{shops[s.seller_id] || "Seller"}</td>
                    <td className="py-2 pr-4">
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" checked={s.trusted} disabled={busy}
                          onChange={(e) => act({ action: "admin_set_seller", seller_id: s.seller_id, trusted: e.target.checked }, e.target.checked ? "Seller trusted" : "Seller needs your check again")} />
                        <span className="text-xs text-muted-foreground">{s.trusted ? "Auto" : "You check"}</span>
                      </label>
                    </td>
                    <td className="py-2 pr-4 text-foreground whitespace-nowrap">{s.week.credits_used}/{s.week.credits_allowance} credits · {s.week.runs_used}/{s.week.max_runs} runs</td>
                    <td className="py-2 pr-4">
                      <input type="number" min={0} defaultValue={s.weekly_video_credits} disabled={busy} aria-label="Video credits per week"
                        onBlur={(e) => Number(e.target.value) !== s.weekly_video_credits && act({ action: "admin_set_seller", seller_id: s.seller_id, weekly_video_credits: Number(e.target.value) }, "Weekly credits saved")}
                        className="w-20 px-2 py-1 rounded-lg bg-secondary border border-border text-sm" />
                    </td>
                    <td className="py-2 pr-4">
                      <input type="number" min={0} defaultValue={s.max_runs_per_week} disabled={busy} aria-label="Runs per week"
                        onBlur={(e) => Number(e.target.value) !== s.max_runs_per_week && act({ action: "admin_set_seller", seller_id: s.seller_id, max_runs_per_week: Number(e.target.value) }, "Runs per week saved")}
                        className="w-16 px-2 py-1 rounded-lg bg-secondary border border-border text-sm" />
                    </td>
                    <td className="py-2 pr-4">
                      <input type="date" defaultValue={String(s.week.free_until).slice(0, 10)} disabled={busy} aria-label="Free until"
                        onBlur={(e) => e.target.value !== String(s.week.free_until).slice(0, 10) && act({ action: "admin_set_seller", seller_id: s.seller_id, free_until: e.target.value || null }, "Free period saved")}
                        className="px-2 py-1 rounded-lg bg-secondary border border-border text-sm" />
                    </td>
                    <td className={`py-2 pr-4 ${s.used_this_month > s.monthly_credit_cap ? "text-destructive" : "text-foreground"}`}>{s.used_this_month.toLocaleString()}</td>
                    <td className="py-2 pr-4">
                      <input type="number" min={0} step={500} defaultValue={s.monthly_credit_cap} disabled={busy} aria-label="Monthly credit cap"
                        onBlur={(e) => Number(e.target.value) !== s.monthly_credit_cap && act({ action: "admin_set_seller", seller_id: s.seller_id, monthly_credit_cap: Number(e.target.value) }, "Cap saved")}
                        className="w-28 px-2 py-1 rounded-lg bg-secondary border border-border text-sm" />
                    </td>
                    <td className="py-2 pr-4">
                      <button disabled={busy} onClick={() => {
                        const n = Number(window.prompt("Extra video credits for this week?") || 0);
                        if (n > 0) act({ action: "admin_grant_credits", seller_id: s.seller_id, credits: n, note: "Admin top-up" }, `Added ${n} credits`);
                      }} className="border border-border px-3 py-1 rounded-full text-xs whitespace-nowrap disabled:opacity-50">+ Credits</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!runs.length && <div className="bg-card border border-border rounded-2xl p-6 text-center text-sm text-muted-foreground">No video ad runs yet.</div>}

      {runs.map((r) => (
        <section key={r.id} className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap justify-between gap-2 items-start">
            <div>
              <div className="font-semibold text-foreground">{r.brief?.name || "Product"}</div>
              <div className="text-xs text-muted-foreground">
                {shops[r.seller_id] || "Seller"} · {new Date(r.created_at).toLocaleString()} · face: {r.face_choice || "—"} · voice: {r.voice_choice || "—"} · status: {r.status}
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              {r.status === "awaiting_approval" && (
                <button disabled={busy} onClick={() => act({ action: "admin_approve_credits", run_id: r.id }, "Approved. The worker will start.")}
                  className="bg-primary text-primary-foreground px-4 py-2 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
                  <Check className="h-4 w-4" /> Approve ~{(r.voice_credit_estimate || 0).toLocaleString()} ElevenLabs credits{sellers.find((s) => s.seller_id === r.seller_id)?.trusted ? " (over cap)" : " (first run)"}
                </button>
              )}
              {!["cancelled", "done"].includes(r.status) && (
                <button disabled={busy} onClick={() => act({ action: "admin_cancel", run_id: r.id }, "Run stopped")}
                  className="border border-border px-3 py-2 rounded-full text-sm inline-flex items-center gap-1.5 disabled:opacity-50"><Ban className="h-4 w-4" /> Stop</button>
              )}
            </div>
          </div>
          {r.research?.patterns?.length > 0 && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Research: {r.research.patterns.length} patterns working for similar products</summary>
              <ul className="mt-2 space-y-1 list-disc pl-5">
                {r.research.patterns.map((p: any, n: number) => <li key={n}><span className="text-foreground">{p.angle_type.replace(/_/g, " ")}</span>: "{p.hook_pattern}" — {p.why}</li>)}
              </ul>
              <div className="mt-2">Sources: {(r.research.sources || []).map((s: any, n: number) => <a key={n} href={s.url} target="_blank" rel="noreferrer" className="underline mr-2">{n + 1}</a>)}</div>
            </details>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(r.video_ad_items || []).map((i: any) => (
              <div key={i.id} className="border border-border rounded-xl p-2 space-y-1.5">
                {i.video_url
                  ? <video src={i.video_url} poster={i.cover_url || undefined} controls playsInline className="w-full aspect-[9/16] rounded-lg bg-secondary object-cover" />
                  : <div className="w-full aspect-[9/16] rounded-lg bg-secondary flex items-center justify-center text-xs text-muted-foreground">{i.status}</div>}
                <div className="text-xs font-semibold text-foreground">{i.card_text}</div>
                <div className="text-[11px] text-muted-foreground">{i.status}{i.duration_seconds ? ` · ${Number(i.duration_seconds).toFixed(0)}s` : ""}{i.remake_count ? " · re-make" : ""}</div>
                {i.qa?.auto && <div className="text-[11px] text-muted-foreground">Auto check: {i.qa.auto.pass ? "passed" : `flagged — ${(i.qa.auto.flags || []).join(", ")}`}</div>}
                {i.error && <div className="text-[11px] text-destructive">{i.error}</div>}
                {i.status === "qa" && (
                  <div className="text-[11px] text-muted-foreground">Check: same face, exact product, sync, sound in every beat (by ear), text style, true claims.</div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {i.status === "qa" && <>
                    <button disabled={busy} onClick={() => act({ action: "admin_qa", item_id: i.id, pass: true }, "Passed. The seller can see it now.")} className="bg-primary text-primary-foreground px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"><Check className="h-3 w-3" /> Pass</button>
                    <button disabled={busy} onClick={() => { const notes = window.prompt("What needs fixing?") ?? ""; act({ action: "admin_qa", item_id: i.id, pass: false, notes }, "Sent back to rebuild"); }} className="border border-border px-3 py-1.5 rounded-full text-xs inline-flex items-center gap-1 disabled:opacity-50"><X className="h-3 w-3" /> Rebuild</button>
                  </>}
                  {i.status === "failed" && <button disabled={busy} onClick={() => act({ action: "admin_retry", item_id: i.id }, "Back in the queue")} className="border border-border px-3 py-1.5 rounded-full text-xs inline-flex items-center gap-1 disabled:opacity-50"><RotateCcw className="h-3 w-3" /> Retry</button>}
                  {["ready", "approved", "posted"].includes(i.status) && <button disabled={busy} onClick={() => { const notes = window.prompt("Why are you pulling this video?") ?? ""; act({ action: "admin_pull", item_id: i.id, notes }, "Video pulled"); }} className="border border-border px-3 py-1.5 rounded-full text-xs text-destructive disabled:opacity-50">Pull</button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
