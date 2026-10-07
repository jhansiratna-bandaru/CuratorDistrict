/**
 * StorePicker — dropdown of affiliate platforms rendered with brand logos.
 * Uses Google's favicon service so it works for any platform without shipping
 * logo assets. Falls back to the first letter in a coloured circle.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";

export type Store = { id: string; name: string; website_url?: string | null };

const domainOf = (url?: string | null) => {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const LogoDot = ({ store, size = 20 }: { store: Store; size?: number }) => {
  const d = domainOf(store.website_url);
  const [errored, setErrored] = useState(false);
  if (d && !errored) {
    return (
      <img
        src={`https://www.google.com/s2/favicons?domain=${d}&sz=64`}
        alt=""
        onError={() => setErrored(true)}
        style={{ width: size, height: size }}
        className="rounded-sm object-contain bg-white ring-1 ring-black/10"
      />
    );
  }
  return (
    <span
      style={{ width: size, height: size }}
      className="rounded-full bg-secondary text-foreground/70 flex items-center justify-center text-[10px] font-bold uppercase"
    >
      {store.name.charAt(0)}
    </span>
  );
};

export default function StorePicker({
  stores,
  value,
  onChange,
  placeholder = "Select store",
  className = "",
}: {
  stores: Store[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = stores.find((s) => s.id === value);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
      >
        {selected ? (
          <>
            <LogoDot store={selected} />
            <span className="flex-1 text-left">{selected.name}</span>
          </>
        ) : (
          <span className="flex-1 text-left text-muted-foreground">{placeholder}</span>
        )}
        <ChevronDown className="h-4 w-4 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute z-50 mt-2 w-full max-h-72 overflow-y-auto rounded-xl border border-border bg-popover shadow-2xl py-1.5">
          {stores.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                onChange(s.id);
                setOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-secondary text-sm text-foreground"
            >
              <LogoDot store={s} />
              <span className="flex-1 text-left">{s.name}</span>
              <span className="text-[10px] text-muted-foreground truncate max-w-[120px]">
                {domainOf(s.website_url)}
              </span>
              {value === s.id && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
