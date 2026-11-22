import { supabase } from "@/integrations/supabase/client";
import { loadSecretStatus, saveSecret, type SecretStatus } from "@/lib/secretSettings";

export type PostChatProvider = "openai" | "claude" | "deepseek";

export interface PostChatConfig {
  provider: PostChatProvider;
  openaiModel: string;
  claudeModel: string;
  deepseekModel: string;
  /** Whether a key is already stored (never returns the key itself) */
  hasOpenaiKey: boolean;
  hasClaudeKey: boolean;
  hasDeepseekKey: boolean;
}

export const POST_CHAT_CONFIG_KEY = "post_chat_config";

export const DEFAULT_POST_CHAT_CONFIG: PostChatConfig = {
  provider: "openai",
  openaiModel: "gpt-4o",
  claudeModel: "claude-sonnet-4-20250514",
  deepseekModel: "deepseek-chat",
  hasOpenaiKey: false,
  hasClaudeKey: false,
  hasDeepseekKey: false,
};

export async function loadPostChatConfig(): Promise<PostChatConfig> {
  const { data } = await supabase
    .from("admin_settings")
    .select("key, value")
    .in("key", [POST_CHAT_CONFIG_KEY]);
  const keys = await loadSecretStatus(["openai_api_key", "anthropic_api_key", "deepseek_api_key"]).catch(() => ({} as SecretStatus));

  const raw = data?.find((r: any) => r.key === POST_CHAT_CONFIG_KEY)?.value;
  let parsed: Partial<PostChatConfig> = {};
  try {
    if (raw) parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }
  return {
    ...DEFAULT_POST_CHAT_CONFIG,
    ...parsed,
    hasOpenaiKey: !!keys.openai_api_key?.isSet,
    hasClaudeKey: !!keys.anthropic_api_key?.isSet,
    hasDeepseekKey: !!keys.deepseek_api_key?.isSet,
  };
}

/** Saves the chat settings and (optionally) new API keys. */
export async function savePostChatConfig(
  cfg: PostChatConfig,
  keys: { openai?: string; claude?: string; deepseek?: string } = {},
) {
  const rows: { key: string; value: string }[] = [
    {
      key: POST_CHAT_CONFIG_KEY,
      value: JSON.stringify({
        provider: cfg.provider,
        openaiModel: cfg.openaiModel.trim() || DEFAULT_POST_CHAT_CONFIG.openaiModel,
        claudeModel: cfg.claudeModel.trim() || DEFAULT_POST_CHAT_CONFIG.claudeModel,
        deepseekModel: cfg.deepseekModel.trim() || DEFAULT_POST_CHAT_CONFIG.deepseekModel,
      }),
    },
  ];
  const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
  if (error) throw error;
  if (keys.openai?.trim()) await saveSecret("openai_api_key", keys.openai);
  if (keys.claude?.trim()) await saveSecret("anthropic_api_key", keys.claude);
  if (keys.deepseek?.trim()) await saveSecret("deepseek_api_key", keys.deepseek);
}

export interface PostChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Images generated from this assistant turn */
  images?: string[];
}

/** A reel production brief the assistant confirmed from the conversation. */
export interface ReelBrief {
  workspace?: string;
  user_request?: string;
  concept?: string;
  hook?: string;
  script?: string;
  storyboard?: string;
  duration_seconds?: number;
  caption?: string;
  [k: string]: unknown;
}

export type ReelStatus =
  | "draft"
  | "queued"
  | "generating"
  | "qc"
  | "ready_for_review"
  | "approved"
  | "publishing"
  | "published"
  | "failed";

export interface ReelJob {
  job_id: string;
  workspace: string;
  status: ReelStatus;
  approval_status: string;
  asset_url: string | null;
  hook: string | null;
  caption: string | null;
  error: string | null;
}

/** Talks to the configured model. Returns the reply plus an optional image prompt / reel action. */
export async function sendPostChat(body: {
  provider: PostChatProvider;
  messages: { role: "user" | "assistant"; content: string }[];
  product: Record<string, unknown>;
  image_url?: string | null;
}): Promise<{ reply: string; image_prompt?: string; reel_action?: ReelBrief }> {
  const { data, error } = await supabase.functions.invoke("post-chat", { body });
  if (error) throw new Error(error.message || "Chat service unreachable");
  if (!(data as any)?.success) throw new Error((data as any)?.message || "Chat failed");
  return {
    reply: (data as any).reply || "",
    image_prompt: (data as any).image_prompt || undefined,
    reel_action: (data as any).reel_action || undefined,
  };
}

/** Sends a confirmed reel brief to the production automation. */
export async function startReelJob(args: {
  brief: ReelBrief;
  workspace: string;
  conversation_id?: string;
  product_id?: string | null;
}): Promise<{ job_id: string }> {
  const { data, error } = await supabase.functions.invoke("make-reel", {
    body: { action: "create", ...args },
  });
  if (error) throw new Error(error.message || "Production service unreachable");
  if (!(data as any)?.success) {
    const err = new Error((data as any)?.message || "Reel generation could not be started.");
    (err as any).job_id = (data as any)?.job_id;
    throw err;
  }
  return { job_id: (data as any).job_id };
}

export async function retryReelJob(jobId: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke("make-reel", {
    body: { action: "retry", job_id: jobId },
  });
  if (error) throw new Error(error.message || "Production service unreachable");
  if (!(data as any)?.success) throw new Error((data as any)?.message || "Retry failed");
}

export async function fetchReelJob(jobId: string): Promise<ReelJob | null> {
  const { data, error } = await supabase.functions.invoke("make-reel", {
    body: { action: "status", job_id: jobId },
  });
  if (error || !(data as any)?.success) return null;
  return (data as any).job as ReelJob;
}

export async function setReelJobStatus(
  jobId: string,
  status: ReelStatus,
  approvalStatus?: string,
): Promise<void> {
  const { data, error } = await supabase.functions.invoke("make-reel", {
    body: { action: "set_status", job_id: jobId, status, approval_status: approvalStatus },
  });
  if (error) throw new Error(error.message || "Could not update the reel");
  if (!(data as any)?.success) throw new Error((data as any)?.message || "Could not update the reel");
}
