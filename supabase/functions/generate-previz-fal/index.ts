import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireStaff } from "../_shared/caller.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const FAL_QUEUE_URL = 'https://queue.fal.run';

// Model registry — keep keys stable; UI references them by key only.
// `mode` decides whether image_url is required.
const MODEL_REGISTRY: Record<string, {
  modelId: string;
  label: string;
  mode: 'image-to-video' | 'text-to-video' | 'reference-to-video';
  supportedAspects: string[];
  supportedResolutions: string[];
  supportedDurations: number[];
  supportsTailFrame?: boolean;
  maxReferences?: number;
  supportsVideoReferences?: boolean;
  supportsAudioReferences?: boolean;
}> = {
  seedance: {
    modelId: 'fal-ai/bytedance/seedance/v1/lite/image-to-video',
    label: 'Cinematic v2 Fast',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1','21:9','4:3','3:4'],
    supportedResolutions: ['480p','720p'],
    supportedDurations: [4,5,6,8,10,12,15],
    supportsTailFrame: true,
  },
  'seedance-pro': {
    modelId: 'fal-ai/bytedance/seedance/v1/pro/image-to-video',
    label: 'Cinematic v2 Pro (2K)',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1','21:9','4:3','3:4'],
    supportedResolutions: ['720p','1080p','2k'],
    supportedDurations: [5,8,10,12],
    supportsTailFrame: true,
  },
  'seedance-t2v': {
    modelId: 'fal-ai/bytedance/seedance/v1/lite/text-to-video',
    label: 'Cinematic v2 Fast (T2V)',
    mode: 'text-to-video',
    supportedAspects: ['16:9','9:16','1:1','21:9','4:3','3:4'],
    supportedResolutions: ['480p','720p'],
    supportedDurations: [4,5,6,8,10,12,15],
  },
  'seedance-rtv': {
    modelId: 'fal-ai/bytedance/seedance/v1/lite/reference-to-video',
    label: 'Cinematic v2 Fast (References)',
    mode: 'reference-to-video',
    supportedAspects: ['16:9','9:16','1:1','21:9','4:3','3:4'],
    supportedResolutions: ['480p','720p'],
    supportedDurations: [4,5,6,8,10,12,15],
  },
  'seedance-pro-t2v': {
    modelId: 'fal-ai/bytedance/seedance/v1/pro/text-to-video',
    label: 'Cinematic v2 Pro T2V (2K)',
    mode: 'text-to-video',
    supportedAspects: ['16:9','9:16','1:1','21:9','4:3','3:4'],
    supportedResolutions: ['480p','720p'],
    supportedDurations: [5,8,10,12],
  },
  'seedance-pro-rtv': {
    modelId: 'fal-ai/bytedance/seedance/v1/pro/reference-to-video',
    label: 'Cinematic v2 Pro (References)',
    mode: 'reference-to-video',
    supportedAspects: ['16:9','9:16','1:1','21:9','4:3','3:4'],
    supportedResolutions: ['480p','720p'],
    supportedDurations: [5,8,10,12],
  },
  'seedance-2': {
    modelId: 'bytedance/seedance-2.0/reference-to-video',
    label: 'Seedance 2.0 (Native Audio)',
    mode: 'reference-to-video',
    supportedAspects: ['auto','21:9','16:9','4:3','1:1','3:4','9:16'],
    supportedResolutions: ['480p','720p','1080p'],
    supportedDurations: [4,5,6,7,8,9,10,11,12,13,14,15],
    supportsTailFrame: false,
    maxReferences: 9,
  },
  'seedance-25': {
    modelId: 'bytedance/seedance-2.5/reference-to-video',
    label: 'Seedance 2.5 (30s Multimodal)',
    mode: 'reference-to-video',
    supportedAspects: ['auto','21:9','16:9','4:3','1:1','3:4','9:16'],
    supportedResolutions: ['480p','720p'],
    supportedDurations: [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30],
    supportsTailFrame: false,
    maxReferences: 50,
    supportsVideoReferences: true,
    supportsAudioReferences: true,
  },
  kling: {
    modelId: 'fal-ai/kling-video/v2.1/master/image-to-video',
    label: 'Kinetic Master',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1'],
    supportedResolutions: ['1080p'],
    supportedDurations: [5,10],
    supportsTailFrame: true,
  },
  'kling-pro': {
    modelId: 'fal-ai/kling-video/v2.1/pro/image-to-video',
    label: 'Kinetic Pro',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1'],
    supportedResolutions: ['1080p'],
    supportedDurations: [5,10],
    supportsTailFrame: false,
  },
  hailuo: {
    modelId: 'fal-ai/minimax/hailuo-02/standard/image-to-video',
    label: 'Hailuo Standard',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1'],
    supportedResolutions: ['768p'],
    supportedDurations: [6,10],
  },
  'hailuo-pro': {
    modelId: 'fal-ai/minimax/hailuo-02/pro/image-to-video',
    label: 'Hailuo Pro (1080p)',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1'],
    supportedResolutions: ['1080p'],
    supportedDurations: [6,10],
  },
  wan: {
    modelId: 'fal-ai/wan-25-preview/image-to-video',
    label: 'Wan 2.5',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1'],
    supportedResolutions: ['720p','1080p'],
    supportedDurations: [5,10],
  },
  ltx: {
    modelId: 'fal-ai/ltx-video-13b-098-distilled/image-to-video',
    label: 'LTX 13B',
    mode: 'image-to-video',
    supportedAspects: ['16:9','9:16','1:1'],
    supportedResolutions: ['720p'],
    supportedDurations: [5,8],
  },
};

