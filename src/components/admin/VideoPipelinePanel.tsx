// Multi-scene AI video pipeline:
// Trigger → Get product → AI script + scenes → Switch (HeyGen presenter /
// Omni-Seedance product scenes) → clip storage → stitch → captions →
// approval → publish to Instagram / TikTok / Facebook.
import { useState } from "react";
import SendToStudioButton from "./SendToStudioButton";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2, Wand2, Film, CheckCircle, AlertCircle, Send, Scissors, Play, Sparkles,
} from "lucide-react";
import { VIDEO_ENGINES, getEngine, type VideoEngineId } from "@/lib/videoEngines";
import { stitchVideos, editVideo, type TextOverlay } from "@/lib/videoEditor";
import { pushProductBackground } from "@/lib/zernioJobs";

type Scene = {
  index: number;
  type: "presenter" | "product";
  narration: string;
  visual_prompt: string;
  duration: number;
  engine: VideoEngineId;
  status: "pending" | "processing" | "ready" | "failed";
  message?: string;
  clip_url?: string | null;
};

type Plan = {
  script: string;
  caption?: string;
  aspect: string;
  resolution: string;
  scenes: Scene[];
};

interface Props {
  products: any[];
  platforms: string[];
  brief?: string;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const STEPS = [
  "Get product",
  "Script + scenes",
  "Render scenes",
  "Stitch",
  "Captions",
  "Approval",
  "Publish",
];

const VideoPipelinePanel = ({ products, platforms, brief }: Props) => {
  const { toast } = useToast();
  const [productId, setProductId] = useState("");
  const [sceneEngine, setSceneEngine] = useState<VideoEngineId>("omni");
  const [presenter, setPresenter] = useState(true);
  const [aspect, setAspect] = useState("9:16");
  const [resolution, setResolution] = useState("1080p");
  const [totalDuration, setTotalDuration] = useState(24);
  const [burnCaptions, setBurnCaptions] = useState(true);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [masterUrl, setMasterUrl] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);

  const product = products.find((p) => p.id === productId);
  const productEngines = VIDEO_ENGINES.filter((e) => !e.presenter);

  const call = async (body: any) => {
    const { data, error } = await supabase.functions.invoke("video-pipeline", {
      body: { product_id: productId, ...body },
    });
    if (error) throw new Error(error.message);
    if (!data?.success && data?.message) throw new Error(data.message);
    return data;
  };

