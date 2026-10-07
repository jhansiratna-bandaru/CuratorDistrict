/**
 * BadgesEditor — used in ShopEditor. Curators can add badges from a store
 * dropdown (auto-fills the label and logo) or type a custom personal-store
 * badge. Stored as string[] in `subadmin_profiles.badges` — store badges use
 * the "brand:<id>" convention parsed by `src/lib/badgeBrands.ts`.
 */
import { useState } from "react";
import { X, Plus } from "lucide-react";
import { BADGE_BRANDS, logoFor, parseBadge } from "@/lib/badgeBrands";
import StorePicker, { Store } from "@/components/StorePicker";

export default function BadgesEditor({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [pickedBrand, setPickedBrand] = useState<string>("");
  const [custom, setCustom] = useState("");

  const stores: Store[] = BADGE_BRANDS.map((b) => ({
    id: b.id,
    name: b.name,
    website_url: `https://${b.domain}`,
  }));

  const addBrand = (id: string) => {
    if (!id) return;
    const key = `brand:${id}`;
    if (value.includes(key)) {
      setPickedBrand("");
      return;
    }
    onChange([...value, key]);
    setPickedBrand("");
  };

  const addCustom = () => {
    const t = custom.trim();
    if (!t) return;
    if (value.includes(t)) {
      setCustom("");
      return;
    }
    onChange([...value, t]);
    setCustom("");
  };

  const remove = (b: string) => onChange(value.filter((x) => x !== b));

  return (
    <div className="space-y-4">
      {/* Store dropdown */}
      <div>
        <p className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">
          Add from affiliate store
        </p>
        <StorePicker
          stores={stores}
          value={pickedBrand}
          onChange={addBrand}
          placeholder="Select store (Amazon, Walmart…) — logo auto-added"
        />
      </div>

      {/* Custom / personal store */}
      <div>
        <p className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">
          Personal store or custom tag
        </p>
        <div className="flex gap-2">
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
            placeholder="e.g. My Etsy Shop, Baby & Kids, Verified Reviewer"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/60"
          />
          <button
            type="button"
            onClick={addCustom}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
      </div>

      {/* Current badges */}
      <div>
        <p className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-2">
          Current badges
        </p>
        {value.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No badges yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {value.map((b) => {
              const { brand, text } = parseBadge(b);
              return (
                <span
                  key={b}
                  className="inline-flex items-center gap-2 pl-2 pr-1 py-1 rounded-full border border-border bg-card text-xs text-foreground/80"
                >
                  {brand ? (
                    <img
                      src={logoFor(brand.domain)}
                      alt=""
                      className="h-4 w-4 rounded-sm object-contain bg-white ring-1 ring-black/10"
                    />
                  ) : (
                    <span className="h-4 w-4 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[9px] font-bold">
                      {text.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span>{text}</span>
                  <button
                    type="button"
                    onClick={() => remove(b)}
                    className="h-5 w-5 flex items-center justify-center rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground"
                    aria-label={`Remove ${text}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
