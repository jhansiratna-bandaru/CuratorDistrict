import { useEffect, useState } from "react";
import { Plus, RotateCcw, Save, Trash2, Loader2 } from "lucide-react";
import { useEnhanceStyles } from "@/hooks/useEnhanceStyles";
import { ENHANCE_STYLES, type EnhanceStyle } from "@/lib/enhanceStyles";
import { useToast } from "@/hooks/use-toast";

const EnhancePromptsTab = () => {
  const { styles, save, loading } = useEnhanceStyles();
  const { toast } = useToast();
  const [draft, setDraft] = useState<EnhanceStyle[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => { setDraft(styles.map((s) => ({ ...s }))); }, [styles]);

  const update = (i: number, patch: Partial<EnhanceStyle>) =>
    setDraft((d) => d.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const addStyle = () =>
    setDraft((d) => [...d, { id: `custom-${Date.now().toString(36)}`, label: "New style", prompt: "" }]);

  const resetOne = (i: number) => {
    const def = ENHANCE_STYLES.find((s) => s.id === draft[i].id);
    if (def) update(i, { label: def.label, prompt: def.prompt });
  };

  const handleSave = async () => {
    const incomplete = draft.findIndex((s) => !s.prompt.trim() || !s.label.trim());
    if (incomplete >= 0) { toast({ title: `Style ${incomplete + 1} needs both a name and a prompt`, variant: "destructive" }); return; }
    const clean = draft;
    if (!clean.length) { toast({ title: "Add at least one style with a prompt", variant: "destructive" }); return; }
    setSaving(true);
    try {
      await save(clean);
      toast({ title: "Enhancement prompts saved" });
    } catch (e: any) {
      toast({ title: "Save failed", description: e.message, variant: "destructive" });
    }
    setSaving(false);
  };

  if (loading) return <div className="p-6"><Loader2 className="h-5 w-5 animate-spin" /></div>;

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h2 className="text-lg font-bold text-foreground">Image styles</h2>
        <p className="text-xs text-muted-foreground">
          These styles appear in the enhancement dropdown after fetching product images. The first style is the default.
        </p>
      </div>
      {draft.map((s, i) => {
        const isBuiltIn = ENHANCE_STYLES.some((d) => d.id === s.id);
        return (
          <div key={s.id} className="rounded-xl border border-border bg-card p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input value={s.label} onChange={(e) => update(i, { label: e.target.value })}
                className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-secondary border border-border text-sm font-semibold text-foreground" />
              {i === 0 && <span className="text-[10px] font-bold uppercase text-primary">Default</span>}
              {i !== 0 && (
                <button type="button" onClick={() => setDraft((d) => [d[i], ...d.filter((_, x) => x !== i)])}
                  className="text-[11px] px-2 py-1.5 rounded-lg border border-border text-foreground">Make default</button>
              )}
              {isBuiltIn && (
                <button type="button" onClick={() => resetOne(i)} title="Reset to original"
                  className="p-2 rounded-lg border border-border text-muted-foreground"><RotateCcw className="h-3.5 w-3.5" /></button>
              )}
              <button type="button" onClick={() => setDraft((d) => d.filter((_, x) => x !== i))} title="Remove"
                className="p-2 rounded-lg border border-border text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            <textarea value={s.prompt} onChange={(e) => update(i, { prompt: e.target.value })} rows={5}
              className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground" />
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={addStyle}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm text-foreground">
          <Plus className="h-4 w-4" /> Add style
        </button>
        <button type="button" onClick={() => setDraft(ENHANCE_STYLES.map((s) => ({ ...s })))}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-sm text-foreground">
          <RotateCcw className="h-4 w-4" /> Restore all defaults
        </button>
        <button type="button" onClick={handleSave} disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
        </button>
      </div>
    </div>
  );
};

export default EnhancePromptsTab;