type FalEngine = string;

function pickFromList<T>(value: T, list: T[], fallback: T): T {
  return list.includes(value) ? value : fallback;
}

function sanitizeText(value: string | null | undefined, fallback = '') {
  return (value || fallback).replace(/\s+/g, ' ').trim();
}

function clampText(value: string | null | undefined, maxLength: number, fallback = '') {
  return sanitizeText(value, fallback).slice(0, maxLength);
}

function prepareSeedancePrompt(value: string, maxLength = 12000) {
  const normalized = (value || '')
    .replace(/<<<image_(\d+)>>>/g, '@Image$1')
    .replace(/\bHard\s+cut\s+to\b/gi, 'the same continuous take moves to')
    .replace(/\bcut\s+to\b/gi, 'the same camera continues to reveal')
    .replace(/\bsplit[-\s]?screen\b/gi, 'single-frame composition')
    .replace(/\bmontage\b/gi, 'continuous action')
    .replace(/\bsequence of frames\b/gi, 'one uninterrupted shot')
    .replace(/\bpanels?\b/gi, 'frame')
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (normalized.length <= maxLength) return normalized;
  const clipped = normalized.slice(0, maxLength);
  const sentenceEnd = Math.max(clipped.lastIndexOf('. '), clipped.lastIndexOf('\n'));
  const suffix = '\n[Prompt safely shortened for stable Seedance rendering.]';
  const bodyLimit = Math.max(0, maxLength - suffix.length);
  const cutPoint = sentenceEnd > bodyLimit * 0.65 ? Math.min(sentenceEnd + 1, bodyLimit) : bodyLimit;
  return `${clipped.slice(0, cutPoint).trim()}${suffix}`.slice(0, maxLength);
}

function compactSeedance2Prompt(value: string, aspectRatio: string, duration: number) {
  const normalized = prepareSeedancePrompt(value, 20000)
    .replace(/\[(?:PROMPT PRIORITY LOCK|CINEMATIC PHYSICS LOCK|ASPECT RATIO LOCK|CUT SHOT|CONTINUITY)[^\]]*\]/gi, ' ')
    .replace(/\bNO\s+/g, 'avoid ')
    .replace(/\s+/g, ' ')
    .trim();

  const prefix = `One continuous ${duration}-second cinematic shot, aspect ${aspectRatio}. Use references only as visual identity anchors. No cuts, no montage, no split-screen, no text overlays. `;
  const suffix = ' Natural camera motion, realistic physics, consistent character identity, clean photoreal theatrical finish.';
  return `${prefix}${normalized}${suffix}`;
}

