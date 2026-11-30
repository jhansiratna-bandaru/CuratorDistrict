import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Upload, Check, RotateCcw, Download, Clapperboard } from "lucide-react";
import { callVideoAds } from "@/lib/videoAds";

const STEPS = ["Product", "Angles", "Face & voice", "Review & post"];
const AI_CREATORS = [
  { id: "creator_1", label: "AI creator 1" },
  { id: "creator_2", label: "AI creator 2" },
  { id: "creator_3", label: "AI creator 3" },
];
const FACE_CONSENT = "I agree my face may be animated for my own videos only. It is never used for anyone else, and I can delete it anytime.";
const VOICE_CONSENT = "I agree my voice may be cloned for my own videos only. It is never used for anyone else, and I can delete it anytime.";

const card = "bg-card border border-border rounded-2xl p-5";
const input = "w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground";
const label = "text-xs font-medium text-muted-foreground mb-1 block";
const primary = "bg-primary text-primary-foreground px-5 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50 min-h-[44px]";
const ghost = "border border-border px-4 py-2 rounded-full text-sm font-medium text-foreground inline-flex items-center gap-1.5 disabled:opacity-50 min-h-[40px]";

const STATUS_TEXT: Record<string, string> = {
  scripted: "Waiting to start", queued: "In line", rendering: "Being made", qa: "Quality check",
  ready: "Ready to review", approved: "Approved", posted: "Posted", failed: "Being fixed", pulled: "Removed",
};

