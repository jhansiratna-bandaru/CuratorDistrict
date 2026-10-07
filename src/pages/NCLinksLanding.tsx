import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Link2,
  Sparkles,
  BarChart3,
  Smartphone,
  ShieldCheck,
  Zap,
  Instagram,
  ShoppingBag,
  Globe,
  MousePointerClick,
  Check,
} from "lucide-react";
import { Helmet } from "react-helmet-async";

/**
 * NCLinks — dedicated landing page for the deeplinking product.
 * Route: /nclinks  (also fits nclinks.nisiauradeals.com custom domain).
 * Editorial-luxury aesthetic aligned with Curator District.
 */
const NCLinksLanding = () => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let raf: number;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1600);
      setCount(Math.floor(p * 1_284_573));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Helmet>
        <title>NCLinks — Deeplinks that open the app, tracked and TOS-safe</title>
        <meta
          name="description"
          content="Short, tracked, app-opening deeplinks for Amazon and every major retailer. Built for creators, deal curators and affiliate marketers."
        />
        <link rel="canonical" href="https://nclinks.nisiauradeals.com/" />
        <meta property="og:title" content="NCLinks — App-opening deeplinks for creators" />
        <meta
          property="og:description"
          content="Tracked, app-opening affiliate deeplinks + link-in-bio + assisted product cards. One tool for every retailer."
        />
        <meta property="og:url" content="https://nclinks.nisiauradeals.com/" />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>

      {/* ─────────── NAV ─────────── */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-background/80 border-b border-border">
        <div className="container mx-auto px-6 md:px-10 h-16 flex items-center justify-between">
          <Link to="/nclinks" className="font-serif text-2xl tracking-tight">
            nc<em className="italic">links</em>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition">Features</a>
            <a href="#retailers" className="hover:text-foreground transition">Retailers</a>
            <a href="#how" className="hover:text-foreground transition">How it works</a>
            <a href="#pricing" className="hover:text-foreground transition">Pricing</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="hidden sm:inline text-[11px] uppercase tracking-[0.22em] text-foreground hover:opacity-70"
            >
              Log in
            </Link>
            <Link
              to="/signup"
              className="px-4 py-2 bg-foreground text-background text-[11px] uppercase tracking-[0.22em] font-medium hover:opacity-90"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* ─────────── HERO ─────────── */}
      <section className="hero-bg text-[hsl(var(--hero-ink))] relative overflow-hidden">
        <div className="container mx-auto px-6 md:px-10 pt-16 md:pt-24 pb-20 md:pb-28 relative">
          <div className="grid md:grid-cols-12 gap-10 items-center">
            {/* copy */}
            <div className="md:col-span-7">
              <p className="editorial-eyebrow text-[hsl(var(--hero-ink))]/60 mb-5 flex items-center gap-2">
                <Sparkles className="h-3 w-3" /> NCLinks — a Curator District product
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl lg:text-7xl leading-[1.02] tracking-tight">
                Links that <em className="italic">open the app.</em>
                <br />
                Not the browser.
              </h1>
              <p className="mt-6 text-base md:text-lg text-[hsl(var(--hero-ink))]/75 max-w-xl leading-relaxed">
                Short, tracked, app-opening affiliate deeplinks for Amazon, Flipkart, Meesho, Myntra, Walmart, Target — every major retailer. Built for deal curators, creators, and shops that live on Instagram.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <Link
                  to="/signup"
                  className="group inline-flex items-center gap-2 px-7 py-3.5 bg-[hsl(var(--hero-ink))] text-foreground text-[11px] uppercase tracking-[0.24em] font-medium hover:opacity-90 transition"
                >
                  Start free
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition" />
                </Link>
                <a
                  href="#how"
                  className="text-[11px] uppercase tracking-[0.24em] font-medium text-[hsl(var(--hero-ink))] border-b border-[hsl(var(--hero-ink))]/50 pb-1 hover:opacity-70"
                >
                  See how it works
                </a>
              </div>

              <p className="mt-5 text-[11px] uppercase tracking-[0.22em] text-[hsl(var(--hero-ink))]/55">
                Free plan — no card required · 100% TOS compliant
              </p>
            </div>

            {/* mock link card */}
            <div className="md:col-span-5 relative">
              <div className="relative mx-auto max-w-sm">
                <div className="absolute -inset-6 bg-[hsl(var(--accent))]/10 blur-3xl rounded-full pointer-events-none" />
                <div className="relative bg-[hsl(var(--hero-ink))] text-foreground p-6 shadow-elegant">
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-[hsl(var(--accent))]" />
                      <span className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
                        Live link
                      </span>
                    </div>
                    <span className="text-[10px] uppercase tracking-[0.22em] bg-[hsl(var(--deal-green))] text-[hsl(var(--deal-green-foreground))] px-2 py-1">
                      Tracked
                    </span>
                  </div>

                  <p className="font-mono text-sm text-foreground mb-1">
                    nclinks.co/<span className="text-[hsl(var(--accent))]">stanley-40oz</span>
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground truncate">
                    amazon.in/dp/B0C4M9V4Z?tag=ncdeals-21
                  </p>

                  <div className="mt-5 pt-5 border-t border-border/40 grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="font-serif text-2xl">1.2k</p>
                      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Clicks</p>
                    </div>
                    <div>
                      <p className="font-serif text-2xl text-[hsl(var(--accent))]">+41%</p>
                      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Conv.</p>
                    </div>
                    <div>
                      <p className="font-serif text-2xl">98%</p>
                      <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">App open</p>
                    </div>
                  </div>
                </div>

                {/* floating chips */}
                <div className="absolute -top-4 -left-4 bg-background text-foreground px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] shadow-card border border-border">
                  Opens Amazon app
                </div>
                <div className="absolute -bottom-4 -right-4 bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))] px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] shadow-warm">
                  TOS compliant
                </div>
              </div>
            </div>
          </div>

          {/* ticker stats */}
          <div className="mt-16 md:mt-24 grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-10 border-t border-[hsl(var(--hero-ink))]/15 pt-10">
            {[
              { n: count.toLocaleString(), l: "Clicks tracked" },
              { n: "48k+", l: "Deeplinks created" },
              { n: "12+", l: "Retailers supported" },
              { n: "100%", l: "Amazon TOS safe" },
            ].map((s) => (
              <div key={s.l}>
                <p className="font-serif text-3xl md:text-4xl text-[hsl(var(--hero-ink))]">{s.n}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.24em] text-[hsl(var(--hero-ink))]/55">
                  {s.l}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="pointer-events-none select-none absolute -right-6 -bottom-8 font-serif italic text-[22vw] leading-none text-[hsl(var(--hero-ink))]/[0.05]">
          nclinks
        </div>
      </section>

      {/* ─────────── FEATURES ─────────── */}
      <section id="features" className="py-20 md:py-28">
        <div className="container mx-auto px-6 md:px-10">
          <div className="max-w-2xl mb-14">
            <p className="editorial-eyebrow mb-4">One platform</p>
            <h2 className="font-serif text-4xl md:text-5xl leading-tight">
              Everything a deal curator needs, <em className="italic">in one link.</em>
            </h2>
            <p className="mt-4 text-muted-foreground max-w-lg">
              From the first tracked short link to a fully automated Instagram funnel — NCLinks quietly does the heavy lifting.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: Smartphone,
                t: "App-opening deeplinks",
                d: "Every short link opens the Amazon / Flipkart / Meesho app directly on mobile — proven to convert 30-45% higher than browser links.",
              },
              {
                icon: BarChart3,
                t: "Real-time click analytics",
                d: "Clicks, geography, device, referrer — all in a clean editorial dashboard. Know what your audience actually taps.",
              },
              {
                icon: ShieldCheck,
                t: "100% TOS compliant",
                d: "Built strictly within Amazon Associates + retailer affiliate program rules. Your commissions stay safe.",
              },
              {
                icon: Sparkles,
                t: "Assisted product cards",
                d: "Paste any product URL — NCLinks auto-fetches image, title, price, discount and rewrites the description in your voice.",
              },
              {
                icon: ShoppingBag,
                t: "Shoppable link in bio",
                d: "One curated storefront for Instagram, TikTok and YouTube. Drag-and-drop layout, auto-refreshed prices.",
              },
              {
                icon: Instagram,
                t: "Instagram DM automation",
                d: "Turn every 'price 👀' comment into an auto-DM'd tracked deeplink, 24/7. Never miss a warm buyer.",
              },
            ].map(({ icon: Icon, t, d }) => (
              <div
                key={t}
                className="group p-7 border border-border bg-card hover:shadow-card-hover transition-all"
              >
                <Icon className="h-6 w-6 text-[hsl(var(--accent))] mb-5" strokeWidth={1.4} />
                <h3 className="font-serif text-2xl mb-2">{t}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────── RETAILERS MARQUEE ─────────── */}
      <section id="retailers" className="py-20 md:py-24 bg-secondary/40 border-y border-border">
        <div className="container mx-auto px-6 md:px-10">
          <div className="max-w-2xl mb-10">
            <p className="editorial-eyebrow mb-3">Multi-retailer</p>
            <h2 className="font-serif text-4xl md:text-5xl leading-tight">
              Every affiliate program. <em className="italic">One tool.</em>
            </h2>
          </div>

          <div className="overflow-hidden -mx-6 md:-mx-10">
            <div className="flex gap-10 py-6 animate-[marquee_35s_linear_infinite] whitespace-nowrap">
              {[
                "Amazon","Flipkart","Meesho","Myntra","Ajio","Nykaa",
                "Walmart","Target","Best Buy","Home Depot","Lowe's","Sam's Club",
              ].concat([
                "Amazon","Flipkart","Meesho","Myntra","Ajio","Nykaa",
                "Walmart","Target","Best Buy","Home Depot","Lowe's","Sam's Club",
              ]).map((r, i) => (
                <span
                  key={i}
                  className="font-serif italic text-3xl md:text-5xl text-foreground/70"
                >
                  {r} <span className="text-[hsl(var(--accent))] not-italic">·</span>
                </span>
              ))}
            </div>
          </div>

          <p className="mt-6 text-sm text-muted-foreground max-w-xl">
            One link format, every store. Connect Impact / Amazon Associates once and every store you promote is tracked automatically.
          </p>
        </div>
      </section>

      {/* ─────────── HOW IT WORKS ─────────── */}
      <section id="how" className="py-20 md:py-28">
        <div className="container mx-auto px-6 md:px-10">
          <div className="max-w-2xl mb-14">
            <p className="editorial-eyebrow mb-3">Three quiet steps</p>
            <h2 className="font-serif text-4xl md:text-5xl leading-tight">
              From product URL to <em className="italic">tracked deeplink</em> in seconds.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8 md:gap-10">
            {[
              {
                n: "01",
                icon: Link2,
                t: "Paste any product URL",
                d: "Amazon, Flipkart, Myntra, Walmart — anything. NCLinks auto-detects the retailer and pulls image, price, title.",
              },
              {
                n: "02",
                icon: Zap,
                t: "We wrap it in a deeplink",
                d: "Your affiliate tag, an app-opening intent URL, and a short branded slug — generated instantly.",
              },
              {
                n: "03",
                icon: MousePointerClick,
                t: "Share. Track. Earn.",
                d: "Drop it in a caption, DM, bio or WhatsApp. Watch clicks + conversions roll in on your dashboard.",
              },
            ].map(({ n, icon: Icon, t, d }) => (
              <div key={n} className="relative">
                <p className="font-serif italic text-6xl text-[hsl(var(--accent))]/40 mb-4">{n}</p>
                <Icon className="h-5 w-5 mb-3 text-foreground" strokeWidth={1.4} />
                <h3 className="font-serif text-2xl mb-2">{t}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────── COMPARISON ─────────── */}
      <section className="py-20 md:py-24 bg-[hsl(var(--hero-bg))] text-[hsl(var(--hero-ink))]">
        <div className="container mx-auto px-6 md:px-10">
          <div className="max-w-2xl mb-12">
            <p className="editorial-eyebrow text-[hsl(var(--hero-ink))]/60 mb-3">Why NCLinks</p>
            <h2 className="font-serif text-4xl md:text-5xl leading-tight">
              Plain short links leak <em className="italic">40% of your clicks.</em>
            </h2>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-8 border border-[hsl(var(--hero-ink))]/15">
              <p className="text-[11px] uppercase tracking-[0.24em] text-[hsl(var(--hero-ink))]/50 mb-4">
                Ordinary bit.ly / raw affiliate link
              </p>
              <ul className="space-y-3 text-sm text-[hsl(var(--hero-ink))]/75">
                {[
                  "Opens mobile web — slow, high bounce",
                  "No app handoff = lost commissions",
                  "No analytics on device, geography, source",
                  "Ugly, untrusted, easy to strip",
                ].map((x) => (
                  <li key={x} className="flex items-start gap-2">
                    <span className="text-[hsl(var(--deal-red))] mt-1">✕</span> {x}
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-8 border border-[hsl(var(--accent))]/60 bg-[hsl(var(--hero-bg-2))] shadow-warm">
              <p className="text-[11px] uppercase tracking-[0.24em] text-[hsl(var(--accent-glow))] mb-4">
                NCLinks deeplink
              </p>
              <ul className="space-y-3 text-sm text-[hsl(var(--hero-ink))]">
                {[
                  "Opens the retailer's native app instantly",
                  "Your affiliate tag preserved on every hop",
                  "Live clicks, conversions, geography, device",
                  "Branded slug like nclinks.co/your-deal",
                ].map((x) => (
                  <li key={x} className="flex items-start gap-2">
                    <Check className="h-4 w-4 mt-0.5 text-[hsl(var(--accent-glow))]" /> {x}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────── PRICING ─────────── */}
      <section id="pricing" className="py-20 md:py-28">
        <div className="container mx-auto px-6 md:px-10">
          <div className="max-w-2xl mb-14 text-center mx-auto">
            <p className="editorial-eyebrow mb-3">Pricing</p>
            <h2 className="font-serif text-4xl md:text-5xl leading-tight">
              Start free. <em className="italic">Upgrade when you scale.</em>
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {[
              {
                name: "Starter",
                price: "Free",
                sub: "Forever",
                feats: ["Up to 100 deeplinks", "Basic click analytics", "1 retailer affiliate ID", "NCLinks branded slug"],
                cta: "Start free",
                highlight: false,
              },
              {
                name: "Creator",
                price: "₹499",
                sub: "per month",
                feats: ["Unlimited deeplinks", "Full analytics + exports", "All retailers", "Custom short domain", "Assisted product cards"],
                cta: "Go Creator",
                highlight: true,
              },
              {
                name: "Studio",
                price: "Custom",
                sub: "Talk to us",
                feats: ["Team seats", "API access", "IG DM automation", "Priority support", "White-label options"],
                cta: "Contact sales",
                highlight: false,
              },
            ].map((p) => (
              <div
                key={p.name}
                className={`p-8 border ${
                  p.highlight
                    ? "border-foreground bg-foreground text-background shadow-elegant"
                    : "border-border bg-card"
                }`}
              >
                <p className="text-[11px] uppercase tracking-[0.24em] opacity-70">{p.name}</p>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-serif text-5xl">{p.price}</span>
                  <span className="text-xs opacity-60">{p.sub}</span>
                </div>
                <ul className="mt-6 space-y-3 text-sm">
                  {p.feats.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-4 w-4 mt-0.5 shrink-0 opacity-80" /> {f}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/signup"
                  className={`mt-8 block text-center px-6 py-3 text-[11px] uppercase tracking-[0.24em] font-medium transition ${
                    p.highlight
                      ? "bg-background text-foreground hover:opacity-90"
                      : "border border-foreground hover:bg-foreground hover:text-background"
                  }`}
                >
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────── CTA ─────────── */}
      <section className="py-24 md:py-32 bg-[hsl(var(--hero-bg))] text-[hsl(var(--hero-ink))] relative overflow-hidden">
        <div className="container mx-auto px-6 md:px-10 text-center max-w-3xl relative">
          <Globe className="h-10 w-10 mx-auto mb-6 text-[hsl(var(--accent-glow))]" strokeWidth={1.2} />
          <h2 className="font-serif text-4xl md:text-6xl leading-tight">
            Your next click <em className="italic">deserves the app.</em>
          </h2>
          <p className="mt-5 text-[hsl(var(--hero-ink))]/70 max-w-xl mx-auto">
            Join thousands of curators sending smarter links every day. Free forever plan. Two-minute setup.
          </p>
          <Link
            to="/signup"
            className="inline-flex items-center gap-2 mt-10 px-10 py-4 bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))] text-[11px] uppercase tracking-[0.24em] font-medium hover:opacity-90 transition"
          >
            Create your first deeplink <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="pointer-events-none select-none absolute -left-6 -bottom-10 font-serif italic text-[22vw] leading-none text-[hsl(var(--hero-ink))]/[0.05]">
          nclinks
        </div>
      </section>

      {/* ─────────── FOOTER ─────────── */}
      <footer className="border-t border-border py-12">
        <div className="container mx-auto px-6 md:px-10 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="font-serif text-xl">
            nc<em className="italic">links</em>{" "}
            <span className="text-xs uppercase tracking-[0.24em] text-muted-foreground ml-2">
              by Curator District
            </span>
          </p>
          <p className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">
            © {new Date().getFullYear()} Curator District — All rights reserved
          </p>
          <div className="flex items-center gap-6 text-[11px] uppercase tracking-[0.24em]">
            <Link to="/" className="hover:opacity-70">Deals</Link>
            <Link to="/login" className="hover:opacity-70">Log in</Link>
            <Link to="/signup" className="hover:opacity-70">Sign up</Link>
          </div>
        </div>
      </footer>

      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
};

export default NCLinksLanding;