function buildFalPayload(
  engine: FalEngine,
  prompt: string,
  imageUrl: string | null,
  lastImageUrl: string | null,
  aspectRatio: string,
  duration: number,
  resolution: string,
  referenceUrls: string[] = [],
  negativePrompt?: string | null,
  audioReferenceUrls: string[] = [],
  videoReferenceUrls: string[] = [],
) {
  const reg = MODEL_REGISTRY[engine] || MODEL_REGISTRY.seedance;
  const maxRefs = reg.maxReferences ?? 9;
  const base: Record<string, unknown> = { prompt };
  if (reg.mode === 'image-to-video' && imageUrl) {
    base.image_url = imageUrl;
  } else if (reg.mode === 'reference-to-video') {
    const refs = referenceUrls.length > 0
      ? referenceUrls
      : [imageUrl, lastImageUrl].filter((url): url is string => Boolean(url));
    if (refs.length > 0) base.image_urls = refs.slice(0, maxRefs);
  }

  if (engine === 'kling' || engine === 'kling-pro') {
    base.duration = String(duration <= 5 ? 5 : 10);
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, '16:9');
    base.negative_prompt = 'blur, distort, low quality, slideshow, Ken Burns, static image, frozen subjects';
    base.cfg_scale = 0.5;
    if (lastImageUrl && reg.supportsTailFrame) base.tail_image_url = lastImageUrl;
  } else if (engine === 'hailuo' || engine === 'hailuo-pro') {
    base.duration = String(duration <= 6 ? 6 : 10);
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, '16:9');
    base.prompt_optimizer = true;
  } else if (engine === 'wan') {
    base.duration = String(duration <= 5 ? 5 : 10);
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, '16:9');
    base.resolution = pickFromList(resolution, reg.supportedResolutions, '1080p');
    if (lastImageUrl && reg.supportsTailFrame) base.end_image_url = lastImageUrl;
  } else if (engine === 'ltx') {
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, '16:9');
    base.num_frames = duration <= 5 ? 121 : 193;
  } else if (engine === 'seedance-2') {
    const allowedDur = reg.supportedDurations;
    const safeDur = allowedDur.includes(duration)
      ? duration
      : allowedDur.reduce((p, c) => (Math.abs(c - duration) < Math.abs(p - duration) ? c : p), allowedDur[0]);
    base.duration = String(safeDur);
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, 'auto');
    base.resolution = pickFromList(resolution, reg.supportedResolutions, '1080p');
    base.generate_audio = true;
  } else if (engine === 'seedance-25') {
    const allowedDur = reg.supportedDurations;
    const safeDur = allowedDur.includes(duration)
      ? duration
      : allowedDur.reduce((p, c) => (Math.abs(c - duration) < Math.abs(p - duration) ? c : p), allowedDur[0]);
    base.duration = String(safeDur);
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, 'auto');
    base.resolution = pickFromList(resolution, reg.supportedResolutions, '720p');
    base.generate_audio = true;
    const vids = videoReferenceUrls.filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)).slice(0, maxRefs);
    if (vids.length > 0) base.video_urls = vids;
    const auds = audioReferenceUrls.filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)).slice(0, maxRefs);
    if (auds.length > 0) base.audio_urls = auds;
  } else {
    const allowedDur = reg.supportedDurations;
    const safeDur = allowedDur.includes(duration)
      ? duration
      : allowedDur.reduce((p, c) => (Math.abs(c - duration) < Math.abs(p - duration) ? c : p), allowedDur[0]);
    base.duration = String(safeDur);
    base.aspect_ratio = pickFromList(aspectRatio, reg.supportedAspects, 'auto');
    base.resolution = pickFromList(resolution, reg.supportedResolutions, engine === 'seedance-pro' ? '1080p' : '720p');
    base.generate_audio = true;
    base.negative_prompt = 'low quality, blurry, distorted, warped limbs, morphing face, melting props, floating subjects, duplicated limbs, plastic skin, waxy eyes, frozen subjects, slideshow, Ken Burns, static image, cartoonish, oversaturated, AI artifacts, broken physics';
    if (lastImageUrl && reg.supportsTailFrame) base.end_image_url = lastImageUrl;
  }

  const neg = (negativePrompt || '').trim();
  if (neg) base.negative_prompt = neg;
  if (engine === 'seedance-25') delete base.negative_prompt;

  return base;
}

interface FalSubmitResult {
  requestId: string;
  statusUrl: string;
  responseUrl: string;
}

