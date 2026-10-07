/**
 * Unified user-facing error messaging for AI generation flows
 * (image, storyboard, scene intelligence, previz/video, script/shot breakdown).
 */

const POLICY_MESSAGE =
  'Generation blocked due to policy violation or NSFW content. Please adjust your prompt or references and try again.';

const RATE_LIMIT_MESSAGE =
  'Too many requests right now — please wait a moment and try again.';

const CREDITS_MESSAGE =
  'Generation credits are exhausted. Please top up to continue.';

export function aiGenerationErrorMessage(err: unknown, context?: string): string {
  try {
    console.error(`[ai-generation${context ? `:${context}` : ''}]`, err);
  } catch { /* noop */ }

  const raw = (err as any)?.message || (typeof err === 'string' ? err : '') || '';
  const lower = String(raw).toLowerCase();

  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('too many')) {
    return RATE_LIMIT_MESSAGE;
  }
  if (lower.includes('402') || lower.includes('payment required')) {
    return CREDITS_MESSAGE;
  }

  const isTechnical =
    !raw ||
    lower.includes('non-2xx') ||
    lower.includes('functionshttperror') ||
    lower.includes('functionsfetcherror') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('unexpected token') ||
    lower.includes('is not a function') ||
    lower.includes('undefined') ||
    lower.includes('null value') ||
    lower.includes('pgrst') ||
    lower.includes('sql') ||
    lower.includes('supabase') ||
    lower.includes('edge function');

  if (!isTechnical) return String(raw).trim();
  return POLICY_MESSAGE;
}

export const AI_POLICY_ERROR = POLICY_MESSAGE;
