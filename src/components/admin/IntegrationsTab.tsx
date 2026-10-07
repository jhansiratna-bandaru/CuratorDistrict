import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle, AlertCircle, Loader2, ExternalLink, KeyRound,
  Film, Sparkles, Music, Upload, Trash2, Play, Pause, Image as ImageIcon,
} from "lucide-react";
import PrintifySection from "@/components/admin/PrintifySection";

const IntegrationsTab = () => {
  const { toast } = useToast();
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");
  const [statusMsg, setStatusMsg] = useState("");

  const test = async () => {
    setTesting(true);
    setStatus("idle");
    try {
      const { data, error } = await supabase.functions.invoke("generate-kling-video", { body: { action: "test" } });
      if (error) throw error;
      if (data?.ok) {
        const e = data.engines || {};
        const live = Object.entries(e).filter(([, v]) => v).map(([k]) => k);
        setStatus("ok");
        setStatusMsg(live.length ? `Engines online: ${live.join(", ")}` : "No engine configured yet.");
      } else { setStatus("error"); setStatusMsg(data?.error || "Connection failed"); }
    } catch (e: any) {
      setStatus("error"); setStatusMsg(e?.message || "Failed");
    } finally {
      setTesting(false);
    }
  };


  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" /> Integrations
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Built-in creative services power Reels, Stories and product enhancements.
        </p>
      </div>

      {/* Video Engine (managed) */}
      <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
              <Film className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <div className="font-semibold text-foreground">Video Engine</div>
              <div className="text-xs text-muted-foreground">9:16 image-to-video reels & stories • cinematic Seedance service</div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-green-500/15 text-green-500">
            <CheckCircle className="h-3 w-3" /> Managed
          </span>
        </div>

        <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed">
          The video engine is fully managed — no API keys to configure. Use the
          <span className="font-semibold text-foreground"> Social Posts </span>
          tab to generate Reels and Stories from any product image. Each video uses
          a guided prompt builder so you can describe exactly the look you want.
        </div>

        {status !== "idle" && (
          <div className={`text-xs flex items-center gap-2 ${status === "ok" ? "text-green-500" : "text-destructive"}`}>
            {status === "ok" ? <CheckCircle className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
            {statusMsg}
          </div>
        )}

        <button
          onClick={test}
          disabled={testing}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-secondary border border-border text-foreground hover:bg-secondary/70 disabled:opacity-50 inline-flex items-center gap-2"
        >
          {testing && <Loader2 className="h-4 w-4 animate-spin" />} Test engine
        </button>
      </div>

      {/* HeyGen talking avatar */}
      <HeyGenSection />

      {/* Google Omni (Gemini / Veo) */}
      <OmniSection />

      {/* OpenAI image service */}
      <OpenAiSection />

      {/* Printify print-on-demand */}
      <PrintifySection />


      {/* Pixabay + Music Library */}
      <MusicSection />
    </div>
  );
};

