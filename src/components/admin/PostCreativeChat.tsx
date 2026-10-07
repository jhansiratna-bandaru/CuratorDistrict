import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Loader2, Send, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import ReelJobCard from "./ReelJobCard";
import {
  DEFAULT_POST_CHAT_CONFIG,
  loadPostChatConfig,
  sendPostChat,
  startReelJob,
  type PostChatConfig,
  type PostChatMessage,
  type PostChatProvider,
  type ReelBrief,
} from "@/lib/postChatConfig";

interface Props {
  product: Record<string, unknown>;
  productImageUrl: string | null;
  imageModel: string;
  /** Active brand/workspace for production requests */
  workspace?: string;
  /** Called when the admin picks a generated image for the post */
  onUseImages: (urls: string[]) => void;
}

interface ChatMessage extends PostChatMessage {
  /** Production job started from this turn */
  jobId?: string;
}

/** Phrases that mean "hand this over to the automation", not "keep chatting". */
const PRODUCTION_COMMAND =
  /\b(?:send|push|publish|post|hand(?:\s|-)?off)\b[^.!?]{0,40}\b(?:make\.?io|make\.com|make|automation|workflow|production)\b|\b(?:create|make|generate|produce|render)\s+(?:the|this|that|it)?\s*(?:reel|video|ad)\b/i;

/** Free-form chat with ChatGPT or Claude that can produce poster images from the product. */
const PostCreativeChat = ({ product, productImageUrl, imageModel, workspace, onUseImages }: Props) => {
  const { toast } = useToast();
  const [cfg, setCfg] = useState<PostChatConfig>(DEFAULT_POST_CHAT_CONFIG);
  const [provider, setProvider] = useState<PostChatProvider>("openai");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const conversationId = useMemo(() => crypto.randomUUID(), []);
  const lastBrief = useRef<ReelBrief | null>(null);


  useEffect(() => {
    loadPostChatConfig().then((c) => {
      setCfg(c);
      setProvider(c.provider);
    });
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next: PostChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setStep("Thinking…");
    try {
      const { reply, image_prompt, reel_action } = await sendPostChat({
        provider,
        messages: next.map((m) => ({ role: m.role, content: m.content })),
        product,
        image_url: productImageUrl,
      });


      let images: string[] = [];
      if (image_prompt && productImageUrl) {
        setStep("Generating the image…");
        const { data, error } = await supabase.functions.invoke("generate-post-visual", {
          body: {
            product_image_url: productImageUrl,
            poster_mode: true,
            guidelines: image_prompt,
            aspect_ratio: "9:16",
            image_model: imageModel || "nano-banana",
          },
        });
        if (error) throw new Error(error.message);
        if ((data as any)?.url) images = [(data as any).url];
        else if ((data as any)?.message) toast({ title: (data as any).message, variant: "destructive" });
      }

      let jobId: string | undefined;
      let note = "";
      // Safety net: some models refuse to emit the action even on a clear command.
      const commanded = PRODUCTION_COMMAND.test(text);
      const action =
        reel_action ||
        (commanded
          ? {
              workspace: workspace || "Curator District",
              user_request: text,
              concept: next
                .filter((m) => m.role === "assistant")
                .slice(-2)
                .map((m) => m.content)
                .join("\n\n")
                .slice(0, 4000),
              caption: String((product as any)?.title || ""),
              duration_seconds: 30,
            }
          : null);
      if (action) {
        setStep("Sending to production…");
        const brief: ReelBrief = { ...action, product_image_url: productImageUrl ?? undefined };
        lastBrief.current = brief;
        try {
          const res = await startReelJob({
            brief,
            workspace: String(action.workspace || workspace || "Curator District"),
            conversation_id: conversationId,
            product_id: (product as any)?.id ?? null,
          });
          jobId = res.job_id;
          note = "I've sent this to production. I'll keep publishing approval separate.";
        } catch (e: any) {
          jobId = e?.job_id;
          note = "I couldn't start production. Your brief is saved — you can retry below.";
        }
      }

      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: [reply, note].filter(Boolean).join("\n\n") || (images.length ? "Here's the image." : "…"),
          images,
          jobId,
        },
      ]);
    } catch (e: any) {
      toast({ title: "Chat failed", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setStep("");
      setBusy(false);
    }
  };

  const keyMissing =
    provider === "openai" ? !cfg.hasOpenaiKey : provider === "claude" ? !cfg.hasClaudeKey : !cfg.hasDeepseekKey;

  return (
    <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mr-1 flex items-center gap-1">
          <Bot className="h-3 w-3" /> Chat
        </p>
        {(
          [
            { id: "openai", label: "ChatGPT" },
            { id: "claude", label: "Claude" },
            { id: "deepseek", label: "DeepSeek" },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setProvider(p.id)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              provider === p.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {keyMissing && (
        <p className="text-[11px] text-destructive">
          Add your {provider === "openai" ? "OpenAI" : provider === "claude" ? "Claude" : "DeepSeek"} API key in Post
          Settings to use this chat.
        </p>
      )}

      <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
        {messages.length === 0 && (
          <p className="text-[11px] text-muted-foreground">
            Talk freely — the product details and photo are already attached. Ask for any poster, or brainstorm reel
            ideas and say "make it" when you want one produced.
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            <div
              className={`inline-block max-w-[90%] text-left rounded-xl px-3 py-2 text-xs whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-background border border-border text-foreground"
              }`}
            >
              {m.content}
            </div>
            {m.jobId && (
              <ReelJobCard
                jobId={m.jobId}
                workspace={String(lastBrief.current?.workspace || workspace || "Curator District")}
                onRequestChanges={() => setInput("I'd like some changes to that reel: ")}
                onRegenerate={() => setInput("Regenerate that reel with the same brief.")}
              />
            )}
            {!!m.images?.length && (
              <div className="mt-2 flex flex-wrap gap-2">
                {m.images.map((url) => (
                  <div key={url} className="space-y-1">
                    <img
                      src={url}
                      alt="Generated poster"
                      className="w-28 rounded-lg border border-border object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onUseImages([url])}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-foreground text-background text-[10px] font-semibold"
                    >
                      <Check className="h-3 w-3" /> Use this
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
            <Loader2 className="h-3 w-3 animate-spin" /> {step}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send())}
          placeholder="Message the assistant…"
          className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
        />
        <button
          onClick={send}
          disabled={busy || !input.trim()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold bg-foreground text-background disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} Send
        </button>
      </div>
    </div>
  );
};

export default PostCreativeChat;
