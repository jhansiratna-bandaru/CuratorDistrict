import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Save, MessageCircle, Sparkles, Upload, Send, Image as ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_WHATSAPP_CONFIG,
  loadWhatsAppConfig,
  saveWhatsAppConfig,
  parseRecipients,
  loadWaSenderKey,
  saveWaSenderKey,
  type WhatsAppConfig,
} from "@/lib/whatsappConfig";
import { renderWhatsAppTemplateImage } from "@/lib/whatsappShare";

const WhatsAppTab = () => {
  const [cfg, setCfg] = useState<WhatsAppConfig>(DEFAULT_WHATSAPP_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [testing, setTesting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    Promise.all([loadWhatsAppConfig(), loadWaSenderKey()]).then(([c, k]) => {
      setCfg(c);
      setApiKey(k);
      setLoading(false);
    });
  }, []);

  const set = (patch: Partial<WhatsAppConfig>) => setCfg((c) => ({ ...c, ...patch }));

  const save = async () => {
    setSaving(true);
    try {
      await saveWhatsAppConfig(cfg);
      await saveWaSenderKey(apiKey);
      toast.success("WhatsApp settings saved");
    } catch (e: any) {
      toast.error(e?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const generateTemplate = async () => {
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("canvas-generate-image", {
        body: {
          prompt: `${cfg.templatePrompt}. Wide social share card background, leave the left half clear for a product photo and the right half clean for headline text. No text, no logos.`,
          aspectRatio: "16:9",
        },
      });
      if (error) throw error;
      const url = (data as any)?.url;
      if (!url) throw new Error((data as any)?.error || "No image returned");
      set({ templateBgUrl: url, imageMode: "template" });
      toast.success("Template background ready");
    } catch (e: any) {
      toast.error(e?.message || "Could not create");
    } finally {
      setGenerating(false);
    }
  };

  const uploadTemplate = async (file?: File | null) => {
    if (!file) return;
    try {
      const path = `whatsapp-templates/${Date.now()}-${file.name.replace(/[^\w.]+/g, "-")}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { upsert: true });
      if (error) throw error;
      const url = supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
      set({ templateBgUrl: url, imageMode: "template" });
      toast.success("Template uploaded");
    } catch (e: any) {
      toast.error(e?.message || "Upload failed");
    }
  };

  const previewTemplate = async () => {
    setPreviewing(true);
    try {
      const { data: prod } = await supabase
        .from("products")
        .select("title, image_url, id")
        .not("image_url", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const url = await renderWhatsAppTemplateImage(cfg, {
        title: (prod as any)?.title || "Ceramic Pour-Over Coffee Set",
        link: (prod as any)?.id ? `${PUBLIC_SITE_URL}/product/${(prod as any).id}` : `${PUBLIC_SITE_URL}/product/sample`,
        imageUrl: (prod as any)?.image_url,
      });
      if (!url) throw new Error("Could not render preview");
      setPreviewUrl(url);
    } catch (e: any) {
      toast.error(e?.message || "Preview failed");
    } finally {
      setPreviewing(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const to = parseRecipients(cfg.recipients);
      if (!to.length) throw new Error("Add at least one recipient number");
      const { data, error } = await supabase.functions.invoke("whatsapp-send", {
        body: { to, text: "✅ Curator District WhatsApp test message", image_url: previewUrl || undefined },
      });
      if (error) throw error;
      if ((data as any)?.success) toast.success((data as any).message);
      else toast.error((data as any)?.message || "Send failed");
    } catch (e: any) {
      toast.error(e?.message || "Send failed");
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading WhatsApp settings…
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
          <MessageCircle className="h-5 w-5 text-deal-green" /> WhatsApp
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Sends product posts to WhatsApp through the WaSender API when WhatsApp is enabled in Post Settings.
        </p>
      </div>

      <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">Connection</h3>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input type="checkbox" checked={cfg.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="accent-primary" />
            Enabled
          </label>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">WaSender API key</label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste your WaSender API key"
            autoComplete="off"
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <p className="text-[11px] text-muted-foreground mt-1.5">
            Saved to admin-only settings and read server-side when sending. Only admins can read it.
          </p>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            Recipients — phone numbers with country code or group IDs (comma / new line separated)
          </label>
          <textarea
            rows={3}
            value={cfg.recipients}
            onChange={(e) => set({ recipients: e.target.value })}
            placeholder="+919876543210, 120363043211234567@g.us"
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <button
          onClick={sendTest}
          disabled={testing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-secondary disabled:opacity-50"
        >
          {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send test message
        </button>
      </section>

      <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <ImageIcon className="h-4 w-4 text-primary" /> Share image
        </h3>
        <div className="flex flex-wrap gap-2">
          {([
            { id: "share_card", label: "Auto share card (WhatsApp design)" },
            { id: "post_image", label: "Same image as the social post" },
            { id: "template", label: "Custom template" },
          ] as { id: WhatsAppConfig["imageMode"]; label: string }[]).map((m) => (
            <button
              key={m.id}
              onClick={() => set({ imageMode: m.id })}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                cfg.imageMode === m.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {cfg.imageMode === "template" && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Template instructions</label>
              <textarea
                rows={2}
                value={cfg.templatePrompt}
                onChange={(e) => set({ templatePrompt: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={generateTemplate}
                disabled={generating}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold disabled:opacity-50"
              >
                {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Create
              </button>
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-secondary">
                <Upload className="h-3.5 w-3.5" /> Upload background
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { uploadTemplate(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              </label>
              {cfg.templateBgUrl && (
                <button onClick={() => set({ templateBgUrl: "" })} className="px-3 py-2 rounded-xl border border-border text-xs text-muted-foreground hover:text-foreground">
                  Clear
                </button>
              )}
            </div>
            {cfg.templateBgUrl && (
              <img src={cfg.templateBgUrl} alt="Template background" className="w-full rounded-xl border border-border object-cover max-h-48" />
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Headline — tokens {"{title} {link}"}</label>
                <input
                  value={cfg.headline}
                  onChange={(e) => set({ headline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Subline</label>
                <input
                  value={cfg.subline}
                  onChange={(e) => set({ subline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Text colour</label>
                <input type="color" value={cfg.textColor} onChange={(e) => set({ textColor: e.target.value })} className="h-10 w-full rounded-xl bg-secondary border border-border" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Accent colour</label>
                <input type="color" value={cfg.accentColor} onChange={(e) => set({ accentColor: e.target.value })} className="h-10 w-full rounded-xl bg-secondary border border-border" />
              </div>
            </div>

            <button
              onClick={previewTemplate}
              disabled={previewing}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-secondary disabled:opacity-50"
            >
              {previewing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />} Preview with latest product
            </button>
            {previewUrl && <img src={previewUrl} alt="WhatsApp card preview" className="w-full rounded-xl border border-border" />}
          </>
        )}

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Message footer — token {"{link}"}</label>
          <input
            value={cfg.captionSuffix}
            onChange={(e) => set({ captionSuffix: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </section>

      <button
        onClick={save}
        disabled={saving}
        className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save settings
      </button>
    </div>
  );
};

export default WhatsAppTab;
