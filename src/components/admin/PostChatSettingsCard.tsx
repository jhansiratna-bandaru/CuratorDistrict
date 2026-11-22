import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bot, Loader2, Save, KeyRound } from "lucide-react";
import {
  DEFAULT_POST_CHAT_CONFIG,
  loadPostChatConfig,
  savePostChatConfig,
  type PostChatConfig,
} from "@/lib/postChatConfig";

/** Chat model + API keys used by the creative chat inside Post & Publish. */
const PostChatSettingsCard = () => {
  const [cfg, setCfg] = useState<PostChatConfig>(DEFAULT_POST_CHAT_CONFIG);
  const [openaiKey, setOpenaiKey] = useState("");
  const [claudeKey, setClaudeKey] = useState("");
  const [deepseekKey, setDeepseekKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPostChatConfig()
      .then(setCfg)
      .finally(() => setLoading(false));
  }, []);

  const set = (patch: Partial<PostChatConfig>) => setCfg((c) => ({ ...c, ...patch }));

  const save = async () => {
    setSaving(true);
    try {
      await savePostChatConfig(cfg, { openai: openaiKey, claude: claudeKey, deepseek: deepseekKey });
      setCfg((c) => ({
        ...c,
        hasOpenaiKey: c.hasOpenaiKey || !!openaiKey.trim(),
        hasClaudeKey: c.hasClaudeKey || !!claudeKey.trim(),
        hasDeepseekKey: c.hasDeepseekKey || !!deepseekKey.trim(),
      }));
      setOpenaiKey("");
      setClaudeKey("");
      setDeepseekKey("");
      toast.success("Creative chat settings saved");
    } catch (e: any) {
      toast.error(e?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return null;

  return (
    <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <Bot className="h-4 w-4 text-primary" /> Creative chat
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          Powers the chat window inside Post &amp; Publish where you talk to the assistant to design posters and
          carousels.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "openai", label: "ChatGPT (OpenAI)" },
            { id: "claude", label: "Claude (Anthropic)" },
            { id: "deepseek", label: "DeepSeek" },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => set({ provider: p.id })}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              cfg.provider === p.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1.5">
            <KeyRound className="h-3 w-3" /> OpenAI API key {cfg.hasOpenaiKey && <span className="text-primary">· saved</span>} <span className="font-normal">(also used for images)</span>
          </label>
          <input
            type="password"
            value={openaiKey}
            onChange={(e) => setOpenaiKey(e.target.value)}
            placeholder={cfg.hasOpenaiKey ? "•••••••• (leave blank to keep)" : "sk-..."}
            title="One OpenAI key is shared by AI chat and the ChatGPT image service"
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <input
            value={cfg.openaiModel}
            onChange={(e) => set({ openaiModel: e.target.value })}
            placeholder="gpt-4o"
            className="mt-2 w-full px-3.5 py-2 rounded-xl bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1.5">
            <KeyRound className="h-3 w-3" /> Claude API key {cfg.hasClaudeKey && <span className="text-primary">· saved</span>}
          </label>
          <input
            type="password"
            value={claudeKey}
            onChange={(e) => setClaudeKey(e.target.value)}
            placeholder={cfg.hasClaudeKey ? "•••••••• (leave blank to keep)" : "sk-ant-..."}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <input
            value={cfg.claudeModel}
            onChange={(e) => set({ claudeModel: e.target.value })}
            placeholder="claude-sonnet-4-20250514"
            className="mt-2 w-full px-3.5 py-2 rounded-xl bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1.5">
            <KeyRound className="h-3 w-3" /> DeepSeek API key {cfg.hasDeepseekKey && <span className="text-primary">· saved</span>}
          </label>
          <input
            type="password"
            value={deepseekKey}
            onChange={(e) => setDeepseekKey(e.target.value)}
            placeholder={cfg.hasDeepseekKey ? "•••••••• (leave blank to keep)" : "sk-..."}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <input
            value={cfg.deepseekModel}
            onChange={(e) => set({ deepseekModel: e.target.value })}
            placeholder="deepseek-chat"
            className="mt-2 w-full px-3.5 py-2 rounded-xl bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <p className="mt-1 text-[10px] text-muted-foreground">
            DeepSeek reads the product details as text; the product photo is still used when the image is generated.
          </p>
        </div>
      </div>


      <button
        onClick={save}
        disabled={saving}
        className="inline-flex items-center gap-2 bg-foreground text-background px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
      >
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save chat settings
      </button>
    </section>
  );
};

export default PostChatSettingsCard;