  /* ---------------- 1. Script + scenes ---------------- */
  const generatePlan = async () => {
    if (!productId) { toast({ title: "Pick a product first", variant: "destructive" }); return; }
    setBusy(true); setMasterUrl(null); setApproved(false); setStep(1);
    setStatusText("Writing the script and breaking it into scenes…");
    try {
      const data = await call({
        action: "plan",
        scene_engine: sceneEngine,
        presenter,
        aspect_ratio: aspect,
        resolution,
        total_duration: totalDuration,
        brief,
      });
      setPlan(data.plan);
      setStatusText("Script ready — review the scenes, then render.");
      toast({ title: "✅ Script & scenes ready" });
    } catch (e: any) {
      setStatusText(e?.message || "Script generation failed");
      toast({ title: "Script failed", description: e?.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  /* ---------------- 2. Render every scene on its engine ---------------- */
  const renderScenes = async () => {
    if (!plan) return;
    setBusy(true); setStep(2);
    try {
      const next: Plan = { ...plan, scenes: plan.scenes.map((s) => ({ ...s })) };
      for (const scene of next.scenes) {
        if (scene.status === "ready" && scene.clip_url) continue;
        setStatusText(`Scene ${scene.index + 1}/${next.scenes.length} — ${getEngine(scene.engine).label} rendering…`);
        const started = await call({ action: "render_scene", index: scene.index });
        Object.assign(scene, started.scene);
        setPlan({ ...next });
        if (scene.status === "failed") continue;

        for (let i = 0; i < 90 && scene.status === "processing"; i++) {
          await wait(5000);
          const res = await call({ action: "scene_status", index: scene.index });
          Object.assign(scene, res.scene);
          setPlan({ ...next });
          setStatusText(
            `Scene ${scene.index + 1}/${next.scenes.length} — ${scene.message || "rendering…"}`,
          );
        }
      }
      const ready = next.scenes.filter((s) => s.status === "ready" && s.clip_url);
      if (!ready.length) throw new Error("No scene finished successfully.");
      setStatusText(`${ready.length}/${next.scenes.length} scenes stored. Ready to stitch.`);
      toast({ title: "🎬 Scenes rendered", description: `${ready.length} clips stored.` });
    } catch (e: any) {
      setStatusText(e?.message || "Scene rendering failed");
      toast({ title: "Rendering failed", description: e?.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  /* ---------------- 3-4. Stitch + captions ---------------- */
  const stitchAndCaption = async () => {
    if (!plan) return;
    const clips = plan.scenes.filter((s) => s.status === "ready" && s.clip_url).map((s) => s.clip_url!);
    if (!clips.length) { toast({ title: "No clips to stitch", variant: "destructive" }); return; }
    setBusy(true); setStep(3);
    try {
      const vertical = plan.aspect === "9:16";
      const width = vertical ? 720 : plan.aspect === "1:1" ? 720 : 1280;
      const height = vertical ? 1280 : plan.aspect === "1:1" ? 720 : 720;

      setStatusText("Stitching scenes into one master…");
      let blob = await stitchVideos({
        clipUrls: clips,
        width,
        height,
        onProgress: (p) => setStatusText(`Stitching… ${p}%`),
      });

      const total = plan.scenes
        .filter((s) => s.status === "ready" && s.clip_url)
        .reduce((sum, s) => sum + (s.duration || 6), 0);

      if (burnCaptions) {
        setStep(4);
        setStatusText("Burning captions…");
        let t = 0;
        const overlays: TextOverlay[] = [];
        for (const s of plan.scenes.filter((x) => x.status === "ready" && x.clip_url)) {
          const d = s.duration || 6;
          if (s.narration.trim()) {
            overlays.push({
              id: `s${s.index}`,
              text: s.narration.trim().slice(0, 90),
              xPct: 50,
              yPct: 84,
              fontSize: Math.round(height * 0.035),
              color: "#ffffff",
              bg: true,
              startSec: t,
              endSec: t + d,
            });
          }
          t += d;
        }
        if (overlays.length) {
          const tmpUrl = URL.createObjectURL(blob);
          blob = await editVideo({
            videoUrl: tmpUrl,
            videoWidth: width,
            videoHeight: height,
            videoDurationSec: total,
            startSec: 0,
            endSec: total,
            overlays,
            onProgress: (p) => setStatusText(`Captions… ${p}%`),
          });
          URL.revokeObjectURL(tmpUrl);
        }
      }

      setStatusText("Uploading master…");
      const path = `pipeline/${productId}/master-${Date.now()}.mp4`;
      const up = await supabase.storage.from("ad-videos").upload(path, blob, {
        contentType: "video/mp4", upsert: true,
      });
      if (up.error) throw up.error;
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(path);
      setMasterUrl(pub.publicUrl);
      setStep(5);
      setStatusText("Master ready — review and approve.");
      toast({ title: "✅ Master video ready" });
    } catch (e: any) {
      setStatusText(e?.message || "Stitching failed");
      toast({ title: "Stitch failed", description: e?.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  /* ---------------- 5. Approval ---------------- */
  const approve = async () => {
    if (!masterUrl) return;
    setBusy(true);
    try {
      await call({ action: "save_final", video_url: masterUrl, approved: true });
      setApproved(true);
      setStep(6);
      setStatusText("Approved — ready to publish.");
      toast({ title: "✅ Approved", description: "Saved as this product's ad video." });
    } catch (e: any) {
      toast({ title: "Approval failed", description: e?.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  /* ---------------- 6. Publish ---------------- */
  const publish = () => {
    if (!product || !approved) return;
    pushProductBackground({
      product,
      platforms: platforms as any,
      igStyle: "ai_video",
      igFormat: "reel",
      customCaption: plan?.caption || undefined,
    });

    toast({ title: "🚀 Publishing", description: `Queued for ${platforms.join(", ")}.` });
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 space-y-4">
      <div className="flex items-center gap-2">
        <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center">
          <Wand2 className="h-4 w-4 text-primary-foreground" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-foreground">Multi-scene video pipeline</h3>
          <p className="text-[11px] text-muted-foreground">
            Script → presenter (HeyGen) + product scenes (Omni / Seedance) → stitch → captions → approval → publish
          </p>
        </div>
      </div>

      {/* Flow steps */}
      <div className="flex flex-wrap gap-1.5">
        {STEPS.map((s, i) => (
          <span
            key={s}
            className={`text-[10px] px-2 py-1 rounded-full border font-semibold ${
 i < step ? "border-deal-green/40 bg-deal-green/10 text-deal-green"
              : i === step ? "border-primary bg-primary/10 text-primary"
              : "border-border bg-background text-muted-foreground"
            }`}
          >
            {i + 1}. {s}
          </span>
        ))}
      </div>

      {/* Config */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Product</label>
          <select
            value={productId}
            onChange={(e) => { setProductId(e.target.value); setPlan(null); setStep(0); setMasterUrl(null); }}
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
          >
            <option value="">Select a product…</option>
            {products.slice(0, 300).map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Product-scene engine</label>
          <select
            value={sceneEngine}
            onChange={(e) => setSceneEngine(e.target.value as VideoEngineId)}
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
          >
            {productEngines.map((e) => (
              <option key={e.id} value={e.id}>{e.label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Aspect ratio</label>
          <select value={aspect} onChange={(e) => setAspect(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground">
            {getEngine(sceneEngine).aspects.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Quality</label>
          <select value={resolution} onChange={(e) => setResolution(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground">
            {getEngine(sceneEngine).resolutions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Target length (seconds)</label>
          <input
            type="number" min={8} max={90} value={totalDuration}
            onChange={(e) => setTotalDuration(Number(e.target.value) || 24)}
            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
          />
        </div>
        <div className="flex items-end gap-4">
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input type="checkbox" checked={presenter} onChange={(e) => setPresenter(e.target.checked)} />
            HeyGen presenter scenes
          </label>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input type="checkbox" checked={burnCaptions} onChange={(e) => setBurnCaptions(e.target.checked)} />
            Burn captions
          </label>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        <button onClick={generatePlan} disabled={busy || !productId}
          className="px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
          {busy && step === 1 ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          Generate script & scenes
        </button>
        <button onClick={renderScenes} disabled={busy || !plan}
          className="px-3 py-2 rounded-xl bg-secondary border border-border text-xs font-semibold text-foreground disabled:opacity-50 inline-flex items-center gap-1.5">
          {busy && step === 2 ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
          Render scenes
        </button>
        <button onClick={stitchAndCaption} disabled={busy || !plan}
          className="px-3 py-2 rounded-xl bg-secondary border border-border text-xs font-semibold text-foreground disabled:opacity-50 inline-flex items-center gap-1.5">
          {busy && (step === 3 || step === 4) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Scissors className="h-3.5 w-3.5" />}
          Stitch + captions
        </button>
        <button onClick={approve} disabled={busy || !masterUrl || approved}
          className="px-3 py-2 rounded-xl bg-deal-green/15 text-deal-green border border-deal-green/30 text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
          <CheckCircle className="h-3.5 w-3.5" /> {approved ? "Approved" : "Approve"}
        </button>
        <button onClick={publish} disabled={!approved || !platforms.length}
          className="px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
          <Send className="h-3.5 w-3.5" /> Publish
        </button>
        <SendToStudioButton productId={productId} aspect={aspect} />
      </div>

      {statusText && (
        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <AlertCircle className="h-3 w-3" />} {statusText}
        </div>
      )}

      {/* Scenes */}
      {plan && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-foreground">Scene plan</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {plan.scenes.map((s) => (
              <div key={s.index} className="rounded-xl border border-border bg-background p-3 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary text-muted-foreground font-semibold uppercase">
                    {s.type}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{getEngine(s.engine).label} · {s.duration}s</span>
                  <span className={`ml-auto text-[10px] font-semibold ${
 s.status === "ready" ? "text-deal-green" : s.status === "failed" ? "text-destructive" : "text-muted-foreground"
                  }`}>{s.status}</span>
                </div>
                <p className="text-[11px] text-foreground leading-snug line-clamp-2">{s.narration}</p>
                <p className="text-[10px] text-muted-foreground leading-snug line-clamp-2">{s.visual_prompt}</p>
                {s.clip_url && (
                  <video src={s.clip_url} controls className="w-full rounded-lg bg-foreground mt-1" />
                )}
                {s.status === "failed" && s.message && (
                  <p className="text-[10px] text-destructive">{s.message}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {masterUrl && (
        <div className="space-y-1">
          <div className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
            <Play className="h-3 w-3" /> Master video
          </div>
          <video src={masterUrl} controls className="w-full max-w-xs rounded-xl bg-foreground border border-border" />
        </div>
      )}
    </div>
  );
};

export default VideoPipelinePanel;
