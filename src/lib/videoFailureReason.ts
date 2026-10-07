/**
 * Classifies why a video generation (animatic) failed or stalled, into a short
 * badge label plus a human explanation.
 */
export type VideoFailureCode =
  | 'likeness'
  | 'religious_figure'
  | 'private_info'
  | 'sensitive_audio'
  | 'adult'
  | 'nudity'
  | 'violence'
  | 'minor_safety'
  | 'policy'
  | 'copyright'
  | 'queue_blocked'
  | 'provider_error'
  | 'invalid_request'
  | 'no_output'
  | 'unknown';

export interface VideoFailureInfo {
  code: VideoFailureCode;
  label: string;
  detail: string;
  raw: string;
  stalled: boolean;
}

const STALE_RENDER_MS = 20 * 60 * 1000;

function collectRawError(animatic: any): string {
  const ft = animatic?.frame_timings || {};
  const parts: string[] = [];
  if (ft.errorMessage) parts.push(String(ft.errorMessage));
  if (Array.isArray(ft.pendingRequests)) {
    for (const p of ft.pendingRequests) {
      if (p?.error) parts.push(String(p.error));
      if (p?.lastPollError?.body) parts.push(`queue ${p.lastPollError.status}: ${String(p.lastPollError.body)}`);
    }
  }
  if (Array.isArray(ft.clips)) {
    for (const c of ft.clips) if (c?.error) parts.push(String(c.error));
  }
  if (animatic?.error_message) parts.push(String(animatic.error_message));
  return parts.join(' | ').slice(0, 900);
}

function classify(raw: string): { code: VideoFailureCode; label: string; detail: string } {
  const t = raw.toLowerCase();
  const has = (...keys: string[]) => keys.some((k) => t.includes(k));

  if (has('insufficient', 'balance', 'billing', 'payment', 'credit', 'quota exceeded', 'exhausted', '402')) {
    return { code: 'queue_blocked', label: 'QUEUE BLOCKED', detail: 'The provider queue rejected this render. Requeue the shot to try again.' };
  }
  if (has('likeness', 'celebrity', 'public figure', 'real person', 'identifiable person', 'face of a real')) {
    return { code: 'likeness', label: 'LIKENESS BLOCKED', detail: 'The model refused the reference likeness (recognisable real person). Swap the reference image or describe the character instead.' };
  }
  if (has('religio', 'deity', 'deities', 'god ', 'goddess', 'sage', 'saint', 'prophet', 'guru', 'rishi',
          'bhrigu', 'brigu', 'mytholog', 'spiritual figure', 'hindu', 'sacred', 'holy figure')) {
    return { code: 'religious_figure', label: 'RELIGIOUS FIGURE BLOCKED', detail: 'The engine refused to depict a religious / mythological figure. Rename the character to a fictional name and describe the look instead of naming the figure.' };
  }
  if (has('nudity', 'nude', 'naked', 'topless', 'undressed', 'genital', 'bare chest', 'bare breast')) {
    return { code: 'nudity', label: 'NUDITY BLOCKED', detail: 'Nudity / partial nudity was detected in the prompt or reference frames. Clothe the subject fully and retry.' };
  }
  if (has('private information', 'confidential', 'proprietary', 'trade secret', 'internal document',
          'personal information', 'private data', 'brand asset', 'unreleased')) {
    return { code: 'private_info', label: 'PRIVATE / BRAND INFO', detail: 'The reference contained private, confidential or brand-owned material. Remove the brand marks or documents and retry.' };
  }
  if (has('sensitive audio', 'audio policy', 'voice clone', 'voice likeness', 'audio was blocked', 'speech policy')) {
    return { code: 'sensitive_audio', label: 'SENSITIVE AUDIO', detail: 'The generated audio track was flagged (voice likeness or sensitive speech). Remove the voice reference or dialogue and retry.' };
  }
  if (has('nsfw', 'sexual', 'explicit', 'adult content', 'erotic', 'porn')) {
    return { code: 'adult', label: 'ADULT CONTENT', detail: 'The prompt or references were flagged as sexual / explicit content. Tone down the wording and retry.' };
  }
  if (has('minor', 'child safety', 'csam', 'underage')) {
    return { code: 'minor_safety', label: 'MINOR SAFETY', detail: 'The request was blocked by minor-safety filters. Remove references to minors from the prompt and images.' };
  }
  if (has('violence', 'gore', 'blood', 'self-harm', 'weapon policy')) {
    return { code: 'violence', label: 'VIOLENCE BLOCKED', detail: 'Graphic violence was detected in the prompt or output. Soften the action description and retry.' };
  }
  if (has('copyright', 'trademark', 'brand logo', 'logo', 'intellectual property', 'watermark', 'ip infring')) {
    return { code: 'copyright', label: 'IP BLOCKED', detail: 'A copyrighted / trademarked element was detected in the prompt or references. Crop or remove the branded element and retry.' };
  }
  if (has('content_policy', 'policy violation', 'content policy', 'safety filter', 'blocked by the model', 'moderation')) {
    return { code: 'policy', label: 'POLICY VIOLATION', detail: 'The provider blocked this render on content policy. Remove the flagged element from the prompt and references, then retry.' };
  }
  if (has('not_found', '404', '405', 'queue', 'stuck', 'timed out', 'timeout', 'no longer available', 'cancelled', 'canceled')) {
    return { code: 'queue_blocked', label: 'QUEUE BLOCKED', detail: 'The provider queue dropped this request before it finished rendering. Requeue the shot.' };
  }
  if (has('422', 'invalid', 'unsupported', 'validation', 'must be one of', 'bad request', '400')) {
    return { code: 'invalid_request', label: 'INVALID REQUEST', detail: 'The model rejected the request settings (duration, aspect ratio, resolution or reference type are unsupported for this engine).' };
  }
  if (has('no video url', 'empty output', 'no output')) {
    return { code: 'no_output', label: 'NO OUTPUT', detail: 'The render finished but returned no video file. Requeue the shot.' };
  }
  if (has('downstream_service_error', 'internal', '500', '502', '503', 'provider failed', 'gpu', 'crash')) {
    return { code: 'provider_error', label: 'PROVIDER ERROR', detail: 'The render engine crashed mid-generation. Shorten the prompt or duration and retry.' };
  }
  return {
    code: 'unknown',
    label: 'RENDER FAILED',
    detail: raw ? raw.slice(0, 220) : 'The render failed without a reported reason. Requeue the shot.',
  };
}

/** Returns failure info for a failed or stalled animatic, else null. */
export function videoFailureReason(animatic: any): VideoFailureInfo | null {
  if (!animatic) return null;
  const raw = collectRawError(animatic);

  if (animatic.status === 'failed') {
    const c = classify(raw);
    return { ...c, raw, stalled: false };
  }

  if (animatic.status === 'generating') {
    const started = +new Date(animatic.updated_at || animatic.created_at || 0);
    if (started && Date.now() - started > STALE_RENDER_MS) {
      const c = raw ? classify(raw) : null;
      if (c && c.code !== 'unknown') return { ...c, raw, stalled: true };
      return {
        code: 'queue_blocked',
        label: 'QUEUE BLOCKED',
        detail: 'This render has been sitting in the provider queue with no progress. Requeue the shot.',
        raw,
        stalled: true,
      };
    }
  }
  return null;
}
