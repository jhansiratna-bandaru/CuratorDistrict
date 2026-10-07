import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Save, Upload, BookOpen, ImagePlus, X } from "lucide-react";
import { uploadBrandAsset } from "@/lib/brandAssets";
import {
  DEFAULT_MASTER_SKILL,
  loadMasterSkill,
  saveMasterSkill,
  type MasterSkill,
} from "@/lib/aiPostSkills";

/** The single master skill document + style references the service follows for every post. */
const MasterSkillManager = () => {
  const [skill, setSkill] = useState<MasterSkill>(DEFAULT_MASTER_SKILL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingRef, setUploadingRef] = useState(false);
  const docRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadMasterSkill().then((s) => {
      setSkill(s);
      setLoading(false);
    });
  }, []);

  const set = (p: Partial<MasterSkill>) => setSkill((s) => ({ ...s, ...p }));

  const save = async () => {
    setSaving(true);
    try {
      await saveMasterSkill(skill);
      toast.success("Master skill saved — applied to every post & carousel");
    } catch (e: any) {
      toast.error(e?.message || "Could not save the master skill");
    } finally {
      setSaving(false);
    }
  };

  const onDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 800_000) return toast.error("Keep the skill document under 800 KB");
    set({ guidelines: await file.text() });
    toast.success(`Loaded ${file.name} as the master skill`);
  };

  const onRefImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploadingRef(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadBrandAsset(f, "post-style-refs")));
      set({ styleRefs: [...skill.styleRefs, ...urls].slice(0, 8) });
      toast.success("Style references added");
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploadingRef(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading master skill…
      </div>
    );
  }

  return (
    <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-primary" /> Master skill
          </h3>
          <p className="text-[11px] text-muted-foreground mt-1">
            One document describing all your post types, layouts and tone. The The service reads it and decides the
            creative itself — you only choose Poster or Carousel when publishing.
          </p>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="shrink-0 inline-flex items-center gap-2 bg-primary text-primary-foreground px-3.5 py-2 rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
        </button>
      </div>

      <input ref={docRef} type="file" accept=".txt,.md,.markdown,text/*" onChange={onDoc} className="hidden" />
      <input ref={imgRef} type="file" accept="image/*" multiple onChange={onRefImages} className="hidden" />

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => docRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          <Upload className="h-3.5 w-3.5" /> Upload master skill (.txt / .md)
        </button>
      </div>


      <textarea
        rows={12}
        value={skill.guidelines}
        onChange={(e) => set({ guidelines: e.target.value })}
        placeholder="Paste your master skill document — poster rules, carousel rules, tone, layout, do's and don'ts…"
        className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-xs font-mono text-foreground outline-none focus:ring-2 focus:ring-primary/30"
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold text-foreground">Style references</p>
          <button
            onClick={() => imgRef.current?.click()}
            disabled={uploadingRef}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            {uploadingRef ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />} Add images
          </button>
        </div>
        <p className="text-[10px] text-muted-foreground">
          Reference posters or carousels — the service matches their look when creating creatives.
        </p>
        {skill.styleRefs.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {skill.styleRefs.map((url) => (
              <div key={url} className="relative w-20 h-20 rounded-lg overflow-hidden border border-border">
                <img src={url} alt="Style reference" className="w-full h-full object-cover" />
                <button
                  onClick={() => set({ styleRefs: skill.styleRefs.filter((u) => u !== url) })}
                  className="absolute top-1 right-1 p-0.5 rounded-full bg-background/85 text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default MasterSkillManager;