// =====================================================================
// HeyGen — talking avatar / presenter scenes
// =====================================================================
function HeyGenSection() {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState("");
  const [avatarId, setAvatarId] = useState("");
  const [voiceId, setVoiceId] = useState("");
  const [has, setHas] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["heygen_api_key", "heygen_avatar_id", "heygen_voice_id"]);
      const get = (k: string) => data?.find((r: any) => r.key === k)?.value;
      const k = get("heygen_api_key");
      if (k) { setHas(true); setApiKey("••••••••" + String(k).slice(-4)); }
      setAvatarId(get("heygen_avatar_id") || "");
      setVoiceId(get("heygen_voice_id") || "");
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const rows: { key: string; value: string }[] = [
        { key: "heygen_avatar_id", value: avatarId.trim() },
        { key: "heygen_voice_id", value: voiceId.trim() },
      ];
      if (apiKey && !apiKey.startsWith("••")) rows.push({ key: "heygen_api_key", value: apiKey.trim() });
      const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      if (apiKey && !apiKey.startsWith("••")) { setHas(true); setApiKey("••••••••" + apiKey.trim().slice(-4)); }
      toast({ title: "✅ HeyGen settings saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const ready = has && !!avatarId && !!voiceId;

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center">
            <Film className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-semibold text-foreground">HeyGen — talking avatar</div>
            <div className="text-xs text-muted-foreground">Presenter / spokesperson scenes for reels & stories</div>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
          ready ? "bg-green-500/15 text-green-500" : "bg-secondary text-muted-foreground"
        }`}>
          {ready ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {ready ? "Connected" : "Not connected"}
        </span>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">API key</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          onFocus={() => { if (apiKey.startsWith("••")) setApiKey(""); }}
          placeholder="HeyGen API key"
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Avatar ID</label>
            <input value={avatarId} onChange={(e) => setAvatarId(e.target.value)} placeholder="e.g. Daisy-inskirt-20220818"
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Voice ID</label>
            <input value={voiceId} onChange={(e) => setVoiceId(e.target.value)} placeholder="e.g. 1bd001e7e50f421d891986aad5158bc8"
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground" />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <a href="https://app.heygen.com/settings?nav=API" target="_blank" rel="noopener noreferrer"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            Open HeyGen dashboard <ExternalLink className="h-3 w-3" />
          </a>
          <button onClick={save} disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
            {saving && <Loader2 className="h-3 w-3 animate-spin" />} Save
          </button>
        </div>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup guide</div>
        <div>1. Create an account at <span className="text-foreground font-medium">heygen.com</span> (the API needs a paid plan with API credits).</div>
        <div>2. Open <span className="text-foreground font-medium">Settings → Subscriptions / API</span> and copy your <span className="text-foreground font-medium">API key</span>.</div>
        <div>3. Go to <span className="text-foreground font-medium">Avatars</span>, open the avatar you want and copy its <span className="font-mono text-foreground">avatar_id</span> (Share / API tab).</div>
        <div>4. In <span className="text-foreground font-medium">Voices</span>, pick a voice and copy its <span className="font-mono text-foreground">voice_id</span>.</div>
        <div>5. Paste all three above and hit Save.</div>
        <div>6. In <span className="text-foreground font-medium">Social Posts</span>, choose <span className="text-foreground font-medium">HeyGen Avatar</span> as the video service, or turn on presenter scenes in the pipeline.</div>
      </div>
    </div>
  );
}

// =====================================================================
// Google Omni (Gemini / Veo) video service
// =====================================================================
function OmniSection() {
  const { toast } = useToast();
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("google/veo-3.1-lite");
  const [has, setHas] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["google_omni_api_key", "google_omni_model"]);
      const get = (k: string) => data?.find((r: any) => r.key === k)?.value;
      const k = get("google_omni_api_key");
      if (k) { setHas(true); setApiKey("••••••••" + String(k).slice(-4)); }
      if (get("google_omni_model")) setModel(String(get("google_omni_model")));
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const rows: { key: string; value: string }[] = [
        { key: "google_omni_model", value: model.trim() || "google/veo-3.1-lite" },
      ];
      if (apiKey && !apiKey.startsWith("••")) rows.push({ key: "google_omni_api_key", value: apiKey.trim() });
      const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      if (apiKey && !apiKey.startsWith("••")) { setHas(true); setApiKey("••••••••" + apiKey.trim().slice(-4)); }
      toast({ title: "✅ Google Omni settings saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-semibold text-foreground">Google Omni — product & lifestyle scenes</div>
            <div className="text-xs text-muted-foreground">Gemini / Veo cinematic scenes with audio</div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-green-500/15 text-green-500">
          <CheckCircle className="h-3 w-3" /> {has ? "Own key" : "Managed"}
        </span>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Google Studio API key (optional — leave empty to use the managed engine)</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          onFocus={() => { if (apiKey.startsWith("••")) setApiKey(""); }}
          placeholder="AIza..."
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
        />
        <label className="text-xs font-medium text-muted-foreground">Video service</label>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground"
        >
          <option value="google/veo-3.1-lite">Veo 3.1 Lite — fastest & cheapest</option>
          <option value="google/veo-3.1-fast">Veo 3.1 Fast — better quality</option>
          <option value="google/veo-3.1">Veo 3.1 — maximum quality (most expensive)</option>
        </select>
        <div className="flex items-center justify-between">
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            Get a Google Studio key <ExternalLink className="h-3 w-3" />
          </a>
          <button onClick={save} disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">
            {saving && <Loader2 className="h-3 w-3 animate-spin" />} Save
          </button>
        </div>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup guide</div>
        <div>1. Omni works out of the box on the managed engine — no key needed.</div>
        <div>2. To bill generations to your own Google account, open <span className="text-foreground font-medium">aistudio.google.com/apikey</span>.</div>
        <div>3. Create a project (or pick one), click <span className="text-foreground font-medium">Create API key</span> and copy it.</div>
        <div>4. Enable billing on that Google Cloud project — video services are paid-tier only.</div>
        <div>5. Paste the key above, choose a Veo service and Save.</div>
        <div>6. Pick <span className="text-foreground font-medium">Google Omni</span> as the video service in Social Posts. Durations 4/6/8s, 9:16 or 16:9, 720p or 1080p.</div>
      </div>
    </div>
  );
}

// =====================================================================
// OpenAI (ChatGPT image service) for posters & carousels
// =====================================================================
function OpenAiSection() {
  const { toast } = useToast();
  const [key, setKey] = useState("");
  const [has, setHas] = useState(false);
  const [saving, setSaving] = useState(false);
  const [model, setModel] = useState("gpt-image-1");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["openai_api_key", "openai_image_model"]);
      const k = data?.find((r: any) => r.key === "openai_api_key")?.value;
      const m = data?.find((r: any) => r.key === "openai_image_model")?.value;
      if (k) { setHas(true); setKey("••••••••" + String(k).slice(-4)); }
      if (m) setModel(String(m));
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const rows: { key: string; value: string }[] = [{ key: "openai_image_model", value: model.trim() || "gpt-image-1" }];
      if (key && !key.startsWith("••")) rows.push({ key: "openai_api_key", value: key.trim() });
      const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
      if (key && !key.startsWith("••")) { setHas(true); setKey("••••••••" + key.trim().slice(-4)); }
      toast({ title: "✅ OpenAI settings saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 flex items-center justify-center">
            <ImageIcon className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-semibold text-foreground">OpenAI — ChatGPT image service</div>
            <div className="text-xs text-muted-foreground">Alternative service for posters & carousels</div>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
          has ? "bg-green-500/15 text-green-500" : "bg-secondary text-muted-foreground"
        }`}>
          {has ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
          {has ? "Connected" : "Not connected"}
        </span>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">API key</label>
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          onFocus={() => { if (key.startsWith("••")) setKey(""); }}
          placeholder="sk-..."
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
        />
        <label className="text-xs font-medium text-muted-foreground">Image service</label>
        <input
          value={model}
          onChange={(e) => setModel(e.target.value)}
          placeholder="gpt-image-1"
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
        />
        <div className="flex items-center justify-between">
          <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            Open OpenAI dashboard <ExternalLink className="h-3 w-3" />
          </a>
          <button
            onClick={save}
            disabled={saving}
            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {saving && <Loader2 className="h-3 w-3 animate-spin" />} Save
          </button>
        </div>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup steps</div>
        <div>1. Sign in at platform.openai.com and open <span className="text-foreground font-medium">API keys</span>.</div>
        <div>2. Click <span className="text-foreground font-medium">Create new secret key</span>, name it "Curator District" and copy the value (it is shown once).</div>
        <div>3. In <span className="text-foreground font-medium">Billing</span>, add a payment method or credits — image creation needs a funded account.</div>
        <div>4. Make sure your organisation is <span className="text-foreground font-medium">verified</span> so the image service is enabled.</div>
        <div>5. Paste the key above, keep the service as <span className="font-mono text-foreground">gpt-image-1</span> (or enter another image service) and hit Save.</div>
        <div>6. Go to <span className="text-foreground font-medium">Post Settings → Image creation service</span> and choose <span className="text-foreground font-medium">ChatGPT Image (OpenAI)</span>. Choose <span className="text-foreground font-medium">Nano Banana (Gemini)</span> any time to switch back — it needs no key.</div>
      </div>
    </div>
  );
}

