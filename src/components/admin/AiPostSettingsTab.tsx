import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Loader2,
  Save,
  Megaphone,
  Hash,
  Sparkles,
  Link as LinkIcon,
  QrCode,
  Upload,
  Image as ImageIcon,
} from "lucide-react";
import MasterSkillManager from "@/components/admin/MasterSkillManager";
import PostChatSettingsCard from "@/components/admin/PostChatSettingsCard";
import { uploadBrandAsset } from "@/lib/brandAssets";
import {
  DEFAULT_AI_POST_CONFIG,
  loadAiPostConfig,
  saveAiPostConfig,
  renderCaptionTemplate,
  type AiPostConfig,
} from "@/lib/aiPostConfig";


const PLATFORMS = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "twitter", label: "X (Twitter)" },
  { id: "tiktok", label: "TikTok" },
  { id: "linkedin", label: "LinkedIn" },
];



const AiPostSettingsTab = () => {
  const [cfg, setCfg] = useState<AiPostConfig>(DEFAULT_AI_POST_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadAiPostConfig().then((c) => {
      setCfg(c);
      setLoading(false);
    });
  }, []);

  const set = (patch: Partial<AiPostConfig>) => setCfg((c) => ({ ...c, ...patch }));

  const [uploading, setUploading] = useState<"logo" | "person" | null>(null);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>, kind: "logo" | "person") => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(kind);
    try {
      const url = await uploadBrandAsset(file, kind === "logo" ? "brand-logo" : "brand-influencer");
      set(kind === "logo" ? { brandLogoUrl: url, brandLogoEnabled: true } : { influencerUrl: url, influencerEnabled: true });
      toast.success(kind === "logo" ? "Brand logo uploaded" : "Influencer photo uploaded");
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploading(null);
    }
  };


  const togglePlatform = (id: string) =>
    set({
      platforms: cfg.platforms.includes(id)
        ? cfg.platforms.filter((p) => p !== id)
        : [...cfg.platforms, id],
    });

  const save = async () => {
    setSaving(true);
    try {
      await saveAiPostConfig(cfg);
      toast.success("Post settings saved — applies to every Post & Publish button");
    } catch (e: any) {
      toast.error(e?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const preview = renderCaptionTemplate(cfg.captionTemplate, {
    title: "Ceramic Pour-Over Coffee Set",
    price: "$34.99",
    original: "$59.99",
    discount: "42",
    cta: cfg.cta,
    hashtags: cfg.hashtags,
  });

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading post settings…
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-primary" /> Post settings
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Everything here controls the <strong>Post &amp; Publish</strong> button on the Products page.
        </p>
      </div>

      <MasterSkillManager />

      <PostChatSettingsCard />

      {/* Platforms */}
      <section className="bg-card rounded-2xl border border-border p-5">
        <h3 className="text-sm font-bold text-foreground mb-3">Platforms</h3>
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              onClick={() => togglePlatform(p.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                cfg.platforms.includes(p.id)
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {p.label}
            </button>
          ))}
          <button
            onClick={() => set({ pinterest: !cfg.pinterest })}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              cfg.pinterest
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            Pinterest
          </button>
          <button
            onClick={() => set({ whatsapp: !cfg.whatsapp })}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              cfg.whatsapp
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            WhatsApp
          </button>
        </div>
        {cfg.whatsapp && (
          <p className="text-[11px] text-muted-foreground mt-2">
            WhatsApp uses the WaSender connection and share-image template configured in the WhatsApp tab.
          </p>
        )}


        <label className="flex items-center gap-2 mt-4 text-xs text-foreground">
          <input
            type="checkbox"
            checked={cfg.skipAlreadyPushed}
            onChange={(e) => set({ skipAlreadyPushed: e.target.checked })}
            className="accent-primary"
          />
          Skip products already published to that platform
        </label>
      </section>

      {/* Format */}
      <section className="bg-card rounded-2xl border border-border p-5">
        <h3 className="text-sm font-bold text-foreground mb-3">Post format</h3>
        <div className="flex flex-wrap gap-2">
          {([
            { id: "static", label: "Feed post (image)" },
            { id: "story", label: "Story (image)" },
            { id: "carousel", label: "Carousel (images)" },
          ] as { id: AiPostConfig["igFormat"]; label: string }[]).map((f) => (
            <button
              key={f.id}
              onClick={() => set({ igFormat: f.id })}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                cfg.igFormat === f.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground mt-2">
          Always published as a still image — stories go to the story surface, never a video/reel.
        </p>
      </section>

      {/* On-image overlay */}
      <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">On-image text</h3>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={cfg.overlayEnabled}
              onChange={(e) => set({ overlayEnabled: e.target.checked })}
              className="accent-primary"
            />
            Enabled
          </label>
        </div>

        {cfg.overlayEnabled && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Overlay text — tokens: {"{title} {link}"}
              </label>
              <textarea
                rows={2}
                value={cfg.overlayText}
                onChange={(e) => set({ overlayText: e.target.value })}
                placeholder="Shop it on curatordistrict.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Position</label>
                <select
                  value={cfg.overlayPosition}
                  onChange={(e) => set({ overlayPosition: e.target.value as AiPostConfig["overlayPosition"] })}
                  className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                >
                  <option value="top">Top</option>
                  <option value="middle">Middle</option>
                  <option value="bottom">Bottom</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Band opacity ({Math.round(cfg.overlayOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(cfg.overlayOpacity * 100)}
                  onChange={(e) => set({ overlayOpacity: Number(e.target.value) / 100 })}
                  className="w-full accent-primary mt-3"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Text colour</label>
                <input
                  type="color"
                  value={cfg.overlayColor}
                  onChange={(e) => set({ overlayColor: e.target.value })}
                  className="h-10 w-full rounded-xl bg-secondary border border-border"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Band colour</label>
                <input
                  type="color"
                  value={cfg.overlayBg}
                  onChange={(e) => set({ overlayBg: e.target.value })}
                  className="h-10 w-full rounded-xl bg-secondary border border-border"
                />
              </div>
            </div>
          </>
        )}
      </section>

      {/* Link sticker */}
      <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <LinkIcon className="h-4 w-4 text-primary" /> Link sticker
          </h3>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={cfg.linkStickerEnabled}
              onChange={(e) => set({ linkStickerEnabled: e.target.checked })}
              className="accent-primary"
            />
            Enabled
          </label>
        </div>
        <p className="text-[11px] text-muted-foreground -mt-2">
          Drawn as a sticker pill on the image. Instagram's API cannot attach a <em>tappable</em> story
          link sticker (Meta limitation) — the URL is added to the caption, and you can tap “Add yours…”
          → Link sticker manually in the app if you need it clickable.
        </p>


        {cfg.linkStickerEnabled && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Sticker text — token: {"{title}"}
              </label>
              <input
                value={cfg.linkStickerText}
                onChange={(e) => set({ linkStickerText: e.target.value })}
                placeholder="Shop this"
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Links to</label>
                <select
                  value={cfg.linkStickerTarget}
                  onChange={(e) => set({ linkStickerTarget: e.target.value as AiPostConfig["linkStickerTarget"] })}
                  className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                >
                  <option value="product">Product page on the site</option>
                  <option value="custom">Custom URL</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Position</label>
                <select
                  value={cfg.linkStickerPosition}
                  onChange={(e) => set({ linkStickerPosition: e.target.value as AiPostConfig["linkStickerPosition"] })}
                  className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                >
                  <option value="top">Top</option>
                  <option value="middle">Middle</option>
                  <option value="bottom">Bottom</option>
                </select>
              </div>
            </div>

            {cfg.linkStickerTarget === "custom" && (
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Custom URL</label>
                <input
                  value={cfg.linkStickerCustomUrl}
                  onChange={(e) => set({ linkStickerCustomUrl: e.target.value })}
                  placeholder="https://curatordistrict.com/deals"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Sticker text colour</label>
                <input
                  type="color"
                  value={cfg.linkStickerColor}
                  onChange={(e) => set({ linkStickerColor: e.target.value })}
                  className="h-10 w-full rounded-xl bg-secondary border border-border"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Sticker background</label>
                <input
                  type="color"
                  value={cfg.linkStickerBg}
                  onChange={(e) => set({ linkStickerBg: e.target.value })}
                  className="h-10 w-full rounded-xl bg-secondary border border-border"
                />
              </div>
            </div>

            <div className="pt-1">
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-2">Preview</p>
              <span
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold shadow-md"
                style={{ background: cfg.linkStickerBg, color: cfg.linkStickerColor }}
              >
                <LinkIcon className="h-4 w-4" />
                {cfg.linkStickerText || "Shop this"}
              </span>
            </div>
          </>
        )}
      </section>

      {/* QR code */}
      <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <QrCode className="h-4 w-4 text-primary" /> QR code overlay
          </h3>
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input type="checkbox" checked={cfg.qrEnabled} onChange={(e) => set({ qrEnabled: e.target.checked })} className="accent-primary" />
            Enabled
          </label>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Scannable QR drawn on the image — works on Stories where links aren't tappable.
        </p>
        {cfg.qrEnabled && (
          <>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Destination</label>
                <select
                  value={cfg.qrTarget}
                  onChange={(e) => set({ qrTarget: e.target.value as AiPostConfig["qrTarget"] })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
                >
                  <option value="product">Product page on the site</option>
                  <option value="affiliate">Affiliate / deal link</option>
                  <option value="custom">Custom URL</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Position</label>
                <select
                  value={cfg.qrPosition}
                  onChange={(e) => set({ qrPosition: e.target.value as AiPostConfig["qrPosition"] })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
                >
                  <option value="top-left">Top left</option>
                  <option value="top-right">Top right</option>
                  <option value="bottom-left">Bottom left</option>
                  <option value="bottom-right">Bottom right</option>
                  <option value="center">Center</option>
                </select>
              </div>
            </div>
            {cfg.qrTarget === "custom" && (
              <input
                value={cfg.qrCustomUrl}
                onChange={(e) => set({ qrCustomUrl: e.target.value })}
                placeholder="https://curatordistrict.com/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              />
            )}
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Size — {cfg.qrSize}% of image width</label>
                <input type="range" min={8} max={35} value={cfg.qrSize} onChange={(e) => set({ qrSize: Number(e.target.value) })} className="w-full accent-primary" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Caption under the QR</label>
                <input
                  value={cfg.qrCaption}
                  onChange={(e) => set({ qrCaption: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">QR colour</label>
                <input type="color" value={cfg.qrDark} onChange={(e) => set({ qrDark: e.target.value })} className="h-10 w-full rounded-xl bg-secondary border border-border" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">QR background</label>
                <input type="color" value={cfg.qrLight} onChange={(e) => set({ qrLight: e.target.value })} className="h-10 w-full rounded-xl bg-secondary border border-border" />
              </div>
            </div>
          </>
        )}
      </section>

      {/* Brand kit */}
      <section className="bg-card rounded-2xl border border-border p-5 space-y-5">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <ImageIcon className="h-4 w-4 text-primary" /> Brand kit
          </h3>
          <p className="text-[11px] text-muted-foreground mt-1">
            Your logo is stamped on every creative. The brand influencer is recreated into the scene by the service — actually holding, using or explaining the product, not pasted on top.
          </p>
        </div>

        {/* Logo */}
        <div className="rounded-xl border border-border p-4 space-y-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={cfg.brandLogoEnabled}
              onChange={(e) => set({ brandLogoEnabled: e.target.checked })}
            />
            Stamp brand logo on created images
          </label>

          <div className="flex items-center gap-3 flex-wrap">
            {cfg.brandLogoUrl ? (
              <img
                src={cfg.brandLogoUrl}
                alt="Brand logo preview"
                className="h-14 w-14 object-contain rounded-lg border border-border bg-secondary p-1"
              />
            ) : null}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-xs font-semibold cursor-pointer hover:text-foreground text-muted-foreground">
              {uploading === "logo" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {cfg.brandLogoUrl ? "Replace logo" : "Upload logo (PNG)"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e, "logo")} />
            </label>
            {cfg.brandLogoUrl ? (
              <button
                onClick={() => set({ brandLogoUrl: "" })}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                Remove
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Position</label>
              <select
                value={cfg.brandLogoPosition}
                onChange={(e) => set({ brandLogoPosition: e.target.value as AiPostConfig["brandLogoPosition"] })}
                className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              >
                <option value="top-left">Top left</option>
                <option value="top-right">Top right</option>
                <option value="bottom-left">Bottom left</option>
                <option value="bottom-right">Bottom right</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Size (% width)</label>
              <input
                type="number"
                min={6}
                max={30}
                value={cfg.brandLogoSize}
                onChange={(e) => set({ brandLogoSize: Math.min(30, Math.max(6, Number(e.target.value) || 14)) })}
                className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              />
            </div>
          </div>
        </div>

        {/* Influencer */}
        <div className="rounded-xl border border-border p-4 space-y-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={cfg.influencerEnabled}
              onChange={(e) => set({ influencerEnabled: e.target.checked })}
            />
            Feature a brand influencer in creatives
          </label>
          <p className="text-[10px] text-muted-foreground">
            Upload a cut-out photo (transparent PNG works best) — they'll be composited onto image slides and the service
            writes the copy in their voice.
          </p>

          <div className="flex items-center gap-3 flex-wrap">
            {cfg.influencerUrl ? (
              <img
                src={cfg.influencerUrl}
                alt="Brand influencer preview"
                className="h-16 w-16 object-cover rounded-lg border border-border bg-secondary"
              />
            ) : null}
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-xs font-semibold cursor-pointer hover:text-foreground text-muted-foreground">
              {uploading === "person" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {cfg.influencerUrl ? "Replace photo" : "Upload photo"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e, "person")} />
            </label>
            {cfg.influencerUrl ? (
              <button
                onClick={() => set({ influencerUrl: "" })}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                Remove
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Name</label>
              <input
                value={cfg.influencerName}
                onChange={(e) => set({ influencerName: e.target.value })}
                placeholder="e.g. Maya, Curator District host"
                className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Side</label>
              <select
                value={cfg.influencerPosition}
                onChange={(e) => set({ influencerPosition: e.target.value as AiPostConfig["influencerPosition"] })}
                className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Height (% of image)</label>
              <input
                type="number"
                min={30}
                max={100}
                value={cfg.influencerSize}
                onChange={(e) => set({ influencerSize: Math.min(100, Math.max(30, Number(e.target.value) || 78)) })}
                className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Persona notes for the service</label>
            <textarea
              rows={2}
              value={cfg.influencerNote}
              onChange={(e) => set({ influencerNote: e.target.value })}
              placeholder="e.g. friendly design-savvy host, speaks in short confident lines"
              className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
            />
          </div>
        </div>
      </section>


      {/* Caption */}
      <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-primary" /> Caption
        </h3>
        <div className="flex gap-2">
          {(["auto", "template"] as const).map((m) => (
            <button
              key={m}
              onClick={() => set({ captionMode: m })}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                cfg.captionMode === m
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {m === "auto" ? "Service written" : "Fixed template"}
            </button>
          ))}
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            Options per skill (1–5)
          </label>
          <input
            type="number"
            min={1}
            max={5}
            value={cfg.variantCount}
            onChange={(e) =>
              set({ variantCount: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })
            }
            className="w-28 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
          <p className="text-[10px] text-muted-foreground mt-1">
            Post &amp; Publish generates this many options per selected format — you pick one to post.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {([
            { key: "carouselRatio" as const, label: "Carousel aspect ratio" },
            { key: "posterRatio" as const, label: "Poster / Reel aspect ratio" },
          ]).map(({ key, label }) => (
            <div key={key}>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
              <div className="flex flex-wrap gap-2">
                {(["1:1", "4:5", "3:4", "9:16"] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => set({ [key]: r } as any)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      cfg[key] === r
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">
            Image creation service
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {([
              {
                v: "nano-banana" as const,
                title: "Nano Banana (Gemini)",
                desc: "Built-in, no setup. Great at keeping the exact product and influencer identity.",
              },
              {
                v: "openai" as const,
                title: "ChatGPT Image (OpenAI)",
                desc: "Uses your own OpenAI API key — configure it in the Integrations tab.",
              },
            ]).map((o) => (
              <button
                key={o.v}
                onClick={() => set({ imageModel: o.v })}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  (cfg.imageModel || "nano-banana") === o.v
                    ? "bg-primary/10 border-primary"
                    : "bg-secondary border-border hover:border-primary/40"
                }`}
              >
                <div className="text-sm font-semibold text-foreground">{o.title}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{o.desc}</div>
              </button>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">
            Applies to posters and carousels created from Post &amp; Publish (products page and extension).
          </p>
        </div>


        {cfg.captionMode === "auto" ? (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Service instruction (optional)</label>
            <textarea
              rows={3}
              value={cfg.aiInstruction}
              onChange={(e) => set({ aiInstruction: e.target.value })}
              placeholder="e.g. warm editorial tone, 2 short lines, always end with 'DM for details'"
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        ) : (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">
              Caption template — tokens: {"{title} {price} {original} {discount} {cta} {hashtags}"}
            </label>
            <textarea
              rows={6}
              value={cfg.captionTemplate}
              onChange={(e) => set({ captionTemplate: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30 font-mono text-xs"
            />
            <div className="mt-3 rounded-xl border border-border bg-secondary/40 p-3">
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-1">Preview</p>
              <pre className="text-xs text-foreground whitespace-pre-wrap font-sans">{preview}</pre>
            </div>
          </div>
        )}

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Call to action</label>
          <input
            value={cfg.cta}
            onChange={(e) => set({ cta: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1.5">
            <Hash className="h-3 w-3" /> Default hashtags
          </label>
          <input
            value={cfg.hashtags}
            onChange={(e) => set({ hashtags: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </section>

      <div className="flex gap-2">
        <button
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save settings
        </button>
        <button
          onClick={() => setCfg(DEFAULT_AI_POST_CONFIG)}
          className="px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground"
        >
          Reset to defaults
        </button>
      </div>
    </div>
  );
};

export default AiPostSettingsTab;
