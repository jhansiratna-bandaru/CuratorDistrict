import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Layers, Film, Image as ImageIcon, Users, Palette, GraduationCap, Settings as SettingsIcon,
  Sparkles, Plus, X, Search, Share2, Loader2, Play, Pause, Maximize2, Mic, Wand2,
  ChevronDown, GalleryHorizontal, Upload, Download, Square, AtSign, Volume2, Camera,
  User as UserIcon, LogOut, Wallet, CreditCard, SlidersHorizontal, RotateCcw, Boxes, Trash2,
  Move, Crosshair, MousePointer2, RefreshCw, Copy, MessageSquare,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { aiGenerationErrorMessage } from '@/lib/aiGenerationError';
import { CDStudioChat } from '@/components/studio/CDStudioChat';
import { DirectionSettings, DIRECTION_DEFAULT, directionDirective, type DirectionState } from '@/components/studio/DirectionSettings';
import { StudioAssetLibrary, uploadAndScreen, type PickedAsset } from '@/components/studio/StudioAssetLibrary';
import { videoFailureReason } from '@/lib/videoFailureReason';

// ─── Models (UI labels match screenshot) ───
type Model = { key: string; label: string; credits: number; aspects: string[]; resolutions: string[]; durations: number[]; comingSoon?: boolean; note?: string };
const MODELS: Model[] = [
  { key: 'seedance-pro', label: 'Seedance 2.0 Pro', credits: 12, aspects: ['9:16','1:1','16:9','2.39:1'], resolutions: ['480p','720p','1080p','4K'], durations: [3,5,8,10,15] },
  { key: 'seedance-25',  label: 'Seedance 2.5',     credits: 18, aspects: ['9:16','1:1','16:9','2.39:1'], resolutions: ['480p','720p'],          durations: [5,10,15,20,25,30], note: 'Up to 30s · 480p / 720p · up to 50 refs' },
  { key: 'kling',        label: 'Kling 3.0',         credits: 14, aspects: ['9:16','1:1','16:9'],         resolutions: ['480p','1080p'],         durations: [5,10,15] },
  { key: 'wan',          label: 'Veo 3.1',           credits: 20, aspects: ['9:16','1:1','16:9'],         resolutions: ['480p','720p','1080p'],  durations: [5,10,15] },
  { key: 'hailuo-pro',   label: 'Soul V2',           credits: 4,  aspects: ['9:16','1:1','16:9'],         resolutions: ['480p','720p','1080p'],  durations: [5,10,15] },
];
const RES_API: Record<string,string> = { '480p':'480p','720p':'720p','1080p':'1080p','4K':'2k' };

type Preset = { key: string; label: string; tint: string; directive: string };
const PRESET_GROUPS: { group: string; items: Preset[] }[] = [
  { group: 'Push & Pull', items: [
    { key: 'crash-zoom', label: 'Crash Zoom',   tint: 'from-amber-500/60 to-rose-500/60',  directive: 'sudden crash zoom-in on subject, fast push, motion blur' },
    { key: 'dolly-in',   label: 'Dolly-in',     tint: 'from-amber-600/60 to-orange-500/60', directive: 'slow dolly-in, steady push toward subject, cinematic' },
    { key: 'dolly-out',  label: 'Dolly-out',    tint: 'from-orange-500/60 to-yellow-500/60',directive: 'slow dolly-out, gradual reveal of environment around subject' },
    { key: 'vertigo',    label: 'Dolly Zoom',   tint: 'from-rose-500/60 to-red-600/60',     directive: 'vertigo dolly-zoom, focal length pull opposing camera dolly' },
    { key: 'snap-zoom',  label: 'Snap Zoom',    tint: 'from-pink-500/60 to-amber-500/60',   directive: 'snap zoom punch-in, single beat, no easing' },
  ]},
  { group: 'Orbit & Arc', items: [
    { key: 'orbit',      label: '360 Orbit',    tint: 'from-emerald-500/60 to-cyan-500/60', directive: 'full 360 orbit around subject, steady arc, smooth pace' },
    { key: 'half-orbit', label: '180 Arc',      tint: 'from-emerald-500/60 to-teal-500/60', directive: '180 degree arc move around subject, slow reveal' },
    { key: 'bullet',     label: 'Bullet Time',  tint: 'from-cyan-500/60 to-blue-500/60',    directive: 'bullet-time orbit, time slowed, dramatic parallax' },
  ]},
  { group: 'Drone & FPV', items: [
    { key: 'fpv',         label: 'FPV Sweep',    tint: 'from-violet-500/60 to-fuchsia-500/60', directive: 'FPV drone sweep, dynamic camera, immersive flythrough' },
    { key: 'aerial-rise', label: 'Aerial Rise',  tint: 'from-sky-500/60 to-blue-600/60',       directive: 'aerial crane rise, reveal landscape beyond subject' },
    { key: 'low-skim',    label: 'Low Skim',     tint: 'from-blue-500/60 to-indigo-500/60',    directive: 'low-altitude skim across ground plane, fast forward motion' },
  ]},
  { group: 'Handheld & Verite', items: [
    { key: 'handheld',   label: 'Handheld',     tint: 'from-slate-500/60 to-zinc-500/60',   directive: 'handheld camera, natural micro-shake, documentary feel' },
    { key: 'shoulder',   label: 'Shoulder',     tint: 'from-zinc-500/60 to-stone-500/60',   directive: 'shoulder-mounted follow, organic sway, verite tone' },
    { key: 'whip-pan',   label: 'Whip Pan',     tint: 'from-fuchsia-500/60 to-rose-500/60', directive: 'whip pan transition, motion blur smear across frame' },
  ]},
  { group: 'Static & Reveal', items: [
    { key: 'locked',     label: 'Locked Off',   tint: 'from-neutral-500/60 to-zinc-700/60', directive: 'locked-off static frame, controlled subject motion within' },
    { key: 'tilt-up',    label: 'Tilt Up',      tint: 'from-indigo-500/60 to-violet-500/60', directive: 'slow tilt up from floor to ceiling, reveal scale' },
    { key: 'parallax',   label: 'Parallax',     tint: 'from-teal-500/60 to-emerald-500/60', directive: 'lateral parallax track, foreground rakes past camera' },
  ]},
];
const PRESETS: Preset[] = PRESET_GROUPS.flatMap(g => g.items);

// "None" lets the user opt out of injecting any style directive into the
// final prompt — useful when they want the model to follow ONLY their
// hand-written prompt without any preset bias.
const STYLES = ['None','Cinematic','Noir','Warm','B&W'] as const;

type DirShot = {
  id: string; shot_number: string; title: string; beat: string;
  shot_type: string; camera_angle: string; camera_movement: string;
  lens: string; lighting: string; duration_seconds: number;
  prompt: string; reference_tags: string[];
  status: 'idle'|'generating'|'queued'|'ready'|'failed'|'draft';
  submittedAnimaticId?: string;
  refs: { id: string; publicUrl: string; tag: string; role: 'character'|'location'|'prop'|'style'|'subject'|'other' }[];
  audio?: { publicUrl: string; tag: string; durationSec?: number } | null;
};

