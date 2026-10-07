import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight } from "lucide-react";
import aiBg from "@/assets/ai-discovery-bg.jpg";
import aiDiscoveryVideo from "@/assets/ai-discovery-curator-background.mp4";

const SUGGESTIONS = [
  "Moving into my first apartment",
  "Gifts for a new puppy",
  "Starting kindergarten",
  "Cozy winter home reset",
];

/**
 * Editorial AI discovery section that sits directly under the hero banner.
 * Sends the shopper straight into the full assistant at /ai?q=...
 */
const AiDiscoveryStrip = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  const go = (value: string) => {
    const v = value.trim();
    if (!v) return;
    navigate(`/ai?q=${encodeURIComponent(v)}`);
  };

  return (
    <section className="relative border-b border-border overflow-hidden">
      <img
        src={aiBg}
        alt=""
        aria-hidden="true"
        loading="lazy"
        width={1920}
        height={1088}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <video
        src={aiDiscoveryVideo}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster={aiBg}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-background/15" />
      <div className="absolute inset-0 bg-gradient-to-r from-background/80 via-background/55 to-background/5" />

      <div className="relative w-full px-6 md:px-12 py-8 md:py-12">
        <div className="grid md:grid-cols-[1.15fr_1fr] gap-7 md:gap-12 items-center max-w-5xl mx-auto">
          <div className="text-left">
            <p className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-[12px] font-extrabold uppercase tracking-[0.28em] text-accent-foreground shadow-warm">
              <Sparkles className="h-3.5 w-3.5" />
              A considered edit
            </p>
            <h2 className="mt-3 font-display text-[2rem] md:text-[2.75rem] font-bold leading-[1.05] text-foreground">
              Tell us the moment.
              <span className="block italic text-primary">We'll build the list.</span>
            </h2>
            <p className="mt-3 text-[15px] md:text-[17px] font-semibold text-foreground/80 max-w-xl leading-relaxed">
              Not keywords — context. Describe the move, the milestone or the mood, and we'll shape
              a shopping plan from our curated shelves.
            </p>


            <form
              onSubmit={(e) => {
                e.preventDefault();
                go(q);
              }}
              className="ai-discovery-input-glow ai-discovery-input-glow--home mt-4 relative max-w-md"
            >
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="I'm moving into my first apartment…"
                aria-label="Describe what you need"
                className="w-full rounded-full border border-border bg-card/95 backdrop-blur pl-5 pr-14 py-3.5 text-[15px] font-semibold placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary transition-shadow shadow-card hover:shadow-lg"
              />
              <button
                type="submit"
                aria-label="Start your shopping edit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:opacity-90 transition"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-3 flex flex-wrap gap-1.5 max-w-md">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => go(s)}
                    className="px-3.5 py-1.5 rounded-full border border-border bg-card/85 backdrop-blur text-[12px] font-semibold text-foreground/75 hover:bg-foreground hover:text-background hover:border-foreground transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden md:block">
            <div className="rounded-2xl border border-border bg-card/90 backdrop-blur-md p-5 shadow-card">
              <p className="text-[12px] font-bold uppercase tracking-[0.3em] text-muted-foreground">
                A sample plan
              </p>
              <div className="mt-3 space-y-2.5">
                {[
                  { n: "01", t: "The first-night kit", d: "Bedding, blackout curtains, a decent lamp." },
                  { n: "02", t: "Kitchen, minus the clutter", d: "Six pieces that cover ninety percent of meals." },
                  { n: "03", t: "Make it feel yours", d: "Warm light, texture, one thing on the wall." },
                ].map((row) => (
                  <div key={row.n} className="flex gap-3 border-b border-border/60 pb-2.5 last:border-0 last:pb-0">
                    <span className="font-display italic text-lg font-bold text-primary">{row.n}</span>
                    <div>
                      <p className="text-[15px] font-bold text-foreground leading-snug">{row.t}</p>
                      <p className="text-[13px] font-semibold text-muted-foreground mt-0.5 leading-snug">{row.d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};

export default AiDiscoveryStrip;
