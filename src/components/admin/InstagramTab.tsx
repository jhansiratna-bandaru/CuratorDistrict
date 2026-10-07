import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useProducts } from "@/hooks/useData";
import {
  Loader2, Instagram, Facebook, Film, Image as ImageIcon, Send,
  CheckCircle, AlertCircle, Wand2, Eye, RefreshCw, Sparkles, X, Music, Scissors, Upload,
} from "lucide-react";
import {
  ensureNotifPermission, pushProductBackground,
} from "@/lib/zernioJobs";
import MusicTagModal from "./MusicTagModal";
import VideoEditModal from "./VideoEditModal";
import { Progress } from "@/components/ui/progress";
import { muxAudioOverVideo } from "@/lib/audioMuxer";
import { VIDEO_ENGINES, getEngine, clampToEngine, type VideoEngineId } from "@/lib/videoEngines";
import VideoPipelinePanel from "./VideoPipelinePanel";
import { loadSocialStudioConfig, saveSocialStudioConfig } from "@/lib/socialPostConfig";


type IgFormat = "reel" | "story" | "carousel" | "static";
type SocialPlatform = "instagram" | "facebook" | "tiktok";
type VideoDuration = number;
type AudioMode = "voiceover" | "music";
type MusicStyle = "upbeat-pop" | "cinematic" | "lofi" | "luxury" | "electronic";
type VideoStyle = "premium-studio" | "lifestyle-warm" | "luxury-dark" | "tech-futuristic" | "ugc-handheld" | "vibrant-pop" | "minimal-clean";


const VIDEO_STYLES: { id: VideoStyle; label: string; desc: string }[] = [
  { id: "premium-studio", label: "Premium Studio", desc: "Glossy DTC / Apple feel" },
  { id: "lifestyle-warm", label: "Warm Lifestyle", desc: "Cozy, golden-hour real world" },
  { id: "luxury-dark", label: "Luxury Dark", desc: "Moody black & gold" },
  { id: "tech-futuristic", label: "Tech Futuristic", desc: "Neon rim, sleek launch vibe" },
  { id: "ugc-handheld", label: "UGC Handheld", desc: "Real creator review feel" },
  { id: "vibrant-pop", label: "Vibrant Pop", desc: "Bold colors, snappy cuts" },
  { id: "minimal-clean", label: "Minimal Clean", desc: "White infinity, editorial" },
];

const FORMATS: { id: IgFormat; label: string; desc: string; icon: any }[] = [
  { id: "reel", label: "Reel", desc: "9:16 cinematic video", icon: Film },
  { id: "story", label: "Story", desc: "9:16 vertical clip", icon: Sparkles },
  { id: "carousel", label: "Post (5 slides)", desc: "Hero + features + CTA", icon: ImageIcon },
  { id: "static", label: "Static image", desc: "Product image only", icon: ImageIcon },
];

const PLATFORMS: { id: SocialPlatform; name: string; icon: any; accent: string }[] = [
  { id: "instagram", name: "Instagram", icon: Instagram, accent: "text-pink-500" },
  { id: "facebook", name: "Facebook", icon: Facebook, accent: "text-blue-600" },
  { id: "tiktok", name: "TikTok", icon: Film, accent: "text-foreground" },
];

interface PreviewState {
  videoUrl?: string;
  slides?: string[];
  status: "idle" | "generating" | "ready" | "failed";
  message?: string;
  musicTitle?: string;
  progress?: number;
}

// Questionnaire options that the AI uses to assemble a tailored video prompt.
const SCENE_OPTIONS = ["Studio backdrop", "Lifestyle / in-use", "Outdoor natural", "Minimal white", "Luxury dark room", "Tech desk setup", "Kitchen counter", "Bedroom warm light"];
const MOTION_OPTIONS = ["Slow dolly-in", "360° orbit", "Top-down reveal", "Handheld follow", "Push & rotate", "Static hero zoom", "Parallax pan"];
const MOOD_OPTIONS = ["Premium & glossy", "Warm & cozy", "Energetic & bold", "Calm & elegant", "Futuristic neon", "Playful & vibrant", "Cinematic moody"];
const ACTION_OPTIONS = ["Unbox / reveal", "Showcase rotating", "Hands using product", "Pour / sprinkle", "Light glints across surface", "Product appears with sparkle"];

type Brief = {
  hook: string;
  tone: string;
  audience: string;
  sellingPoints: string;
  cta: string;
  hashtags: string;
  mentionPrice: boolean;
  mentionDiscount: boolean;
  urgency: string;
};

const HOOK_OPTIONS = ["Question", "Bold claim", "Price drop", "Curiosity gap", "Trend hijack", "Problem→solution"];
const TONE_OPTIONS = ["Friendly", "Premium", "Funny", "Hype", "Authoritative", "Minimal"];
const URGENCY_OPTIONS = ["None", "Limited stock", "Today only", "Lightning deal", "Ends soon"];

const DEFAULT_BRIEF: Brief = {
  hook: "Bold claim",
  tone: "Hype",
  audience: "Gen-Z & millennial deal hunters",
  sellingPoints: "",
  cta: "Tap the link in bio to grab it",
  hashtags: "#deal #amazonfinds #musthave",
  mentionPrice: true,
  mentionDiscount: true,
  urgency: "Limited stock",
};