// =====================================================================
// Music section: Pixabay API key + uploaded music library
// =====================================================================
function MusicSection() {
  const { toast } = useToast();
  const [pixabayKey, setPixabayKey] = useState("");
  const [hasPixabay, setHasPixabay] = useState(false);
  const [savingKey, setSavingKey] = useState(false);

  const [tracks, setTracks] = useState<any[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(true);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", "pixabay_api_key")
        .maybeSingle();
      if (data?.value) {
        setHasPixabay(true);
        setPixabayKey("••••••••" + String(data.value).slice(-4));
      }
      const { data: t } = await supabase
        .from("music_tracks")
        .select("*")
        .eq("source", "upload")
        .order("created_at", { ascending: false });
      setTracks(t || []);
      setLoadingTracks(false);
    })();
  }, []);

  const savePixabay = async () => {
    if (!pixabayKey || pixabayKey.startsWith("••")) return;
    setSavingKey(true);
    try {
      const { error } = await supabase
        .from("admin_settings")
        .upsert([{ key: "pixabay_api_key", value: pixabayKey.trim() }], { onConflict: "key" });
      if (error) throw error;
      setHasPixabay(true);
      setPixabayKey("••••••••" + pixabayKey.trim().slice(-4));
      toast({ title: "✅ Pixabay key saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e?.message, variant: "destructive" });
    } finally {
      setSavingKey(false);
    }
  };

  const handleUpload = async () => {
    if (!file || !title.trim()) {
      toast({ title: "Missing info", description: "Title and audio file are required.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "mp3").toLowerCase();
      const path = `uploads/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const up = await supabase.storage.from("music-library").upload(path, file, {
        contentType: file.type || "audio/mpeg",
        upsert: false,
      });
      if (up.error) throw up.error;
      const { data: pub } = supabase.storage.from("music-library").getPublicUrl(path);

      let duration: number | null = null;
      try {
        const a = new Audio(URL.createObjectURL(file));
        await new Promise<void>((res) => {
          a.onloadedmetadata = () => res();
          a.onerror = () => res();
          setTimeout(res, 1500);
        });
        if (a.duration && isFinite(a.duration)) duration = Math.round(a.duration);
      } catch {}

      const { data: row, error } = await supabase
        .from("music_tracks")
        .insert({
          title: title.trim(),
          artist: artist.trim() || null,
          audio_url: pub.publicUrl,
          duration_seconds: duration,
          source: "upload",
        })
        .select()
        .single();
      if (error) throw error;
      setTracks((prev) => [row, ...prev]);
      setTitle(""); setArtist(""); setFile(null);
      toast({ title: "🎵 Track added to library" });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e?.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const togglePlay = (id: string, url: string) => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (playing === id) { setPlaying(null); return; }
    const a = new Audio(url);
    a.play().catch(() => {});
    a.onended = () => setPlaying(null);
    audioRef.current = a;
    setPlaying(id);
  };

  const deleteTrack = async (t: any) => {
    if (!confirm(`Delete "${t.title}"?`)) return;
    try {
      const url: string = t.audio_url || "";
      const i = url.indexOf("/music-library/");
      if (i > -1) await supabase.storage.from("music-library").remove([url.slice(i + "/music-library/".length)]);
      await supabase.from("music_tracks").delete().eq("id", t.id);
      setTracks((prev) => prev.filter((x) => x.id !== t.id));
      toast({ title: "Deleted" });
    } catch (e: any) {
      toast({ title: "Delete failed", description: e?.message, variant: "destructive" });
    }
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center">
          <Music className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="font-semibold text-foreground">Music library</div>
          <div className="text-xs text-muted-foreground">Tag songs onto created reels & stories before posting</div>
        </div>
      </div>

      {/* Pixabay key */}
      <div className="bg-secondary/50 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            <div className="font-semibold text-sm text-foreground">Pixabay (free royalty-free music)</div>
          </div>
          <span className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-1 rounded-full ${
            hasPixabay ? "bg-green-500/15 text-green-500" : "bg-background text-muted-foreground"
          }`}>
            {hasPixabay ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
            {hasPixabay ? "Connected" : "Not set"}
          </span>
        </div>
        <input
          type="password"
          value={pixabayKey}
          onChange={(e) => setPixabayKey(e.target.value)}
          onFocus={() => { if (pixabayKey.startsWith("••")) setPixabayKey(""); }}
          placeholder="Your Pixabay API key"
          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono text-foreground"
        />
        <div className="flex items-center justify-between">
          <a href="https://pixabay.com/api/docs/" target="_blank" rel="noopener noreferrer"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            Get a free key <ExternalLink className="h-3 w-3" />
          </a>
          <button
            onClick={savePixabay}
            disabled={savingKey || !pixabayKey || pixabayKey.startsWith("••")}
            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {savingKey && <Loader2 className="h-3 w-3 animate-spin" />} Save key
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">Free tier: 100 requests / 60s, unlimited tracks. All Pixabay music is royalty-free.</p>
      </div>

      {/* Uploads */}
      <div className="bg-secondary/50 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-primary" />
          <div className="font-semibold text-sm text-foreground">Upload your own tracks</div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Track title *"
            className="px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground" />
          <input value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Artist (optional)"
            className="px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground" />
        </div>
        <input type="file" accept="audio/*" onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="block w-full text-xs text-muted-foreground file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary file:text-primary-foreground" />
        <button
          onClick={handleUpload}
          disabled={uploading || !file || !title.trim()}
          className="w-full px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
        >
          {uploading && <Loader2 className="h-3 w-3 animate-spin" />} Add to library
        </button>
      </div>

      {/* Track list */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-foreground">Your tracks ({tracks.length})</div>
        {loadingTracks ? (
          <div className="text-xs text-muted-foreground">Loading…</div>
        ) : tracks.length === 0 ? (
          <div className="text-xs text-muted-foreground py-4 text-center">No uploaded tracks yet.</div>
        ) : (
          <div className="space-y-1.5">
            {tracks.map((t) => (
              <div key={t.id} className="flex items-center gap-2 p-2 rounded-lg bg-secondary/40 border border-border">
                <button onClick={() => togglePlay(t.id, t.audio_url)}
                  className="h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  {playing === t.id ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-foreground truncate">{t.title}</div>
                  {t.artist && <div className="text-[10px] text-muted-foreground truncate">{t.artist}</div>}
                </div>
                <button onClick={() => deleteTrack(t)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default IntegrationsTab;
