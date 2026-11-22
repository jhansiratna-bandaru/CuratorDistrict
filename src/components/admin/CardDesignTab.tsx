import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save, RotateCcw, LayoutGrid } from "lucide-react";
import {
  CARD_CONFIG_KEY,
  DEFAULT_CARD_CONFIG,
  parseCardConfig,
  type CardConfig,
  type CardRatio,
  type CardStyle,
} from "@/lib/cardConfig";

const Toggle = ({
  label,
  hint,
  checked,
  onChange,
}: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <div className="flex items-center justify-between gap-3 py-2.5 border-b border-border last:border-0">
    <div className="min-w-0">
      <p className="text-sm font-medium text-foreground">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground mt-0.5">{hint}</p>}
    </div>
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className={`w-11 h-6 rounded-full relative shrink-0 transition-colors ${checked ? "bg-primary" : "bg-secondary border border-border"}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-background shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
    </button>
  </div>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="bg-card border border-border rounded-2xl p-5">
    <h3 className="text-sm font-semibold text-foreground mb-2">{title}</h3>
    {children}
  </div>
);

const CardDesignTab = () => {
  const [cfg, setCfg] = useState<CardConfig>(DEFAULT_CARD_CONFIG);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const qc = useQueryClient();

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("admin_settings")
        .select("value")
        .eq("key", CARD_CONFIG_KEY)
        .maybeSingle();
      // Never let a failed read show defaults that would overwrite the saved design.
      if (error) { setLoadError(error.message); return; }
      setCfg(parseCardConfig(data?.value));
      setLoaded(true);
    })();
  }, []);

  const set = <K extends keyof CardConfig>(k: K, v: CardConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("admin_settings")
      .upsert({ key: CARD_CONFIG_KEY, value: JSON.stringify(cfg) }, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["card-config"] });
    toast.success("Card design saved — applied to all product tiles");
  };

  const reset = () => setCfg(DEFAULT_CARD_CONFIG);

  const ratios: { v: CardRatio; l: string }[] = [
    { v: "4/5", l: "Portrait 4:5" },
    { v: "1/1", l: "Square 1:1" },
    { v: "3/4", l: "Tall 3:4" },
    { v: "16/9", l: "Wide 16:9" },
  ];
  const styles: { v: CardStyle; l: string }[] = [
    { v: "flat", l: "Flat (editorial)" },
    { v: "bordered", l: "Bordered" },
    { v: "shadow", l: "Elevated card" },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <LayoutGrid className="h-4 w-4" /> Card design
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Choose what appears on product tiles across the site and how they look. These settings apply globally.
        </p>
      </div>
      {loadError && <p className="admin-alert">Couldn't load the saved design ({loadError}). Reload the page before saving.</p>}

      <Section title="What to show on a tile">
        <Toggle label="Brand label / logo" checked={cfg.showBrand} onChange={(v) => set("showBrand", v)} />
        <Toggle label="Product title" checked={cfg.showTitle} onChange={(v) => set("showTitle", v)} />
        <Toggle label="Curator byline" hint="“curated by …” under the title" checked={cfg.showCurator} onChange={(v) => set("showCurator", v)} />
        <Toggle label="Price" checked={cfg.showPrice} onChange={(v) => set("showPrice", v)} />
        <Toggle label="Struck-through original price" checked={cfg.showOriginalPrice} onChange={(v) => set("showOriginalPrice", v)} />
        <Toggle label="Discount badge" checked={cfg.showDiscountBadge} onChange={(v) => set("showDiscountBadge", v)} />
        <Toggle label="“New” badge" checked={cfg.showNewBadge} onChange={(v) => set("showNewBadge", v)} />
        <Toggle label="Rating & reviews" checked={cfg.showRating} onChange={(v) => set("showRating", v)} />
        <Toggle label="Wishlist heart" checked={cfg.showWishlist} onChange={(v) => set("showWishlist", v)} />
        <Toggle label="Likes" checked={cfg.showLikes} onChange={(v) => set("showLikes", v)} />
        <Toggle label="Comments" checked={cfg.showComments} onChange={(v) => set("showComments", v)} />
        <Toggle label="Share button" checked={cfg.showShare} onChange={(v) => set("showShare", v)} />
        <Toggle label="Try On / View in Room button" hint="Can still be turned off per product in Products" checked={cfg.showVisualize} onChange={(v) => set("showVisualize", v)} />
        <Toggle label="Hover button on image (desktop)" checked={cfg.showHoverCta} onChange={(v) => set("showHoverCta", v)} />
        <Toggle label="Button under tile (mobile)" checked={cfg.showMobileCta} onChange={(v) => set("showMobileCta", v)} />
      </Section>

      <Section title="Look & feel">
        <div className="space-y-4 pt-1">
          <div>
            <label className="text-sm font-medium text-foreground">Image shape</label>
            <select
              value={cfg.imageRatio}
              onChange={(e) => set("imageRatio", e.target.value as CardRatio)}
              className="w-full sm:w-64 mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
            >
              {ratios.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-foreground">Tile style</label>
            <select
              value={cfg.cardStyle}
              onChange={(e) => set("cardStyle", e.target.value as CardStyle)}
              className="w-full sm:w-64 mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
            >
              {styles.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
            </select>
          </div>

          <div>
            <label className="text-sm font-medium text-foreground">Corner rounding: {cfg.cornerRadius}px</label>
            <input
              type="range" min={0} max={28} step={2} value={cfg.cornerRadius}
              onChange={(e) => set("cornerRadius", Number(e.target.value))}
              className="w-full sm:w-64 mt-2 accent-primary block"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-foreground">Title lines before trimming</label>
            <select
              value={cfg.titleLines}
              onChange={(e) => set("titleLines", Number(e.target.value) as 1 | 2 | 3)}
              className="w-full sm:w-40 mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
            >
              <option value={1}>1 line</option>
              <option value={2}>2 lines</option>
              <option value={3}>3 lines</option>
            </select>
          </div>

          <Toggle label="Zoom image on hover" checked={cfg.imageZoomOnHover} onChange={(v) => set("imageZoomOnHover", v)} />

          <div className="flex flex-wrap gap-5">
            <div>
              <label className="text-sm font-medium text-foreground block">Badge background</label>
              <input type="color" value={cfg.badgeBg} onChange={(e) => set("badgeBg", e.target.value)}
                className="mt-1 h-10 w-20 rounded-lg bg-secondary border border-border" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground block">Badge text</label>
              <input type="color" value={cfg.badgeText} onChange={(e) => set("badgeText", e.target.value)}
                className="mt-1 h-10 w-20 rounded-lg bg-secondary border border-border" />
            </div>
          </div>
        </div>
      </Section>

      <Section title="Button labels">
        <div className="grid sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="text-sm font-medium text-foreground">Affiliate products</label>
            <input value={cfg.ctaLabelAffiliate} onChange={(e) => set("ctaLabelAffiliate", e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground" />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground">Own-store products</label>
            <input value={cfg.ctaLabelOwn} onChange={(e) => set("ctaLabelOwn", e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground" />
          </div>
        </div>
      </Section>

      <div className="flex gap-2">
        <button onClick={save} disabled={saving || !loaded}
          className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50">
          <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save design"}
        </button>
        <button onClick={reset}
          className="inline-flex items-center gap-2 bg-secondary text-foreground px-4 py-2.5 rounded-xl text-sm font-semibold border border-border hover:bg-secondary/70">
          <RotateCcw className="h-4 w-4" /> Reset to default
        </button>
      </div>
    </div>
  );
};

export default CardDesignTab;