async function submitToFal(apiKey: string, modelId: string, input: Record<string, unknown>): Promise<FalSubmitResult> {
  const imgPreview = input.image_url ? `image_url: ${String(input.image_url).substring(0, 80)}...` : 'text-to-video (no image_url)';
  console.log(`[fal] Submitting to ${modelId} — ${imgPreview}`);
  const { prompt: _p, image_urls: _iu, image_url: _i, ...rest } = input as any;
  console.log(`[fal] Submitted config →`, JSON.stringify(rest));
  const resp = await fetch(`${FAL_QUEUE_URL}/${modelId}`, {
    method: 'POST',
    headers: {
      'Authorization': `Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`fal.ai submit failed (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  console.log(`[fal] Got request_id: ${data.request_id}, status_url: ${data.status_url}`);
  const queueModelId = modelId === 'bytedance/seedance-2.0/reference-to-video'
    ? 'bytedance/seedance-2.0'
    : modelId;
  const statusUrl = data.status_url || `${FAL_QUEUE_URL}/${queueModelId}/requests/${data.request_id}/status`;
  const responseUrl = data.response_url || `${FAL_QUEUE_URL}/${queueModelId}/requests/${data.request_id}`;
  return { requestId: data.request_id, statusUrl, responseUrl };
}

function decodeDataUri(dataUri: string) {
  const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) throw new Error('Unsupported image format');
  const [, mimeType, base64] = match;
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return { mimeType, bytes };
}

async function ensurePublicImageUrl(
  supabase: any,
  source: string,
  projectId: string,
  sceneId: string,
  shotId: string,
  cache: Map<string, string>,
) {
  if (!source) throw new Error(`Missing image for shot ${shotId}`);
  if (cache.has(source)) return cache.get(source)!;
  if (source.startsWith('http://') || source.startsWith('https://')) {
    cache.set(source, source);
    return source;
  }
  if (!source.startsWith('data:image/')) throw new Error(`Unsupported image source for shot ${shotId}`);
  const { mimeType, bytes } = decodeDataUri(source);
  const extension = mimeType.split('/')[1] || 'png';
  const filePath = `previz-source/${projectId}/${sceneId}/${shotId}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from('ad-videos')
    .upload(filePath, bytes, { contentType: mimeType, upsert: true });
  if (uploadError) throw new Error(`Failed to prepare image: ${uploadError.message}`);
  const { data } = supabase.storage.from('ad-videos').getPublicUrl(filePath);
  cache.set(source, data.publicUrl);
  return data.publicUrl;
}

function buildMotionPrompt(
  currentAction: string,
  nextAction: string | null,
  sceneDescription: string,
  motionNotes: string,
  shotType: string | null,
  cameraAngle: string | null,
  mood: string | null,
  lighting: string | null,
) {
  const parts: string[] = [];

  if (nextAction) {
    parts.push(`Create a single uninterrupted cinematic shot beginning with ${clampText(currentAction, 220, 'a cinematic moment')} then organically evolving into ${clampText(nextAction, 220, '')} arriving at the final frame naturally.`);
  } else {
    parts.push(`Create a single uninterrupted cinematic shot where ${clampText(currentAction, 220, 'a cinematic moment unfolds')}.`);
  }

  parts.push('Prioritize subject-driven motion with realistic physics and spatial continuity.');
  parts.push('Avoid slideshow motion, Ken Burns push-ins, frozen subjects, or static image parallax.');

  const context = [
    sceneDescription ? `Scene: ${clampText(sceneDescription, 200)}` : '',
    shotType ? `Shot: ${sanitizeText(shotType)}` : '',
    cameraAngle ? `Camera: ${sanitizeText(cameraAngle)}` : '',
    mood ? `Mood: ${sanitizeText(mood)}` : '',
    lighting ? `Lighting: ${sanitizeText(lighting)}` : '',
  ].filter(Boolean);

  if (context.length) parts.push(context.join('. '));
  if (motionNotes) parts.push(`Director notes: ${clampText(motionNotes, 200)}`);

  parts.push('Production-grade cinematic motion with natural motion blur and polished settle.');
  return parts.join(' ').slice(0, 980);
}

// ─── Request types ───
type SingleShotBody = {
  projectId: string; sceneId: string; sceneNumber?: number; shotId?: string;
  firstFrameUrl?: string | null; lastFrameUrl?: string | null; customPrompt: string;
  referenceUrls?: string[];
  aspectRatio?: string; duration?: number; engine?: string; resolution?: string;
  isCutShot?: boolean;
  dialogue?: string | null;
};

type FullSceneBody = {
  projectId: string; sceneId: string; sceneNumber?: number; sceneDescription?: string;
  shotOverrides?: Record<string, string>; motionNotes?: string;
  aspectRatio?: string; duration?: number; engine?: string; resolution?: string;
  audioUrl?: string | null; audioType?: string | null;
};

function isSingleShotRequest(body: any): body is SingleShotBody {
  return !!body.customPrompt;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const FAL_API_KEY = Deno.env.get('FAL_API_KEY') || Deno.env.get('FAL_KEY');
    if (!FAL_API_KEY) throw new Error('FAL_API_KEY not configured');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    if (typeof body.shotId === 'string') body.shotId = body.shotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

    // Project material may only be used by its owner (or an admin).
    if (body.projectId || body.sceneId) {
      const deny = () => new Response(JSON.stringify({ error: 'Project not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
      if (!body.projectId) return deny();
      const { data: owned } = await supabase.from('projects').select('id, user_id').eq('id', body.projectId).maybeSingle();
      if (!owned || (!caller.isAdmin && owned.user_id !== caller.userId)) return deny();
      if (body.sceneId) {
        const { data: sc } = await supabase.from('scenes').select('id').eq('id', body.sceneId).eq('project_id', body.projectId).maybeSingle();
        if (!sc) return deny();
      }
    }
    const ownerId = caller.userId;
    const rawRequestedEngine: string = (body.engine || 'seedance-2').toString();
    const SEEDANCE_NATIVE_KEYS = new Set(['seedance-2', 'seedance-25']);
    const requestedEngine: string = SEEDANCE_NATIVE_KEYS.has(rawRequestedEngine)
      ? rawRequestedEngine
      : (rawRequestedEngine.toLowerCase().includes('seedance') ? 'seedance-2' : rawRequestedEngine);
    const falEngine = (MODEL_REGISTRY[requestedEngine] ? requestedEngine : 'seedance') as FalEngine;
    const reg = MODEL_REGISTRY[falEngine];
    const modelId = reg.modelId;
    const engineLabel = reg.label;

    const isStandalone = !body.projectId;

    let stylePrefix = '';
    if (!isStandalone) {
      const { data: project } = await supabase
        .from('projects').select('visual_style').eq('id', body.projectId).maybeSingle();
      if (project?.visual_style && project.visual_style !== 'cinematic_realistic') {
        const vsMap: Record<string, string> = {
          'anime': 'Japanese anime style with cel-shading',
          'noir': 'film noir style with high-contrast shadows',
          'comic_book': 'comic book art style with bold ink lines',
          'watercolor': 'watercolor painting style with soft edges',
          'cyberpunk': 'cyberpunk aesthetic with neon lighting',
          'photorealistic': 'photorealistic cinematic style',
        };
        const s = vsMap[project.visual_style];
        if (s) stylePrefix = `[VISUAL STYLE: ${s}] `;
      }
    }

    // ─── SINGLE SHOT MODE ───
    if (isSingleShotRequest(body)) {
      const { projectId = null, sceneId = null, sceneNumber, shotId, firstFrameUrl, lastFrameUrl, referenceUrls = [], customPrompt, aspectRatio = '16:9', duration = 10, resolution = '1080p', isCutShot = false, dialogue = null } = body as SingleShotBody & { projectId?: string | null; sceneId?: string | null };
      const cinematicGuard = '\n[CINEMATIC PHYSICS LOCK — production-grade theatrical delivery. Real-world physics: gravity, inertia, momentum, weight, contact friction, cloth drape, hair flow, breath, blink cadence. 24fps motion cadence with natural motion blur. Anamorphic film look, shallow depth of field, motivated lighting, refined color grade, subtle film grain. NO morphing faces, NO warping limbs, NO melting props, NO floating subjects, NO slideshow, NO Ken Burns push, NO frozen subjects, NO plastic skin, NO waxy eyes, NO duplicated limbs, NO impossible physics. Honor the locked first frame composition; the action evolves continuously and physically from that exact frame.]';
      const cutSuffix = isCutShot
        ? '\n[CUT SHOT — single uninterrupted beat. Do NOT transform into a different framing or location during the clip.]'
        : '';
      const clipDuration = duration;
      const effectiveLastFrameUrl = isCutShot ? null : (lastFrameUrl || null);

      let activeEngine: FalEngine = falEngine;
      let activeReg = reg;
      let activeModelId = modelId;
      let activeLabel = engineLabel;
      const continuityTailUrl = (!isCutShot && lastFrameUrl && /^https?:\/\//.test(String(lastFrameUrl)))
        ? String(lastFrameUrl)
        : null;
      const firstFrameReferenceUrl = (firstFrameUrl && /^https?:\/\//.test(String(firstFrameUrl)))
        ? String(firstFrameUrl)
        : null;
      const refCapacity = reg.maxReferences ?? 9;
      const maxSupportingRefs = Math.max(0, refCapacity - (firstFrameReferenceUrl ? 1 : 0) - (continuityTailUrl ? 1 : 0));
      const supportingReferenceUrls = referenceUrls
        .filter((url) => typeof url === 'string' && /^https?:\/\//.test(url))
        .slice(0, maxSupportingRefs);
      const validReferenceUrls = [...supportingReferenceUrls];
      let firstFrameRefIndex = 0;
      if (firstFrameReferenceUrl) {
        validReferenceUrls.push(firstFrameReferenceUrl);
        firstFrameRefIndex = validReferenceUrls.length;
      }

      if (activeEngine.startsWith('seedance') && activeEngine !== 'seedance-2' && activeEngine !== 'seedance-25') {
        const isProSeedance = activeEngine === 'seedance-pro' || activeEngine === 'seedance-pro-t2v' || activeEngine === 'seedance-pro-rtv';
        const targetKey = validReferenceUrls.length > 0
          ? (isProSeedance ? 'seedance-pro-rtv' : 'seedance-rtv')
          : (isProSeedance ? 'seedance-pro-t2v' : 'seedance-t2v');
        if (MODEL_REGISTRY[targetKey]) {
          activeEngine = targetKey as FalEngine;
          activeReg = MODEL_REGISTRY[targetKey];
          activeModelId = activeReg.modelId;
          activeLabel = activeReg.label;
          console.log(`[fal] Routing ${falEngine} → ${activeEngine} (${activeReg.mode}, ${validReferenceUrls.length} refs).`);
        }
      }

      let cleanedCustomPrompt = customPrompt;
      if (activeReg.mode === 'image-to-video') {
        cleanedCustomPrompt = customPrompt
          .replace(/<<<image_\d+>>>/g, '')
          .replace(/\(\s*\)/g, '')
          .replace(/[ \t]{2,}/g, ' ');
      }
      const isSeedanceNative = activeEngine === 'seedance-2' || activeEngine === 'seedance-25';
      let tailRefIndex = 0;
      if (isSeedanceNative && activeReg.mode === 'reference-to-video' && continuityTailUrl) {
        validReferenceUrls.push(continuityTailUrl);
        const cap = activeReg.maxReferences ?? 9;
        if (validReferenceUrls.length > cap) validReferenceUrls.length = cap;
        tailRefIndex = validReferenceUrls.length;
      }
      const seedance2Prefix = isSeedanceNative && validReferenceUrls.length > 0
        ? `[PROMPT PRIORITY LOCK — Follow the COMPLETE prompt below as the source of truth for action, blocking, camera, dialogue, timing, style, and negatives. Do not replace the prompt with a generic interpretation of the references. References are identity/visual anchors only.${supportingReferenceUrls.length > 0 ? ` The user's supporting references are @Image1..@Image${supportingReferenceUrls.length} and their numbering matches the prompt exactly.` : ''}${firstFrameRefIndex > 0 ? ` @Image${firstFrameRefIndex} is the storyboard/start-frame composition anchor: match its composition, lighting, lens, wardrobe, character likeness and environment, then animate the described action.` : ''}${tailRefIndex > 0 ? ` IMPORTANT: @Image${tailRefIndex} is the FINAL FRAME target — end on that composition, framing, character placement, lighting and environment.` : ''}]\n`
        : '';
      const continuitySuffix = continuityTailUrl && !isSeedanceNative
        ? `\n[CONTINUITY — End the clip on the exact composition, framing and lighting of the next shot's first frame so the cut is seamless. Treat the last reference image as the final frame target.]`
        : '';
      const aspectOrientation = aspectRatio === '9:16' || aspectRatio === '3:4' || aspectRatio === '2:3'
        ? 'STRICT VERTICAL / PORTRAIT — taller than wide. Frame the action vertically.'
        : aspectRatio === '1:1'
        ? 'STRICT SQUARE 1:1 framing.'
        : aspectRatio === '21:9' || aspectRatio === '2.39:1'
        ? 'STRICT ULTRA-WIDE CINEMASCOPE — much wider than tall.'
        : 'STRICT HORIZONTAL / LANDSCAPE — wider than tall.';
      const aspectLock = `[ASPECT RATIO LOCK — Output MUST be EXACTLY ${aspectRatio}. ${aspectOrientation} Do NOT crop, letterbox, pad or output any other ratio regardless of reference image orientation.]\n`;
      const finalPrompt = aspectLock + stylePrefix + seedance2Prefix + cleanedCustomPrompt + cutSuffix + continuitySuffix + cinematicGuard;

      const imageCache = new Map<string, string>();
      let publicFirstFrame: string | null = null;
      if (firstFrameUrl && activeReg.mode === 'image-to-video') {
        publicFirstFrame = await ensurePublicImageUrl(supabase, firstFrameUrl, projectId || 'standalone', sceneId || 'standalone', shotId || 'single', imageCache);
      }
      let publicLastFrame: string | null = null;
      if (effectiveLastFrameUrl && activeReg.mode === 'image-to-video') {
        publicLastFrame = await ensurePublicImageUrl(supabase, effectiveLastFrameUrl, projectId || 'standalone', sceneId || 'standalone', `${shotId || 'single'}-last`, imageCache);
      }

      if (!publicFirstFrame && activeReg.mode === 'reference-to-video' && validReferenceUrls[0]) {
        publicFirstFrame = firstFrameReferenceUrl || validReferenceUrls[0];
      }

      const safeDuration = activeEngine === 'seedance-25'
        ? Math.max(4, Math.min(Number(clipDuration) || 10, 30))
        : activeEngine === 'seedance-2'
        ? Math.max(4, Math.min(Number(clipDuration) || 10, 15))
        : clipDuration;
      const safePrompt = isSeedanceNative
        ? compactSeedance2Prompt(finalPrompt, aspectRatio, safeDuration)
        : finalPrompt;
      const safeResolution = resolution;

      const audioReferenceUrls: string[] = (Array.isArray(body.audioReferenceUrls) ? body.audioReferenceUrls : [])
        .filter((u: unknown): u is string => typeof u === 'string');
      const videoReferenceUrls: string[] = (Array.isArray(body.videoReferenceUrls) ? body.videoReferenceUrls : [])
        .filter((u: unknown): u is string => typeof u === 'string');
      const payload = buildFalPayload(activeEngine, safePrompt, publicFirstFrame, publicLastFrame, aspectRatio, safeDuration, safeResolution, validReferenceUrls, body.negativePrompt ?? null, audioReferenceUrls, videoReferenceUrls);
      console.log(`[fal/${activeEngine}] Single shot submitting to ${activeModelId}`);
      console.log(`[fal/${activeEngine}] Client requested aspectRatio=${aspectRatio} duration=${duration} resolution=${resolution}`);
      console.log(`[fal/${activeEngine}] Final payload aspect_ratio=${payload.aspect_ratio} duration=${payload.duration} resolution=${payload.resolution}`);
      const submitResult = await submitToFal(FAL_API_KEY, activeModelId, payload);

      const pendingRequests = [{
        requestId: submitResult.requestId,
        modelId: activeModelId,
        statusUrl: submitResult.statusUrl,
        responseUrl: submitResult.responseUrl,
        clipIndex: 0,
        status: 'pending',
        prompt: safePrompt,
        duration: safeDuration,
        startFrameUrl: publicFirstFrame,
        endFrameUrl: publicLastFrame,
        referenceUrls: validReferenceUrls,
      }];

      const { data: animatic, error: animaticError } = await supabase
        .from('animatics')
        .insert({
          user_id: ownerId,
          project_id: projectId || null, scene_id: sceneId || null,
          title: `${activeLabel} Single Shot - Scene ${sceneNumber || '?'}${shotId ? ` Shot ${shotId}` : ''}`,
          status: 'generating',
          thumbnail_url: publicFirstFrame,
          frame_timings: {
            aspectRatio, resolution: safeResolution, provider: 'fal', engine: activeEngine, engineLabel: activeLabel,
            mode: activeReg.mode,
            pipeline: 'single-shot', totalShots: 1, currentShot: 0, progress: 10,
            currentStatus: 'submitted_to_fal', clips: [],
            firstFrameUrl: publicFirstFrame, lastFrameUrl: publicLastFrame, customPrompt: safePrompt,
            referenceUrls: validReferenceUrls,
            pendingRequests, thumbnailUrl: publicFirstFrame,
            dialogue: dialogue || null,
          },
        })
        .select('id').single();
      if (animaticError) throw animaticError;

      console.log(`[fal/${activeEngine}] Single shot submitted, animaticId: ${animatic.id}, requestId: ${submitResult.requestId}`);

      if (dialogue && dialogue.trim().length > 0) {
        const ELEVENLABS_API_KEY = Deno.env.get('ELEVENLABS_API_KEY');
        if (ELEVENLABS_API_KEY) {
          const ttsTask = (async () => {
            try {
              const cleanDialogue = dialogue.replace(/\s+/g, ' ').trim().slice(0, 4500);
              const resp = await fetch(
                'https://api.elevenlabs.io/v1/text-to-speech/JBFqnCBsd6RMkjVDRZzb?output_format=mp3_44100_128',
                {
                  method: 'POST',
                  headers: {
                    'xi-api-key': ELEVENLABS_API_KEY,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    text: cleanDialogue,
                    model_id: 'eleven_multilingual_v2',
                    voice_settings: { stability: 0.55, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true },
                  }),
                }
              );
              if (!resp.ok) {
                console.error(`[fal/dialogue] TTS failed ${resp.status}: ${await resp.text()}`);
                return;
              }
              const audioBytes = new Uint8Array(await resp.arrayBuffer());
              const filePath = `previz-dialogue/${projectId || 'standalone'}/${sceneId || 'standalone'}/${animatic.id}.mp3`;
              const { error: upErr } = await supabase.storage
                .from('ad-videos')
                .upload(filePath, audioBytes, { contentType: 'audio/mpeg', upsert: true });
              if (upErr) {
                console.error(`[fal/dialogue] Upload failed: ${upErr.message}`);
                return;
              }
              const { data: urlData } = supabase.storage.from('ad-videos').getPublicUrl(filePath);
              await supabase.from('animatics').update({ audio_track_url: urlData.publicUrl }).eq('id', animatic.id);
              console.log(`[fal/dialogue] Dialogue audio ready: ${urlData.publicUrl}`);
            } catch (err) {
              console.error(`[fal/dialogue] Error:`, (err as Error).message);
            }
          })();
          // @ts-ignore EdgeRuntime is provided by Supabase
          if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
            // @ts-ignore
            EdgeRuntime.waitUntil(ttsTask);
          }
        } else {
          console.warn('[fal/dialogue] ELEVENLABS_API_KEY not set; skipping dialogue TTS');
        }
      }

      return new Response(JSON.stringify({ async: true, animaticId: animatic.id, message: `${activeLabel} single shot submitted to fal.ai` }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ─── FULL SCENE MODE (requires project context) ───
    if (isStandalone) {
      return new Response(JSON.stringify({ error: 'Full scene mode requires a project. Select a project or use single-shot mode.' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { projectId, sceneId, sceneNumber, sceneDescription: bodySceneDesc, motionNotes: bodyMotionNotes, shotOverrides = {}, aspectRatio = '16:9', duration = 10, resolution = '1080p', audioUrl } = body as FullSceneBody;
    const clipDuration = duration === 5 ? 5 : 10;

    const [{ data: scene, error: sceneError }, { data: storyboardRows, error: sbError }] = await Promise.all([
      supabase.from('scenes').select('scene_number, description, slugline').eq('id', sceneId).eq('project_id', projectId).maybeSingle(),
      supabase.from('storyboards').select('id, image_url, action, shot_type, camera_angle, mood, lighting, sort_order')
        .eq('scene_id', sceneId).eq('review_status', 'approved').not('image_url', 'is', null)
        .order('sort_order', { ascending: true }),
    ]);
    if (sceneError) throw sceneError;
    if (sbError) throw sbError;
    if (!scene) throw new Error('Scene not found');

    const rawShots = (storyboardRows || []) as Array<{ id: string; image_url: string; action: string | null; shot_type: string | null; camera_angle: string | null; mood: string | null; lighting: string | null; sort_order: number | null }>;
    if (!rawShots.length) {
      return new Response(JSON.stringify({ error: 'No approved storyboard shots found for this scene' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const sceneDesc = sanitizeText(bodySceneDesc, scene.description || scene.slugline || '');
    const motionNotes = sanitizeText(bodyMotionNotes);
    const sceneNum = sceneNumber || scene.scene_number || null;
    const segmentCount = rawShots.length > 1 ? rawShots.length - 1 : 1;

    const imageCache = new Map<string, string>();
    const preparedShots: Array<{ id: string; imageUrl: string; action: string; shotType: string | null; cameraAngle: string | null; mood: string | null; lighting: string | null }> = [];

    for (const shot of rawShots) {
      const publicUrl = await ensurePublicImageUrl(supabase, shot.image_url, projectId, sceneId, shot.id, imageCache);
      preparedShots.push({
        id: shot.id, imageUrl: publicUrl,
        action: sanitizeText(shotOverrides[shot.id], shot.action || ''),
        shotType: shot.shot_type, cameraAngle: shot.camera_angle, mood: shot.mood, lighting: shot.lighting,
      });
    }

    const pendingRequests: any[] = [];
    const clips: any[] = [];

    for (let i = 0; i < segmentCount; i++) {
      const current = preparedShots[i];
      const next = preparedShots[i + 1] || null;
      const prompt = stylePrefix + buildMotionPrompt(current.action, next?.action || null, sceneDesc, motionNotes, current.shotType, current.cameraAngle, current.mood, current.lighting);

      try {
        const payload = buildFalPayload(falEngine, prompt.slice(0, 980), current.imageUrl, next?.imageUrl || null, aspectRatio, clipDuration, resolution);
        console.log(`[fal/${falEngine}] Scene clip ${i + 1}/${segmentCount} submitting`);
        const submitResult = await submitToFal(FAL_API_KEY, modelId, payload);

        pendingRequests.push({
          requestId: submitResult.requestId,
          modelId,
          statusUrl: submitResult.statusUrl,
          responseUrl: submitResult.responseUrl,
          clipIndex: i,
          status: 'pending',
          prompt: prompt.slice(0, 500),
          duration: clipDuration,
          startFrameUrl: current.imageUrl,
          endFrameUrl: next?.imageUrl || null,
          sourceShotId: current.id,
          targetShotId: next?.id || null,
        });

        clips.push({
          url: '', prompt: prompt.slice(0, 500), shotIndex: i,
          sourceShotId: current.id, targetShotId: next?.id || null,
          startFrameUrl: current.imageUrl, endFrameUrl: next?.imageUrl || null,
          duration: clipDuration, model: modelId, status: 'pending',
        });
      } catch (err) {
        const message = (err as Error).message || 'Submit failed';
        console.error(`[fal/${falEngine}] Clip ${i + 1} submit failed: ${message}`);
        clips.push({
          url: '', shotIndex: i, sourceShotId: current.id,
          targetShotId: next?.id || null, duration: 0, status: 'failed', error: message.slice(0, 500),
        });
      }
    }

    if (pendingRequests.length === 0) {
      return new Response(JSON.stringify({ error: 'All clip submissions failed' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: animatic, error: animaticError } = await supabase
      .from('animatics')
      .insert({
        user_id: ownerId,
        project_id: projectId, scene_id: sceneId,
        title: `${engineLabel} Motion Previz - Scene ${sceneNum || '?'}`,
        status: 'generating',
        audio_track_url: audioUrl || null,
        thumbnail_url: preparedShots[0]?.imageUrl || null,
        frame_timings: {
          aspectRatio, provider: 'fal', engine: falEngine,
          pipeline: 'approved-shot-motion-sequence',
          totalShots: segmentCount, currentShot: 0, progress: 5,
          currentStatus: 'submitted_to_fal',
          mergeStatus: segmentCount > 1 ? 'pending' : 'not_required',
          clips, pendingRequests, thumbnailUrl: preparedShots[0]?.imageUrl || null,
        },
      })
      .select('id').single();
    if (animaticError) throw animaticError;

    console.log(`[fal/${falEngine}] Scene previz submitted ${pendingRequests.length} clips, animaticId: ${animatic.id}`);

    return new Response(JSON.stringify({ async: true, animaticId: animatic.id, message: `${engineLabel} scene previz submitted (${pendingRequests.length} clips)` }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[fal] Error:', error);
    return new Response(JSON.stringify({ error: (error as Error).message || 'Failed to generate' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