export default function VideoAdsTab({ userId, products }: { userId: string; products: any[] }) {
  const { toast } = useToast();
  const [run, setRun] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Step 1
  const [productId, setProductId] = useState("");
  const [photoPaths, setPhotoPaths] = useState<string[]>([]);
  const [brief, setBrief] = useState({ appearance: "", benefits: "", buyer: "", price_band: "" });
  const [useResearch, setUseResearch] = useState(true);
  // Step 2
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const [custom, setCustom] = useState("");
  // Step 3
  const [face, setFace] = useState<"own" | "ai_creator" | "none">("none");
  const [avatar, setAvatar] = useState("creator_1");
  const [facePath, setFacePath] = useState("");
  const [faceOk, setFaceOk] = useState(false);
  const [voice, setVoice] = useState<"stock" | "clone">("stock");
  const [voiceOk, setVoiceOk] = useState(false);
  const [music, setMusic] = useState<"none" | "soft">("none");

  const [week, setWeek] = useState<any | null>(null);
  const loadLimits = useCallback(async () => {
    try { setWeek((await callVideoAds({ action: "my_limits" })).week); } catch { /* limits are also checked on submit */ }
  }, []);
  useEffect(() => { loadLimits(); }, [loadLimits]);

  const load = useCallback(async () => {
    const { data } = await (supabase as any).from("video_ad_runs")
      .select("*, video_ad_items(*)").eq("seller_id", userId).neq("status", "cancelled")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    setRun(data ?? null);
    if (data?.video_ad_items) {
      setPicks(Object.fromEntries(data.video_ad_items.filter((i: any) => !i.custom).map((i: any) => [i.id, i.picked])));
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);
  // While videos are being made, check back every 20 seconds.
  useEffect(() => {
    if (!run || !["awaiting_approval", "queued", "rendering", "review"].includes(run.status)) return;
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [run, load]);

  const items = useMemo(() => [...(run?.video_ad_items || [])].sort((a, b) => a.rank - b.rank), [run]);
  const step = !run || run.status === "draft" ? 0 : run.status === "angles" ? 1 : run.status === "setup" ? 2 : 3;
  const pickedCount = Object.values(picks).filter(Boolean).length + (custom.trim() ? 1 : 0);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { toast({ title: e.message, variant: "destructive" }); }
    setBusy(false);
  };

  const upload = async (file: File, kind: string) => {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${userId}/${kind}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("video-ads-private").upload(path, file, { upsert: false });
    if (error) throw error;
    return path;
  };

  const startAngles = () => act(async () => {
    const b = {
      appearance: brief.appearance, buyer: brief.buyer, price_band: brief.price_band,
      benefits: brief.benefits.split("\n").map((s) => s.trim()).filter(Boolean),
    };
    let current = run;
    if (!current) {
      if (!productId) throw new Error("Pick a product first.");
      const res = await callVideoAds({ action: "create_run", product_id: productId, brief: b, photo_paths: photoPaths });
      current = res.run;
      if (res.photo_problem) { await load(); throw new Error(res.photo_problem); }
    } else {
      const res = await callVideoAds({ action: "update_brief", run_id: current.id, brief: b, photo_paths: photoPaths });
      if (res.photo_problem) throw new Error(res.photo_problem);
    }
    await callVideoAds({ action: "suggest_angles", run_id: current.id, use_research: useResearch });
    await load();
  });

  const saveAngles = () => act(async () => {
    await callVideoAds({ action: "set_angles", run_id: run.id, picks, custom: custom.trim() ? [custom.trim()] : [] });
    await load();
  });

  const submit = () => act(async () => {
    const res = await callVideoAds({
      action: "submit", run_id: run.id, face_choice: face, avatar_id: avatar, face_asset_path: facePath,
      face_consent: faceOk, voice_choice: voice, voice_consent: voiceOk, music,
    });
    toast({
      title: res.reason === "admin_over_cap"
        ? "You've reached this month's video limit. Curator District will review this batch."
        : res.reason === "admin_first_run"
          ? "Your first videos are on their way. Our team checks them before you see them."
          : "Your videos are on their way. We'll show them here when they're ready.",
    });
    await Promise.all([load(), loadLimits()]);
  });

  const itemAction = (body: Record<string, unknown>, done?: string) => act(async () => {
    await callVideoAds(body);
    if (done) toast({ title: done });
    await load();
  });

  if (loading) return <div className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="text-xl font-bold text-foreground flex items-center gap-2"><Clapperboard className="h-5 w-5" /> Make video ads</h2>
        <p className="text-sm text-muted-foreground mt-1">Add one product and get short video ads, one for each reason to buy. No filming, no editing.</p>
      </div>

      {week && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-live="polite">
          <span><strong className="text-foreground">{week.credits_left}</strong> of {week.credits_allowance} video credits left this week</span>
          <span>{week.runs_used} of {week.max_runs} runs used</span>
          <span>1 video = 1 credit · resets Monday</span>
          {week.free_now && <span className="text-foreground font-medium">Free until {new Date(week.free_until).toLocaleDateString()}</span>}
        </div>
      )}
      {week && week.credits_left <= 2 && run?.status !== "review" && (
        <div role="status" className="rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm text-foreground">
          {week.credits_left === 0
            ? "You've used this week's video credits. They come back on Monday."
            : `Only ${week.credits_left} video credit${week.credits_left === 1 ? "" : "s"} left this week. Pick ${week.credits_left === 1 ? "1 angle" : "up to 2 angles"}.`}
        </div>
      )}

      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined}
            className={`px-3 py-1.5 rounded-full ${i === step ? "bg-primary text-primary-foreground font-semibold" : "border border-border text-muted-foreground"}`}>
            {i + 1} {s}{i < step ? " ✓" : ""}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="space-y-4">
          <div className={`${card} space-y-3`}>
            <div>
              <label htmlFor="va-product" className={label}>Your product *</label>
              <select id="va-product" value={run?.product_id || productId} disabled={!!run} onChange={(e) => setProductId(e.target.value)} className={input}>
                <option value="">— Select your product —</option>
                {products.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
              <p className="text-xs text-muted-foreground mt-1">Your listing photos are used. Add more so we have 2–5 real photos.</p>
            </div>
            <div>
              <label htmlFor="va-photos" className={label}>Extra photos (front, side, close-up, one showing size)</label>
              <input id="va-photos" type="file" accept="image/*" multiple className="w-full text-xs text-foreground"
                onChange={(e) => act(async () => {
                  const files = Array.from(e.target.files || []).slice(0, 5);
                  const paths: string[] = [];
                  for (const f of files) paths.push(await upload(f, "photos"));
                  setPhotoPaths((p) => [...p, ...paths].slice(0, 5));
                })} />
              {photoPaths.length > 0 && <p className="text-xs text-muted-foreground mt-1">{photoPaths.length} photo(s) added.</p>}
            </div>
          </div>
          <div className={`${card} space-y-3`}>
            <div className="text-sm font-semibold text-foreground">Your product brief <span className="font-normal text-muted-foreground">· videos only say what is in here</span></div>
            <div>
              <label htmlFor="va-look" className={label}>What it looks like (colour, shape, size)</label>
              <input id="va-look" className={input} value={brief.appearance} onChange={(e) => setBrief({ ...brief, appearance: e.target.value })} />
            </div>
            <div>
              <label htmlFor="va-benefits" className={label}>Real benefits, one per line *</label>
              <textarea id="va-benefits" rows={3} className={input} value={brief.benefits} onChange={(e) => setBrief({ ...brief, benefits: e.target.value })} />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="va-buyer" className={label}>Made for</label>
                <input id="va-buyer" className={input} value={brief.buyer} onChange={(e) => setBrief({ ...brief, buyer: e.target.value })} />
              </div>
              <div>
                <label htmlFor="va-price" className={label}>Price band (e.g. under $50)</label>
                <input id="va-price" className={input} value={brief.price_band} onChange={(e) => setBrief({ ...brief, price_band: e.target.value })} />
              </div>
            </div>
          </div>
          <label className={`${card} flex gap-3 items-start cursor-pointer`}>
            <input type="checkbox" checked={useResearch} onChange={(e) => setUseResearch(e.target.checked)} className="mt-1 h-4 w-4" />
            <span>
              <span className="block text-sm font-semibold text-foreground">Research what is working now</span>
              <span className="block text-xs text-muted-foreground">We look at ads doing well for the same or similar products and use their hook patterns in brand-new words. We never copy anyone's script.</span>
            </span>
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground max-w-md">We only use your real photos. If one is missing, we stop and ask. We never invent your product.</p>
            <button onClick={startAngles} disabled={busy} className={primary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Next: pick angles</button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-end gap-3">
            <p className="text-sm text-muted-foreground">
              Each angle you keep becomes one video. Keep the ones that feel true.
              {run?.research?.patterns?.length ? " Ranked by what is working now for similar products." : ""}
            </p>
            <div aria-live="polite" className="text-sm font-semibold text-foreground">
              {pickedCount} picked · uses {pickedCount} credit{pickedCount === 1 ? "" : "s"}{week ? ` of ${week.credits_left} left` : ""}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {items.filter((i) => !i.custom).map((i) => (
              <div key={i.id} className={`rounded-2xl p-4 border-2 ${picks[i.id] ? "border-foreground bg-card" : "border-border bg-secondary"}`}>
                <div className="flex justify-between items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{i.angle_type.replace(/_/g, " ")}</span>
                  <button aria-pressed={!!picks[i.id]} onClick={() => setPicks({ ...picks, [i.id]: !picks[i.id] })} className={ghost}>
                    {picks[i.id] ? <><Check className="h-3.5 w-3.5" /> Picked</> : "Pick"}
                  </button>
                </div>
                <div className="mt-2 font-semibold text-foreground">{i.card_text}</div>
                {i.why && <div className="mt-1 text-xs text-muted-foreground">{i.why}</div>}
              </div>
            ))}
          </div>
          <div className={`${card} space-y-2`}>
            <label htmlFor="va-custom" className="text-sm font-semibold text-foreground">Add your own angle, in your words</label>
            <input id="va-custom" className={input} value={custom} maxLength={90} placeholder="e.g. Why my customers buy it twice" onChange={(e) => setCustom(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <button onClick={saveAngles} disabled={busy || pickedCount < 1 || pickedCount > 6} className={primary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Next: face &amp; voice</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <fieldset className={`${card} space-y-3`}>
            <legend className="text-sm font-semibold text-foreground">Who is on camera?</legend>
            <p className="text-xs text-muted-foreground">Faces are shown in wide or medium shots only. Close-ups are always your product.</p>
            <div className="grid sm:grid-cols-3 gap-3">
              {([["own", "My own face", "Animated from a photo you upload"], ["ai_creator", "AI creator", "Clearly shown as an AI creator"], ["none", "No face", "Voice over your product shots"]] as const).map(([id, t, s]) => (
                <label key={id} className={`rounded-xl p-3 border-2 cursor-pointer ${face === id ? "border-foreground" : "border-border"}`}>
                  <input type="radio" name="va-face" className="sr-only" checked={face === id} onChange={() => setFace(id)} />
                  <div className="font-semibold text-sm text-foreground">{t}</div>
                  <div className="text-xs text-muted-foreground">{s}</div>
                </label>
              ))}
            </div>
            {face === "ai_creator" && (
              <select aria-label="AI creator" value={avatar} onChange={(e) => setAvatar(e.target.value)} className={input}>
                {AI_CREATORS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            )}
            {face === "own" && (
              <div className="space-y-2">
                <label htmlFor="va-face-file" className={label}>Your photo or short selfie clip</label>
                <input id="va-face-file" type="file" accept="image/*,video/*" className="w-full text-xs text-foreground"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) act(async () => setFacePath(await upload(f, "face"))); }} />
                {facePath && <p className="text-xs text-muted-foreground flex items-center gap-1"><Upload className="h-3 w-3" /> Uploaded</p>}
                <label className="flex gap-2 items-start text-sm text-foreground"><input type="checkbox" checked={faceOk} onChange={(e) => setFaceOk(e.target.checked)} className="mt-1" /> {FACE_CONSENT}</label>
              </div>
            )}
          </fieldset>
          <fieldset className={`${card} space-y-2`}>
            <legend className="text-sm font-semibold text-foreground">Voice</legend>
            <label className="flex gap-2 items-center text-sm text-foreground"><input type="radio" name="va-voice" checked={voice === "stock"} onChange={() => setVoice("stock")} /> Natural AI voice <span className="text-xs text-muted-foreground">· warm, clear, normal speed</span></label>
            <label className="flex gap-2 items-center text-sm text-foreground"><input type="radio" name="va-voice" checked={voice === "clone"} onChange={() => setVoice("clone")} /> Clone my voice</label>
            <label className="flex gap-2 items-center text-sm text-muted-foreground"><input type="radio" name="va-voice" disabled /> Record my own voice (coming soon)</label>
            {voice === "clone" && <label className="flex gap-2 items-start text-sm text-foreground"><input type="checkbox" checked={voiceOk} onChange={(e) => setVoiceOk(e.target.checked)} className="mt-1" /> {VOICE_CONSENT}</label>}
            <div className="flex items-center gap-3 pt-2 text-sm">
              <label htmlFor="va-music" className="font-medium text-foreground">Background music</label>
              <select id="va-music" value={music} onChange={(e) => setMusic(e.target.value as any)} className="px-3 py-2 rounded-xl bg-secondary border border-border text-sm">
                <option value="none">None</option><option value="soft">Soft</option>
              </select>
              <span className="text-xs text-muted-foreground">Captions are always on</span>
            </div>
          </fieldset>
          <div className="flex justify-end">
            <button onClick={submit} disabled={busy} className={primary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy ? "Writing your scripts…" : `Make my videos · uses ${items.filter((i) => i.picked).length} credit${items.filter((i) => i.picked).length === 1 ? "" : "s"}`}</button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          {["awaiting_approval", "queued", "rendering"].includes(run.status) && (
            <div className={`${card} text-sm text-foreground flex items-center gap-2`}>
              <Loader2 className="h-4 w-4 animate-spin" /> {run.status === "awaiting_approval" ? "Waiting for Curator District to start your videos." : "Your videos are being made. We'll show them here when they're ready."}
            </div>
          )}
          <div className="bg-foreground text-background rounded-xl px-4 py-2.5 text-sm inline-block">Nothing posts until you tap Post</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {items.filter((i) => i.status !== "pulled").map((i) => {
              const visible = ["ready", "approved", "posted"].includes(i.status) && i.video_url;
              return (
                <article key={i.id} className="bg-card border border-border rounded-2xl p-2.5 space-y-2">
                  {visible ? (
                    <video src={i.video_url} poster={i.cover_url || undefined} controls playsInline className="w-full aspect-[9/16] rounded-xl bg-secondary object-cover" />
                  ) : (
                    <div className="w-full aspect-[9/16] rounded-xl bg-secondary flex items-center justify-center text-xs text-muted-foreground">{STATUS_TEXT[i.status] || i.status}</div>
                  )}
                  <div className="flex justify-between items-center gap-1">
                    <span className="text-sm font-semibold text-foreground truncate">{i.card_text}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-secondary text-foreground shrink-0">{STATUS_TEXT[i.status] || i.status}</span>
                  </div>
                  {visible && (
                    <>
                      <label className="block text-xs text-muted-foreground">Caption
                        <textarea defaultValue={i.caption || ""} rows={3} disabled={i.status === "posted"}
                          onBlur={(e) => e.target.value !== (i.caption || "") && itemAction({ action: "edit_caption", item_id: i.id, caption: e.target.value }, "Caption saved")}
                          className="mt-1 w-full px-2 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground" />
                      </label>
                      {i.status === "ready" && (
                        <div className="flex flex-col gap-1.5">
                          <button disabled={busy} onClick={() => itemAction({ action: "approve", item_id: i.id })} className={`${primary} justify-center`}><Check className="h-4 w-4" /> Approve</button>
                          <button disabled={busy || i.remake_count >= 1} onClick={() => itemAction({ action: "remake", item_id: i.id }, "We'll make it again")} className={`${ghost} justify-center`}>
                            <RotateCcw className="h-3.5 w-3.5" /> Re-make · {i.remake_count >= 1 ? "none" : "1"} left
                          </button>
                        </div>
                      )}
                      {i.status === "approved" && (
                        <div className="flex flex-col gap-1.5">
                          <a href={i.video_url} download className={`${ghost} justify-center`}><Download className="h-3.5 w-3.5" /> Download</a>
                          <button disabled={busy} onClick={() => {
                            const url = window.prompt("Paste the link to your post (optional)") ?? "";
                            itemAction({ action: "mark_posted", item_id: i.id, posted_url: url }, "Marked as posted");
                          }} className={`${primary} justify-center`}>Post</button>
                        </div>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
          {["review", "done"].includes(run.status) && (
            <button onClick={() => { setRun(null); setProductId(""); setPhotoPaths([]); setPicks({}); setCustom(""); }} className={ghost}>Make videos for another product</button>
          )}
        </div>
      )}
    </div>
  );
}
