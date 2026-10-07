import { Chrome, Download } from "lucide-react";

/**
 * Home page CTA to install the Curator District Chrome extension.
 * Downloads /nisilinks-extension.zip via fetch+blob (auth-safe in preview).
 */
const ExtensionCTA = () => {
  const download = () => {
    fetch("/nisilinks-extension.zip")
      .then((res) => {
        if (!res.ok) throw new Error(`Download failed: ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "nisilinks-extension.zip";
        a.click();
        URL.revokeObjectURL(a.href);
      })
      .catch((err) => alert(err.message));
  };

  return (
    <section className="bg-foreground py-8 text-background md:py-10">
      <div className="container mx-auto grid max-w-6xl items-center gap-7 px-6 md:grid-cols-[1.35fr_0.65fr] md:gap-10 md:px-10">
        <div>
          <p className="editorial-eyebrow text-background/70 mb-3">
            The Curator Toolbelt
          </p>
          <h2 className="font-display text-2xl leading-[1.02] tracking-tight md:text-3xl">
            Turn any tab into a <em className="italic font-normal">drop</em>.
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-background/70">
            Install the Chrome extension. One click imports any Amazon page into your shop — affiliate tag baked in.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={download}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-background text-foreground text-[11px] uppercase tracking-[0.22em] font-semibold hover:opacity-90 transition"
            >
              <Download className="h-3.5 w-3.5" />
              Download extension
            </button>
            <span className="text-[10px] uppercase tracking-[0.22em] text-background/60">
              Chrome · Edge · Brave
            </span>
          </div>
        </div>

        <div className="relative aspect-[16/9] w-full max-w-sm justify-self-end overflow-hidden rounded-lg border border-background/15 bg-background/5">
          <div className="absolute inset-0 flex items-center justify-center">
            <Chrome className="h-16 w-16 text-background/25 md:h-20 md:w-20" strokeWidth={0.75} />
          </div>
          <div className="absolute inset-x-0 bottom-0 p-4">
            <p className="font-display text-sm italic leading-snug text-background md:text-base">
              "Import, rewrite, publish. Ninety seconds."
            </p>
            <p className="mt-1.5 text-[10px] uppercase tracking-[0.22em] text-background/50">
              Curator District Importer · v1.6
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ExtensionCTA;

