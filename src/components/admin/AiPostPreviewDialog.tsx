import { useEffect, useState } from "react";
import { Loader2, Megaphone, X, Send, Image as ImageIcon, Wand2, Bookmark, ImagePlus, Eye, ChevronLeft, ChevronRight, Music } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  preparePost,
  publishPreparedPost,
  generatePostVariant,
  type PreparedPost,
  type SkillVariant,
} from "@/lib/aiPostPublish";
import { loadMasterSkill, POST_FORMATS, type MasterSkill, type PostFormat } from "@/lib/aiPostSkills";
import { uploadBrandAsset } from "@/lib/brandAssets";
import {
  EMPTY_TWEAK_PRESETS,
  loadTweakPresets,
  saveTweakPresets,
  type TweakPresets,
} from "@/lib/aiPostTweaks";
import PostMusicPicker, { type PostTrack } from "@/components/admin/PostMusicPicker";
import { renderImageWithMusic } from "@/lib/audioMuxer";
import { supabase } from "@/integrations/supabase/client";
import PostCreativeChat from "@/components/admin/PostCreativeChat";


interface Props {
  productId: string;
  onClose: () => void;
}

/** Review popup — pick poster or carousel, preview the exact media + caption, then publish. */
const AiPostPreviewDialog = ({ productId, onClose }: Props) => {
  const { toast } = useToast();
  const [prepared, setPrepared] = useState<PreparedPost | null>(null);
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const [master, setMaster] = useState<MasterSkill | null>(null);
  const [format, setFormat] = useState<PostFormat>("poster");
  const [styleRefs, setStyleRefs] = useState<string[]>([]);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [variants, setVariants] = useState<SkillVariant[]>([]);
  const [activeVariant, setActiveVariant] = useState<string | null>(null);
  const [tweak, setTweak] = useState("");
  const [tweaking, setTweaking] = useState(false);
  const [presets, setPresets] = useState<TweakPresets>(EMPTY_TWEAK_PRESETS);
  const [savingPreset, setSavingPreset] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const [track, setTrack] = useState<PostTrack | null>(null);
  const [musicStep, setMusicStep] = useState("");
  const [instructionMode, setInstructionMode] = useState<"master" | "custom" | "chat">("master");
  const [customPrompt, setCustomPrompt] = useState("");

  /** Adds images produced in the chat as a selectable variant. */
  const useChatImages = (urls: string[]) => {
    if (!urls.length) return;
    const v: SkillVariant = {
      id: `chat-${Date.now()}`,
      format,
      variantIndex: variants.length + 1,
      mediaUrls: urls,
      caption,
    };
    setVariants((list) => [...list, v]);
    setActiveVariant(v.id);
    toast({ title: "Added to this post" });
  };

  useEffect(() => {
    let alive = true;
    Promise.all([preparePost(productId), loadMasterSkill(), loadTweakPresets()])
      .then(([p, m, t]) => {
        if (!alive) return;
        setPrepared(p);
        setCaption(p.caption);
        setMaster(m);
        setPresets(t);
        setTweak(t.poster || "");
      })
      .catch((e: any) =>
        toast({ title: "Could not build preview", description: e?.message ?? String(e), variant: "destructive" }),
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [productId]);


  const addStyleRefs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploadingRef(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadBrandAsset(f, "post-style-refs")));
      setStyleRefs((r) => [...r, ...urls].slice(0, 4));
    } catch (err: any) {
      toast({ title: "Upload failed", description: err?.message ?? String(err), variant: "destructive" });
    } finally {
      setUploadingRef(false);
    }
  };

  const generate = async () => {
    if (!prepared) return;
    if (instructionMode === "custom" && !customPrompt.trim()) {
      toast({ title: "Add your custom instructions first", variant: "destructive" });
      return;
    }
    setGenerating(true);
    try {
      const count = Math.min(5, Math.max(1, prepared.cfg.variantCount || 1));
      const results: SkillVariant[] = [];
      const useCustom = instructionMode === "custom";
      for (let i = 1; i <= count; i++) {
        try {
          results.push(
            await generatePostVariant(
              prepared,
              format,
              format === "carousel" ? presets[format]?.trim() || undefined : undefined,
              i,
              format === "carousel" ? styleRefs : [],
              useCustom
                ? {
                    guidelines: `Follow ONLY these custom instructions from the admin (they replace the usual guidelines):\n\n${customPrompt.trim()}`,
                    styleRefs: master?.styleRefs ?? [],
                    carouselSlides: master?.carouselSlides ?? 4,
                  }
                : master || undefined,
            ),
          );
        } catch (e: any) {
          toast({ title: `Variant ${i} failed`, description: e?.message ?? String(e), variant: "destructive" });
        }
      }
      setVariants(results);
      if (results.length) {
        setActiveVariant(results[0].id);
        setCaption(results[0].caption);
        setTweak(presets[format] || "");
        toast({ title: `Created ${results.length} variant${results.length > 1 ? "s" : ""}` });
      }
    } finally {
      setGenerating(false);
    }
  };

  /** Re-run the active variant with extra instructions from the admin. */
  const regenerate = async () => {
    if (!prepared || !activeVariant) return;
    const v = variants.find((x) => x.id === activeVariant);
    if (!v) return;
    setTweaking(true);
    try {
      const next = await generatePostVariant(
        prepared,
        v.format,
        tweak || undefined,
        v.variantIndex,
        styleRefs,
        master || undefined,
      );
      const merged = { ...next, id: v.id };
      setVariants((list) => list.map((x) => (x.id === v.id ? merged : x)));
      setCaption(merged.caption);
      toast({ title: "Variant updated" });
    } catch (e: any) {
      toast({ title: "Could not update variant", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setTweaking(false);
    }
  };

  const current = variants.find((v) => v.id === activeVariant) || null;
  const previewImages = current ? current.mediaUrls : prepared?.mediaUrl ? [prepared.mediaUrl] : [];
  const currentLabel = current
    ? POST_FORMATS.find((f) => f.id === current.format)?.label || current.format
    : "";

  /** Persist the current instruction so this format reuses it next time. */
  const savePreset = async () => {
    if (!current) return;
    const next = { ...presets, [current.format]: tweak.trim() };
    setSavingPreset(true);
    try {
      await saveTweakPresets(next);
      setPresets(next);
      toast({
        title: tweak.trim() ? `Saved for ${currentLabel}` : `Cleared saved prompt for ${currentLabel}`,
        description: tweak.trim() ? "It will be applied automatically next time." : undefined,
      });
    } catch (e: any) {
      toast({ title: "Could not save prompt", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setSavingPreset(false);
    }
  };

  const selectVariant = (v: SkillVariant) => {
    setActiveVariant(v.id);
    setCaption(v.caption);
    setTweak(presets[v.format] || "");
  };

  const publish = async () => {
    if (!prepared) return;
    setPublishing(true);
    try {
      let okTotal = 0;
      let lines: string[] = [];

      let storyVideoUrl = "";
      const posterForMusic = current ? current.mediaUrls[0] : prepared.mediaUrl;
      if (track && posterForMusic) {
        setMusicStep("Building the story with your track…");
        const { blob } = await renderImageWithMusic(posterForMusic, track.audio_url, { seconds: 15 });
        const path = `post-story/${prepared.productId}-${Date.now()}.mp4`;
        const up = await supabase.storage.from("ad-videos").upload(path, blob, {
          contentType: "video/mp4",
          upsert: true,
        });
        if (up.error) throw up.error;
        storyVideoUrl = supabase.storage.from("ad-videos").getPublicUrl(path).data.publicUrl;
        setMusicStep("");
      }

      if (current) {
        const res = await publishPreparedPost(prepared, caption, { mediaUrls: current.mediaUrls, storyVideoUrl: storyVideoUrl || undefined });
        okTotal = [res.instagram.ok, res.pinterest.ok, res.whatsapp?.ok].filter(Boolean).length;
        lines = [
          `${currentLabel} #${current.variantIndex} · Instagram: ${res.instagram.message}`,
          `Pinterest: ${res.pinterest.message}`,
          ...(res.whatsapp ? [`WhatsApp: ${res.whatsapp.message}`] : []),
        ];
      } else {
        const res = await publishPreparedPost(prepared, caption, { storyVideoUrl: storyVideoUrl || undefined });
        okTotal = [res.instagram.ok, res.pinterest.ok, res.whatsapp?.ok].filter(Boolean).length;
        lines = [
          `Instagram: ${res.instagram.message}`,
          `Pinterest: ${res.pinterest.message}`,
          ...(res.whatsapp ? [`WhatsApp: ${res.whatsapp.message}`] : []),
        ];
      }

      toast({
        title: okTotal ? `✨ Published to ${okTotal} channel${okTotal > 1 ? "s" : ""}` : "Nothing published",
        description: lines.join(" · "),
        variant: okTotal ? undefined : "destructive",
      });
      if (okTotal) onClose();
    } catch (e: any) {
      toast({ title: "Publish failed", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setMusicStep("");
      setPublishing(false);
    }
  };

  const platforms = prepared
    ? [
        ...prepared.cfg.platforms,
        ...(prepared.cfg.pinterest ? ["pinterest"] : []),
        ...(prepared.cfg.whatsapp && prepared.waCfg.enabled ? ["whatsapp"] : []),
      ]
    : [];

  return (
    <div className="fixed inset-0 z-[60] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => { if (!publishing) onClose(); }}>
      <div
        className="bg-card rounded-2xl border border-border w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-elevated"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-border sticky top-0 bg-card z-10">
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" /> Review &amp; publish
          </h3>
          <button onClick={onClose} disabled={publishing} aria-label="Close" title={publishing ? "Publishing… please wait" : "Close"} className="text-muted-foreground hover:text-foreground p-2 rounded-lg hover:bg-secondary disabled:opacity-40">
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground p-10">
            <Loader2 className="h-4 w-4 animate-spin" /> Building the post preview…
          </div>
        ) : (
          <>
            {/* Format selector */}
            <div className="px-5 pt-5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-2">
                Creative format
              </p>
              <div className="flex flex-wrap gap-2">
                {POST_FORMATS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFormat(f.id)}
                    title={f.hint}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      format === f.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    {f.label}
                    {f.id === "carousel" && master ? ` · ${master.carouselSlides}` : ""}
                  </button>
                ))}
                {format === "carousel" && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border border-border text-muted-foreground hover:text-foreground cursor-pointer">
                    {uploadingRef ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />}
                    Style reference
                    <input type="file" accept="image/*" multiple onChange={addStyleRefs} className="hidden" />
                  </label>
                )}
                <button
                  onClick={generate}
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-foreground text-background disabled:opacity-40"
                >
                  {generating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                  Generate
                </button>
              </div>

              {/* Instruction source: Master Skill vs custom prompt */}
              <div className="mt-3 rounded-xl border border-border bg-secondary/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground mr-1">
                    Instructions
                  </p>
                  {(
                    [
                      { id: "master", label: "Master Skill" },
                      { id: "custom", label: "Custom prompt" },
                      { id: "chat", label: "AI chat" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setInstructionMode(m.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        instructionMode === m.id
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {instructionMode === "chat" ? (
                  <PostCreativeChat
                    product={{
                      title: prepared?.title || "",
                      caption: prepared?.caption || "",
                      product_id: productId,
                    }}
                    productImageUrl={prepared?.baseImageUrl || prepared?.mediaUrl || null}
                    imageModel={prepared?.cfg.imageModel || "nano-banana"}
                    onUseImages={useChatImages}
                  />
                ) : instructionMode === "custom" ? (
                  <textarea
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    rows={3}
                    placeholder={
                      format === "carousel"
                        ? "Describe the carousel you want: slide count, story arc, colours, typography, mood…"
                        : "Describe the poster you want: layout, colours, mood, what to emphasise…"
                    }
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                  />
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {master
                      ? "The active Master Skill guides the poster/carousel design."
                      : "No Master Skill uploaded yet — defaults will be used. Switch to Custom prompt to write your own."}
                  </p>
                )}
              </div>



              {format === "carousel" && styleRefs.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {styleRefs.map((url) => (
                    <div key={url} className="relative w-14 h-14 rounded-lg overflow-hidden border border-border">
                      <img src={url} alt="Style reference" className="w-full h-full object-cover" />
                      <button
                        onClick={() => setStyleRefs((r) => r.filter((u) => u !== url))}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-background/85 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {variants.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => selectVariant(v)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${
                        activeVariant === v.id
                          ? "border-primary text-primary bg-primary/10"
                          : "border-border text-muted-foreground"
                      }`}
                    >
                      v{v.variantIndex} · {v.mediaUrls.length} image{v.mediaUrls.length > 1 ? "s" : ""}
                    </button>
                  ))}
                </div>
              )}


              {current?.format === "carousel" && (
                <div className="mt-3 rounded-xl border border-border bg-secondary/40 p-3 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    Edit this variant — tell the service what to change
                  </p>
                  <div className="flex gap-2">
                    <input
                      value={tweak}
                      onChange={(e) => setTweak(e.target.value)}
                      placeholder="e.g. punchier hook, mention gifting, fewer words on slide 1"
                      className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <button
                      onClick={regenerate}
                      disabled={tweaking || generating}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold bg-foreground text-background disabled:opacity-40"
                    >
                      {tweaking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                      Rewrite
                    </button>
                    <button
                      onClick={savePreset}
                      disabled={savingPreset}
                      title={`Save this prompt for all ${currentLabel.toLowerCase()} posts`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold border border-border text-muted-foreground hover:text-foreground disabled:opacity-40"
                    >
                      {savingPreset ? <Loader2 className="h-3 w-3 animate-spin" /> : <Bookmark className="h-3 w-3" />}
                      Save prompt
                    </button>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    {presets[current.format]?.trim()
                      ? "A saved prompt for this format is applied automatically every time — edit and save to update it."
                      : "Save it to reuse this instruction automatically for this format next time."}
                  </p>
                </div>
              )}

            </div>

            <div className="p-5 grid md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Media</p>
                  {previewImages.length > 0 && (
                    <button
                      onClick={() => setPreviewIndex(0)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                    >
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                  )}
                </div>
                {previewImages.length ? (
                  <div className={previewImages.length > 1 ? "grid grid-cols-2 gap-2" : ""}>
                    {previewImages.map((url, i) => (
                      <button
                        type="button"
                        key={url + i}
                        onClick={() => setPreviewIndex(i)}
                        title="Click to preview full size"
                        className="rounded-xl border border-border bg-secondary/40 aspect-square overflow-hidden relative block w-full"
                      >
                        <img src={url} alt={`Slide ${i + 1}`} className="w-full h-full object-contain" />
                        {previewImages.length > 1 && (
                          <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-background/80 text-foreground">
                            {i + 1}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-secondary/40 aspect-square flex items-center justify-center">
                    <div className="text-xs text-muted-foreground flex flex-col items-center gap-2">
                      <ImageIcon className="h-6 w-6" /> No image
                    </div>
                  </div>
                )}

                {!current && prepared?.whatsappImageUrl && (
                  <>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">WhatsApp image</p>
                    <img
                      src={prepared.whatsappImageUrl}
                      alt="WhatsApp preview"
                      className="w-full rounded-xl border border-border object-contain bg-secondary/40"
                    />
                  </>
                )}
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {platforms.map((p) => (
                    <span key={p} className="px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/30 text-[11px] font-semibold capitalize">
                      {p}
                    </span>
                  ))}
                  <span className="px-2.5 py-1 rounded-full bg-secondary text-muted-foreground border border-border text-[11px] font-semibold">
                    {current ? (current.mediaUrls.length > 1 ? "carousel" : "poster") : prepared?.cfg.igFormat}
                  </span>
                </div>

                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Caption (editable)</label>
                  <textarea
                    rows={14}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">{caption.length} characters</p>
                </div>

                <button
                  onClick={() => setMusicOpen(true)}
                  className="w-full inline-flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  <span className="inline-flex items-center gap-2">
                    <Music className="h-3.5 w-3.5 text-primary" />
                    {track ? `Music: ${track.title}` : "Tag music (story)"}
                  </span>
                  <span className="text-[10px] font-medium">{track ? "Change" : "Optional"}</span>
                </button>
                {track && (
                  <p className="text-[10px] text-muted-foreground -mt-1">
                    The poster will be published as a 15s Instagram Story with this track.
                  </p>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={publish}
                    disabled={publishing || generating}
                    className="flex-1 inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {publishing && musicStep
                      ? musicStep
                      : current
                        ? `Publish ${currentLabel} v${current.variantIndex}`
                        : "Publish now"}
                  </button>
                  <button onClick={onClose} className="px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground">
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {musicOpen && (
        <div onClick={(e) => e.stopPropagation()}>
          <PostMusicPicker selected={track} onSelect={setTrack} onClose={() => setMusicOpen(false)} />
        </div>
      )}

      {previewIndex !== null && previewImages[previewIndex] && (
        <div
          className="fixed inset-0 z-[70] bg-foreground/90 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPreviewIndex(null);
          }}
        >
          <img
            src={previewImages[previewIndex]}
            alt={`Preview ${previewIndex + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-full object-contain rounded-xl"
          />
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPreviewIndex(null);
            }}
            className="absolute top-4 right-4 p-2 rounded-full bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20"
          >
            <X className="h-5 w-5" />
          </button>
          {previewImages.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewIndex((i) => ((i ?? 0) - 1 + previewImages.length) % previewImages.length);
                }}
                className="absolute left-4 p-2 rounded-full bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewIndex((i) => ((i ?? 0) + 1) % previewImages.length);
                }}
                className="absolute right-4 p-2 rounded-full bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
              <span className="absolute bottom-5 text-xs text-primary-foreground/80">
                {previewIndex + 1} / {previewImages.length}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default AiPostPreviewDialog;