const slugify = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function CDAdStudio() {
  const navigate = useNavigate();
  // Standalone studio — the project container is picked locally instead of a
  // global provider.
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  // ── state ──
  const [sceneText, setSceneText] = useState('');
  const [breaking, setBreaking] = useState(false);
  const [shots, setShots] = useState<DirShot[]>([]);
  const [activeShotId, setActiveShotId] = useState<string | null>(null);

  const [modelKey, setModelKey] = useState('seedance-pro');
  const [aspect, setAspect] = useState('16:9');
  const [resolution, setResolution] = useState('1080p');
  const [duration, setDuration] = useState(3);
  // `motion === null` means "None" — no camera-motion directive is added to
  // the prompt or sent to the enhancer. Same idea for `intensityAuto`
  // (intensity NA) and `styleLook === 'None'`.
  const [motion, setMotion] = useState<string | null>(null);
  const [motionIntensity, setMotionIntensity] = useState(50);
  const [intensityAuto, setIntensityAuto] = useState(false);
  const [styleLook, setStyleLook] = useState<string>('Cinematic');
  const [direction, setDirection] = useState<DirectionState>(DIRECTION_DEFAULT);
  const [directorSkill, setDirectorSkill] = useState<'None'|'Cinematic'|'Doc'|'Music Video'>('Cinematic');
  const [tab, setTab] = useState<'Video'|'Image'|'History'>('Video');
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [enhancing, setEnhancing] = useState(false);
  const [listening, setListening] = useState(false);
  // Free-form prompt buffer when there is no active shot — typing here must
  // NEVER auto-create shots in the left panel. A shot is only created when the
  // user explicitly clicks Generate.
  const [manualPrompt, setManualPrompt] = useState('');
  const recogRef = useRef<any>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  // Left "Scene Director" panel is collapsible — opens only when user clicks
  // the "Scene → Video" header button. Default closed for a clean canvas.
  const [sceneOpen, setSceneOpen] = useState(false);
  // AI assistant chat — split panel alongside the studio composer.
  const [chatOpen, setChatOpen] = useState(false);

  // Audio recording state (per-shot dialogue/modulation reference)
  const [recording, setRecording] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioFileRef = useRef<HTMLInputElement>(null);

  // Generate audio toggle (Seedance native audio track). Default ON so
  // Seedance produces a synced ambient/foley + dialogue track along with the
  // video. Turn off for silent renders (cheaper / faster, and useful when
  // you plan to score the shot manually).
  const [generateAudio, setGenerateAudio] = useState(true);

  // Negative prompt (what the model must avoid). Toggleable — when off the
  // engine defaults are used instead.
  const [negativeEnabled, setNegativeEnabled] = useState(false);
  const [negativePrompt, setNegativePrompt] = useState('');

  // Frame picker (extract stills from a previously generated video)
  const [framePickerOpen, setFramePickerOpen] = useState(false);
  // Drag & drop highlight for the references drop zone
  const [refDragOver, setRefDragOver] = useState(false);

  const baseModel = useMemo(() => MODELS.find(m => m.key === modelKey)!, [modelKey]);

  useEffect(() => {
    if (!model.aspects.includes(aspect)) setAspect(model.aspects.find(a => a === '16:9') || model.aspects[0]);
    if (!model.resolutions.includes(resolution)) setResolution(model.resolutions[model.resolutions.length-1]);
    if (!model.durations.includes(duration)) setDuration(model.durations[0]);
  }, [modelKey]); // eslint-disable-line

  const active = useMemo(() => shots.find(s => s.id === activeShotId) || null, [shots, activeShotId]);

  // ── Credits ──
  const { data: credits } = useQuery({
    queryKey: ['cd-studio-credits'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { balance: 0, plan: 'free' as string, email: '' as string };
      const { data } = await supabase
        .from('user_credits')
        .select('balance')
        .eq('user_id', user.id)
        .maybeSingle();
      return { balance: data?.balance ?? 0, plan: 'free' as string, email: user.email ?? '' };
    },
    refetchInterval: 15000,
  });

  // ── Admin-configurable model costs (overrides hard-coded MODELS) ──
  const { data: costOverrides } = useQuery({
    queryKey: ['cd-studio-cost-overrides'],
    queryFn: async () => {
      const { data } = await supabase
        .from('feature_credit_costs')
        .select('feature,cost');
      const map: Record<string, number> = {};
      (data ?? []).forEach((r: any) => { map[r.feature] = r.cost; });
      return map;
    },
    refetchInterval: 30000,
  });
  const liveModels = useMemo<Model[]>(() => MODELS.map(m => ({
    ...m,
    credits: costOverrides?.[`manual_video_${m.key}`] ?? m.credits,
  })), [costOverrides]);
  const model = useMemo(() => liveModels.find(m => m.key === modelKey) || baseModel, [liveModels, modelKey, baseModel]);

  // Aggregate all uploaded references across every shot in the session, deduped by URL.
  type MentionRef = { id: string; publicUrl: string; tag: string; role: DirShot['refs'][number]['role']; kind: 'image'|'video'|'audio'; shotNumber?: string };
  const allRefs = useMemo<MentionRef[]>(() => {
    const out: MentionRef[] = [];
    const seen = new Set<string>();
    for (const s of shots) {
      for (const r of s.refs) {
        if (seen.has(r.publicUrl)) continue;
        seen.add(r.publicUrl);
        const isVid = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(r.publicUrl);
        out.push({ id: r.id, publicUrl: r.publicUrl, tag: r.tag, role: r.role, kind: isVid ? 'video' : 'image', shotNumber: s.shot_number });
      }
      if (s.audio && !seen.has(s.audio.publicUrl)) {
        seen.add(s.audio.publicUrl);
        out.push({ id: `a-${s.id}`, publicUrl: s.audio.publicUrl, tag: s.audio.tag, role: 'other', kind: 'audio', shotNumber: s.shot_number });
      }
    }
    return out;
  }, [shots]);

  const filteredRefs = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase();
    if (!q) return allRefs;
    return allRefs.filter(r =>
      r.tag.toLowerCase().includes(q) ||
      r.role.toLowerCase().includes(q) ||
      (r.shotNumber || '').toLowerCase().includes(q)
    );
  }, [allRefs, mentionQuery]);

  const patchShot = (id: string, patch: Partial<DirShot>) =>
    setShots(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));

  // ── poll animatics for progress ──
  const { data: animatics = [] } = useQuery({
    queryKey: ['cd-studio-animatics'],
    queryFn: async () => {
      const { data } = await supabase
        .from('animatics')
        .select('id,status,video_url,thumbnail_url,duration_seconds,frame_timings,created_at,updated_at,title')
        .order('created_at', { ascending: false })
        .limit(100);
      return (data || []).filter((a: any) => a.frame_timings?.pipeline === 'manual-prompt' || a.frame_timings?.pipeline === 'manual-studio');
    },
    refetchInterval: 4000,
  });

  // Hydrate shot statuses from animatics
  useEffect(() => {
    if (!animatics.length || !shots.length) return;
    setShots(prev => prev.map(s => {
      if (!s.submittedAnimaticId) return s;
      const a: any = animatics.find((x: any) => x.id === s.submittedAnimaticId);
      if (!a) return s;
      if (a.status === 'completed') return { ...s, status: 'ready' };
      if (a.status === 'failed') return { ...s, status: 'failed' };
      return s;
    }));
  }, [animatics]); // eslint-disable-line

  // Poll fal status
  useEffect(() => {
    const pend = animatics.filter((a: any) => a.status === 'generating' && a.frame_timings?.provider === 'fal' && a.frame_timings?.pendingRequests?.length);
    if (!pend.length) return;
    const iv = setInterval(async () => {
      const { data: sess } = await supabase.auth.getSession();
      const pid = (import.meta as any).env.VITE_SUPABASE_PROJECT_ID;
      for (const a of pend) {
        try {
          await fetch(`https://${pid}.supabase.co/functions/v1/check-fal-status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess?.session?.access_token ?? ''}`, apikey: (import.meta as any).env.VITE_SUPABASE_PUBLISHABLE_KEY },
            body: JSON.stringify({ animaticId: (a as any).id }),
          });
        } catch {/* noop */}
      }
    }, 7000);
    return () => clearInterval(iv);
  }, [animatics]);

  const activeAnimatic = useMemo(() => {
    if (!active?.submittedAnimaticId) return null;
    return (animatics as any[]).find(a => a.id === active.submittedAnimaticId) || null;
  }, [animatics, active]);

  // Preview override — clicking a history card pins that render in the stage.
  const [previewAnimatic, setPreviewAnimatic] = useState<any | null>(null);
  useEffect(() => { setPreviewAnimatic(null); }, [activeShotId]);
  const shownAnimatic = useMemo(() => {
    if (!previewAnimatic) return activeAnimatic;
    return (animatics as any[]).find(a => a.id === previewAnimatic.id) || previewAnimatic;
  }, [previewAnimatic, activeAnimatic, animatics]);

  // Attach any public URL (e.g. a previous generation) as a reference.
  const addRefFromUrl = (url: string, tag: string, role: DirShot['refs'][number]['role'] = 'subject') => {
    const target = active ?? ensureActiveShot();
    setShots(prev => prev.map(s => s.id === target.id
      ? (s.refs.some(r => r.publicUrl === url) ? s : { ...s, refs: [...s.refs, { id: `r-${Date.now()}`, publicUrl: url, tag, role }] })
      : s));
  };

  const useGenerationAsRef = (a: any) => {
    if (!a?.video_url) return toast.error('This generation has no video yet.');
    const tag = `gen-${String(a.id).slice(0, 6)}`;
    addRefFromUrl(a.video_url, tag, 'other');
    toast.success(`Added @${tag} as a reference`);
  };

  const rerunGeneration = (a: any) => {
    const ft = a?.frame_timings || {};
    const text = ft.promptText || a?.title || '';
    if (!text) return toast.error('No prompt stored for this generation.');
    if (ft.modelKey && MODELS.some(m => m.key === ft.modelKey)) setModelKey(ft.modelKey);
    if (ft.aspectRatio) setAspect(ft.aspectRatio);
    if (ft.resolutionLabel) setResolution(ft.resolutionLabel);
    if (ft.durationSeconds) setDuration(Number(ft.durationSeconds));
    setActiveShotId(null);
    setManualPrompt(text);
    setPreviewAnimatic(null);
    toast.success('Loaded into composer — tweak and hit Generate.');
    requestAnimationFrame(() => promptRef.current?.focus());
  };

  // ── scene breakdown ──
  const breakScene = async () => {
    if (sceneText.trim().length < 20) return toast.error('Paste a scene (at least 20 characters).');
    setBreaking(true);
    try {
      const { data, error } = await supabase.functions.invoke('breakdown-scene-to-shots', {
        body: { sceneText, engine: modelKey, aspectRatio: aspect, references: [] },
      });
      if (error) throw error;
      const arr = (data as any)?.shots;
      if (!Array.isArray(arr) || !arr.length) throw new Error('No shots returned.');
      const next: DirShot[] = arr.map((s: any, i: number) => ({
        id: `s-${Date.now()}-${i}`,
        shot_number: s.shot_number || String(i+1).padStart(2,'0'),
        title: s.title || `Shot ${i+1}`,
        beat: s.beat || '',
        shot_type: s.shot_type || '',
        camera_angle: s.camera_angle || '',
        camera_movement: s.camera_movement || '',
        lens: s.lens || '',
        lighting: s.lighting || '',
        duration_seconds: Number(s.duration_seconds) || 5,
        prompt: s.prompt || '',
        reference_tags: Array.isArray(s.reference_tags) ? s.reference_tags : [],
        status: 'idle',
        refs: [],
      }));
      setShots(next);
      setActiveShotId(next[0].id);
      toast.success(`Scene broken into ${next.length} shots.`);
    } catch (e: any) {
      toast.error(aiGenerationErrorMessage(e, 'scene-breakdown'));
    } finally { setBreaking(false); }
  };

  // ── manual add shot ──
  const addShot = () => {
    const i = shots.length;
    const s: DirShot = {
      id: `s-${Date.now()}-${i}`,
      shot_number: String(i+1).padStart(2,'0'),
      title: `New shot`,
      beat: '', shot_type: '', camera_angle: '', camera_movement: '',
      lens: '50mm', lighting: '', duration_seconds: duration, prompt: '',
      reference_tags: [], status: 'draft', refs: [],
    };
    setShots(p => [...p, s]);
    setActiveShotId(s.id);
  };

  // ── upload reference ──
  const refInputRef = useRef<HTMLInputElement>(null);
  const frameInputRef = useRef<HTMLInputElement>(null);
  const [frameSlot, setFrameSlot] = useState<'start' | 'end'>('start');
  const [startFrameUrl, setStartFrameUrl] = useState<string | null>(null);
  const [endFrameUrl, setEndFrameUrl] = useState<string | null>(null);
  const uploadFrame = async (file: File, slot: 'start' | 'end') => {
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `cd-studio-frames/${selectedProjectId || 'standalone'}/${Date.now()}-${slot}.${ext}`;
      const { error } = await supabase.storage.from('ad-videos').upload(path, file, { contentType: file.type || 'image/png', upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('ad-videos').getPublicUrl(path);
      if (slot === 'start') setStartFrameUrl(data.publicUrl); else setEndFrameUrl(data.publicUrl);
      toast.success(`${slot === 'start' ? 'First' : 'Last'} frame set`);
    } catch (e: any) { toast.error(e?.message || 'Frame upload failed'); }
  };
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploadingRefs, setUploadingRefs] = useState(false);

  // Attach already-screened library assets to the active shot (creating one if
  // needed — the free prompt text is carried over, never lost).
  const attachPicked = (picked: PickedAsset[]) => {
    if (!picked.length) return;
    const target = active ?? ensureActiveShot();
    setShots(prev => prev.map(s => {
      if (s.id !== target.id) return s;
      const existing = new Set(s.refs.map(r => r.publicUrl));
      const add = picked
        .filter(p => !existing.has(p.url))
        .map((p, i) => ({
          id: `r-${Date.now()}-${i}`,
          publicUrl: p.url,
          tag: p.tag,
          role: (p.kind === 'image' ? 'subject' : 'other') as DirShot['refs'][number]['role'],
        }));
      return { ...s, refs: [...s.refs, ...add] };
    }));
    toast.success(`${picked.length} reference${picked.length === 1 ? '' : 's'} attached`);
  };

  // Upload one or more files: each is policy-screened before it is attached.
  const onAddRefFiles = async (files: File[] | FileList) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    // Create the shot up-front so the prompt carry-over happens once.
    if (!active) ensureActiveShot();
    setUploadingRefs(true);
    const okay: PickedAsset[] = [];
    for (const f of arr) {
      const a = await uploadAndScreen(f, selectedProjectId);
      if (a) okay.push({ url: a.url, tag: a.tag, kind: a.kind });
    }
    setUploadingRefs(false);
    if (okay.length) attachPicked(okay);
  };
  const onAddRef = (file: File) => onAddRefFiles([file]);

  // Attach an extracted video frame (blob) as a reference image.
  const addRefFromBlob = async (blob: Blob, tag: string) => {
    const target = active ?? ensureActiveShot();
    const path = `cd-studio/${selectedProjectId || 'standalone'}/frames/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const { error } = await supabase.storage.from('ad-videos').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('ad-videos').getPublicUrl(path);
    setShots(prev => prev.map(s => s.id === target.id
      ? { ...s, refs: [...s.refs, { id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, publicUrl: data.publicUrl, tag, role: 'subject' as const }] }
      : s));
    return data.publicUrl;
  };

  // ── presets ──
  const applyPreset = (p: typeof PRESETS[number]) => {
    setPresetsOpen(false);
    if (!active) {
      // create a draft shot on the fly so users can compose freely
      addShot();
      setTimeout(() => applyPreset(p), 0);
      return;
    }
    setMotion(p.label);
    const directive = `\n[Camera Motion] ${p.directive}.`;
    patchShot(active.id, { camera_movement: p.label, prompt: (active.prompt + directive).trim() });
  };

  // ── ensure-shot helper for manual prompt typing ──
  const ensureActiveShot = (): DirShot => {
    if (active) return active;
    const i = shots.length;
    // Carry over whatever the user already typed in the free prompt buffer so
    // attaching a reference never wipes the prompt.
    const carried = manualPrompt;
    const s: DirShot = {
      id: `s-${Date.now()}-${i}`,
      shot_number: String(i+1).padStart(2,'0'),
      title: 'Manual shot',
      beat: '', shot_type: '', camera_angle: '', camera_movement: '',
      lens: '50mm', lighting: '', duration_seconds: duration, prompt: carried,
      reference_tags: [], status: 'draft', refs: [], audio: null,
    };
    setShots(p => [...p, s]);
    setActiveShotId(s.id);
    if (carried) setManualPrompt('');
    return s;
  };

  // ── prompt change handler ──
  const onPromptChange = (val: string) => {
    // Do NOT auto-create a shot while typing. Manual prompt must not interfere
    // with the Shots list — a shot is only created when the user clicks Generate
    // (see generateFromManualPrompt below) or breaks down a scene.
    if (active) patchShot(active.id, { prompt: val });
    else setManualPrompt(val);
    const caret = promptRef.current?.selectionStart ?? val.length;
    const before = val.slice(0, caret);
    const m = before.match(/(?:^|[\s,.;:!?\-—\n\r\t(\[{"'`])@([A-Za-z0-9_-]*)$/) || (before.startsWith('@') ? before.match(/^@([A-Za-z0-9_-]*)$/) : null);
    if (m) { setMentionQuery(m[1] || ''); setMentionOpen(true); }
    else if (mentionOpen) { setMentionOpen(false); setMentionQuery(''); }
  };

  const insertMention = (ref: { id: string; publicUrl: string; tag: string; role: DirShot['refs'][number]['role'] }) => {
    const ta = promptRef.current;
    const txt = active ? (active.prompt || '') : (manualPrompt || '');
    const caret = ta?.selectionStart ?? txt.length;
    const before = txt.slice(0, caret);
    const after = txt.slice(caret);
    const stripped = before.replace(/@([A-Za-z0-9_-]*)$/, '');
    const insertion = `@${ref.tag} `;
    const finalText = stripped + insertion + after;
    const newCaret = (stripped + insertion).length;
    if (active) {
      const hasRef = active.refs.some(r => r.publicUrl === ref.publicUrl);
      const nextRefs = hasRef ? active.refs : [...active.refs, { id: `r-${Date.now()}`, publicUrl: ref.publicUrl, tag: ref.tag, role: ref.role }];
      const nextTags = active.reference_tags.includes(ref.tag) ? active.reference_tags : [...active.reference_tags, ref.tag];
      patchShot(active.id, { prompt: finalText, refs: nextRefs, reference_tags: nextTags });
    } else {
      setManualPrompt(finalText);
    }
    setMentionOpen(false);
    setMentionQuery('');
    requestAnimationFrame(() => {
      const el = promptRef.current;
      if (!el) return;
      el.focus();
      try { el.setSelectionRange(newCaret, newCaret); } catch {}
    });
  };

  // ── voice-to-text dictation ──
  const toggleDictation = () => {
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return toast.error('Voice dictation is not supported in this browser.');
    if (listening && recogRef.current) {
      recogRef.current.stop(); setListening(false); return;
    }
    const r = new SR();
    r.lang = 'en-US'; r.interimResults = true; r.continuous = true;
    let baseline = active ? (active.prompt || '') : manualPrompt;
    r.onresult = (e: any) => {
      let txt = '';
      for (let i = e.resultIndex; i < e.results.length; i++) txt += e.results[i][0].transcript;
      const next = (baseline ? baseline + ' ' : '') + txt;
      if (active) patchShot(active.id, { prompt: next });
      else setManualPrompt(next);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    r.start(); recogRef.current = r; setListening(true);
  };

  // ── enhance prompt ──
  const enhancePrompt = async () => {
    const promptText = active ? active.prompt : manualPrompt;
    if (!promptText.trim()) return toast.error('Prompt is empty.');
    setEnhancing(true);
    try {
      const { data, error } = await supabase.functions.invoke('canvas-suggest-prompt', {
        body: {
          kind: 'previz',
          sceneText,
          shotTitle: active?.title || 'Manual prompt',
          shotAction: promptText,
          shotDescription: promptText,
          shotCameraMovement: (active?.camera_movement || motion || ''),
          shotLens: active?.lens || '', shotLighting: active?.lighting || '',
          shotType: active?.shot_type || '', shotAngle: active?.camera_angle || '',
          visualStyle: styleLook === 'None' ? '' : styleLook,
          motionIntensity: intensityAuto ? null : motionIntensity,
          aspectRatio: aspect, durationSec: duration,
        },
      });
      if (error) throw error;
      const enriched = (data as any)?.prompt;
      if (!enriched) throw new Error('No prompt returned');
      if (active) patchShot(active.id, { prompt: enriched });
      else setManualPrompt(enriched);
      toast.success('Prompt enhanced');
    } catch (e: any) { toast.error(aiGenerationErrorMessage(e, 'prompt-enhance')); }
    finally { setEnhancing(false); }
  };

  // ── audio: record / upload ──
  const uploadAudioBlob = async (blob: Blob, suggestedName: string) => {
    const s = ensureActiveShot();
    try {
      const ext = suggestedName.split('.').pop() || 'webm';
      const path = `cd-studio-audio/${selectedProjectId || 'standalone'}/${Date.now()}-${s.id}.${ext}`;
      const { error } = await supabase.storage.from('ad-videos').upload(path, blob, { contentType: blob.type || 'audio/webm', upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('ad-videos').getPublicUrl(path);
      patchShot(s.id, { audio: { publicUrl: data.publicUrl, tag: suggestedName.replace(/\.[^.]+$/, '').slice(0, 18) || 'dialogue' } });
      toast.success('Audio reference attached');
    } catch (e: any) { toast.error(e?.message || 'Audio upload failed'); }
  };
  const toggleRecord = async () => {
    if (recording) { mediaRecRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => e.data.size > 0 && audioChunksRef.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await uploadAudioBlob(blob, `dialogue-${Date.now()}.webm`);
        setRecording(false);
      };
      mr.start(); mediaRecRef.current = mr; setRecording(true);
    } catch (e: any) { toast.error(e?.message || 'Mic permission denied'); }
  };

  // ── generate ──
  const generateShot = async (s: DirShot) => {
    if (!s.prompt.trim()) return toast.error('Shot has no prompt');
    const typedTags = Array.from(new Set((s.prompt.match(/@([A-Za-z0-9_-]+)/g) || []).map(t => t.slice(1).toLowerCase())));
    if (typedTags.length) {
      const existing = new Set(s.refs.map(r => r.tag.toLowerCase()));
      const extras = allRefs
        .filter(r => typedTags.includes(r.tag.toLowerCase()) && !existing.has(r.tag.toLowerCase()))
        .map(r => ({ id: `r-${Date.now()}-${r.tag}`, publicUrl: r.publicUrl, tag: r.tag, role: r.role }));
      if (extras.length) {
        s = { ...s, refs: [...s.refs, ...extras], reference_tags: Array.from(new Set([...s.reference_tags, ...typedTags])) };
        patchShot(s.id, { refs: s.refs, reference_tags: s.reference_tags });
      }
    }
    patchShot(s.id, { status: 'generating' });
    try {
      // ensure scene container
      let sceneId: string | null = null;
      if (selectedProjectId) {
        const { data: ex } = await supabase.from('scenes').select('id').eq('project_id', selectedProjectId).eq('slugline', 'CD AD STUDIO').maybeSingle();
        if (ex?.id) sceneId = ex.id;
        else {
          const { data: ns } = await supabase.from('scenes').insert([{ project_id: selectedProjectId, scene_number: 9998, slugline: 'CD AD STUDIO', description: 'CD Ad Studio container.' }] as any).select('id').single();
          sceneId = (ns as any)?.id ?? null;
        }
      }
      // Send the user's prompt VERBATIM. Only Direction dials the user
      // explicitly overrode are appended.
      const finalPrompt = `${s.prompt}${directionDirective(direction)}`;

      const useEngine = (modelKey === 'seedance-pro' && s.refs.length > 0 && !startFrameUrl && !endFrameUrl)
        ? 'seedance-pro-rtv'
        : modelKey;

      const isImageUrl = (u: string) => !/\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(u);
      const imageRefUrls = s.refs.map(r => r.publicUrl).filter(isImageUrl);
      const allRefUrls = s.refs.map(r => r.publicUrl);
      const videoRefUrls = modelKey === 'seedance-25'
        ? allRefUrls.filter(u => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u))
        : [];
      const audioRefUrls = modelKey === 'seedance-25'
        ? [...allRefUrls.filter(u => /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(u)), ...(s.audio?.publicUrl ? [s.audio.publicUrl] : [])]
        : [];
      const { data, error } = await supabase.functions.invoke('generate-previz-fal', {
        body: {
          projectId: selectedProjectId || undefined,
          sceneId: sceneId || undefined,
          shotId: `studio-${s.id}`,
          firstFrameUrl: startFrameUrl,
          lastFrameUrl: endFrameUrl,
          referenceUrls: imageRefUrls,
          videoReferenceUrls: videoRefUrls,
          audioReferenceUrls: audioRefUrls,
          customPrompt: finalPrompt,
          aspectRatio: aspect,
          duration,
          resolution: RES_API[resolution] || '1080p',
          engine: useEngine,
          isCutShot: !endFrameUrl,
          negativePrompt: negativeEnabled && negativePrompt.trim() ? negativePrompt.trim() : null,
          audioUrl: s.audio?.publicUrl ?? null,
          audioType: s.audio ? 'dialogue' : null,
          dialogue: s.audio ? `Use attached audio (${s.audio.publicUrl}) for character dialogue & vocal modulation; lip-sync to it.` : null,
          generateAudio,
        },
      });
      if (error) throw error;
      const animaticId = (data as any)?.animaticId;
      if (animaticId) {
        const { data: an } = await supabase.from('animatics').select('frame_timings').eq('id', animaticId).single();
        const ft = ((an as any)?.frame_timings || {}) as any;
        await supabase.from('animatics').update({
          title: `${s.shot_number} · ${s.title}`,
          frame_timings: { ...ft, pipeline: 'manual-studio', promptText: finalPrompt, refUrls: imageRefUrls, modelKey, aspectRatio: aspect, resolutionLabel: resolution, durationSeconds: duration, shotNumber: s.shot_number, shotTitle: s.title },
        }).eq('id', animaticId);
        patchShot(s.id, { submittedAnimaticId: animaticId });
      }
      toast.success(`Shot ${s.shot_number} submitted`);
    } catch (e: any) {
      console.error(e);
      patchShot(s.id, { status: 'failed' });
      toast.error(aiGenerationErrorMessage(e, 'video-gen'));
    }
  };

  const renderSequence = async () => {
    const queue = shots.filter(s => s.status === 'idle' || s.status === 'draft' || s.status === 'failed');
    if (!queue.length) return toast('Nothing queued.');
    for (const s of queue) {
      patchShot(s.id, { status: 'queued' });
    }
    for (const s of queue) {
      await generateShot(s);
    }
  };

  // Create a one-off shot from the free manual-prompt buffer and submit it.
  const generateFromManualPrompt = async () => {
    const text = manualPrompt.trim();
    if (!text) return toast.error('Type a prompt first.');
    const mentionedTags = Array.from(new Set((text.match(/@([A-Za-z0-9_-]+)/g) || []).map(t => t.slice(1).toLowerCase())));
    const attachedRefs = allRefs
      .filter(r => mentionedTags.includes(r.tag.toLowerCase()))
      .map(r => ({ id: `r-${Date.now()}-${r.tag}`, publicUrl: r.publicUrl, tag: r.tag, role: r.role }));
    const i = shots.length;
    const s: DirShot = {
      id: `s-${Date.now()}-${i}`,
      shot_number: String(i+1).padStart(2,'0'),
      title: text.slice(0, 40) || 'Manual shot',
      beat: '', shot_type: '', camera_angle: '',
      camera_movement: motion || '',
      lens: '50mm', lighting: '', duration_seconds: duration,
      prompt: text,
      reference_tags: mentionedTags,
      status: 'draft',
      refs: attachedRefs,
      audio: null,
    };
    setShots(p => [...p, s]);
    setActiveShotId(s.id);
    setManualPrompt('');
    await generateShot(s);
  };

  const deleteShot = (id: string) => {
    setShots(prev => prev.filter(s => s.id !== id));
    if (activeShotId === id) setActiveShotId(null);
  };

  const totalRuntime = shots.reduce((a, s) => a + (s.duration_seconds || 0), 0);
  const fmt = (n: number) => `${String(Math.floor(n/60)).padStart(2,'0')}:${String(Math.floor(n%60)).padStart(2,'0')}`;

  const railItems = [
    { k: 'scenes', label: 'Scenes', icon: Layers },
    { k: 'shots',  label: 'Shots',  icon: Film },
    { k: 'presets',label: 'Presets',icon: Sparkles },
    { k: 'refs',   label: 'Refs',   icon: ImageIcon },
    { k: 'cast',   label: 'Cast',   icon: Users },
    { k: 'brand',  label: 'Brand',  icon: Palette },
    { k: 'expert', label: 'Expert', icon: GraduationCap },
    { k: 'setup',  label: 'Setup',  icon: SettingsIcon },
  ] as const;

  // ── render ──
  return (
    <div className="cd-ad-studio h-dvh w-full overflow-hidden flex flex-col font-sans">
      {/* ── Top bar ── */}
      <header className="studio-header h-16 flex items-center gap-3 px-4 shrink-0 z-30">
        {/* Brand */}
        <div className="flex items-center gap-2.5 pr-3">
          <div className="w-8 h-8 rounded-xl studio-gradient flex items-center justify-center text-black font-extrabold text-sm shadow-lg">CD</div>
          <div className="leading-none">
            <div className="studio-wordmark">CD Ad Studio</div>
            <div className="text-[9px] tracking-[0.26em] opacity-45 mt-0.5">ADS, ENGINEERED</div>
          </div>
        </div>

        <div className="h-7 w-px" style={{ background: 'hsl(var(--studio-border))' }} />

        {/* Studio switcher */}
        <div className="studio-seg ml-1">
          {([
            { k: 'Video' as const,   label: 'Video' },
            { k: 'Image' as const,   label: 'Image' },
            { k: 'History' as const, label: 'History' },
          ]).map(t => (
            <button key={t.k} data-on={tab === t.k} onClick={() => setTab(t.k)}>{t.label}</button>
          ))}
        </div>

        <div className="flex-1" />

        {/* AI assistant chat */}
        <button
          onClick={() => setChatOpen(v => !v)}
          className={`h-9 px-3 rounded-xl text-[11.5px] font-semibold flex items-center gap-1.5 border transition ${chatOpen ? 'studio-gradient text-black border-transparent' : 'studio-icon-btn'}`}
          title="Studio Assistant"
        >
          <MessageSquare className="w-3.5 h-3.5" /> Studio Assistant
        </button>

        <button onClick={() => setTab('History')} className="studio-icon-btn w-9 h-9 rounded-xl flex items-center justify-center" title="Gallery">
          <GalleryHorizontal className="w-4 h-4" />
        </button>

        <div
          className="studio-icon-btn px-3 h-9 rounded-full flex items-center gap-2 text-[11.5px] font-medium"
          title={`Plan: ${credits?.plan ?? 'free'}`}
        >
          <span className="w-2 h-2 rounded-full" style={{ background: 'hsl(var(--studio-accent-warm))' }} />
          <span className="tabular-nums">{(credits?.balance ?? 0).toLocaleString()}</span>
          <span className="opacity-60">credits</span>
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <button
              className="w-9 h-9 rounded-full flex items-center justify-center hover:opacity-90 studio-gradient text-black text-xs font-bold"
              title="Account"
            >
              {(credits?.email || 'U').slice(0,1).toUpperCase()}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" sideOffset={10} className="studio-menu w-72 p-2 rounded-2xl">
            <div className="px-2 py-2 border-b" style={{ borderColor: 'hsl(var(--studio-border))' }}>
              <div className="text-[10px] uppercase tracking-[0.2em] opacity-55">Signed in</div>
              <div className="text-xs font-medium truncate">{credits?.email || '—'}</div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'hsl(var(--studio-accent-warm))' }} />
                <span className="tabular-nums">{(credits?.balance ?? 0).toLocaleString()}</span>
                <span className="opacity-60">credits ·</span>
                <span className="capitalize opacity-80">{credits?.plan ?? 'free'}</span>
              </div>
            </div>

            <button onClick={() => { setTab('Video'); setSceneOpen(v => !v); }} className="studio-menu-item">
              <Layers className="w-3.5 h-3.5" /> Scene → Video {sceneOpen && <span className="ml-auto text-[10px] opacity-60">on</span>}
            </button>
            <button onClick={() => setTab('History')} className="studio-menu-item">
              <GalleryHorizontal className="w-3.5 h-3.5" /> My gallery
            </button>
            <div className="my-1 border-t" style={{ borderColor: 'hsl(var(--studio-border))' }} />
            <button
              onClick={async () => { await supabase.auth.signOut(); navigate('/'); }}
              className="studio-menu-item text-red-300"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </PopoverContent>
        </Popover>
      </header>

      {/* ── Body ── */}
      <div className="studio-body flex-1 flex min-h-0 min-w-0">
      <div className="flex-1 flex flex-col min-h-0 min-w-0">
      {tab === 'Image' ? (
        <ImageStudioPanel projectId={selectedProjectId} />
      ) : tab === 'History' ? (
        <HistoryPanel projectId={selectedProjectId} />
      ) : (
      <>
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
        {/* Scene rail — optional narrative column */}
        {sceneOpen && (
        <aside className="w-full lg:w-[320px] border-b lg:border-b-0 lg:border-r flex flex-col min-h-0 shrink-0" style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-bg))' }}>
          <div className="px-4 pt-3 flex items-center justify-between">
            <span className="text-[11px] tracking-widest opacity-70">SCENE → VIDEO</span>
            <button onClick={() => setSceneOpen(false)} className="w-6 h-6 rounded hover:bg-white/5 flex items-center justify-center" title="Collapse">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="p-4 pb-3">
                <h2 className="text-base font-semibold">Scene Director</h2>
                <p className="text-xs mt-0.5" style={{ color: 'hsl(var(--studio-muted))' }}>Paste a scene — auto-split into shots.</p>
          </div>
              <div className="px-4">
                <textarea
                  value={sceneText}
                  onChange={(e) => setSceneText(e.target.value)}
                  placeholder={'INT. RAIN-STREAKED CAFÉ — NIGHT. Maya sits alone, scrolling her phone...'}
                  className="w-full h-36 resize-none rounded-lg p-3 text-xs leading-relaxed outline-none border"
                  style={{ background: 'hsl(var(--studio-panel))', borderColor: 'hsl(var(--studio-border))' }}
                />
                <button
                  onClick={breakScene}
                  disabled={breaking}
                  className="mt-3 w-full h-11 rounded-lg studio-gradient studio-on-accent font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {breaking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  {breaking ? 'Breaking scene…' : 'Break into shots'}
                </button>
                <div className="mt-3 flex items-center justify-between rounded-lg px-3 py-2 text-xs" style={{ background: 'hsl(var(--studio-panel))' }}>
                  <span style={{ color: 'hsl(var(--studio-muted))' }}>Director skill</span>
                  <select value={directorSkill} onChange={(e) => setDirectorSkill(e.target.value as any)} className="bg-transparent outline-none text-xs">
                    <option className="text-black">None</option>
                    <option className="text-black">Cinematic</option>
                    <option className="text-black">Doc</option>
                    <option className="text-black">Music Video</option>
                  </select>
                </div>
              </div>

              <div className="px-4 mt-4 flex items-center justify-between">
                <span className="text-[11px] tracking-widest opacity-70">SHOTS {shots.length}</span>
                <button onClick={addShot} className="text-xs flex items-center gap-1 opacity-80 hover:opacity-100">
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 pt-2 pb-4 space-y-2">
                {shots.length === 0 && (
                  <div className="text-xs text-center mt-8 opacity-50">No shots yet.<br/>Paste a scene or tap Add.</div>
                )}
                {shots.map((s) => {
                  const sel = s.id === activeShotId;
                  const an: any = s.submittedAnimaticId ? (animatics as any[]).find(a => a.id === s.submittedAnimaticId) : null;
                  return (
                    <div key={s.id} onClick={() => setActiveShotId(s.id)} role="button" tabIndex={0}
                      className={`group relative w-full text-left rounded-xl overflow-hidden border transition cursor-pointer ${sel ? '' : 'opacity-90'}`}
                      style={{
                        background: 'hsl(var(--studio-panel))',
                        borderColor: sel ? 'hsl(var(--studio-accent-a))' : 'hsl(var(--studio-border))',
                        boxShadow: sel ? '0 0 0 2px hsl(var(--studio-accent-a) / 0.25)' : undefined,
                      }}>
                      <button
                        onClick={(e) => { e.stopPropagation(); if (confirm(`Delete shot ${s.shot_number}?`)) deleteShot(s.id); }}
                        className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/60 hover:bg-red-600/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                        title="Delete shot"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <div className="flex gap-3 p-3">
                        <div className="w-16 h-16 rounded-lg flex items-center justify-center text-[10px] font-semibold relative overflow-hidden"
                             style={{ background: 'hsl(var(--studio-panel-2))' }}>
                          {an?.thumbnail_url ? <img src={an.thumbnail_url} alt="" className="absolute inset-0 w-full h-full object-cover" /> : (
                            <span style={{ color: 'hsl(var(--studio-muted))' }}>SHOT {s.shot_number}</span>
                          )}
                          <span className="absolute bottom-1 right-1 text-[9px] px-1 rounded bg-black/60">{s.duration_seconds}s</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[10px] tracking-widest opacity-60">SHOT {s.shot_number}</div>
                          <div className="text-sm font-medium truncate">{s.title}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {[s.shot_type, s.lens, s.camera_movement].filter(Boolean).slice(0,3).map((t, i) => (
                              <span key={i} className="text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide" style={{ background: 'hsl(var(--studio-panel-2))', color: 'hsl(var(--studio-muted))' }}>{t}</span>
                            ))}
                          </div>
                          <StatusPill status={s.status} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
        </aside>
        )}

        {/* ── LEFT — Composer (prompt · model · format · refs) ── */}
        <aside className="w-full lg:w-[390px] shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col min-h-0 studio-glass" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <div className="px-4 pt-4 pb-3 flex items-center justify-between shrink-0">
            <div className="min-w-0">
              <div className="text-[10px] tracking-[0.22em] opacity-55">COMPOSER</div>
              <div className="text-sm font-semibold truncate">{active ? `Shot ${active.shot_number} · ${active.title}` : 'New generation'}</div>
            </div>
            {active && (
              <button onClick={() => setActiveShotId(null)} className="studio-chip text-[10px] px-2 h-7 rounded-full" title="Compose a free prompt">Free prompt</button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto min-h-0 pb-3">
            <div className="studio-card mx-3 mt-1 p-3 space-y-3">
            <div className="rounded-2xl border relative" style={{ background: 'hsl(var(--studio-panel-2))', borderColor: 'hsl(0 0% 100% / 0.07)' }}>
              <div className="flex items-start gap-2 px-3 pt-3">
                <Sparkles className="w-4 h-4 opacity-60 shrink-0 mt-1" />
                <textarea
                  ref={promptRef}
                  value={active ? (active.prompt || '') : manualPrompt}
                  onChange={(e) => onPromptChange(e.target.value)}
                  placeholder={active
                    ? 'Describe this shot in detail. Type @ to reference uploads.'
                    : 'Type a free prompt and press Generate — no shot is created until you generate. Type @ to reference uploads.'}
                  className="flex-1 bg-transparent outline-none text-sm leading-relaxed resize-y min-h-[120px] max-h-[260px]"
                />
              </div>
              {/* Inline @-mention autocomplete — does not steal focus so the
                  user can keep typing. Click a ref to insert its @tag. */}
              {mentionOpen && (
                <div
                  className="absolute left-3 right-3 bottom-[52px] z-30 rounded-xl border shadow-2xl p-2 max-h-[280px] overflow-y-auto"
                  style={{ background: 'hsl(var(--studio-panel))', borderColor: 'hsl(var(--studio-border))' }}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <div className="flex items-center justify-between mb-1.5 px-1">
                    <div className="text-[10px] uppercase opacity-60">
                      References{mentionQuery ? ` · @${mentionQuery}` : ''}
                    </div>
                    <div className="text-[10px] opacity-60">{filteredRefs.length} item{filteredRefs.length===1?'':'s'}</div>
                  </div>
                  {allRefs.length === 0 ? (
                    <div className="text-xs opacity-60 px-2 py-3">
                      No references uploaded yet. Add a reference from the right panel, then type @ to tag it.
                    </div>
                  ) : filteredRefs.length === 0 ? (
                    <div className="text-xs opacity-60 px-2 py-3">No references match "@{mentionQuery}".</div>
                  ) : (
                    <div className="grid grid-cols-4 gap-1.5">
                      {filteredRefs.slice(0, 12).map(r => (
                        <button
                          key={r.id}
                          type="button"
                          onMouseDown={(e) => { e.preventDefault(); insertMention(r); }}
                          className="group relative rounded border overflow-hidden hover:bg-white/5 text-left"
                          style={{ borderColor: 'hsl(var(--studio-border))' }}
                          title={`@${r.tag} · ${r.role}${r.shotNumber ? ` · shot ${r.shotNumber}` : ''}`}
                        >
                          <div className="aspect-square w-full bg-black/40 flex items-center justify-center">
                            {r.kind === 'image' ? (
                              <img src={r.publicUrl} alt={r.tag} className="w-full h-full object-cover" loading="lazy" />
                            ) : r.kind === 'video' ? (
                              <video src={r.publicUrl} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                            ) : (
                              <Volume2 className="w-6 h-6 opacity-70" />
                            )}
                            <span className="absolute top-1 right-1 text-[8px] px-1 py-0.5 rounded uppercase tracking-wide" style={{ background: 'hsl(var(--studio-bg) / 0.85)' }}>{r.kind}</span>
                          </div>
                          <div className="px-1.5 py-1">
                            <div className="text-[11px] truncate leading-tight">@{r.tag}</div>
                            <div className="text-[9px] opacity-60 truncate capitalize">{r.role}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 border-t" style={{ borderColor: 'hsl(var(--studio-border))' }}>
                <Popover open={presetsOpen} onOpenChange={setPresetsOpen}>
                  <PopoverTrigger asChild>
                    <button className="px-2.5 h-8 rounded-lg text-[11px] flex items-center gap-1.5 border hover:bg-white/5 transition-colors shrink-0" style={{ borderColor: 'hsl(var(--studio-border))' }}>
                      <Camera className="w-3.5 h-3.5" /> Presets
                      <ChevronDown className="w-3 h-3 opacity-60" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent side="top" align="start" className="w-[560px] p-3 max-h-[420px] overflow-y-auto">
                    <div className="text-[11px] tracking-widest opacity-70 mb-2">CINEMATIC PRESETS · grouped</div>
                    {PRESET_GROUPS.map(g => (
                      <div key={g.group} className="mb-3">
                        <div className="text-[10px] uppercase tracking-wider opacity-60 mb-1.5">{g.group}</div>
                        <div className="grid grid-cols-4 gap-2">
                          {g.items.map(p => (
                            <button key={p.key} onClick={() => applyPreset(p)}
                              className={`relative h-16 rounded-lg border overflow-hidden text-left p-2 hover:scale-[1.02] transition`}
                              style={{ borderColor: 'hsl(var(--studio-border))' }}>
                              <div className={`absolute inset-0 bg-gradient-to-br ${p.tint} opacity-80`} />
                              <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, transparent, hsl(var(--studio-bg) / 0.55))' }} />
                              <div className="relative text-[8px] tracking-widest opacity-80">MOTION</div>
                              <div className="absolute bottom-1.5 left-2 right-2 text-[11px] font-semibold truncate">{p.label}</div>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </PopoverContent>
                </Popover>

                <Popover open={mentionOpen} onOpenChange={setMentionOpen}>
                  <PopoverTrigger asChild>
                    <button className="px-2.5 h-8 rounded-lg text-[11px] flex items-center gap-1.5 border hover:bg-white/5 transition-colors shrink-0" style={{ borderColor: 'hsl(var(--studio-border))' }} title="Mention a reference">
                      <AtSign className="w-3.5 h-3.5" /> Mention
                    </button>
                  </PopoverTrigger>
                  <PopoverContent side="top" align="start" className="w-[360px] p-2 max-h-[60vh] overflow-y-auto">
                    <div className="flex items-center justify-between mb-1.5 px-1">
                      <div className="text-[10px] uppercase opacity-60">References{mentionQuery ? ` · @${mentionQuery}` : ''}</div>
                      <div className="text-[10px] opacity-60">{filteredRefs.length} item{filteredRefs.length===1?'':'s'}</div>
                    </div>
                    {allRefs.length === 0 ? (
                      <div className="text-xs opacity-60 px-2 py-3">No references uploaded yet. Upload images, videos, or audio to a shot to tag them with @.</div>
                    ) : filteredRefs.length === 0 ? (
                      <div className="text-xs opacity-60 px-2 py-3">No references match "@{mentionQuery}".</div>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5">
                        {filteredRefs.map(r => (
                          <button
                            key={r.id}
                            onClick={() => insertMention(r)}
                            className="group relative rounded border overflow-hidden hover:bg-white/5 text-left"
                            style={{ borderColor: 'hsl(var(--studio-border))' }}
                            title={`@${r.tag} · ${r.role}${r.shotNumber ? ` · shot ${r.shotNumber}` : ''}`}
                          >
                            <div className="aspect-square w-full bg-black/40 flex items-center justify-center">
                              {r.kind === 'image' ? (
                                <img src={r.publicUrl} alt={r.tag} className="w-full h-full object-cover" loading="lazy" />
                              ) : r.kind === 'video' ? (
                                <video src={r.publicUrl} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                              ) : (
                                <Volume2 className="w-6 h-6 opacity-70" />
                              )}
                              <span className="absolute top-1 right-1 text-[8px] px-1 py-0.5 rounded uppercase tracking-wide" style={{ background: 'hsl(var(--studio-bg) / 0.85)' }}>{r.kind}</span>
                            </div>
                            <div className="px-1.5 py-1">
                              <div className="text-[11px] truncate leading-tight">@{r.tag}</div>
                              <div className="text-[9px] opacity-60 truncate capitalize">{r.role}{r.shotNumber ? ` · ${r.shotNumber}` : ''}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </PopoverContent>
                </Popover>

                <button onClick={toggleDictation}
                  className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center border transition-colors ${listening ? 'animate-pulse' : 'hover:bg-white/5'}`}
                  style={{ borderColor: 'hsl(var(--studio-border))', color: listening ? 'hsl(var(--studio-accent-warm))' : undefined }}
                  title={listening ? 'Stop dictation' : 'Voice to text'}>
                  {listening ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button onClick={enhancePrompt} disabled={enhancing}
                  className="px-2.5 h-8 shrink-0 rounded-lg text-[11px] flex items-center gap-1.5 border transition-colors disabled:opacity-60 hover:bg-white/5"
                  style={{ borderColor: 'hsl(var(--studio-accent-a) / 0.45)', color: 'hsl(var(--studio-accent-a))' }}>
                  {enhancing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />} Enhance
                </button>
              </div>
            </div>
            {/* Model row — single line with chevron */}
            <Popover open={modelPickerOpen} onOpenChange={setModelPickerOpen}>
              <PopoverTrigger asChild>
                <button className="studio-tile w-full h-[62px] px-4 flex items-center justify-between text-left">
                  <span className="min-w-0">
                    <span className="block text-[10px] opacity-55">Model</span>
                    <span className="block text-sm font-semibold truncate">{model.label}</span>
                  </span>
                  <ChevronDown className="w-4 h-4 opacity-60 -rotate-90" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="right" align="start" className="w-[280px] p-2">
                <div className="text-[10px] tracking-widest opacity-60 px-1 pb-1.5">ENGINE</div>
                {liveModels.map(m => (
                  <button key={m.key} disabled={m.comingSoon}
                    onClick={() => { if (m.comingSoon) return; setModelKey(m.key); setModelPickerOpen(false); }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left ${m.comingSoon ? 'opacity-45 cursor-not-allowed' : 'hover:bg-white/5'} ${m.key === modelKey ? 'bg-white/5' : ''}`}>
                    <span className="min-w-0">
                      <span className="block text-xs font-medium truncate">{m.label}</span>
                      {m.note && <span className="block text-[10px] opacity-60 truncate">{m.note}</span>}
                    </span>
                    {m.comingSoon ? (
                      <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0"
                        style={{ borderColor: 'hsl(var(--studio-accent-a) / 0.45)', color: 'hsl(var(--studio-accent-a))' }}>Soon</span>
                    ) : (
                      <span className="text-[10px] opacity-60 shrink-0">{m.credits} cr</span>
                    )}
                  </button>
                ))}
              </PopoverContent>
            </Popover>

            {/* Seedance 2.5 banner */}
            <div className="relative overflow-hidden rounded-xl border px-3 py-2.5"
              style={{ borderColor: 'hsl(var(--studio-accent-a) / 0.35)', background: 'linear-gradient(100deg, hsl(var(--studio-accent-a) / 0.14), transparent 70%)' }}>
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'hsl(var(--studio-accent-a))' }} />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold tracking-wide">Seedance 2.5 — Live</div>
                  <div className="text-[10px] opacity-65 leading-snug">Up to 30s at 480p / 720p, up to 50 references, native audio.</div>
                </div>
              </div>
            </div>

            {/* Duration · Resolution · Aspect pills */}
            <div className="grid grid-cols-3 gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <button className="studio-pill h-11 flex items-center justify-center gap-1.5 text-xs font-medium">
                    <Play className="w-3.5 h-3.5 opacity-70" /> {Math.round(duration)}s
                  </button>
                </PopoverTrigger>
                <PopoverContent side="top" align="center" className="w-[200px] p-2">
                  <div className="text-[10px] tracking-widest opacity-60 px-1 pb-1.5">DURATION</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {model.durations.map(d => (
                      <button key={d} onClick={() => setDuration(d)}
                        className={`h-8 rounded-md text-xs border hover:bg-white/5 ${d === Math.round(duration) ? 'border-white/40' : 'border-white/10'}`}>{d}s</button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              <Popover>
                <PopoverTrigger asChild>
                  <button className="studio-pill h-11 flex items-center justify-center gap-1.5 text-xs font-medium">
                    <Sparkles className="w-3.5 h-3.5 opacity-70" /> {resolution}
                  </button>
                </PopoverTrigger>
                <PopoverContent side="top" align="center" className="w-[200px] p-2">
                  <div className="text-[10px] tracking-widest opacity-60 px-1 pb-1.5">RESOLUTION</div>
                  <ChipGroup values={['480p','720p','1080p','4K']} value={resolution} onChange={setResolution} disabledValues={['480p','720p','1080p','4K'].filter(v => !model.resolutions.includes(v))} />
                </PopoverContent>
              </Popover>
              <Popover>
                <PopoverTrigger asChild>
                  <button className="studio-pill h-11 flex items-center justify-center gap-1.5 text-xs font-medium">
                    <Crosshair className="w-3.5 h-3.5 opacity-70" /> {aspect}
                  </button>
                </PopoverTrigger>
                <PopoverContent side="top" align="center" className="w-[220px] p-2">
                  <div className="text-[10px] tracking-widest opacity-60 px-1 pb-1.5">ASPECT RATIO</div>
                  <ChipGroup values={['9:16','1:1','16:9','2.39:1']} value={aspect} onChange={setAspect} disabledValues={['9:16','1:1','16:9','2.39:1'].filter(v => !model.aspects.includes(v))} />
                </PopoverContent>
              </Popover>
            </div>

            </div>

          <Section label="CAMERA MOTION" defaultOpen={false} hint={motion || 'None'}>
            <div className="flex items-center gap-2">
              <select
                value={motion || ''}
                onChange={(e) => setMotion(e.target.value || null)}
                className="flex-1 h-9 rounded-lg px-2 text-xs outline-none border"
                style={{ background: 'hsl(var(--studio-panel-2))', borderColor: 'hsl(var(--studio-border))' }}
              >
                <option value="" className="text-black">None · prompt only</option>
                {PRESETS.map(p => (
                  <option key={p.key} value={p.label} className="text-black">{p.label}</option>
                ))}
              </select>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[10px]" style={{ color: 'hsl(var(--studio-muted))' }}>Intensity</span>
              <input
                type="range" min={0} max={100}
                value={motionIntensity}
                disabled={intensityAuto || !motion}
                onChange={(e) => setMotionIntensity(Number(e.target.value))}
                className="flex-1 accent-cyan-400 disabled:opacity-40"
              />
              <button
                onClick={() => setIntensityAuto(v => !v)}
                className="text-[10px] px-1.5 py-0.5 rounded border"
                style={{ borderColor: 'hsl(var(--studio-border))', color: intensityAuto ? 'hsl(var(--studio-accent-a))' : 'hsl(var(--studio-muted))' }}
                title="Auto — let the model decide"
              >Auto</button>
            </div>
          </Section>

          <Section label="FRAMES" defaultOpen={false} hint={startFrameUrl || endFrameUrl ? [startFrameUrl && 'start', endFrameUrl && 'end'].filter(Boolean).join(' + ') : 'references only'}>
            <div className="flex items-center rounded-lg p-0.5 mb-2" style={{ background: 'hsl(var(--studio-panel-2))' }}>
              {(['start','end'] as const).map(sl => (
                <button key={sl} onClick={() => setFrameSlot(sl)}
                  className={`flex-1 h-7 rounded-md text-[11px] font-medium transition ${frameSlot === sl ? 'studio-gradient studio-on-accent' : 'opacity-65 hover:opacity-100'}`}>
                  {sl === 'start' ? 'First frame' : 'Last frame'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['start','end'] as const).map(sl => {
                const url = sl === 'start' ? startFrameUrl : endFrameUrl;
                const clear = () => sl === 'start' ? setStartFrameUrl(null) : setEndFrameUrl(null);
                return (
                  <div key={sl} className={`relative h-24 rounded-xl border overflow-hidden ${frameSlot === sl ? 'ring-1 ring-white/30' : ''}`}
                    style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-panel-2))' }}>
                    {url ? (
                      <>
                        <img src={url} alt={sl} className="absolute inset-0 w-full h-full object-cover" />
                        <button onClick={clear} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 flex items-center justify-center"><X className="w-3 h-3" /></button>
                      </>
                    ) : (
                      <button onClick={() => { setFrameSlot(sl); frameInputRef.current?.click(); }}
                        className="absolute inset-0 flex flex-col items-center justify-center text-[10px] opacity-70 hover:opacity-100">
                        <Plus className="w-4 h-4 mb-1" /> {sl === 'start' ? 'First frame' : 'Last frame'}
                      </button>
                    )}
                    <span className="absolute bottom-1 left-1.5 text-[9px] px-1 rounded" style={{ background: 'hsl(var(--studio-bg) / 0.75)' }}>{sl === 'start' ? 'FIRST' : 'LAST'}</span>
                  </div>
                );
              })}
            </div>
            <input ref={frameInputRef} type="file" accept="image/*" hidden onChange={(e) => {
              const f = e.target.files?.[0]; if (f) uploadFrame(f, frameSlot);
              if (e.target) e.target.value = '';
            }} />
            <button onClick={() => setFramePickerOpen(true)}
              className="mt-2 w-full h-8 rounded-lg border text-[11px] flex items-center justify-center gap-1.5 hover:bg-white/5"
              style={{ borderColor: 'hsl(var(--studio-border))' }}>
              <Film className="w-3.5 h-3.5" /> Pull a frame from a generated video
            </button>
            <p className="mt-2 text-[10px] leading-relaxed" style={{ color: 'hsl(var(--studio-muted))' }}>
              Leave both empty to run Seedance 2.0 in pure reference-to-video mode. Set a first frame to start the shot on that image, a last frame to land on it.
            </p>
          </Section>

          <Section label="REFERENCES" hint={uploadingRefs ? 'uploading…' : `${active?.refs.length || 0} attached`}>
            <div
              className={`grid grid-cols-3 gap-2 rounded-xl p-1 transition ${refDragOver ? 'ring-2 ring-lime-400/70 bg-lime-400/5' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setRefDragOver(true); }}
              onDragLeave={() => setRefDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setRefDragOver(false); if (e.dataTransfer.files?.length) onAddRefFiles(e.dataTransfer.files); }}
            >
              {active?.refs.map(r => (
                <div key={r.id} className="relative rounded-lg overflow-hidden border h-20" style={{ borderColor: 'hsl(var(--studio-border))' }}>
                  {/\.(mp4|webm|mov|m4v)(\?|$)/i.test(r.publicUrl) ? (
                    <video src={r.publicUrl} muted className="absolute inset-0 w-full h-full object-cover" />
                  ) : /\.(mp3|wav|m4a|ogg|aac|flac|webm)(\?|$)/i.test(r.publicUrl) && /audio/i.test(r.role) ? (
                    <div className="absolute inset-0 flex items-center justify-center" style={{ background: 'hsl(var(--studio-panel-2))' }}>
                      <Volume2 className="w-6 h-6 opacity-70" />
                    </div>
                  ) : (
                    <img src={r.publicUrl} alt={r.tag} className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  <div className="absolute inset-x-0 bottom-0 text-[9px] px-1.5 py-1 truncate" style={{ background: 'hsl(var(--studio-bg) / 0.8)' }}>@{r.tag}<div className="opacity-60 capitalize">{r.role}</div></div>
                  <button onClick={() => active && patchShot(active.id, { refs: active.refs.filter(x => x.id !== r.id) })} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 flex items-center justify-center"><X className="w-3 h-3" /></button>
                </div>
              ))}
              <button onClick={() => setLibraryOpen(true)}
                className="h-20 rounded-lg border border-dashed flex flex-col items-center justify-center text-[10px] hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border-strong))' }}>
                <Plus className="w-4 h-4 mb-0.5" /> {uploadingRefs ? 'Uploading…' : 'Add ref'}
                <span className="opacity-50 text-[9px]">or drop files</span>
              </button>
            </div>
            <button onClick={() => setFramePickerOpen(true)}
              className="mt-2 w-full h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5"
              style={{ borderColor: 'hsl(var(--studio-border))' }}>
              <Film className="w-3.5 h-3.5" /> Frames from a generated video
            </button>
            <input ref={refInputRef} type="file" accept="image/*,video/*,audio/*" multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) onAddRefFiles(e.target.files);
                if (e.target) e.target.value = '';
              }} />
            <p className="mt-2 text-[10px] leading-relaxed" style={{ color: 'hsl(var(--studio-muted))' }}>
              Add ref opens your library — upload new files or reuse saved elements. Drag &amp; drop works here too.
            </p>
          </Section>

          <Section label="STYLE & LOOK" defaultOpen={false} hint={styleLook}>
            <ChipGroup values={[...STYLES]} value={styleLook} onChange={setStyleLook} />
          </Section>

          <Section label="DIRECTION" defaultOpen hint={directionDirective(direction) ? 'custom' : 'auto'}>
            <DirectionSettings value={direction} onChange={setDirection} />
          </Section>

          <Section label="NEGATIVE PROMPT" defaultOpen={false} hint={negativeEnabled ? 'on' : 'off'}>
            <div className="flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <div className="text-[11px] font-medium">Avoid list</div>
                <div className="text-[10px] opacity-60">Tell the engine what must never appear.</div>
              </div>
              <button
                onClick={() => setNegativeEnabled(v => !v)}
                className={`shrink-0 w-10 h-6 rounded-full relative transition ${negativeEnabled ? 'bg-emerald-500/80' : 'bg-white/15'}`}
                title={negativeEnabled ? 'Negative prompt ON' : 'Negative prompt OFF'}>
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${negativeEnabled ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
            </div>
            {negativeEnabled && (
              <>
                <textarea
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="blurry, extra fingers, text overlays, watermark, distorted faces…"
                  className="mt-2 w-full h-20 rounded-lg border bg-transparent p-2 text-xs resize-none outline-none"
                  style={{ borderColor: 'hsl(var(--studio-border))' }}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {['blurry, low quality', 'extra fingers, deformed hands', 'text, watermark, logo', 'slideshow, static image'].map(p => (
                    <button key={p} onClick={() => setNegativePrompt(v => (v.trim() ? `${v.replace(/,\s*$/, '')}, ${p}` : p))}
                      className="px-2 h-6 rounded-md text-[10px] border hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}>
                      + {p}
                    </button>
                  ))}
                </div>
              </>
            )}
          </Section>

          <Section label="AUDIO" defaultOpen={false} hint={active?.audio ? 'clip attached' : 'none'}>
            <div className="rounded-lg border p-2 mb-3 flex items-center justify-between"
              style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-panel))' }}>
              <div className="min-w-0">
                <div className="text-[11px] font-medium">Generate audio with video</div>
                <div className="text-[10px] opacity-60 truncate">
                  {modelKey === 'seedance-pro'
                    ? 'Seedance will synthesise a synced soundtrack alongside the video.'
                    : 'Only supported on Seedance 2.0 Pro — ignored on other engines.'}
                </div>
              </div>
              <button
                onClick={() => setGenerateAudio(v => !v)}
                className={`shrink-0 w-10 h-6 rounded-full relative transition ${generateAudio ? 'bg-emerald-500/80' : 'bg-white/15'}`}
                title={generateAudio ? 'Audio ON' : 'Audio OFF'}>
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${generateAudio ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
            </div>

            <p className="text-[10px] mb-2" style={{ color: 'hsl(var(--studio-muted))' }}>
              <span className="opacity-80">Dialogue reference (optional)</span> — record or upload a voice clip to guide character dialogue &amp; vocal modulation. Leave empty for non-dialogue shots.
            </p>
            {active?.audio ? (
              <div className="rounded-lg border p-2 flex items-center gap-2" style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-panel))' }}>
                <Volume2 className="w-4 h-4 opacity-70" />
                <audio src={active.audio.publicUrl} controls className="flex-1 h-8" />
                <button onClick={() => active && patchShot(active.id, { audio: null })} className="w-6 h-6 rounded bg-black/40 flex items-center justify-center" title="Remove"><X className="w-3 h-3" /></button>
              </div>
            ) : (
              <div className="text-[10px] opacity-60 mb-2">No dialogue audio attached.</div>
            )}
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button onClick={toggleRecord}
                className={`h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5 ${recording ? 'animate-pulse' : ''}`}
                style={{ borderColor: 'hsl(var(--studio-border))', color: recording ? 'hsl(var(--studio-accent-warm))' : undefined }}>
                {recording ? <><Square className="w-3.5 h-3.5" /> Stop</> : <><Mic className="w-3.5 h-3.5" /> Record</>}
              </button>
              <button onClick={() => audioFileRef.current?.click()}
                className="h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}>
                <Upload className="w-3.5 h-3.5" /> Upload
              </button>
            </div>
            <input ref={audioFileRef} type="file" accept="audio/*" hidden onChange={(e) => {
              const f = e.target.files?.[0]; if (f) uploadAudioBlob(f, f.name);
              if (e.target) e.target.value = '';
            }} />
          </Section>
          </div>
          <div className="shrink-0 border-t studio-glass-strong" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <div className="px-4 pb-4 mt-auto">
            <div className="flex items-center justify-between text-[11px] mb-2">
              <span style={{ color: 'hsl(var(--studio-muted))' }}>This shot</span>
              <span style={{ color: 'hsl(var(--studio-accent-warm))' }}>● {model.credits} credits · ~{Math.round(duration * 8)}s</span>
            </div>
            <div className="text-[10px] mb-3" style={{ color: 'hsl(var(--studio-muted))' }}>See the exact cost before every render — no surprises.</div>
            <button
              onClick={() => active ? generateShot(active) : generateFromManualPrompt()}
              disabled={active ? active.status === 'generating' : !manualPrompt.trim()}
              className="studio-cta w-full h-9 rounded-xl font-semibold text-[12.5px] tracking-tight flex items-center justify-center gap-1.5 disabled:opacity-50">
              {active?.status === 'generating' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {active?.status === 'generating' ? 'Generating…' : 'Generate'}
              <span className="opacity-75 text-[11px]">· {model.credits} cr</span>
            </button>
            {shownAnimatic?.video_url && (shownAnimatic as any).status === 'completed' && (
              <a href={(shownAnimatic as any).video_url} download
                 className="mt-2 w-full h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}>
                <Download className="w-3.5 h-3.5" /> Download shot
              </a>
            )}
          </div>
          </div>
        </aside>

        {/* ── CENTER — Preview stage ── */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 w-full">
          <div className="h-14 px-5 flex items-center gap-4 border-b" style={{ borderColor: 'hsl(var(--studio-border))' }}>
            <div>
              <div className="text-sm font-semibold">{active ? `Shot ${active.shot_number}` : 'No shot selected'}</div>
              <div className="text-xs" style={{ color: 'hsl(var(--studio-muted))' }}>{active?.title || 'Pick a shot from the left, or paste a scene.'}</div>
            </div>
            <div className="flex-1" />
            <Pill>{aspect}</Pill>
            <Pill>100%</Pill>
            <button className="w-8 h-8 rounded-md flex items-center justify-center hover:bg-white/5" title="Fullscreen"><Maximize2 className="w-4 h-4" /></button>
          </div>
          <div className="flex-1 p-4 lg:p-6 min-h-0 flex flex-col">
            <div className="relative flex-1 rounded-2xl overflow-hidden border min-h-0"
                 style={{ background: 'radial-gradient(ellipse at 50% 20%, hsl(0 0% 100% / 0.05), transparent 60%), hsl(0 0% 7%)', borderColor: 'hsl(0 0% 100% / 0.07)' }}>
              {/* live badge */}
              {active && (
                <div className="absolute top-3 left-3 z-10 flex items-center gap-2 px-2.5 py-1 rounded-full text-[10px] tracking-widest" style={{ background: 'hsl(var(--studio-bg) / 0.7)', backdropFilter: 'blur(8px)' }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'hsl(var(--studio-accent-warm))' }} />
                  SHOT {active.shot_number} · LIVE PREVIEW
                </div>
              )}
              <div className="absolute top-3 right-3 z-10 text-[10px] px-2 py-1 rounded" style={{ background: 'hsl(var(--studio-bg) / 0.6)', color: 'hsl(var(--studio-muted))' }}>
                {model.label} · {resolution} · {aspect}
              </div>

              {/* Content */}
              <div className="absolute inset-0 flex items-center justify-center">
                {shownAnimatic?.video_url && (shownAnimatic as any).status === 'completed' ? (
                  <video src={(shownAnimatic as any).video_url} controls className="max-h-full max-w-full rounded-xl shadow-2xl" />
                ) : shownAnimatic && videoFailureReason(shownAnimatic) ? (
                  (() => {
                    const f = videoFailureReason(shownAnimatic)!;
                    return (
                      <div className="max-w-md px-6 text-center">
                        <div className="inline-flex items-center gap-2 rounded-full border border-red-400/40 bg-red-500/15 px-3 py-1 text-[10px] tracking-[0.18em] text-red-200">
                          {f.label}
                        </div>
                        <p className="mt-3 text-[13px] leading-relaxed opacity-80">{f.detail}</p>
                        {f.raw && f.code === 'unknown' ? null : (
                          <p className="mt-2 text-[10.5px] leading-relaxed opacity-45 break-words">{f.raw.slice(0, 300)}</p>
                        )}
                      </div>
                    );
                  })()
                ) : active?.status === 'generating' || (shownAnimatic && (shownAnimatic as any).status === 'generating') ? (
                  <ProgressRing label={`Rendering shot ${active?.shot_number ?? ''}`} />
                ) : (
                  <ShowreelStage
                    heading={active ? `Shot ${active.shot_number}` : 'CD Ad Studio'}
                    sub={active ? (active.title || 'Press Generate to render this shot.') : 'Write a prompt on the left and press Generate. Meanwhile, here is the look book.'}
                    clips={(animatics as any[])
                      .filter(a => a?.video_url && a?.status === 'completed')
                      .slice(0, 4)
                      .map(a => ({ title: a.title || 'Your render', tag: 'CD Ad Studio render', src: a.video_url as string }))}
                  />
                )}
              </div>
            </div>
          </div>
        </main>

        {/* ── RIGHT — Generation history (hidden while the chat panel owns the right side) ── */}
        {!chatOpen && (
        <HistoryRail
          items={animatics as any[]}
          activeId={(previewAnimatic || activeAnimatic)?.id ?? null}
          onSelect={(a) => setPreviewAnimatic(a)}
          onRerun={(a) => rerunGeneration(a)}
          onCopyPrompt={(a) => { navigator.clipboard.writeText(a?.frame_timings?.promptText || a?.title || ''); toast.success('Prompt copied'); }}
          onUseAsRef={(a) => useGenerationAsRef(a)}
          onFrames={() => setFramePickerOpen(true)}
        />
        )}
      </div>

      <FramePickerDialog
        open={framePickerOpen}
        onOpenChange={setFramePickerOpen}
        videos={(animatics as any[]).filter(a => a.video_url).map(a => ({ id: a.id, title: a.title || 'Generation', url: a.video_url as string }))}
        onUse={async (frames) => {
          try {
            for (let i = 0; i < frames.length; i++) {
              await addRefFromBlob(frames[i].blob, `frame-${frames[i].label}`);
            }
            toast.success(`${frames.length} frame${frames.length === 1 ? '' : 's'} added as references`);
            setFramePickerOpen(false);
          } catch (e: any) {
            toast.error(e?.message || 'Could not attach frames');
          }
        }}
      />

      <StudioAssetLibrary
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        projectId={selectedProjectId}
        generations={animatics as any[]}
        onPick={attachPicked}
      />
      </>)}
      </div>

      {chatOpen && (
        <CDStudioChat
          onClose={() => setChatOpen(false)}
          onUsePrompt={(text) => {
            if (active) patchShot(active.id, { prompt: text });
            else setManualPrompt(text);
            setTab('Video');
          }}
        />
      )}
      </div>
    </div>
  );
}

// ─── small subcomponents ───
type PickedFrame = { label: string; blob: Blob; url: string; t: number };

function FramePickerDialog({ open, onOpenChange, videos, onUse }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  videos: { id: string; title: string; url: string }[];
  onUse: (frames: PickedFrame[]) => void;
}) {
  const [videoId, setVideoId] = useState<string | null>(null);
  const [dur, setDur] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [count, setCount] = useState(4);
  const [frames, setFrames] = useState<PickedFrame[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const vidRef = useRef<HTMLVideoElement>(null);

  const current = videos.find(v => v.id === videoId) || null;

  useEffect(() => {
    if (!open) return;
    setVideoId(videos[0]?.id ?? null);
    setFrames([]); setSelected({}); setStart(0); setEnd(0); setDur(0);
  }, [open]); // eslint-disable-line

  useEffect(() => {
    setFrames([]); setSelected({});
  }, [videoId]);

  const extract = async () => {
    const v = vidRef.current;
    if (!v || !current) return;
    if (end <= start) return toast.error('End time must be after start time.');
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth || 1280;
      canvas.height = v.videoHeight || 720;
      const ctx = canvas.getContext('2d')!;
      const out: PickedFrame[] = [];
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? start : start + ((end - start) * i) / (count - 1);
        await new Promise<void>((resolve) => {
          const onSeek = () => { v.removeEventListener('seeked', onSeek); resolve(); };
          v.addEventListener('seeked', onSeek);
          v.currentTime = Math.min(t, Math.max(0, (v.duration || end) - 0.05));
        });
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const blob: Blob = await new Promise((res) => canvas.toBlob(b => res(b as Blob), 'image/jpeg', 0.92));
        out.push({ label: `${t.toFixed(2)}s`, blob, url: URL.createObjectURL(blob), t });
      }
      setFrames(out);
      setSelected(Object.fromEntries(out.map(f => [f.label, true])));
    } catch (e: any) {
      toast.error('Could not read this video (cross-origin). Try downloading and uploading it as a reference.');
    } finally { setBusy(false); }
  };

  const picked = frames.filter(f => selected[f.label]);

  /** Grab exactly one frame (first or last) and hand it straight back. */
  const grabSingle = async (which: 'first' | 'last') => {
    const v = vidRef.current;
    if (!v || !current) return;
    setBusy(true);
    try {
      const d = v.duration || dur || 0;
      const t = which === 'first' ? 0.02 : Math.max(0, d - 0.06);
      await new Promise<void>((resolve) => {
        const onSeek = () => { v.removeEventListener('seeked', onSeek); resolve(); };
        v.addEventListener('seeked', onSeek);
        v.currentTime = t;
      });
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth || 1280;
      canvas.height = v.videoHeight || 720;
      canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height);
      const blob: Blob = await new Promise((res) => canvas.toBlob(b => res(b as Blob), 'image/jpeg', 0.92));
      onUse([{ label: which === 'first' ? 'first' : 'last', blob, url: URL.createObjectURL(blob), t }]);
    } catch {
      toast.error('Could not read this video (cross-origin). Download it and upload as a reference.');
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>Use frames from a generated video</DialogTitle></DialogHeader>
        {videos.length === 0 ? (
          <div className="py-10 text-center text-sm opacity-70">No generated videos yet.</div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {videos.slice(0, 20).map(v => (
                <button key={v.id} onClick={() => setVideoId(v.id)}
                  className={`shrink-0 w-32 rounded-lg border overflow-hidden text-left ${v.id === videoId ? 'ring-2 ring-primary' : ''}`}>
                  <video src={v.url} muted className="h-16 w-full object-cover bg-black" preload="metadata" />
                  <div className="px-1.5 py-1 text-[10px] truncate">{v.title}</div>
                </button>
              ))}
            </div>

            {current && (
              <>
                <video
                  ref={vidRef}
                  src={current.url}
                  crossOrigin="anonymous"
                  controls
                  className="w-full max-h-[38vh] rounded-lg bg-black"
                  onLoadedMetadata={(e) => {
                    const d = (e.currentTarget.duration || 0);
                    setDur(d); setStart(0); setEnd(Number(d.toFixed(2)));
                  }}
                />
                <div className="grid grid-cols-3 gap-3">
                  <label className="text-xs space-y-1">
                    <span className="opacity-70">Start · {start.toFixed(2)}s</span>
                    <input type="range" min={0} max={dur || 0} step={0.05} value={start}
                      onChange={(e) => setStart(Math.min(Number(e.target.value), end))} className="w-full accent-cyan-400" />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="opacity-70">End · {end.toFixed(2)}s</span>
                    <input type="range" min={0} max={dur || 0} step={0.05} value={end}
                      onChange={(e) => setEnd(Math.max(Number(e.target.value), start))} className="w-full accent-cyan-400" />
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="opacity-70">Frames · {count}</span>
                    <input type="range" min={1} max={8} step={1} value={count}
                      onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-cyan-400" />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button onClick={() => grabSingle('first')} disabled={busy}
                    className="h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-white/5 disabled:opacity-60">
                    <ImageIcon className="w-3.5 h-3.5" /> Use first frame
                  </button>
                  <button onClick={() => grabSingle('last')} disabled={busy}
                    className="h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-white/5 disabled:opacity-60">
                    <ImageIcon className="w-3.5 h-3.5" /> Use last frame
                  </button>
                  <button onClick={extract} disabled={busy}
                    className="h-9 rounded-lg studio-gradient studio-on-accent text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />} Extract range
                  </button>
                </div>

                {frames.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {frames.map(f => (
                      <button key={f.label} onClick={() => setSelected(s => ({ ...s, [f.label]: !s[f.label] }))}
                        className={`relative rounded-lg overflow-hidden border ${selected[f.label] ? 'ring-2 ring-primary' : 'opacity-60'}`}>
                        <img src={f.url} alt={f.label} className="h-20 w-full object-cover" />
                        <span className="absolute bottom-1 left-1 text-[9px] px-1 rounded bg-black/70">{f.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button onClick={() => onUse(picked)} disabled={!picked.length}
                  className="w-full h-10 rounded-lg border text-sm font-medium disabled:opacity-50">
                  Use {picked.length || ''} selected frame{picked.length === 1 ? '' : 's'} as references
                </button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ label, children, defaultOpen = true, hint }: {
  label: string; children: React.ReactNode; defaultOpen?: boolean; hint?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="px-4 pb-3 border-b" style={{ borderColor: 'hsl(var(--studio-border))' }}>
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-2 py-2.5 text-left group"
      >
        <span className="text-[10px] tracking-widest opacity-70 group-hover:opacity-100">{label}</span>
        {hint && <span className="text-[10px] opacity-40 truncate">{hint}</span>}
        <span className="flex-1" />
        <ChevronDown className={`w-3.5 h-3.5 opacity-50 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div className="pb-1">{children}</div>}
    </div>
  );
}

/** Right rail — every render you've made, newest first. */
function HistoryRail({ items, activeId, onSelect, onRerun, onCopyPrompt, onUseAsRef, onFrames }: {
  items: any[];
  activeId: string | null;
  onSelect: (a: any) => void;
  onRerun: (a: any) => void;
  onCopyPrompt: (a: any) => void;
  onUseAsRef: (a: any) => void;
  onFrames: () => void;
}) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter(a => `${a.title || ''} ${a.frame_timings?.promptText || ''}`.toLowerCase().includes(t));
  }, [items, q]);

  return (
    <aside
      className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l flex flex-col min-h-0 studio-glass"
      style={{ borderColor: 'hsl(var(--studio-border))' }}
    >
      <div className="px-4 pt-4 pb-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="text-[10px] tracking-[0.22em] opacity-55">HISTORY</div>
          <span className="text-[10px] opacity-50 tabular-nums">{items.length}</span>
        </div>
        <div className="mt-2 flex items-center gap-2 rounded-lg px-2.5 h-9 border" style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-panel))' }}>
          <Search className="w-3.5 h-3.5 opacity-50" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search generations"
            className="flex-1 bg-transparent outline-none text-xs" />
        </div>
        <button onClick={onFrames} className="mt-2 w-full h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <Film className="w-3.5 h-3.5" /> Use frames as reference
        </button>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 px-3 pb-4 space-y-3">
        {list.length === 0 && (
          <div className="text-xs opacity-50 text-center mt-10 px-4">
            Nothing here yet.<br />Your renders will stack up in this rail.
          </div>
        )}
        {list.map((a: any) => {
          const sel = a.id === activeId;
          const ft = a.frame_timings || {};
          const done = a.status === 'completed' && a.video_url;
          const failure = done ? null : videoFailureReason(a);
          return (
            <div key={a.id}
              className={`studio-history-card rounded-2xl border overflow-hidden transition ${sel ? 'studio-history-card--active' : ''}`}
              style={{ borderColor: sel ? 'hsl(var(--studio-accent-a))' : 'hsl(var(--studio-border))' }}>
              <button onClick={() => onSelect(a)} className="block w-full text-left">
                <div className="relative aspect-video w-full bg-black/50">
                  {done ? (
                    <video src={a.video_url} muted playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover"
                      onMouseEnter={(e) => { (e.currentTarget as HTMLVideoElement).play().catch(() => {}); }}
                      onMouseLeave={(e) => { const v = e.currentTarget as HTMLVideoElement; v.pause(); v.currentTime = 0; }} />
                  ) : a.thumbnail_url ? (
                    <img src={a.thumbnail_url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" />
                  ) : null}
                  {!done && (
                    <div className="absolute inset-0 flex items-center justify-center px-3 text-center text-[10px] tracking-widest">
                      {failure ? (
                        <span className="rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-red-200">
                          {failure.label}
                        </span>
                      ) : a.status === 'failed' ? (
                        <span className="text-red-300">FAILED</span>
                      ) : (
                        <span className="flex items-center gap-1.5 opacity-80"><Loader2 className="w-3.5 h-3.5 animate-spin" /> RENDERING</span>
                      )}
                    </div>
                  )}
                  <span className="absolute top-2 left-2 text-[9px] px-1.5 py-0.5 rounded-full studio-chip uppercase tracking-wide">
                    {ft.modelKey || 'engine'}
                  </span>
                  {done && (
                    <span className="absolute bottom-2 right-2 text-[9px] px-1.5 py-0.5 rounded studio-chip tabular-nums">
                      {ft.durationSeconds || a.duration_seconds || 5}s · {ft.aspectRatio || ''}
                    </span>
                  )}
                </div>
                <div className="px-3 py-2">
                  {failure && (
                    <p className="mb-1.5 text-[10.5px] leading-relaxed text-red-200/90" title={failure.raw || failure.detail}>
                      <span className="font-semibold">{failure.stalled ? 'Stalled' : 'Failed'}:</span> {failure.detail}
                    </p>
                  )}
                  <p className="text-[11px] leading-relaxed opacity-85 line-clamp-3">
                    {ft.promptText || a.title || 'Untitled generation'}
                  </p>
                </div>
              </button>
              <div className="flex items-center gap-1 px-2 pb-2">
                <button onClick={() => onRerun(a)} className="studio-icon-btn flex-1 h-8 rounded-lg text-[11px] flex items-center justify-center gap-1.5">
                  <RefreshCw className="w-3 h-3" /> Rerun
                </button>
                <button onClick={() => onCopyPrompt(a)} className="studio-icon-btn w-8 h-8 rounded-lg flex items-center justify-center" title="Copy prompt">
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => onUseAsRef(a)} disabled={!done} className="studio-icon-btn w-8 h-8 rounded-lg flex items-center justify-center disabled:opacity-30" title="Use as reference">
                  <ImageIcon className="w-3.5 h-3.5" />
                </button>
                {done && (
                  <a href={a.video_url} download className="studio-icon-btn w-8 h-8 rounded-lg flex items-center justify-center" title="Download">
                    <Download className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <button className="px-2.5 h-8 rounded-md text-xs flex items-center gap-1 hover:bg-white/5" style={{ background: 'hsl(var(--studio-panel))' }}>
      {children} <ChevronDown className="w-3 h-3 opacity-60" />
    </button>
  );
}

/** Look-book shown in the preview stage before anything has been rendered. */
type ReelItem = { title: string; tag: string; src: string; poster?: string };
const SHOWREEL: ReelItem[] = [
  { title: 'Aerial Coastline Push', tag: 'Drone · Wide',      src: 'https://videos.pexels.com/video-files/3129671/3129671-sd_640_360_30fps.mp4', poster: 'https://images.pexels.com/videos/3129671/free-video-3129671.jpg?auto=compress&cs=tinysrgb&w=640' },
  { title: 'City Night Tracking',  tag: 'Handheld · Medium',  src: 'https://videos.pexels.com/video-files/2098989/2098989-sd_640_360_30fps.mp4', poster: 'https://images.pexels.com/videos/2098989/free-video-2098989.jpg?auto=compress&cs=tinysrgb&w=640' },
  { title: 'Slow Orbit Portrait',  tag: 'Orbit · Close-up',   src: 'https://videos.pexels.com/video-files/2278095/2278095-sd_640_360_30fps.mp4', poster: 'https://images.pexels.com/videos/2278095/free-video-2278095.jpg?auto=compress&cs=tinysrgb&w=640' },
  { title: 'Macro Reveal',         tag: 'Locked-off · Macro', src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4' },
  { title: 'Wide Establishing',    tag: 'Static · Wide',      src: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4' },
  { title: 'Character Turnaround', tag: 'Reference-to-video', src: 'https://www.w3schools.com/html/mov_bbb.mp4' },
];

function ShowreelStage({ heading, sub, clips }: { heading: string; sub: string; clips?: ReelItem[] }) {
  const [featured, setFeatured] = useState(0);
  const reel = clips && clips.length ? [...clips, ...SHOWREEL].slice(0, 6) : SHOWREEL;
  const item = reel[Math.min(featured, reel.length - 1)];
  return (
    <div className="absolute inset-0 flex flex-col p-4 lg:p-6 gap-4 overflow-y-auto studio-rise">
      <div className="relative flex-1 min-h-[180px] rounded-2xl overflow-hidden border studio-glow-ring" style={{ borderColor: 'hsl(0 0% 100% / 0.08)' }}>
        <video
          key={item.src}
          src={item.src}
          poster={item.poster}
          autoPlay muted loop playsInline preload="metadata"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, hsl(0 0% 0% / 0.25) 0%, transparent 35%, hsl(0 0% 0% / 0.85) 100%)' }} />
        <div className="absolute bottom-0 left-0 right-0 p-5">
          <div className="text-[10px] tracking-[0.28em] opacity-70">{item.tag.toUpperCase()}</div>
          <div className="text-3xl lg:text-4xl font-extrabold studio-gradient-text leading-tight">{heading}</div>
          <div className="text-xs opacity-70 mt-1 max-w-xl">{sub}</div>
        </div>
      </div>
      <div>
        <div className="text-[10px] tracking-[0.24em] opacity-55 mb-2">LOOK BOOK · MOTION REFERENCE</div>
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-2.5">
          {reel.map((s, i) => (
            <button
              key={s.src}
              onClick={() => setFeatured(i)}
              className={`studio-reel aspect-video group ${i === featured ? 'studio-glow-ring' : ''}`}
              title={s.title}
            >
              <video src={s.src} poster={s.poster} muted loop playsInline preload="none"
                     onMouseEnter={(e) => (e.currentTarget as HTMLVideoElement).play().catch(() => {})}
                     onMouseLeave={(e) => (e.currentTarget as HTMLVideoElement).pause()}
                     className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, transparent 40%, hsl(0 0% 0% / 0.85))' }} />
              <div className="absolute bottom-1 left-1.5 right-1.5 text-[9px] font-medium truncate text-left opacity-90">{s.title}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ChipGroup({ values, value, onChange, disabledValues = [] }: { values: string[]; value: string; onChange: (v: string) => void; disabledValues?: string[] }) {
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0,1fr))` }}>
      {values.map(v => {
        const sel = v === value;
        const dis = disabledValues.includes(v);
        return (
          <button key={v} disabled={dis} onClick={() => onChange(v)}
            className="h-8 rounded-md text-xs border transition disabled:opacity-30"
            style={{
              background: sel ? 'hsl(var(--studio-accent-a) / 0.18)' : 'hsl(var(--studio-panel))',
              borderColor: sel ? 'hsl(var(--studio-accent-a))' : 'hsl(var(--studio-border))',
              color: sel ? 'hsl(var(--studio-accent-a))' : undefined,
            }}>
            {v}
          </button>
        );
      })}
    </div>
  );
}

function StatusPill({ status }: { status: DirShot['status'] }) {
  const map: Record<DirShot['status'], { label: string; color: string }> = {
    idle: { label: 'Queued', color: 'hsl(var(--studio-muted))' },
    draft: { label: 'Draft', color: 'hsl(var(--studio-muted))' },
    queued: { label: 'Queued', color: 'hsl(var(--studio-accent-a))' },
    generating: { label: 'Rendering', color: 'hsl(var(--studio-accent-warm))' },
    ready: { label: 'Ready', color: 'hsl(var(--studio-success))' },
    failed: { label: 'Failed', color: 'hsl(0 80% 60%)' },
  };
  const m = map[status];
  return (
    <div className="mt-1 flex items-center gap-1.5 text-[10px]" style={{ color: m.color }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: m.color }} />
      {m.label}
    </div>
  );
}

function ProgressRing({ label }: { label: string }) {
  const [p, setP] = useState(8);
  useEffect(() => {
    const iv = setInterval(() => setP(v => Math.min(95, v + Math.random() * 4)), 800);
    return () => clearInterval(iv);
  }, []);
  return (
    <div className="flex flex-col items-center">
      <div className="w-32 h-32 rounded-full studio-ring flex items-center justify-center" style={{ ['--p' as any]: `${p}%` }}>
        <div className="w-[112px] h-[112px] rounded-full flex items-center justify-center" style={{ background: 'hsl(var(--studio-panel))' }}>
          <span className="text-2xl font-bold studio-gradient-text">{Math.round(p)}%</span>
        </div>
      </div>
      <div className="mt-3 text-sm">{label}</div>
      <div className="text-[10px] opacity-60 mt-1">preview updates live</div>
    </div>
  );
}

// ─── Image Studio tab — image generation + tagged references + spatial edits ───
const IMG_ASPECTS = ['1:1','16:9','9:16','4:3','3:4','21:9'] as const;
const IMG_VARIANTS = [1, 2, 3, 4] as const;
const IMG_MODELS = [
  { key: 'narratrix-pro', label: 'CD Pro', provider: 'Gemini 3 Pro Image', credits: 6, note: 'Best fidelity and reference matching' },
  { key: 'nano-banana-2', label: 'Nano Banana 2', provider: 'Gemini 3.1 Flash Image', credits: 3, note: 'Fast pro-level image generation' },
  { key: 'nano-banana', label: 'Nano Banana', provider: 'Gemini 2.5 Flash Image', credits: 2, note: 'Fastest tagged-reference drafts' },
  { key: 'chatgpt-image', label: 'ChatGPT Image', provider: 'GPT Image 2', credits: 5, note: 'Text-first ChatGPT image model' },
] as const;

interface ImgRef {
  id: string;
  previewUrl: string;
  publicUrl: string;
  tag: string;
  label: string;
}
interface ImgResult {
  id: string;
  url: string;
  prompt: string;
  aspect: string;
  model: string;
  mode: 'generate' | 'spatial';
  at: number;
}
const imgSlugify = (s: string) =>
  s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'ref';

function ImageStudioPanel({ projectId }: { projectId: string | null }) {
  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState<typeof IMG_ASPECTS[number]>('16:9');
  const [modelKey, setModelKey] = useState<typeof IMG_MODELS[number]['key']>('nano-banana-2');
  const [variants, setVariants] = useState<typeof IMG_VARIANTS[number]>(1);
  const [imgDirection, setImgDirection] = useState<DirectionState>(DIRECTION_DEFAULT);
  const [mode, setMode] = useState<'generate' | 'spatial'>('generate');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ImgResult[]>([]);
  const [activeResult, setActiveResult] = useState<ImgResult | null>(null);
  const [refs, setRefs] = useState<ImgRef[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [spatialSourceId, setSpatialSourceId] = useState<string>('');
  const [useActiveAsSpatial, setUseActiveAsSpatial] = useState(false);
  const [spatialTool, setSpatialTool] = useState<'orbit' | 'pin' | 'shift'>('orbit');
  const [subjectPin, setSubjectPin] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [cameraYaw, setCameraYaw] = useState(0);
  const [cameraPitch, setCameraPitch] = useState(0);
  const [shiftXY, setShiftXY] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [lockedSubject, setLockedSubject] = useState<{ label: string; description: string; bbox: { x: number; y: number; width: number; height: number }; point: { x: number; y: number } } | null>(null);
  const [subjectBusy, setSubjectBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const spatialUploadRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);

  const selectedModel = IMG_MODELS.find(m => m.key === modelKey) || IMG_MODELS[1];

  const { data: remoteHistory = [], refetch: refetchHistory } = useQuery({
    queryKey: ['cd-image-studio-history', projectId],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [] as ImgResult[];
      const { data } = await supabase
        .from('studio_media_assets')
        .select('id,prompt,url,meta,created_at,kind')
        .eq('user_id', user.id)
        .eq('kind', 'image')
        .order('created_at', { ascending: false })
        .limit(80);
      return (data || []).filter((r: any) => r.url).map((r: any) => ({
        id: r.id,
        url: r.url,
        prompt: r.prompt || '',
        aspect: r.meta?.aspect || '16:9',
        model: r.meta?.model || 'image',
        mode: r.meta?.mode === 'spatial' ? 'spatial' : 'generate',
        at: new Date(r.created_at).getTime(),
      })) as ImgResult[];
    },
    refetchInterval: 12000,
  });

  const gallery = useMemo(() => {
    const seen = new Set<string>();
    return [...results, ...remoteHistory]
      .filter(r => {
        if (seen.has(r.url)) return false;
        seen.add(r.url);
        return true;
      })
      .sort((a, b) => b.at - a.at);
  }, [results, remoteHistory]);

  useEffect(() => {
    if (!activeResult && gallery.length > 0) setActiveResult(gallery[0]);
  }, [activeResult, gallery]);

  const uploadRefs = async (files: FileList | null) => {
    if (!files) return;
    const next: ImgRef[] = [];
    for (const f of Array.from(files).slice(0, 6 - refs.length)) {
      if (!f.type.startsWith('image/')) continue;
      const path = `manual-image/refs/${Date.now()}-${Math.random().toString(36).slice(2,7)}-${f.name.replace(/[^a-zA-Z0-9._-]/g,'')}`;
      const up = await supabase.storage.from('reference-images').upload(path, f, { upsert: true });
      if (up.error) { toast.error(`Upload failed: ${up.error.message}`); continue; }
      const { data: pub } = supabase.storage.from('reference-images').getPublicUrl(path);
      const base = imgSlugify(f.name.replace(/\.[^.]+$/, ''));
      next.push({
        id: crypto.randomUUID(),
        previewUrl: URL.createObjectURL(f),
        publicUrl: pub.publicUrl,
        tag: `${base}-${refs.length + next.length + 1}`,
        label: '',
      });
    }
    if (next.length) setRefs(r => [...r, ...next].slice(0, 6));
  };

  const onPromptChange = (val: string) => {
    setPrompt(val);
    const el = promptRef.current;
    const caret = el ? el.selectionStart ?? val.length : val.length;
    const before = val.slice(0, caret);
    const m =
      before.match(/(?:^|[\s,.;:!?\-—\n\r\t(\[{"'`])@([A-Za-z0-9_-]*)$/) ||
      (before.startsWith('@') ? before.match(/^@([A-Za-z0-9_-]*)$/) : null);
    if (m) { setMentionOpen(true); setMentionQuery(m[1] || ''); }
    else { setMentionOpen(false); setMentionQuery(''); }
  };

  const insertMention = (tag: string) => {
    const el = promptRef.current;
    if (!el) return;
    const caret = el.selectionStart ?? prompt.length;
    const before = prompt.slice(0, caret).replace(/@([A-Za-z0-9_-]*)$/, '');
    const after = prompt.slice(caret);
    const insertion = `@${tag} `;
    const next = before + insertion + after;
    setPrompt(next);
    setMentionOpen(false);
    setMentionQuery('');
    requestAnimationFrame(() => {
      el.focus();
      const pos = (before + insertion).length;
      el.setSelectionRange(pos, pos);
    });
  };

  const filteredMentions = refs.filter(r =>
    !mentionQuery || r.tag.toLowerCase().includes(mentionQuery.toLowerCase()) ||
    r.label.toLowerCase().includes(mentionQuery.toLowerCase())
  );

  const mentionedTags = useMemo(() => (
    new Set(Array.from(prompt.matchAll(/@([A-Za-z0-9_-]+)/g)).map(m => m[1].toLowerCase()))
  ), [prompt]);

  const activeRefs = useMemo(() => {
    const tagged = refs.filter(r => mentionedTags.has(r.tag.toLowerCase()));
    const uploadedSource = refs.find(r => r.id === spatialSourceId);
    let list = tagged;
    if (mode === 'spatial') {
      if (uploadedSource) list = [uploadedSource, ...tagged];
      else if (useActiveAsSpatial && activeResult?.url) {
        list = [{
          id: `active-${activeResult.id}`,
          previewUrl: activeResult.url,
          publicUrl: activeResult.url,
          tag: 'source',
          label: 'active image',
        } as ImgRef, ...tagged];
      }
    }
    const seen = new Set<string>();
    return list.filter(r => {
      if (seen.has(r.publicUrl)) return false;
      seen.add(r.publicUrl);
      return true;
    });
  }, [refs, mentionedTags, mode, spatialSourceId, useActiveAsSpatial, activeResult]);

  const spatialSource = useMemo(() => {
    const r = refs.find(x => x.id === spatialSourceId);
    if (r) return { url: r.previewUrl, publicUrl: r.publicUrl, label: r.tag };
    if (useActiveAsSpatial && activeResult?.url) return { url: activeResult.url, publicUrl: activeResult.url, label: 'active' };
    return null;
  }, [refs, spatialSourceId, useActiveAsSpatial, activeResult]);

  const resetSpatial = () => {
    setCameraYaw(0); setCameraPitch(0); setShiftXY({ x: 0, y: 0 }); setSubjectPin({ x: 0.5, y: 0.5 });
    setLockedSubject(null);
  };

  const lockSubjectAt = async (x: number, y: number) => {
    setSubjectPin({ x, y });
    const src = spatialSource?.publicUrl || spatialSource?.url;
    if (!src) return;
    setSubjectBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('analyze-subject-region', {
        body: { imageUrl: src, point: { x, y } },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setLockedSubject(data as any);
      toast.success(`Locked subject: ${(data as any)?.label || 'subject'}`);
    } catch (e: any) {
      toast.error(e?.message || 'Could not analyse the subject. Try another point.');
    } finally {
      setSubjectBusy(false);
    }
  };

  const describePin = (p: { x: number; y: number }) => {
    const h = p.x < 0.33 ? 'left' : p.x > 0.66 ? 'right' : 'center';
    const v = p.y < 0.33 ? 'top' : p.y > 0.66 ? 'bottom' : 'middle';
    return `${v}-${h}`;
  };

  const buildPrompt = () => {
    const base = prompt.trim();
    const dir = directionDirective(imgDirection);
    if (mode !== 'spatial') return `${base}${dir}`;
    const yawAbs = Math.abs(cameraYaw).toFixed(0);
    const pitchAbs = Math.abs(cameraPitch).toFixed(0);
    const yawDir = cameraYaw === 0
      ? 'yaw 0° (camera stays on the same horizontal axis)'
      : `yaw ${yawAbs}° — the camera travels ${cameraYaw > 0 ? 'clockwise to the RIGHT of the subject (we see more of the subject\'s left side and more of the space on the right)' : 'counter-clockwise to the LEFT of the subject (we see more of the subject\'s right side and more of the space on the left)'}`;
    const pitchDir = cameraPitch === 0
      ? 'pitch 0° (camera stays at the exact same height as the source photo)'
      : `pitch ${pitchAbs}° — the camera rises ${cameraPitch > 0 ? 'ABOVE the subject looking slightly DOWN' : 'BELOW the subject looking slightly UP'}`;
    const shiftDesc = (shiftXY.x === 0 && shiftXY.y === 0)
      ? 'no truck/pedestal shift — keep the subject at the same position in frame as the source'
      : `truck/pedestal the camera ${[
          shiftXY.x ? `${Math.abs(shiftXY.x * 100).toFixed(0)}% of frame width to the ${shiftXY.x > 0 ? 'right' : 'left'}` : '',
          shiftXY.y ? `${Math.abs(shiftXY.y * 100).toFixed(0)}% of frame height ${shiftXY.y > 0 ? 'down' : 'up'}` : '',
        ].filter(Boolean).join(' and ')}`;
    const subjectLines = lockedSubject
      ? [
          `• LOCKED SUBJECT: "${lockedSubject.label}" — ${lockedSubject.description}`,
          `• The locked subject occupies the region x ${(lockedSubject.bbox.x * 100).toFixed(0)}%–${((lockedSubject.bbox.x + lockedSubject.bbox.width) * 100).toFixed(0)}%, y ${(lockedSubject.bbox.y * 100).toFixed(0)}%–${((lockedSubject.bbox.y + lockedSubject.bbox.height) * 100).toFixed(0)}% of the base image.`,
          '• This subject is STATIC and ANCHORED. Do not move it, re-pose it, re-scale it, re-light it or change its position in the frame. It stays locked at the same screen position and the same size, with the same identity, expression and costume.',
          '• ONLY the surrounding environment moves. The camera orbits AROUND this locked subject, so walls, floor, background objects and foreground elements shift with correct parallax while the subject stays put.',
          '• Because the camera changes angle around the subject, re-render only the parts of the subject that physically must change with the new viewpoint (a small amount of turn), but never a different pose or a different person.',
        ]
      : [
          `• Pivot point: the subject at normalised coordinates (${subjectPin.x.toFixed(2)}, ${subjectPin.y.toFixed(2)}) — the ${describePin(subjectPin)} of the base image. Keep this subject anchored in frame; the environment moves around it.`,
        ];
    return [
      'TASK: SPATIAL CAMERA EDIT of the BASE IMAGE (image_1). This is an EDIT of an existing photograph, NOT a new image.',
      'This is NOT a flat plate rotation. Treat the scene as real 3D geometry: the locked subject stays fixed while the surrounding space re-projects around it.',
      '',
      'SUBJECT LOCK:',
      ...subjectLines,
      '',
      'CAMERA TRANSFORM — apply exactly, nothing more:',
      `• Pivot around the locked subject at normalised coordinates (${subjectPin.x.toFixed(2)}, ${subjectPin.y.toFixed(2)}).`,
      `• ${yawDir}.`,
      `• ${pitchDir}.`,
      `• ${shiftDesc}.`,
      '• Roll: 0°. No dutch angle, no tilt of the horizon, no rotation of the image plane.',
      '• Focal length, lens character, distance to subject and framing scale stay IDENTICAL to the base image.',
      '',
      'HARD CONSTRAINTS:',
      '• Same subject, same face, same hair, same pose, same costume, same props — pixel-faithful identity.',
      '• Same room, same wall materials, textures, wear, colours and set dressing.',
      '• Same light sources, same direction and colour of light, same shadows (re-projected correctly for the new camera position), same colour grade, same grain and same time of day.',
      '• Reconstruct parallax properly: foreground, midground and background must shift by different amounts, consistent with the camera move.',
      '• INPAINT only the regions newly revealed by the camera move (previously occluded floor, wall, background objects) so they match the base image seamlessly.',
      '• Do NOT re-imagine, re-stylise, re-light, re-pose, crop, zoom, mirror or tilt the scene. Do NOT change the aspect ratio framing beyond the requested shift.',
      '• If the requested move is small, the result must look nearly identical to the base image with only a subtle perspective change.',
      base ? `\nADDITIONAL USER INSTRUCTION (apply without breaking the constraints above): ${base}` : '',
      dir,
    ].filter(Boolean).join('\n');
  };

  const saveHistory = async (url: string, promptText: string, usedRefs: ImgRef[]) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      await supabase.from('studio_media_assets').insert({
        user_id: user.id,
        kind: 'image',
        url,
        prompt: promptText,
        meta: {
          source: 'cd-studio-image', projectId, aspect, model: modelKey, variants, mode,
          spatial: mode === 'spatial' ? {
            subjectPin, cameraYaw, cameraPitch, shiftXY,
            sourceUrl: spatialSource?.publicUrl || null,
          } : null,
          tags: usedRefs.map(r => r.tag),
          referenceUrls: usedRefs.map(r => r.publicUrl),
        },
      } as any);
    } catch (e) {
      console.warn('[cd-image] history insert failed', e);
    }
  };

  const generateOne = async (promptText: string, usedRefs: ImgRef[]) => {
    const { data, error } = await supabase.functions.invoke('canvas-generate-image', {
      body: {
        prompt: promptText,
        aspectRatio: aspect,
        folder: `cd-studio/${mode}/${projectId || 'standalone'}`,
        model: modelKey,
        creditCost: selectedModel.credits,
        creditLabel: `cd-image:${mode}:${modelKey}`,
        editMode: mode === 'spatial',
        referenceUrls: usedRefs.map(r => r.publicUrl),
        referenceLabels: usedRefs.map((r, i) => (mode === 'spatial' && i === 0 ? 'BASE IMAGE — scene to re-render from the new camera angle' : (r.label || r.tag))),
      },
    });
    if (error) throw error;
    const url = (data as any)?.imageUrl || (data as any)?.url;
    if (!url) throw new Error((data as any)?.error || 'No image returned.');
    return url as string;
  };

  const generate = async () => {
    if (mode === 'spatial') {
      if (!spatialSource) return toast.error('Pick a source image for Spatial Edit (upload, tag, or use active image).');
    } else if (prompt.trim().length < 4) {
      return toast.error('Enter a prompt.');
    }
    setBusy(true);
    try {
      const promptText = buildPrompt();
      const jobs = Array.from({ length: variants }, () => generateOne(promptText, activeRefs));
      const settled = await Promise.allSettled(jobs);
      const created: ImgResult[] = [];
      const historyWrites: Promise<void>[] = [];
      let firstError = '';
      for (const item of settled) {
        if (item.status === 'fulfilled') {
          const result: ImgResult = {
            id: crypto.randomUUID(), url: item.value, prompt: prompt.trim(), aspect,
            model: modelKey, mode, at: Date.now() + created.length,
          };
          created.push(result);
          historyWrites.push(saveHistory(item.value, prompt.trim(), activeRefs));
        } else if (!firstError) {
          firstError = (item.reason as any)?.message || 'Image generation failed.';
        }
      }
      if (created.length) {
        setResults(r => [...created, ...r]);
        setActiveResult(created[0]);
        await Promise.allSettled(historyWrites);
        refetchHistory();
        toast.success(`${created.length} image${created.length === 1 ? '' : 's'} generated — ${created.length * selectedModel.credits} credits.`);
      }
      if (firstError) toast.error(aiGenerationErrorMessage(new Error(firstError), 'image-gen'));
    } catch (e: any) {
      toast.error(aiGenerationErrorMessage(e, 'image-gen'));
    } finally { setBusy(false); }
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)_324px] min-h-0">
      <aside className="border-r flex flex-col min-h-0 overflow-y-auto" style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-bg))' }}>
        <div className="p-4 border-b" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <div className="flex items-center gap-2 mb-3"><SlidersHorizontal className="w-4 h-4 opacity-70" /><span className="text-[10px] font-semibold tracking-[0.22em] opacity-60">IMAGE CONTROLS</span></div>
          <div className="space-y-4">
            <div>
              <div className="text-[10px] font-semibold tracking-[0.22em] opacity-50 mb-2">MODEL</div>
              <div className="space-y-1.5">
                {IMG_MODELS.map(m => (
                  <button key={m.key} onClick={() => setModelKey(m.key)} className={`w-full text-left rounded-lg border p-2 transition ${modelKey === m.key ? 'studio-gradient studio-on-accent border-transparent' : 'hover:bg-white/5'}`} style={modelKey === m.key ? undefined : { borderColor: 'hsl(var(--studio-border))' }}>
                    <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">{m.label}</span><span className="text-[10px] opacity-80">{m.credits} cr</span></div>
                    <div className="text-[10px] opacity-70 mt-0.5">{m.provider}</div>
                    <div className="text-[9px] opacity-60 mt-0.5">{m.note}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold tracking-[0.22em] opacity-50 mb-2">VARIANTS</div>
              <div className="grid grid-cols-4 gap-1.5">
                {IMG_VARIANTS.map(v => <button key={v} onClick={() => setVariants(v)} className={`h-9 rounded-lg text-xs font-semibold border transition ${variants === v ? 'studio-gradient studio-on-accent border-transparent shadow-[0_4px_18px_-6px_hsl(var(--studio-accent-a)/0.9)]' : 'hover:bg-white/[0.06]'}`} style={variants === v ? undefined : { borderColor: 'hsl(var(--studio-border))' }}>{v}</button>)}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold tracking-[0.22em] opacity-50 mb-2">ASPECT</div>
              <div className="grid grid-cols-3 gap-1.5">
                {IMG_ASPECTS.map(a => <button key={a} onClick={() => setAspect(a)} className={`h-9 rounded-lg text-xs font-semibold border transition ${aspect === a ? 'studio-gradient studio-on-accent border-transparent shadow-[0_4px_18px_-6px_hsl(var(--studio-accent-a)/0.9)]' : 'hover:bg-white/[0.06]'}`} style={aspect === a ? undefined : { borderColor: 'hsl(var(--studio-border))' }}>{a}</button>)}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-[10px] font-semibold tracking-[0.22em] opacity-50">DIRECTION</div>
                <span className="text-[9px] tracking-[0.14em] uppercase opacity-45">{directionDirective(imgDirection) ? 'custom' : 'auto'}</span>
              </div>
              <DirectionSettings value={imgDirection} onChange={setImgDirection} />
            </div>
          </div>
        </div>

        <div className="p-4 border-b" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] tracking-widest opacity-70">REFERENCE LIBRARY ({refs.length}/6)</div>
            <button onClick={() => fileRef.current?.click()} disabled={refs.length >= 6} className="text-[10px] px-2 py-1 rounded border hover:bg-white/5 disabled:opacity-40 flex items-center gap-1" style={{ borderColor: 'hsl(var(--studio-border))' }}><Upload className="h-3 w-3" />Add</button>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => { uploadRefs(e.target.files); if (fileRef.current) fileRef.current.value = ''; }} />
          </div>
          {refs.length === 0 ? (
            <button onClick={() => fileRef.current?.click()} className="w-full rounded-xl border border-dashed p-4 text-[11px] opacity-70 hover:opacity-100" style={{ borderColor: 'hsl(var(--studio-border-strong))' }}>Upload character, location, product, or style references. Each receives a reusable @tag.</button>
          ) : (
            <div className="space-y-2">
              {refs.map(r => {
                const tagged = mentionedTags.has(r.tag.toLowerCase());
                const spatial = spatialSourceId === r.id;
                return <div key={r.id} className="rounded-xl border p-2" style={{ borderColor: spatial ? 'hsl(var(--studio-accent-b))' : tagged ? 'hsl(var(--studio-accent-a))' : 'hsl(var(--studio-border))', background: 'hsl(var(--studio-panel))' }}>
                  <div className="flex gap-2">
                    <button onClick={() => setSpatialSourceId(r.id)} className="h-16 w-16 rounded-lg overflow-hidden border shrink-0 relative" style={{ borderColor: 'hsl(var(--studio-border))' }} title="Use as spatial source">
                      <img src={r.previewUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
                      {spatial && <span className="absolute inset-x-1 bottom-1 text-[8px] rounded text-center" style={{ background: 'hsl(var(--studio-bg) / 0.82)' }}>SPATIAL</span>}
                    </button>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-1">
                        <button onClick={() => insertMention(r.tag)} className="min-w-0 text-[10px] font-mono px-1.5 py-0.5 rounded truncate" style={{ background: 'hsl(var(--studio-panel-2))' }}>@{r.tag}</button>
                        <button onClick={() => setSpatialSourceId(r.id)} className="w-6 h-6 rounded border flex items-center justify-center hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }} title="Set spatial source"><RotateCcw className="w-3 h-3" /></button>
                        <button onClick={() => setRefs(rs => rs.filter(x => x.id !== r.id))} className="w-6 h-6 rounded border flex items-center justify-center hover:bg-white/5 ml-auto" style={{ borderColor: 'hsl(var(--studio-border))' }} title="Remove"><Trash2 className="w-3 h-3" /></button>
                      </div>
                      <input value={r.label} onChange={e => setRefs(rs => rs.map(x => x.id === r.id ? { ...x, label: e.target.value } : x))} placeholder="label / role" className="w-full h-7 text-[10px] px-2 rounded bg-transparent border outline-none" style={{ borderColor: 'hsl(var(--studio-border))' }} />
                    </div>
                  </div>
                </div>;
              })}
            </div>
          )}
        </div>

        {mode === 'spatial' && (
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2"><Boxes className="w-4 h-4 opacity-70" /><span className="text-[11px] tracking-widest opacity-70">SPATIAL PHOTO EDIT</span></div>
            <div className="text-[11px] opacity-70 leading-snug">
              Drag on the image to orbit. Use tools to place the subject pin or shift the frame. Then write what should change and generate.
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => spatialUploadRef.current?.click()}
                className="h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5"
                style={{ borderColor: 'hsl(var(--studio-border))' }}>
                <Upload className="w-3.5 h-3.5" /> Upload source
              </button>
              <button onClick={() => { if (activeResult) { setSpatialSourceId(''); setUseActiveAsSpatial(true); resetSpatial(); } else toast.error('No image in view yet.'); }}
                disabled={!activeResult}
                className="h-9 rounded-lg border text-xs flex items-center justify-center gap-1.5 hover:bg-white/5 disabled:opacity-40"
                style={{ borderColor: 'hsl(var(--studio-border))' }}>
                <ImageIcon className="w-3.5 h-3.5" /> Use active
              </button>
            </div>
            <div className="text-[10px] opacity-60">
              Yaw {cameraYaw.toFixed(0)}° · Pitch {cameraPitch.toFixed(0)}° · Shift {shiftXY.x.toFixed(0)}/{shiftXY.y.toFixed(0)} · Pin {describePin(subjectPin)}
            </div>
            <div className="rounded-lg border p-2 text-[10px] space-y-1" style={{ borderColor: 'hsl(var(--studio-border))' }}>
              {subjectBusy ? (
                <span className="flex items-center gap-1.5 opacity-70"><Loader2 className="w-3 h-3 animate-spin" /> Analysing subject…</span>
              ) : lockedSubject ? (
                <>
                  <div className="font-semibold" style={{ color: 'hsl(var(--studio-accent-a))' }}>LOCKED · {lockedSubject.label}</div>
                  <p className="opacity-60 line-clamp-3">{lockedSubject.description}</p>
                  <button onClick={() => setLockedSubject(null)} className="underline opacity-70 hover:opacity-100">Clear subject lock</button>
                </>
              ) : (
                <span className="opacity-60">Use the <b>Subject</b> tool and click the character or object to keep it fixed while the surroundings move.</span>
              )}
            </div>
            <button onClick={resetSpatial} className="w-full h-8 rounded-lg border text-[11px] hover:bg-white/5 flex items-center justify-center gap-1.5" style={{ borderColor: 'hsl(var(--studio-border))' }}>
              <RotateCcw className="w-3 h-3" /> Reset spatial
            </button>
          </div>
        )}
      </aside>
      <main className="min-w-0 min-h-0 flex flex-col">
        <div className="h-14 px-5 border-b flex items-center gap-3" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <div className="w-8 h-8 rounded-lg studio-gradient flex items-center justify-center"><ImageIcon className="w-4 h-4 text-white" /></div>
          <div>
            <h2 className="text-sm font-semibold">Image Studio</h2>
            <p className="text-[11px]" style={{ color: 'hsl(var(--studio-muted))' }}>Tagged references, multi-variant generation, and spatial photo edits.</p>
          </div>
          <div className="ml-auto flex items-center rounded-lg p-1" style={{ background: 'hsl(var(--studio-panel))' }}>
            {(['generate','spatial'] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs rounded-md capitalize flex items-center gap-1.5 ${mode===m ? 'studio-gradient studio-on-accent' : 'opacity-70 hover:opacity-100'}`}>
                {m === 'spatial' ? <Boxes className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}{m === 'spatial' ? 'Spatial Edit' : 'Generate'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0 p-5 overflow-hidden flex flex-col gap-4">
          <div className="relative flex-1 min-h-0 rounded-2xl border overflow-hidden" style={{ borderColor: 'hsl(var(--studio-border))', background: 'radial-gradient(ellipse at 25% 20%, hsl(var(--studio-accent-a) / 0.16), transparent 45%), radial-gradient(ellipse at 78% 80%, hsl(var(--studio-accent-b) / 0.18), transparent 50%), hsl(var(--studio-panel))' }}>
            <div className="absolute top-3 left-3 z-10 flex gap-2">
              <span className="text-[10px] px-2 py-1 rounded-full" style={{ background: 'hsl(var(--studio-bg) / 0.72)', color: 'hsl(var(--studio-muted))' }}>{selectedModel.label}</span>
              <span className="text-[10px] px-2 py-1 rounded-full" style={{ background: 'hsl(var(--studio-bg) / 0.72)', color: 'hsl(var(--studio-muted))' }}>{variants} variant{variants === 1 ? '' : 's'}</span>
              {activeRefs.length > 0 && <span className="text-[10px] px-2 py-1 rounded-full" style={{ background: 'hsl(var(--studio-bg) / 0.72)', color: 'hsl(var(--studio-accent-warm))' }}>{activeRefs.length} tagged ref{activeRefs.length === 1 ? '' : 's'}</span>}
            </div>
            <div className="absolute inset-0 flex items-center justify-center p-5">
              {busy ? (
                <ProgressRing label={`${mode === 'spatial' ? 'Spatial editing' : 'Rendering'} ${variants} image${variants === 1 ? '' : 's'}`} />
              ) : mode === 'spatial' ? (
                <SpatialCanvas
                  source={spatialSource}
                  tool={spatialTool}
                  setTool={setSpatialTool}
                  subject={lockedSubject}
                  subjectBusy={subjectBusy}
                  onPickSubject={lockSubjectAt}
                  pin={subjectPin} setPin={setSubjectPin}
                  yaw={cameraYaw} pitch={cameraPitch} setRot={(y, p) => { setCameraYaw(y); setCameraPitch(p); }}
                  shift={shiftXY} setShift={setShiftXY}
                  reset={resetSpatial}
                  onOpenUpload={() => spatialUploadRef.current?.click()}
                  onUseActive={activeResult ? () => { setSpatialSourceId(''); setUseActiveAsSpatial(true); resetSpatial(); } : undefined}
                />
              ) : activeResult ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                  <img src={activeResult.url} alt={activeResult.prompt} className="max-w-full max-h-[calc(100vh-270px)] object-contain rounded-xl border" style={{ borderColor: 'hsl(var(--studio-border))' }} loading="lazy" />
                  <div className="w-full max-w-3xl flex items-center gap-2 text-[11px]" style={{ color: 'hsl(var(--studio-muted))' }}>
                    <Pill>{activeResult.aspect}</Pill><Pill>{activeResult.model.replace(/-/g, ' ')}</Pill><Pill>{activeResult.mode}</Pill>
                    <span className="truncate">{activeResult.prompt}</span>
                    <a href={activeResult.url} target="_blank" rel="noreferrer" className="ml-auto w-8 h-8 rounded-md border flex items-center justify-center hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }} title="Download"><Download className="w-3.5 h-3.5" /></a>
                  </div>
                </div>
              ) : (
                <div className="text-center max-w-md">
                  <ImageIcon className="w-12 h-12 mx-auto mb-3 opacity-40" />
                  <div className="text-sm font-semibold">No image selected</div>
                  <p className="text-xs mt-1" style={{ color: 'hsl(var(--studio-muted))' }}>Upload references on the left, type @ in the bottom prompt to tag them, then generate.</p>
                </div>
              )}
            </div>
            <input
              ref={spatialUploadRef} type="file" accept="image/*" hidden
              onChange={async e => {
                const files = e.target.files; if (spatialUploadRef.current) spatialUploadRef.current.value = '';
                const before = refs.length;
                await uploadRefs(files);
                setTimeout(() => {
                  setRefs(current => {
                    const added = current.slice(before);
                    if (added.length) { setSpatialSourceId(added[0].id); setUseActiveAsSpatial(false); resetSpatial(); }
                    return current;
                  });
                }, 60);
              }}
            />
          </div>

          <div className="rounded-2xl border relative" style={{ background: 'hsl(var(--studio-panel))', borderColor: 'hsl(var(--studio-border))' }}>
            {mentionOpen && (
              <div className="absolute left-3 right-3 bottom-[58px] z-30 rounded-xl border shadow-2xl p-2 max-h-[280px] overflow-y-auto"
                style={{ background: 'hsl(var(--studio-panel))', borderColor: 'hsl(var(--studio-border-strong))' }}
                onMouseDown={e => e.preventDefault()}>
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <div className="text-[10px] uppercase opacity-60 flex items-center gap-1"><AtSign className="w-3 h-3" />References{mentionQuery ? ` · @${mentionQuery}` : ''}</div>
                  <div className="text-[10px] opacity-60">{filteredMentions.length} match{filteredMentions.length === 1 ? '' : 'es'}</div>
                </div>
                {refs.length === 0 ? (
                  <div className="text-xs opacity-60 px-2 py-3">Upload references in the left panel first.</div>
                ) : filteredMentions.length === 0 ? (
                  <div className="text-xs opacity-60 px-2 py-3">No references match "@{mentionQuery}".</div>
                ) : (
                  <div className="grid grid-cols-5 gap-1.5">
                    {filteredMentions.map(r => (
                      <button key={r.id} type="button" onMouseDown={e => { e.preventDefault(); insertMention(r.tag); }}
                        className="group rounded-lg border overflow-hidden text-left hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }} title={`@${r.tag}`}>
                        <img src={r.previewUrl} alt="" className="w-full aspect-square object-cover" loading="lazy" />
                        <div className="px-1.5 py-1 text-[10px] truncate">@{r.tag}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="flex items-start gap-2 px-3 pt-3">
              <Sparkles className="w-4 h-4 opacity-60 shrink-0 mt-1" />
              <textarea ref={promptRef} value={prompt} onChange={e => onPromptChange(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setMentionOpen(false); }}
                placeholder={mode === 'spatial' ? 'Prompt optional — the camera angle, subject lock and references are used automatically. Add a note only if something extra must change.' : 'Describe the image. Type @ anywhere to tag uploaded references.'}
                className="flex-1 bg-transparent outline-none text-sm leading-relaxed resize-y min-h-[92px] max-h-[190px]" />
            </div>

            <div className="flex items-center gap-2 px-3 py-2 border-t" style={{ borderColor: 'hsl(var(--studio-border))' }}>
              <button onClick={() => fileRef.current?.click()} className="px-3 h-8 rounded-md text-xs border flex items-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}><Upload className="w-3.5 h-3.5" />Reference</button>
              <button onClick={() => setMentionOpen(v => !v)} className="px-3 h-8 rounded-md text-xs border flex items-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}><AtSign className="w-3.5 h-3.5" />Mention</button>
              <div className="hidden md:flex items-center gap-1 min-w-0">
                {activeRefs.map(r => <span key={r.id} className="text-[10px] px-2 py-1 rounded-full truncate max-w-[120px]" style={{ background: 'hsl(var(--studio-panel-2))', color: 'hsl(var(--studio-muted))' }}>@{r.tag}</span>)}
              </div>
              <button onClick={generate} disabled={busy} className="ml-auto h-10 px-5 rounded-xl studio-gradient studio-on-accent text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'spatial' ? <Boxes className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                {busy ? 'Generating…' : `${mode === 'spatial' ? 'Spatial edit' : 'Generate'} · ${variants * selectedModel.credits} cr`}
              </button>
            </div>
          </div>
        </div>
      </main>

      <aside className="border-l flex flex-col min-h-0" style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-bg))' }}>
        <div className="h-14 px-4 flex items-center gap-2 border-b shrink-0" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <GalleryHorizontal className="w-4 h-4 opacity-70" />
          <span className="text-[10px] font-semibold tracking-[0.22em] opacity-60">HISTORY</span>
          <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full" style={{ background: 'hsl(var(--studio-panel-2))', color: 'hsl(var(--studio-muted))' }}>{gallery.length}</span>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3 grid grid-cols-2 gap-2.5 content-start">
          {gallery.length === 0 && (
            <div className="col-span-2 text-[11px] opacity-50 text-center py-12">Nothing generated yet.</div>
          )}
          {gallery.slice(0, 80).map(item => {
            const active = activeResult?.url === item.url;
            return (
              <button key={`${item.id}-${item.url}`}
                onClick={() => {
                  setActiveResult(item);
                  if (item.prompt) { setPrompt(item.prompt); toast.success('Prompt copied to the prompt box.'); }
                }}
                className="group relative aspect-square w-full overflow-hidden rounded-xl border text-left transition"
                style={{
                  borderColor: active ? 'hsl(var(--studio-accent-a))' : 'hsl(var(--studio-border))',
                  background: 'hsl(var(--studio-panel))',
                  boxShadow: active ? '0 0 0 1px hsl(var(--studio-accent-a) / 0.6)' : undefined,
                }}
                title={item.prompt}>
                <img src={item.url} alt={item.prompt?.slice(0, 60) || 'Generated image'}
                  className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.06]" loading="lazy" />
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full opacity-0 group-hover:opacity-100 transition"
                  style={{ background: 'hsl(var(--studio-bg) / 0.8)', color: 'hsl(var(--studio-fg))' }}>
                  {item.mode === 'spatial' ? <><Boxes className="w-2.5 h-2.5" /> Spatial</> : <><Sparkles className="w-2.5 h-2.5" /> Generate</>}
                </span>
                <span className="absolute inset-0 flex flex-col justify-end p-2 opacity-0 group-hover:opacity-100 transition duration-200"
                  style={{ background: 'linear-gradient(180deg, hsl(var(--studio-bg) / 0.1), hsl(var(--studio-bg) / 0.92))' }}>
                  <span className="text-[10px] leading-snug line-clamp-5" style={{ color: 'hsl(var(--studio-fg))' }}>
                    {item.prompt || 'Untitled render'}
                  </span>
                  <span className="mt-1 text-[9px]" style={{ color: 'hsl(var(--studio-accent-a))' }}>Click to preview + reuse prompt</span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

// ─── Interactive spatial editor overlaid on the source image ───
function SpatialCanvas({
  source, tool, setTool, pin, setPin, yaw, pitch, setRot, shift, setShift, reset, onOpenUpload, onUseActive,
  subject, subjectBusy, onPickSubject,
}: {
  source: { url: string; publicUrl: string; label: string } | null;
  tool: 'orbit' | 'pin' | 'shift';
  setTool: (t: 'orbit' | 'pin' | 'shift') => void;
  pin: { x: number; y: number };
  setPin: (p: { x: number; y: number }) => void;
  yaw: number; pitch: number;
  setRot: (yaw: number, pitch: number) => void;
  shift: { x: number; y: number };
  setShift: (s: { x: number; y: number }) => void;
  reset: () => void;
  onOpenUpload: () => void;
  onUseActive?: () => void;
  subject?: { label: string; description: string; bbox: { x: number; y: number; width: number; height: number } } | null;
  subjectBusy?: boolean;
  onPickSubject?: (x: number, y: number) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; yaw: number; pitch: number; shift: { x: number; y: number } } | null>(null);
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  if (!source) {
    return (
      <div className="text-center max-w-md">
        <Boxes className="w-12 h-12 mx-auto mb-3 opacity-40" />
        <div className="text-sm font-semibold">Pick a source image</div>
        <p className="text-xs mt-1 opacity-70">Upload a new photo, tag an existing reference as source, or reuse the currently viewed image.</p>
        <div className="flex items-center justify-center gap-2 mt-3">
          <button onClick={onOpenUpload} className="h-9 px-3 rounded-lg border text-xs flex items-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}><Upload className="w-3.5 h-3.5" />Upload image</button>
          {onUseActive && <button onClick={onUseActive} className="h-9 px-3 rounded-lg border text-xs flex items-center gap-1.5 hover:bg-white/5" style={{ borderColor: 'hsl(var(--studio-border))' }}><ImageIcon className="w-3.5 h-3.5" />Use active image</button>}
        </div>
      </div>
    );
  }

  const onDown = (e: React.PointerEvent) => {
    const rect = stageRef.current!.getBoundingClientRect();
    const nx = clamp01((e.clientX - rect.left) / rect.width);
    const ny = clamp01((e.clientY - rect.top) / rect.height);
    if (tool === 'pin') setPin({ x: nx, y: ny });
    dragRef.current = { sx: e.clientX, sy: e.clientY, yaw, pitch, shift: { ...shift } };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.sx;
    const dy = e.clientY - dragRef.current.sy;
    if (tool === 'orbit') {
      setRot(clamp(dragRef.current.yaw + dx * 0.35, -90, 90), clamp(dragRef.current.pitch - dy * 0.25, -45, 45));
    } else if (tool === 'shift') {
      setShift({ x: clamp(dragRef.current.shift.x + dx * 0.2, -60, 60), y: clamp(dragRef.current.shift.y + dy * 0.2, -60, 60) });
    } else if (tool === 'pin') {
      const rect = stageRef.current!.getBoundingClientRect();
      setPin({ x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    if (tool === 'pin' && onPickSubject && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      onPickSubject(clamp01((e.clientX - rect.left) / rect.width), clamp01((e.clientY - rect.top) / rect.height));
    }
  };

  const cursor = tool === 'pin' ? 'crosshair' : tool === 'shift' ? 'move' : 'grab';
  const rotStyle: React.CSSProperties = {
    transform: `perspective(1400px) rotateY(${yaw * 0.55}deg) rotateX(${-pitch * 0.55}deg) translate3d(${shift.x * 2}px, ${shift.y * 2}px, 0)`,
    transformOrigin: `${pin.x * 100}% ${pin.y * 100}%`,
    transition: dragRef.current ? 'none' : 'transform 180ms ease-out',
  };

  return (
    <div className="w-full h-full flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <div className="flex items-center rounded-lg p-0.5" style={{ background: 'hsl(var(--studio-panel))' }}>
          {([
            ['orbit', 'Orbit', <RotateCcw className="w-3.5 h-3.5" key="i" />],
            ['pin', 'Subject', <Crosshair className="w-3.5 h-3.5" key="i" />],
            ['shift', 'Shift', <Move className="w-3.5 h-3.5" key="i" />],
          ] as const).map(([k, label, icon]) => (
            <button key={k} onClick={() => setTool(k as any)}
              className={`px-2.5 py-1 text-[11px] rounded-md flex items-center gap-1 ${tool === k ? 'studio-gradient studio-on-accent' : 'opacity-70 hover:opacity-100'}`}>
              {icon}{label}
            </button>
          ))}
        </div>
        <span className="text-[10px] opacity-60 px-2 py-1 rounded" style={{ background: 'hsl(var(--studio-panel))' }}>
          Y {yaw.toFixed(0)}° · P {pitch.toFixed(0)}° · Δ {shift.x.toFixed(0)}/{shift.y.toFixed(0)}
        </span>
        <button onClick={reset} className="text-[10px] px-2 py-1 rounded hover:bg-white/5 flex items-center gap-1" style={{ background: 'hsl(var(--studio-panel))' }}>
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={onOpenUpload} className="text-[10px] px-2 py-1 rounded hover:bg-white/5 flex items-center gap-1" style={{ background: 'hsl(var(--studio-panel))' }}>
            <Upload className="w-3 h-3" /> Change
          </button>
          {onUseActive && (
            <button onClick={onUseActive} className="text-[10px] px-2 py-1 rounded hover:bg-white/5 flex items-center gap-1" style={{ background: 'hsl(var(--studio-panel))' }}>
              <ImageIcon className="w-3 h-3" /> Use active
            </button>
          )}
        </div>
      </div>
      <div
        ref={stageRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="relative flex-1 min-h-0 rounded-xl overflow-hidden border select-none touch-none"
        style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-bg))', cursor }}
      >
        <div className="absolute inset-0 flex items-center justify-center" style={rotStyle}>
          <img src={source.url} alt="spatial source" className="max-w-full max-h-full object-contain pointer-events-none" draggable={false} />
        </div>
        <div
          className="absolute pointer-events-none"
          style={{
            left: `${pin.x * 100}%`, top: `${pin.y * 100}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="w-6 h-6 rounded-full border-2 flex items-center justify-center" style={{ borderColor: 'hsl(var(--studio-accent-b))', background: 'hsl(var(--studio-bg) / 0.4)' }}>
            <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'hsl(var(--studio-accent-b))' }} />
          </div>
        </div>
        {subject && (
          <div
            className="absolute pointer-events-none rounded-md"
            style={{
              left: `${subject.bbox.x * 100}%`, top: `${subject.bbox.y * 100}%`,
              width: `${subject.bbox.width * 100}%`, height: `${subject.bbox.height * 100}%`,
              border: '2px solid hsl(var(--studio-accent-a))',
              boxShadow: '0 0 0 9999px hsl(var(--studio-bg) / 0.35)',
            }}
          >
            <span className="absolute -top-5 left-0 text-[9px] px-1.5 py-0.5 rounded studio-gradient studio-on-accent whitespace-nowrap">
              LOCKED · {subject.label}
            </span>
          </div>
        )}
        {subjectBusy && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-[11px] px-3 py-1.5 rounded-lg flex items-center gap-2" style={{ background: 'hsl(var(--studio-bg) / 0.85)' }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analysing subject…
            </span>
          </div>
        )}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] opacity-70 pointer-events-none">
          <span className="px-2 py-0.5 rounded" style={{ background: 'hsl(var(--studio-bg) / 0.72)' }}>
            {tool === 'orbit' ? 'Drag to orbit the camera around the locked subject' : tool === 'pin' ? 'Click the character/object to lock it — it stays static while the surroundings move' : 'Drag to shift the framing'}
          </span>
          <span className="px-2 py-0.5 rounded font-mono" style={{ background: 'hsl(var(--studio-bg) / 0.72)' }}>@{source.label}</span>
        </div>
      </div>
    </div>
  );
}

// ─── History tab — videos (animatics) + images (studio_media_assets) ───
function HistoryPanel({ projectId }: { projectId: string | null }) {
  const [filter, setFilter] = useState<'all'|'video'|'image'>('all');
  const { data: vids = [] } = useQuery({
    queryKey: ['cd-studio-history-videos', projectId],
    queryFn: async () => {
      const { data } = await supabase
        .from('animatics')
        .select('id,status,video_url,thumbnail_url,duration_seconds,created_at,updated_at,title,frame_timings')
        .order('created_at', { ascending: false })
        .limit(80);
      return (data || []).filter((a: any) => a.frame_timings?.pipeline === 'manual-prompt' || a.frame_timings?.pipeline === 'manual-studio');
    },
    refetchInterval: 8000,
  });
  const { data: imgs = [] } = useQuery({
    queryKey: ['cd-studio-history-images'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data } = await supabase
        .from('studio_media_assets')
        .select('id,prompt,url,kind,created_at,meta')
        .eq('user_id', user.id)
        .eq('kind','image')
        .order('created_at', { ascending: false })
        .limit(80);
      return data || [];
    },
    refetchInterval: 12000,
  });

  type Item = { id: string; kind: 'video'|'image'; url: string | null; thumb: string | null; label: string; at: string; failure?: ReturnType<typeof videoFailureReason> };
  const items: Item[] = useMemo(() => {
    const v: Item[] = (vids as any[])
      .map(x => ({ x, failure: x.video_url && x.status === 'completed' ? null : videoFailureReason(x) }))
      .filter(({ x, failure }) => Boolean(x.video_url) || Boolean(failure))
      .map(({ x, failure }) => ({
        id: x.id, kind: 'video' as const, url: x.video_url || null,
        thumb: x.thumbnail_url || null, label: x.title || 'Untitled shot', at: x.created_at,
        failure,
      }));
    const i: Item[] = (imgs as any[]).filter(x => x.url).map(x => ({ id: x.id, kind: 'image' as const, url: x.url, thumb: x.url, label: (x.prompt || '').slice(0, 60) || 'Image', at: x.created_at }));
    return [...v, ...i]
      .filter(it => filter === 'all' || it.kind === filter)
      .sort((a,b) => +new Date(b.at) - +new Date(a.at));
  }, [vids, imgs, filter]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-6 pt-5 pb-3 flex items-center gap-3 border-b" style={{ borderColor: 'hsl(var(--studio-border))' }}>
        <h2 className="text-base font-semibold">History</h2>
        <div className="flex items-center rounded-lg p-1" style={{ background: 'hsl(var(--studio-panel))' }}>
          {(['all','video','image'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1 text-xs rounded-md capitalize ${filter===f ? 'studio-gradient studio-on-accent' : 'opacity-70 hover:opacity-100'}`}>{f}</button>
          ))}
        </div>
        <div className="text-[10px] opacity-60 ml-auto">{items.length} item{items.length===1?'':'s'}</div>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        {items.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs opacity-50">No generations yet.</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {items.map(it => {
              const Wrapper: any = it.url ? 'a' : 'div';
              const wrapperProps = it.url ? { href: it.url, target: '_blank', rel: 'noreferrer' } : {};
              return (
              <Wrapper key={`${it.kind}-${it.id}`} {...wrapperProps}
                 className="group relative rounded-lg overflow-hidden border hover:opacity-95"
                 style={{ borderColor: it.failure ? 'hsl(0 70% 55% / 0.4)' : 'hsl(var(--studio-border))' }}>
                <div className="aspect-video bg-black/40 flex items-center justify-center">
                  {it.url ? (
                    it.kind === 'video'
                      ? (it.thumb
                          ? <img src={it.thumb} alt="" className="w-full h-full object-cover" />
                          : <video src={it.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />)
                      : <img src={it.url} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : it.thumb ? (
                    <img src={it.thumb} alt="" className="w-full h-full object-cover opacity-40" />
                  ) : null}
                  {it.failure && (
                    <span className="absolute inset-x-2 top-1/2 -translate-y-1/2 text-center text-[9px] tracking-widest rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-red-200">
                      {it.failure.label}
                    </span>
                  )}
                  <span className="absolute top-1.5 right-1.5 text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded" style={{ background: 'hsl(var(--studio-bg) / 0.85)' }}>{it.kind}</span>
                </div>
                <div className="px-2 py-1.5 text-[10px] opacity-75 truncate">{it.label}</div>
                {it.failure && (
                  <div className="px-2 pb-2 text-[10px] leading-snug text-red-200/85" title={it.failure.raw || it.failure.detail}>
                    {it.failure.detail}
                  </div>
                )}
              </Wrapper>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