const InstagramTab = () => {
  const { toast } = useToast();
  const { data: products } = useProducts();

  const [format, setFormat] = useState<IgFormat>("reel");
  const [selectedPlatforms, setSelectedPlatforms] = useState<Set<SocialPlatform>>(new Set(["instagram"]));
  const [engineId, setEngineId] = useState<VideoEngineId>("seedance-2");
  const engine = getEngine(engineId);
  const [duration, setDuration] = useState<VideoDuration>(engine.durations[0]);
  const [resolution, setResolution] = useState<string>(engine.resolutions[engine.resolutions.length - 1]);
  const [aspect, setAspect] = useState<string>("9:16");
  const [audioMode, setAudioMode] = useState<AudioMode>("voiceover");
  const [musicStyle, setMusicStyle] = useState<MusicStyle>("upbeat-pop");
  const [videoStyle, setVideoStyle] = useState<VideoStyle>("premium-studio");

  // Keep duration / quality / ratio inside the selected engine's capabilities.
  useEffect(() => {
    setDuration((d) => clampToEngine(d, engine.durations, engine.durations[0]));
    setResolution((r) => clampToEngine(r, engine.resolutions, engine.resolutions[engine.resolutions.length - 1]));
    setAspect((a) => clampToEngine(a, engine.aspects, engine.aspects[0]));
  }, [engineId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sub-page: product posting vs saved configuration
  const [view, setView] = useState<"posts" | "config">("posts");
  const [savingCfg, setSavingCfg] = useState(false);





  const [search, setSearch] = useState("");
  const [previews, setPreviews] = useState<Record<string, PreviewState>>({});
  const [pushing, setPushing] = useState<Record<string, boolean>>({});
  const [connected, setConnected] = useState<Record<SocialPlatform, boolean>>({
    instagram: false, facebook: false, tiktok: false,
  });

  // Campaign brief — drives prompts + captions
  const [brief, setBrief] = useState<Brief>(() => {
    try {
      const raw = localStorage.getItem("ig_campaign_brief");
      if (raw) return { ...DEFAULT_BRIEF, ...JSON.parse(raw) };
    } catch {}
    return DEFAULT_BRIEF;
  });
  const [briefOpen, setBriefOpen] = useState(true);
  useEffect(() => {
    try { localStorage.setItem("ig_campaign_brief", JSON.stringify(brief)); } catch {}
  }, [brief]);
  const updateBrief = (patch: Partial<Brief>) => setBrief((b) => ({ ...b, ...patch }));

  // Load the saved studio configuration once — no need to re-pick every time.
  useEffect(() => {
    loadSocialStudioConfig().then((c) => {
      setFormat(c.format as IgFormat);
      setSelectedPlatforms(new Set((c.platforms?.length ? c.platforms : ["instagram"]) as SocialPlatform[]));
      setEngineId(c.engineId as VideoEngineId);
      const eng = getEngine(c.engineId as VideoEngineId);
      setDuration(clampToEngine(c.duration, eng.durations, eng.durations[0]));
      setResolution(clampToEngine(c.resolution, eng.resolutions, eng.resolutions[eng.resolutions.length - 1]));
      setAspect(clampToEngine(c.aspect, eng.aspects, eng.aspects[0]));
      setAudioMode(c.audioMode as AudioMode);
      setMusicStyle(c.musicStyle as MusicStyle);
      setVideoStyle(c.videoStyle as VideoStyle);
      if (c.brief && Object.keys(c.brief).length) setBrief((b) => ({ ...b, ...(c.brief as Partial<Brief>) }));
    });
  }, []);

  const saveStudioConfig = async () => {
    setSavingCfg(true);
    try {
      await saveSocialStudioConfig({
        format,
        platforms: Array.from(selectedPlatforms),
        engineId,
        duration,
        resolution,
        aspect,
        audioMode,
        musicStyle,
        videoStyle,
        brief,
      });
      toast({ title: "Configuration saved", description: "These settings are applied to every new post." });
      setView("posts");
    } catch (e: any) {
      toast({ title: "Could not save", description: e?.message || "Try again", variant: "destructive" });
    } finally {
      setSavingCfg(false);
    }
  };



  const briefSummary = (product: any) => {
    const price = product?.platform_listings?.[0]?.price;
    const orig = product?.platform_listings?.[0]?.original_price;
    const discount = price && orig && orig > price ? Math.round(((orig - price) / orig) * 100) : null;
    const cat = product?.categories?.name || "";
    const bits: string[] = [];
    bits.push(`Hook style: ${brief.hook}.`);
    bits.push(`Tone: ${brief.tone}.`);
    if (brief.audience) bits.push(`Audience: ${brief.audience}.`);
    if (brief.sellingPoints) bits.push(`Highlight: ${brief.sellingPoints}.`);
    if (brief.mentionPrice && price) bits.push(`Mention price $${Number(price).toFixed(2)}.`);
    if (brief.mentionDiscount && discount) bits.push(`Mention ${discount}% off.`);
    if (brief.urgency && brief.urgency !== "None") bits.push(`Urgency: ${brief.urgency}.`);
    if (brief.cta) bits.push(`CTA: ${brief.cta}.`);
    if (brief.hashtags) bits.push(`Hashtags: ${brief.hashtags}.`);
    if (cat) bits.push(`Category: ${cat}.`);
    return bits.join(" ");
  };

  // Per-product custom video prompts
  const [customPrompts, setCustomPrompts] = useState<Record<string, string>>({});

  // Music tagging modal
  const [musicModal, setMusicModal] = useState<{ product: any; videoUrl: string } | null>(null);
  // Video edit modal
  const [editModal, setEditModal] = useState<{ product: any; videoUrl: string } | null>(null);

  // Caption editor modal
  const [captionModal, setCaptionModal] = useState<{ product: any; caption: string; instruction: string; loading: boolean } | null>(null);

  // Video prompt editor modal
  const [promptModal, setPromptModal] = useState<{
    product: any; prompt: string; instruction: string; loading: boolean;
    scene: string; motion: string; mood: string; action: string; highlight: string;
  } | null>(null);

  const togglePlatform = (id: SocialPlatform) => {
    setSelectedPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      if (next.size === 0) next.add(id); // never empty
      return next;
    });
  };
  const platformsArray = Array.from(selectedPlatforms);
  const previewPlatform: SocialPlatform = platformsArray[0] || "instagram";
  const allConnected = platformsArray.every((p) => connected[p]);
  const anyConnected = platformsArray.some((p) => connected[p]);

  // (Video engine is fully managed — no model picker needed.)

  // Load connection status from zernio settings + cached previews
  useEffect(() => {
    (async () => {
      const { data } = await supabase.functions.invoke("zernio-push", {
        body: { action: "get_settings" },
      });
      if (data?.settings) {
        setConnected({
          instagram: !!data.settings.instagram?.account_id,
          facebook: !!data.settings.facebook?.account_id,
          tiktok: !!data.settings.tiktok?.account_id,
        });
      }
    })();
  }, []);

  // When product list / format changes, hydrate cached previews
  useEffect(() => {
    if (!products?.length) return;
    (async () => {
      const ids = products.slice(0, 30).map((p: any) => p.id);
      const next: Record<string, PreviewState> = {};

      if (format === "reel" || format === "story") {
        const { data: vids } = await supabase
          .from("product_ad_videos")
          .select("product_id, video_url, status, music_track_id")
          .in("product_id", ids);
        const trackIds = Array.from(new Set((vids || []).map((v: any) => v.music_track_id).filter(Boolean)));
        const titleMap: Record<string, string> = {};
        if (trackIds.length) {
          const { data: tracks } = await supabase.from("music_tracks").select("id, title").in("id", trackIds);
          (tracks || []).forEach((t: any) => { titleMap[t.id] = t.title; });
        }
        const resumeIds: string[] = [];
        (vids || []).forEach((v: any) => {
          if (v.status === "ready" && v.video_url) {
            next[v.product_id] = {
              videoUrl: v.video_url,
              status: "ready",
              musicTitle: v.music_track_id ? titleMap[v.music_track_id] : undefined,
            };
          } else if (v.status === "processing") {
            next[v.product_id] = {
              status: "generating",
              message: "Resuming generation…",
              progress: 15,
            };
            resumeIds.push(v.product_id);
          }
        });
        // Resume polling for any in-flight generations
        resumeIds.forEach((pid) => {
          const product = products.find((p: any) => p.id === pid);
          if (product) pollKlingStatus(product);
        });
      } else if (format === "carousel") {
        const keys = ids.map((id) => `ig_carousel_${id}`);
        const { data: rows } = await supabase
          .from("admin_settings")
          .select("key, value")
          .in("key", keys);
        (rows || []).forEach((r: any) => {
          const pid = String(r.key).replace("ig_carousel_", "");
          try {
            const slides = JSON.parse(r.value);
            if (Array.isArray(slides) && slides.length >= 2) {
              next[pid] = { slides, status: "ready" };
            }
          } catch {}
        });
      }
      setPreviews(next);
    })();
  }, [products, format]);

  const filtered = useMemo(() => {
    const list = products || [];
    if (!search.trim()) return list.slice(0, 50);
    const q = search.toLowerCase();
    return list.filter((p: any) => p.title?.toLowerCase().includes(q)).slice(0, 50);
  }, [products, search]);

  const setPreview = (id: string, patch: Partial<PreviewState>) =>
    setPreviews((prev) => ({ ...prev, [id]: { ...(prev[id] || { status: "idle" }), ...patch } }));

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  // Manual video upload — admin uploads a video file and we save it as the
  // product's ad video so it's ready to push to social platforms.
  const handleManualVideoUpload = async (product: any, file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      toast({ title: "Pick a video file", description: "MP4, MOV or WebM.", variant: "destructive" });
      return;
    }
    const id = product.id;
    setPreview(id, { status: "generating", message: "Uploading video…", progress: 30 });
    try {
      const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
      const path = `${id}/manual-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("ad-videos")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(path);
      const videoUrl = pub.publicUrl;

      // Upsert into product_ad_videos (delete then insert keeps it simple — no unique constraint required)
      await supabase.from("product_ad_videos").delete().eq("product_id", id);
      const { error: insErr } = await supabase.from("product_ad_videos").insert({
        product_id: id,
        video_url: videoUrl,
        original_video_url: videoUrl,
        status: "ready",
        model: "manual-upload",
        aspect_ratio: "9:16",
      });
      if (insErr) throw insErr;

      setPreview(id, { status: "ready", videoUrl, message: undefined, progress: 100 });
      toast({ title: "✅ Video uploaded", description: `${product.title} — ready to push.` });
    } catch (e: any) {
      setPreview(id, { status: "failed", message: e?.message || "Upload failed" });
      toast({ title: "Upload failed", description: e?.message || "Try again.", variant: "destructive" });
    }
  };


  // Kling produces silent video. Auto-mux a music track so the post has audio.
  const attachAutoMusic = async (product: any, videoUrl: string) => {
    const id = product.id;
    try {
      // Skip if this video already has music
      const { data: existing } = await supabase
        .from("product_ad_videos")
        .select("music_track_id, original_video_url")
        .eq("product_id", id)
        .maybeSingle();
      if (existing?.music_track_id) return;

      // Pick a track matching the chosen style; fall back to any track
      let { data: tracks } = await supabase
        .from("music_tracks")
        .select("id, title, audio_url, tags")
        .contains("tags", [musicStyle])
        .limit(1);
      if (!tracks?.length) {
        const { data: any } = await supabase
          .from("music_tracks")
          .select("id, title, audio_url, tags")
          .limit(1);
        tracks = any || [];
      }
      const track = tracks?.[0];
      if (!track?.audio_url) {
        toast({
          title: "No music tracks available",
          description: "Add tracks in Admin → Music to auto-attach audio.",
        });
        return;
      }

      setPreview(id, { status: "generating", message: "Adding music…", progress: 96 });

      const { blob } = await muxAudioOverVideo(videoUrl, track.audio_url);
      const path = `kling/${id}-music-${Date.now()}.mp4`;
      const up = await supabase.storage
        .from("ad-videos")
        .upload(path, blob, { contentType: "video/mp4", upsert: true });
      if (up.error) throw up.error;
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(path);

      await supabase
        .from("product_ad_videos")
        .update({
          video_url: pub.publicUrl,
          original_video_url: existing?.original_video_url || videoUrl,
          music_track_id: track.id,
          music_audio_url: track.audio_url,
        })
        .eq("product_id", id);

      setPreview(id, {
        status: "ready",
        videoUrl: pub.publicUrl,
        musicTitle: track.title,
        message: undefined,
      });
    } catch (e: any) {
      console.warn("Auto music failed:", e);
      // Keep the silent video — user can still tag music manually.
      toast({
        title: "Couldn't auto-add music",
        description: "Use the 'Tag music' button to add audio manually.",
      });
    }
  };

  const pollKlingStatus = async (product: any) => {
    const id = product.id;
    for (let attempt = 0; attempt < 45; attempt += 1) {
      await wait(4000);

      const { data, error } = await supabase.functions.invoke("generate-kling-video", {
        body: { action: "status", product_id: id },
      });

      if (error || !data?.success) {
        const msg = data?.message || error?.message || "Video generation failed";
        setPreview(id, { status: "failed", message: msg });
        toast({ title: "Video failed", description: msg, variant: "destructive" });
        return false;
      }

      if (data.status === "ready" && data.video_url) {
        setPreview(id, { status: "ready", videoUrl: data.video_url, message: undefined });
        toast({ title: "✅ Reel ready", description: product.title });
        if (format === "reel" || format === "story") {
          await attachAutoMusic(product, data.video_url);
        }
        return true;
      }

      if (data.status === "failed") {
        const msg = data.message || "Video generation failed";
        setPreview(id, { status: "failed", message: msg });
        toast({ title: "Video failed", description: msg, variant: "destructive" });
        return false;
      }

      setPreview(id, {
        status: "generating",
        message: data.message || "Generating cinematic video…",
        progress: Math.min(95, 15 + attempt * 2),
      });
    }

    setPreview(id, { status: "failed", message: "Generation is taking longer than expected. Try again in a moment." });
    toast({ title: "Video still processing", description: "Please try again in a moment.", variant: "destructive" });
    return false;
  };

  const generatePreview = async (product: any, customPrompt?: string) => {
    const id = product.id;
    setPreview(id, { status: "generating", message: "Starting…" });

    try {
      if (format === "static") {
        setPreview(id, { status: "ready", videoUrl: product.image_url });
        return;
      }

      if (format === "carousel") {
        setPreview(id, { status: "generating", message: "Rendering 5 slides…" });
        const { data } = await supabase.functions.invoke("generate-ig-carousel", {
          body: { action: "generate", product_id: id },
        });
        if (data?.success && Array.isArray(data.slides) && data.slides.length >= 2) {
          setPreview(id, { status: "ready", slides: data.slides });
          toast({ title: "✅ Carousel ready", description: "Preview below — push when ready." });
        } else {
          setPreview(id, { status: "failed", message: data?.message || "Failed" });
          toast({ title: "Carousel failed", description: data?.message, variant: "destructive" });
        }
        return;
      }

      // reel / story → AI video engine (image-to-video, 9:16)
      setPreview(id, { status: "generating", message: "Generating cinematic video… starting job" });
      const { data, error } = await supabase.functions.invoke("generate-kling-video", {
        body: {
          product_id: id,
          prompt: customPrompt,
          engine: engineId,
          duration,
          resolution,
          aspect_ratio: aspect,
          generate_audio: audioMode !== "music",
          force: true,
        },
      });

      if (error || !data?.success) {
        const msg = data?.message || error?.message || "Video generation failed";
        setPreview(id, { status: "failed", message: msg });
        toast({
          title: "Video failed",
          description: msg,
          variant: "destructive",
        });
        return;
      }

      if (data.status === "ready" && data.video_url) {
        setPreview(id, { status: "ready", videoUrl: data.video_url, message: undefined });
        toast({ title: "✅ Reel ready", description: product.title });
        await attachAutoMusic(product, data.video_url);
        return;
      }

      setPreview(id, {
        status: "generating",
        message: data.message || "Generating cinematic video… this can take a couple of minutes",
      });
      await pollKlingStatus(product);
    } catch (e: any) {
      setPreview(id, { status: "failed", message: e?.message || "Error" });
      toast({ title: "Generate failed", description: e?.message, variant: "destructive" });
    }
  };

  const buildDefaultPrompt = (product: any) => {
    const styleMap: Record<VideoStyle, string> = {
      "premium-studio": "Premium studio lighting, glossy DTC / Apple feel, clean product focus",
      "lifestyle-warm": "Warm golden-hour lifestyle, cozy real-world setting, soft natural light",
      "luxury-dark": "Moody luxury dark aesthetic, black and gold tones, dramatic rim lighting",
      "tech-futuristic": "Neon rim lighting, sleek futuristic tech vibe, holographic accents",
      "ugc-handheld": "Authentic UGC handheld camera feel, real creator review, natural motion",
      "vibrant-pop": "Bold vibrant pop colors, energetic snappy motion, high saturation",
      "minimal-clean": "Minimal clean white infinity background, editorial composition, soft shadows",
    };
    const styleDesc = styleMap[videoStyle] || styleMap["premium-studio"];
    const price = product?.platform_listings?.[0]?.price;
    const orig = product?.platform_listings?.[0]?.original_price;
    const discount = price && orig && orig > price ? Math.round(((orig - price) / orig) * 100) : null;
    const briefBits: string[] = [];
    if (brief.sellingPoints) briefBits.push(`Showcase: ${brief.sellingPoints}.`);
    if (brief.mentionDiscount && discount) briefBits.push(`Emphasize ${discount}% off deal energy.`);
    if (brief.mentionPrice && price) briefBits.push(`Hint price tag $${Number(price).toFixed(2)}.`);
    if (brief.urgency && brief.urgency !== "None") briefBits.push(`${brief.urgency} urgency cue.`);
    briefBits.push(`Tone: ${brief.tone}. Audience: ${brief.audience || "deal hunters"}.`);
    return `Cinematic product showcase of ${product.title || ""}. ${styleDesc}. ${briefBits.join(" ")} Smooth slow camera dolly-in, premium commercial advertisement, vivid true-to-life colors, sharp focus, 9:16 vertical reel.`;
  };


  const openPromptEditor = (product: any) => {
    const saved = customPrompts[product.id];
    setPromptModal({
      product,
      prompt: saved || buildDefaultPrompt(product),
      instruction: "",
      loading: false,
      scene: SCENE_OPTIONS[0],
      motion: MOTION_OPTIONS[0],
      mood: MOOD_OPTIONS[0],
      action: ACTION_OPTIONS[0],
      highlight: "",
    });
  };

  // Build a brand-new prompt from the questionnaire answers using AI.
  const aiBuildFromQuestionnaire = async () => {
    if (!promptModal) return;
    setPromptModal({ ...promptModal, loading: true });
    const answers = [
      `Scene / setting: ${promptModal.scene}.`,
      `Camera motion: ${promptModal.motion}.`,
      `Mood: ${promptModal.mood}.`,
      `Key action: ${promptModal.action}.`,
      promptModal.highlight ? `Must highlight: ${promptModal.highlight}.` : "",
      promptModal.instruction ? `Extra direction: ${promptModal.instruction}.` : "",
    ].filter(Boolean).join(" ");
    try {
      const { data } = await supabase.functions.invoke("ai-rewrite-product", {
        body: {
          mode: "video_prompt",
          title: promptModal.product.title,
          description: promptModal.product.description,
          category: promptModal.product.categories?.name || "",
          tone: videoStyle,
          instruction: `Build a fresh cinematic 9:16 product video prompt. Follow these requirements exactly: ${answers}`,
        },
      });
      if (data?.result) {
        setPromptModal({ ...promptModal, prompt: data.result, loading: false });
        toast({ title: "✨ Prompt built from your answers" });
      } else {
        setPromptModal({ ...promptModal, loading: false });
        toast({ title: "Prompt build failed", description: data?.error, variant: "destructive" });
      }
    } catch (e: any) {
      setPromptModal({ ...promptModal, loading: false });
      toast({ title: "Error", description: e?.message, variant: "destructive" });
    }
  };


  const aiRewritePrompt = async () => {
    if (!promptModal) return;
    setPromptModal({ ...promptModal, loading: true });
    try {
      const { data } = await supabase.functions.invoke("ai-rewrite-product", {
        body: {
          mode: "video_prompt",
          title: promptModal.product.title,
          description: promptModal.product.description,
          category: promptModal.product.categories?.name || "",
          tone: videoStyle,
          currentPrompt: promptModal.prompt,
          instruction: promptModal.instruction || "Make it more cinematic and engaging",
        },
      });
      if (data?.result) {
        setPromptModal({ ...promptModal, prompt: data.result, loading: false });
        toast({ title: "✨ Prompt rewritten" });
      } else {
        setPromptModal({ ...promptModal, loading: false });
        toast({ title: "Prompt rewrite failed", description: data?.error, variant: "destructive" });
      }
    } catch (e: any) {
      setPromptModal({ ...promptModal, loading: false });
      toast({ title: "Error", description: e?.message, variant: "destructive" });
    }
  };

  const savePromptAndGenerate = () => {
    if (!promptModal) return;
    const { product, prompt } = promptModal;
    setCustomPrompts((prev) => ({ ...prev, [product.id]: prompt }));
    setPromptModal(null);
    generatePreview(product, prompt);
  };

  // Open caption editor — fetch the default caption that would be posted.
  const openCaptionEditor = async (product: any) => {
    if (!anyConnected) {
      toast({ title: `No platform connected`, description: "Connect at least one platform in the Zernio tab first.", variant: "destructive" });
      return;
    }
    const state = previews[product.id];
    if (!state || state.status !== "ready") {
      toast({ title: "Generate the preview first", description: "Hit Generate Preview to render the media before pushing.", variant: "destructive" });
      return;
    }
    setCaptionModal({ product, caption: "", instruction: "", loading: true });
    try {
      const briefText = briefSummary(product);
      const { data } = await supabase.functions.invoke("zernio-push", {
        body: {
          action: "preview_caption",
          product_id: product.id,
          platform: previewPlatform,
          ig_format: format,
          ai_instruction: `Follow this campaign brief: ${briefText}`,
        },
      });

      if (data?.success && data.caption) {
        setCaptionModal({ product, caption: data.caption, instruction: "", loading: false });
      } else {
        toast({ title: "Could not load caption", description: data?.message, variant: "destructive" });
        setCaptionModal(null);
      }
    } catch (e: any) {
      toast({ title: "Error", description: e?.message, variant: "destructive" });
      setCaptionModal(null);
    }
  };

  const aiRewriteCaption = async () => {
    if (!captionModal) return;
    setCaptionModal({ ...captionModal, loading: true });
    try {
      const { data } = await supabase.functions.invoke("zernio-push", {
        body: {
          action: "preview_caption",
          product_id: captionModal.product.id,
          platform: previewPlatform,
          ig_format: format,
          current_caption: captionModal.caption,
          ai_instruction: `${captionModal.instruction || "Polish and make more engaging"}. Campaign brief: ${briefSummary(captionModal.product)}`,
        },

      });
      if (data?.success && data.caption) {
        setCaptionModal({ ...captionModal, caption: data.caption, loading: false });
         toast({ title: "✨ Rewritten" });
      } else {
        setCaptionModal({ ...captionModal, loading: false });
         toast({ title: "Rewrite failed", description: data?.message, variant: "destructive" });
      }
    } catch (e: any) {
      setCaptionModal({ ...captionModal, loading: false });
      toast({ title: "Error", description: e?.message, variant: "destructive" });
    }
  };

  const confirmPush = async () => {
    if (!captionModal) return;
    const { product, caption } = captionModal;
    setCaptionModal(null);
    setPushing((prev) => ({ ...prev, [product.id]: true }));
    await ensureNotifPermission();
    const targets = platformsArray.filter((p) => connected[p]);
    pushProductBackground({
      product,
      platforms: targets,
      igStyle: format === "static" ? "static" : "ai_video",
      igFormat: format,
      customCaption: caption,
    });
    toast({ title: "🚀 Push started", description: `Posting to ${targets.join(", ")}. Track progress in the Zernio → History tab.` });
    setTimeout(() => setPushing((prev) => ({ ...prev, [product.id]: false })), 2500);
  };

  const renderPreview = (product: any) => {
    const state = previews[product.id];
    if (!state) {
      return (
        <div className="aspect-[9/16] max-h-72 rounded-lg bg-secondary/40 border border-dashed border-border flex items-center justify-center text-xs text-muted-foreground">
          No preview yet
        </div>
      );
    }
    if (state.status === "generating") {
      const pct = typeof state.progress === "number" ? state.progress : 10;
      return (
        <div className="aspect-[9/16] max-h-72 rounded-lg bg-secondary/40 border border-border flex flex-col items-center justify-center gap-3 p-4 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-[11px] text-muted-foreground">{state.message || "Generating…"}</p>
          <div className="w-full max-w-[180px] space-y-1">
            <Progress value={pct} className="h-1.5" />
            <p className="text-[10px] text-muted-foreground tabular-nums">{Math.round(pct)}%</p>
          </div>
          <p className="text-[10px] text-muted-foreground/70 leading-tight">
            Safe to leave this page — generation continues in the background.
          </p>
        </div>
      );
    }
    if (state.status === "failed") {
      return (
        <div className="aspect-[9/16] max-h-72 rounded-lg bg-destructive/10 border border-destructive/30 flex flex-col items-center justify-center gap-2 p-3 text-center">
          <AlertCircle className="h-6 w-6 text-destructive" />
          <p className="text-[11px] text-destructive">{state.message || "Failed"}</p>
        </div>
      );
    }
    // ready
    if (format === "carousel" && state.slides) {
      return (
        <div className="rounded-lg border border-border bg-secondary/40 p-2">
          <div className="flex gap-2 overflow-x-auto pb-1 snap-x">
            {state.slides.map((url, i) => (
              <img
                key={i}
                src={url}
                alt={`slide ${i + 1}`}
                className="h-40 aspect-square rounded-md object-cover snap-start shrink-0 border border-border"
              />
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1.5">{state.slides.length} slides</p>
        </div>
      );
    }
    if ((format === "reel" || format === "story") && state.videoUrl) {
      return (
        <video
          key={state.videoUrl}
          src={state.videoUrl}
          className="aspect-[9/16] max-h-72 w-full rounded-lg bg-black object-contain border border-border"
          controls
          playsInline
          muted={!state.musicTitle}
        />
      );
    }
    // static
    return (
      <img
        src={state.videoUrl || product.image_url}
        alt={product.title}
        className="aspect-square max-h-72 w-full rounded-lg object-contain bg-secondary/40 border border-border"
      />
    );
  };

  return (
    <div className="space-y-5">
      {/* Header — premium gradient hero */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-pink-500/15 via-purple-500/10 to-orange-500/10 p-5 sm:p-7">
        <div className="absolute -top-16 -right-16 h-48 w-48 rounded-full bg-pink-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-purple-500/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-background/60 backdrop-blur border border-border text-[10px] font-semibold uppercase tracking-wider text-foreground/80 mb-3">
              <Sparkles className="h-3 w-3 text-pink-500" />
              Assistant Studio
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">Social Posts Studio</h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-xl">
              Brief once, generate on-brand Reels, Stories, Carousels & Statics for every product — then push to Instagram, Facebook & TikTok.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <div className="px-3 py-2 rounded-xl bg-background/70 backdrop-blur border border-border text-center min-w-[72px]">
              <div className="text-base sm:text-lg font-bold text-foreground tabular-nums">{products?.length || 0}</div>
              <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Products</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-background/70 backdrop-blur border border-border text-center min-w-[72px]">
              <div className="text-base sm:text-lg font-bold text-emerald-500 tabular-nums">
                {Object.values(previews).filter((p) => p.status === "ready").length}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Ready</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-background/70 backdrop-blur border border-border text-center min-w-[72px]">
              <div className="text-base sm:text-lg font-bold text-primary tabular-nums">
                {platformsArray.filter((p) => connected[p]).length}/{platformsArray.length}
              </div>
              <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Linked</div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-page switcher */}
      <div className="flex gap-2 p-1 rounded-2xl bg-secondary border border-border w-full sm:w-auto sm:inline-flex">
        {([
          { id: "posts" as const, label: "Posts" },
          { id: "config" as const, label: "Configuration" },
        ]).map((t) => (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            className={`flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-bold transition ${
              view === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === "posts" && (
        <div className="bg-card rounded-2xl border border-border p-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">Saved setup:</span>
          <span className="capitalize">{format}</span>
          <span>· {platformsArray.join(", ")}</span>
          {(format === "reel" || format === "story") && (
            <span>· {engine.label} · {duration}s · {resolution} · {aspect} · {audioMode} · {musicStyle} · {videoStyle}</span>
          )}
          <button onClick={() => setView("config")} className="ml-auto font-semibold text-primary hover:underline">
            Change
          </button>
        </div>
      )}

      {view === "config" && (
      <div className="space-y-5">
      {/* Campaign Brief — drives prompt & caption generation */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden">

        <button
          type="button"
          onClick={() => setBriefOpen((v) => !v)}
          className="w-full flex items-center gap-3 p-4 sm:p-5 text-left hover:bg-secondary/40 transition"
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shrink-0">
            <Wand2 className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-foreground">Campaign Brief</h3>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold uppercase tracking-wider">Auto-applied</span>
            </div>
            <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
              {brief.tone} · {brief.hook} · {brief.urgency}
              {brief.mentionPrice ? " · price" : ""}{brief.mentionDiscount ? " · discount" : ""}
            </p>
          </div>
          <span className="text-[11px] text-muted-foreground">{briefOpen ? "Hide" : "Edit"}</span>
        </button>
        {briefOpen && (
          <div className="px-4 sm:px-5 pb-5 space-y-4 border-t border-border pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-foreground">Hook style</label>
                <select value={brief.hook} onChange={(e) => updateBrief({ hook: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30">
                  {HOOK_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-foreground">Tone</label>
                <select value={brief.tone} onChange={(e) => updateBrief({ tone: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30">
                  {TONE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-foreground">Urgency</label>
                <select value={brief.urgency} onChange={(e) => updateBrief({ urgency: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30">
                  {URGENCY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-foreground">Target audience</label>
                <input value={brief.audience} onChange={(e) => updateBrief({ audience: e.target.value })}
                  placeholder="e.g. busy moms, fitness enthusiasts, tech early adopters"
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-foreground">Call to action</label>
                <input value={brief.cta} onChange={(e) => updateBrief({ cta: e.target.value })}
                  placeholder="e.g. Link in bio · Tap to shop"
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-foreground">Key selling points</label>
                <textarea value={brief.sellingPoints} onChange={(e) => updateBrief({ sellingPoints: e.target.value })}
                  rows={2}
                  placeholder="What should always be highlighted? e.g. waterproof, 24h battery, free shipping"
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-foreground">Default hashtags</label>
                <input value={brief.hashtags} onChange={(e) => updateBrief({ hashtags: e.target.value })}
                  placeholder="#deal #amazonfinds"
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <label className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer transition ${brief.mentionPrice ? "bg-primary/10 border-primary text-primary" : "bg-secondary border-border text-foreground"}`}>
                <input type="checkbox" className="hidden" checked={brief.mentionPrice} onChange={(e) => updateBrief({ mentionPrice: e.target.checked })} />
                {brief.mentionPrice ? "✓ " : ""}Mention price
              </label>
              <label className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-semibold cursor-pointer transition ${brief.mentionDiscount ? "bg-primary/10 border-primary text-primary" : "bg-secondary border-border text-foreground"}`}>
                <input type="checkbox" className="hidden" checked={brief.mentionDiscount} onChange={(e) => updateBrief({ mentionDiscount: e.target.checked })} />
                {brief.mentionDiscount ? "✓ " : ""}Mention % discount
              </label>
              <button type="button" onClick={() => setBrief(DEFAULT_BRIEF)}
                className="ml-auto px-3 py-1.5 rounded-full border border-border bg-secondary text-foreground text-[11px] font-semibold hover:border-primary/40">
                Reset
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground">
              The brief is auto-prefilled with product price, discount and category, then injected into every caption and video prompt below. Edit any item per-product before pushing.
            </p>
          </div>
        )}
      </div>


      {/* Format & Platform selector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-card rounded-2xl border border-border p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <Wand2 className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground text-sm">Post format</h3>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {FORMATS.map((opt) => {
              const Icon = opt.icon;
              const active = format === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setFormat(opt.id)}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    active ? "border-primary bg-primary/10 shadow-sm" : "border-border bg-background hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Icon className="h-3.5 w-3.5 text-foreground" />
                    <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                    {active && <CheckCircle className="h-3 w-3 text-primary ml-auto" />}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-snug">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <Send className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground text-sm">Publish to</h3>
            <span className="ml-auto text-[10px] text-muted-foreground">Tap to toggle — multiple allowed</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PLATFORMS.map((p) => {
              const Icon = p.icon;
              const active = selectedPlatforms.has(p.id);
              const isConnected = connected[p.id];
              return (
                <button
                  key={p.id}
                  onClick={() => togglePlatform(p.id)}
                  className={`p-3 rounded-xl border transition-all relative ${
                    active ? "border-primary bg-primary/10 shadow-sm" : "border-border bg-background hover:border-primary/40"
                  }`}
                >
                  {active && (
                    <CheckCircle className="h-3.5 w-3.5 text-primary absolute top-1.5 right-1.5" />
                  )}
                  <Icon className={`h-5 w-5 mx-auto mb-1 ${p.accent}`} />
                  <div className="text-xs font-semibold text-foreground">{p.name}</div>
                  <div className="flex items-center justify-center gap-1 mt-0.5">
                    <span
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        isConnected ? "bg-green-500" : "bg-muted-foreground/40"
                      }`}
                    />
                    <span className="text-[9px] text-muted-foreground">
                      {isConnected ? "Connected" : "Not set"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
          {platformsArray.some((p) => !connected[p]) && (
            <p className="text-[11px] text-destructive mt-2">
              Not connected: {platformsArray.filter((p) => !connected[p]).join(", ")}. Connect them in the Zernio tab.
            </p>
          )}
        </div>
      </div>

      {/* Video engine picker */}
      {(format === "reel" || format === "story") && (
        <div className="bg-card rounded-2xl border border-border p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-semibold text-foreground text-sm">Video engine</h3>
            <span className="text-[10px] text-muted-foreground ml-auto">Options below adapt to each engine</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {VIDEO_ENGINES.map((e) => {
              const active = engineId === e.id;
              return (
                <button
                  key={e.id}
                  onClick={() => setEngineId(e.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    active ? "border-primary bg-primary/10 shadow-sm" : "border-border bg-background hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-foreground">{e.label}</span>
                    {active && <CheckCircle className="h-3 w-3 text-primary ml-auto" />}
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">{e.blurb}</p>
                  <p className="text-[9px] text-muted-foreground/80 mt-1">
                    {e.durations[0]}–{e.durations[e.durations.length - 1]}s · {e.resolutions.join("/")}
                  </p>
                </button>
              );
            })}
          </div>
          {engine.presenter && (
            <p className="text-[11px] text-muted-foreground mt-2">
              HeyGen reads your script with the avatar configured in <span className="font-semibold text-foreground">Integrations</span>.
            </p>
          )}
        </div>
      )}

      {/* Video options — only for reel/story */}
      {(format === "reel" || format === "story") && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Duration / quality / aspect — driven by engine capabilities */}
          <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm">Duration · Quality · Ratio</h3>
            </div>

            <div>
              <div className="text-[11px] font-medium text-muted-foreground mb-1.5">Duration ({engine.label} supports up to {engine.durations[engine.durations.length - 1]}s)</div>
              <div className="flex flex-wrap gap-1.5">
                {engine.durations.map((d) => (
                  <button
                    key={d}
                    onClick={() => setDuration(d)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      duration === d ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-muted-foreground mb-1.5">Quality</div>
              <div className="flex flex-wrap gap-1.5">
                {engine.resolutions.map((r) => (
                  <button
                    key={r}
                    onClick={() => setResolution(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      resolution === r ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-muted-foreground mb-1.5">Aspect ratio</div>
              <div className="flex flex-wrap gap-1.5">
                {engine.aspects.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAspect(a)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      aspect === a ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
          </div>


          {/* Audio mode */}
          <div className="bg-card rounded-2xl border border-border p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm">Audio</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: "voiceover" as AudioMode, label: "Voiceover + music", desc: "Narrates product & deal price" },
                { id: "music" as AudioMode, label: "Music only", desc: "No spoken words, BGM + SFX" },
              ]).map((opt) => {
                const active = audioMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setAudioMode(opt.id)}
                    className={`p-3 rounded-xl border transition-all text-left ${
                      active ? "border-primary bg-primary/10 shadow-sm" : "border-border bg-background hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                      {active && <CheckCircle className="h-3 w-3 text-primary ml-auto" />}
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">
              Changing duration, voiceover, or music style? Hit <span className="font-semibold text-foreground">Regenerate</span> on a product to apply.
            </p>
          </div>

          <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm">Music style</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {([
                { id: "upbeat-pop" as MusicStyle, label: "Upbeat Pop", desc: "Bright promo energy" },
                { id: "cinematic" as MusicStyle, label: "Cinematic", desc: "Big premium trailer feel" },
                { id: "lofi" as MusicStyle, label: "Lo-fi", desc: "Soft, relaxed groove" },
                { id: "luxury" as MusicStyle, label: "Luxury", desc: "Elegant upscale mood" },
                { id: "electronic" as MusicStyle, label: "Electronic", desc: "Modern fast-paced beat" },
              ]).map((opt) => {
                const active = musicStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setMusicStyle(opt.id)}
                    className={`p-3 rounded-xl border transition-all text-left ${
                      active ? "border-primary bg-primary/10 shadow-sm" : "border-border bg-background hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                      {active && <CheckCircle className="h-3 w-3 text-primary ml-auto" />}
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Video styling preset — drives the entire visual look */}
          <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <Wand2 className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-foreground text-sm">Video styling</h3>
              <span className="text-[10px] text-muted-foreground ml-auto">Changes the look, lighting & camera energy</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
              {VIDEO_STYLES.map((opt) => {
                const active = videoStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setVideoStyle(opt.id)}
                    className={`p-3 rounded-xl border transition-all text-left ${
                      active ? "border-primary bg-primary/10 shadow-sm" : "border-border bg-background hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                      {active && <CheckCircle className="h-3 w-3 text-primary ml-auto" />}
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {view === "config" && (
        <div className="sticky bottom-3 z-10 flex justify-end">
          <button
            onClick={saveStudioConfig}
            disabled={savingCfg}
            className="px-5 py-3 rounded-2xl bg-primary text-primary-foreground text-sm font-bold shadow-lg disabled:opacity-50 inline-flex items-center gap-2"
          >
            {savingCfg ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
            Save configuration
          </button>
        </div>
      )}
      </div>
      )}

      {view === "posts" && (
      <>
      {(format === "reel" || format === "story") && (
        <VideoPipelinePanel
          products={products || []}
          platforms={platformsArray.filter((p) => selectedPlatforms.has(p))}
        />
      )}

      <div className="bg-card rounded-2xl border border-border p-4">

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products by title…"
          className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
        />
        <p className="text-[11px] text-muted-foreground mt-1.5">
          Showing {filtered.length} of {products?.length || 0} products. Generate a preview, review, then push.
        </p>
      </div>

      {/* Product grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((product: any) => {
          const state = previews[product.id];
          const isReady = state?.status === "ready";
          const isGenerating = state?.status === "generating";
          const platformObj = PLATFORMS.find((p) => p.id === previewPlatform)!;
          const PlatformIcon = platformObj.icon;
          return (
            <div
              key={product.id}
              className="bg-card rounded-2xl border border-border p-3 space-y-3"
            >
              <div className="flex gap-3">
                <img
                  src={product.image_url}
                  alt={product.title}
                  className="h-16 w-16 rounded-lg object-cover bg-secondary shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground line-clamp-2">{product.title}</p>
                  {product.platform_listings?.[0]?.price && (
                    <p className="text-xs text-muted-foreground mt-1">
                      ${Number(product.platform_listings[0].price).toFixed(2)}
                    </p>
                  )}
                </div>
              </div>

              {renderPreview(product)}

              {/* Music + Edit actions (reels/stories only, when ready) */}
              {(format === "reel" || format === "story") && isReady && state?.videoUrl && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setMusicModal({ product, videoUrl: state.videoUrl! })}
                    className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      state.musicTitle
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "border-border bg-secondary text-foreground hover:border-primary/40"
                    }`}
                  >
                    <Music className="h-3 w-3" />
                    {state.musicTitle ? `🎵 ${state.musicTitle}` : "Tag music"}
                  </button>
                  <button
                    onClick={() => setEditModal({ product, videoUrl: state.videoUrl! })}
                    className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold border border-border bg-secondary text-foreground hover:border-primary/40"
                  >
                    <Scissors className="h-3 w-3" />
                    Edit video
                  </button>
                </div>
              )}

              {/* Manual video upload — alternative to AI generation */}
              {(format === "reel" || format === "story") && (
                <label className={`w-full inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 text-foreground text-[11px] font-semibold cursor-pointer hover:bg-primary/10 transition ${isGenerating ? "opacity-50 pointer-events-none" : ""}`}>
                  <Upload className="h-3.5 w-3.5 text-primary" />
                  Upload your own video
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    disabled={isGenerating}
                    onChange={(e) => { handleManualVideoUpload(product, e.target.files?.[0] || null); e.currentTarget.value = ""; }}
                  />
                </label>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => generatePreview(product, customPrompts[product.id])}
                  disabled={isGenerating}
                  className="px-2 py-2 rounded-xl bg-secondary text-foreground text-xs font-semibold border border-border disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {isGenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isReady ? (
                    <RefreshCw className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  {isReady ? "Regen" : isGenerating ? "…" : "Generate"}
                </button>

                {(format === "reel" || format === "story") && (
                  <button
                    onClick={() => openPromptEditor(product)}
                    disabled={isGenerating}
                    className="px-2 py-2 rounded-xl bg-secondary text-foreground text-xs font-semibold border border-border disabled:opacity-50 inline-flex items-center justify-center gap-1.5 hover:border-primary/40"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Edit prompt
                  </button>
                )}

                <button
                  onClick={() => openCaptionEditor(product)}
                  disabled={!isReady || pushing[product.id] || !anyConnected}
                  className="px-2 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  {pushing[product.id] ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlatformIcon className="h-3.5 w-3.5" />
                  )}
                  Review &amp; Push
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}



      {/* Music tagging modal */}
      {musicModal && (
        <MusicTagModal
          productId={musicModal.product.id}
          productTitle={musicModal.product.title}
          videoUrl={musicModal.videoUrl}
          onClose={() => setMusicModal(null)}
          onApplied={(newUrl, track) => {
            setPreview(musicModal.product.id, { videoUrl: newUrl, musicTitle: track?.title });
          }}
        />
      )}

      {/* Video edit modal */}
      {editModal && (
        <VideoEditModal
          productId={editModal.product.id}
          productTitle={editModal.product.title}
          videoUrl={editModal.videoUrl}
          onClose={() => setEditModal(null)}
          onSaved={(newUrl) => {
            setPreview(editModal.product.id, { videoUrl: newUrl });
          }}
        />
      )}

      {view === "posts" && filtered.length === 0 && (
        <div className="bg-card rounded-2xl border border-border p-8 text-center text-sm text-muted-foreground">
          No products match your search.
        </div>
      )}

      {/* Caption editor modal */}
      {captionModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-2 sm:p-4" onClick={() => setCaptionModal(null)}>
          <div className="bg-card rounded-2xl border border-border w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div>
                <h3 className="font-semibold text-foreground text-sm">Review caption before posting</h3>
                <p className="text-[11px] text-muted-foreground line-clamp-1">{captionModal.product.title} → {platformsArray.join(", ")}</p>
              </div>
              <button onClick={() => setCaptionModal(null)} className="p-1.5 rounded-lg hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              {captionModal.loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : (
                <>
                  <textarea
                    value={captionModal.caption}
                    onChange={(e) => setCaptionModal({ ...captionModal, caption: e.target.value })}
                    className="w-full min-h-[200px] px-3 py-2 rounded-xl bg-secondary border border-border text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                    placeholder="Post caption…"
                  />
                  <div className="space-y-1.5 p-3 rounded-xl border border-purple-500/30 bg-gradient-to-br from-purple-500/5 to-pink-500/5">
                    <label className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-purple-500" /> Prompt Writer
                    </label>
                    <p className="text-[10px] text-muted-foreground">Type how you want the caption changed, then click Rewrite. The Assistant will edit the caption above.</p>
                    <input
                      value={captionModal.instruction}
                      onChange={(e) => setCaptionModal({ ...captionModal, instruction: e.target.value })}
                      placeholder='e.g. "make it shorter", "add more emojis", "focus on savings", "add Comment for more info CTA"'
                      className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                    />
                    <button
                      onClick={aiRewriteCaption}
                      disabled={captionModal.loading}
                      className="w-full px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 hover:opacity-90"
                    >
                      {captionModal.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Rewrite caption with Assistant
                    </button>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-2 p-4 border-t border-border">
              <button onClick={() => setCaptionModal(null)} className="flex-1 px-3 py-2 rounded-xl bg-secondary text-foreground text-xs font-semibold border border-border">
                Cancel
              </button>
              <button onClick={confirmPush} disabled={captionModal.loading || !captionModal.caption.trim()} className="flex-1 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
                <Send className="h-3.5 w-3.5" />
                Post to {platformsArray.join(", ")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Video prompt editor modal */}
      {promptModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-2 sm:p-4" onClick={() => setPromptModal(null)}>
          <div className="bg-card rounded-2xl border border-border w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div>
                <h3 className="font-semibold text-foreground text-sm">Edit video prompt</h3>
                <p className="text-[11px] text-muted-foreground line-clamp-1">{promptModal.product.title} → {format} ({videoStyle.replace(/-/g, " ")})</p>
              </div>
              <button onClick={() => setPromptModal(null)} className="p-1.5 rounded-lg hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              {promptModal.loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : (
                <>
                  {/* Guided questionnaire — AI uses the answers to write the final prompt */}
                  <div className="p-3 rounded-xl border border-primary/30 bg-gradient-to-br from-primary/5 to-accent/5 space-y-3">
                    <div className="flex items-center gap-1.5">
                      <Wand2 className="h-3.5 w-3.5 text-primary" />
                      <label className="text-[11px] font-bold text-foreground">Guided prompt builder</label>
                      <span className="ml-auto text-[9px] uppercase tracking-wider text-muted-foreground">Answer → Assistant writes prompt</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-semibold text-muted-foreground">Scene / setting</label>
                        <select value={promptModal.scene} onChange={(e) => setPromptModal({ ...promptModal, scene: e.target.value })}
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground">
                          {SCENE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-muted-foreground">Camera motion</label>
                        <select value={promptModal.motion} onChange={(e) => setPromptModal({ ...promptModal, motion: e.target.value })}
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground">
                          {MOTION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-muted-foreground">Mood</label>
                        <select value={promptModal.mood} onChange={(e) => setPromptModal({ ...promptModal, mood: e.target.value })}
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground">
                          {MOOD_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-muted-foreground">Key action</label>
                        <select value={promptModal.action} onChange={(e) => setPromptModal({ ...promptModal, action: e.target.value })}
                          className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground">
                          {ACTION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground">Feature to highlight (optional)</label>
                      <input
                        value={promptModal.highlight}
                        onChange={(e) => setPromptModal({ ...promptModal, highlight: e.target.value })}
                        placeholder='e.g. "the gold trim", "noise-cancelling earcups", "wireless charging glow"'
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground">Extra direction (optional)</label>
                      <input
                        value={promptModal.instruction}
                        onChange={(e) => setPromptModal({ ...promptModal, instruction: e.target.value })}
                        placeholder='e.g. "add fire sparks", "include unboxing motion", "more dramatic lighting"'
                        className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                      />
                    </div>
                    <button
                      onClick={aiBuildFromQuestionnaire}
                      disabled={promptModal.loading}
                      className="w-full px-3 py-2 rounded-lg bg-gradient-to-r from-primary to-accent text-primary-foreground text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 hover:opacity-90"
                    >
                      {promptModal.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Build prompt from my answers
                    </button>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-foreground">Final video prompt</label>
                    <textarea
                      value={promptModal.prompt}
                      onChange={(e) => setPromptModal({ ...promptModal, prompt: e.target.value })}
                      className="mt-1 w-full min-h-[140px] px-3 py-2 rounded-xl bg-secondary border border-border text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                      placeholder="Describe the cinematic video you want to generate..."
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">This prompt is used to generate your cinematic video. Edit it directly, or use the Assistant tools above.</p>
                  </div>

                  <div className="space-y-1.5 p-3 rounded-xl border border-purple-500/30 bg-gradient-to-br from-purple-500/5 to-pink-500/5">
                    <label className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-purple-500" /> Refine existing prompt
                    </label>
                    <p className="text-[10px] text-muted-foreground">Use your extra direction above, then click Refine to polish the current prompt.</p>
                    <button
                      onClick={aiRewritePrompt}
                      disabled={promptModal.loading}
                      className="w-full px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 hover:opacity-90"
                    >
                      {promptModal.loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Refine prompt with Assistant
                    </button>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-2 p-4 border-t border-border">
              <button onClick={() => setPromptModal(null)} className="flex-1 px-3 py-2 rounded-xl bg-secondary text-foreground text-xs font-semibold border border-border">
                Cancel
              </button>
              <button
                onClick={savePromptAndGenerate}
                disabled={promptModal.loading || !promptModal.prompt.trim()}
                className="flex-1 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Save &amp; Generate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InstagramTab;
