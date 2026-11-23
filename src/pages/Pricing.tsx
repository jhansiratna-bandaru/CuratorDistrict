import { Link } from "react-router-dom";
import { Check, X, Star, Link2, Zap, Tags, BarChart3, Puzzle, Sparkles, Video, Image as ImageIcon, Share2, Store, ShieldCheck } from "lucide-react";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import SideMenu from "@/components/SideMenu";
import { Helmet } from "react-helmet-async";

type Tier = "free" | "pro" | "enterprise";
type Row = { icon: any; label: string; desc: string; plans: Record<Tier, boolean> };

const rows: Row[] = [
  { icon: Link2, label: "Unlimited Deep Linking", desc: "Turn any product URL into a trackable affiliate deep link.", plans: { free: true, pro: true, enterprise: true } },
  { icon: Zap, label: "Beautiful Short Links", desc: "Branded short links with previews for every share.", plans: { free: true, pro: true, enterprise: true } },
  { icon: Tags, label: "Multiple Affiliate Tags", desc: "Assign tags per curator, per campaign, per platform.", plans: { free: true, pro: true, enterprise: true } },
  { icon: Puzzle, label: "Chrome Extension", desc: "One-click product capture from Amazon into your shop.", plans: { free: true, pro: true, enterprise: true } },
  { icon: Store, label: "Curator Subshops", desc: "Your own storefront at /shop/your-name.", plans: { free: true, pro: true, enterprise: true } },
  { icon: BarChart3, label: "In-depth Analytics", desc: "Clicks, geo, top products, conversion trends.", plans: { free: false, pro: true, enterprise: true } },
  { icon: Sparkles, label: "Assisted Social Posts", desc: "Draft captions, hooks & carousels in moments.", plans: { free: false, pro: true, enterprise: true } },
  { icon: Video, label: "Video / Reel Creation", desc: "Cinematic product reels and stories in one click.", plans: { free: false, pro: true, enterprise: true } },
  { icon: ImageIcon, label: "Image Enhancement", desc: "Studio-grade product photography from any image.", plans: { free: false, pro: true, enterprise: true } },
  { icon: Share2, label: "Pinterest & Instagram Auto-Push", desc: "Schedule and publish across social platforms.", plans: { free: false, pro: true, enterprise: true } },
  { icon: ShieldCheck, label: "Priority Support & SLAs", desc: "Dedicated success manager and uptime SLAs.", plans: { free: false, pro: false, enterprise: true } },
];

const Cell = ({ ok }: { ok: boolean }) =>
  ok ? (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
      <Check className="h-4 w-4" strokeWidth={3} />
    </span>
  ) : (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <X className="h-4 w-4" />
    </span>
  );

const Pricing = () => {
  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0 bg-background">
      <Helmet>
        <title>Pricing | Curator District</title>
        <meta name="description" content="Start free on Curator District. Upgrade to Pro for assisted social posts, reels and analytics." />
      </Helmet>
      <SideMenu />
      <BrandHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="hero-bg text-[hsl(var(--hero-ink))] py-16 md:py-24">
          <div className="container mx-auto px-6 md:px-10 text-center max-w-3xl">
            <p className="editorial-eyebrow text-[hsl(var(--hero-ink))]/60 mb-4">Pricing</p>
            <h1 className="font-serif text-4xl md:text-6xl leading-[1.05]">
              Simple pricing. <em className="italic">Serious</em> tools.
            </h1>
            <p className="mt-5 text-base text-[hsl(var(--hero-ink))]/75">
              Start free with unlimited deep links and the Chrome extension. Upgrade when you want assisted social posts, reels and analytics.
            </p>
          </div>
        </section>

        {/* Plan cards + feature table */}
        <section className="py-16 md:py-24">
          <div className="container mx-auto px-4 md:px-8 max-w-6xl">
            {/* Plan headers */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 md:gap-4 items-end mb-10">
              <div className="hidden md:block" />

              {/* Free */}
              <div className="rounded-2xl border border-border bg-card p-6 text-center">
                <h3 className="font-serif text-2xl mb-2">Free Plan</h3>
                <p className="price-typography text-4xl font-bold">$0<span className="text-base font-normal text-muted-foreground">/month</span></p>
                <p className="text-sm text-muted-foreground mt-2">Perfect for getting started</p>
                <Link to="/signup" className="mt-5 inline-block w-full border border-foreground py-2.5 text-[11px] uppercase tracking-[0.22em] hover:bg-foreground hover:text-background transition">
                  Get Started
                </Link>
              </div>

              {/* Pro — most popular */}
              <div className="relative rounded-2xl border-2 border-foreground bg-card p-6 text-center shadow-xl md:-translate-y-3">
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] uppercase tracking-[0.18em] bg-gradient-to-r from-fuchsia-500 to-indigo-500 text-white">
                  <Star className="h-3 w-3 fill-current" /> Most Popular
                </span>
                <h3 className="font-serif text-2xl mb-2">Pro Plan</h3>
                <p className="price-typography text-4xl font-bold">$20<span className="text-base font-normal text-muted-foreground">/month</span></p>
                <p className="text-xs text-muted-foreground mt-2">+ usage-based content credits</p>
                <Link to="/signup" className="mt-5 inline-block w-full py-2.5 text-[11px] uppercase tracking-[0.22em] text-white bg-gradient-to-r from-fuchsia-500 to-indigo-500 hover:opacity-90 transition rounded">
                  Try Pro Free
                </Link>
              </div>

              {/* Enterprise */}
              <div className="rounded-2xl border border-border bg-card p-6 text-center">
                <h3 className="font-serif text-2xl mb-2">Enterprise</h3>
                <p className="price-typography text-4xl font-bold">
                  <span className="text-base font-normal text-muted-foreground">Starting at </span>$99<span className="text-base font-normal text-muted-foreground">/mo</span>
                </p>
                <p className="text-sm text-muted-foreground mt-2">For the largest curators</p>
                <a href="mailto:hello@nisilinks.com" className="mt-5 inline-block w-full bg-foreground text-background py-2.5 text-[11px] uppercase tracking-[0.22em] hover:opacity-90 transition">
                  Contact Us
                </a>
              </div>
            </div>

            {/* Features table */}
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="hidden md:grid grid-cols-4 gap-4 px-6 py-4 border-b border-border bg-secondary/40">
                <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Features</p>
                <p className="text-center text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Free</p>
                <p className="text-center text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Pro</p>
                <p className="text-center text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Enterprise</p>
              </div>

              {rows.map((r, i) => {
                const Icon = r.icon;
                return (
                  <div
                    key={r.label}
                    className={`grid grid-cols-2 md:grid-cols-4 gap-4 items-center px-4 md:px-6 py-5 ${i !== rows.length - 1 ? "border-b border-border/60" : ""}`}
                  >
                    <div className="col-span-2 md:col-span-1 flex items-start gap-3">
                      <span className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-foreground/80 shrink-0">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="text-sm font-medium text-foreground">{r.label}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{r.desc}</p>
                      </div>
                    </div>
                    <div className="flex md:justify-center items-center gap-2">
                      <span className="md:hidden text-[10px] uppercase tracking-widest text-muted-foreground w-14">Free</span>
                      <Cell ok={r.plans.free} />
                    </div>
                    <div className="flex md:justify-center items-center gap-2">
                      <span className="md:hidden text-[10px] uppercase tracking-widest text-muted-foreground w-14">Pro</span>
                      <Cell ok={r.plans.pro} />
                    </div>
                    <div className="flex md:justify-center items-center gap-2">
                      <span className="md:hidden text-[10px] uppercase tracking-widest text-muted-foreground w-14">Ent.</span>
                      <Cell ok={r.plans.enterprise} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* FAQ / closing */}
            <div className="mt-16 text-center max-w-2xl mx-auto">
              <h2 className="font-serif text-3xl md:text-4xl">Not sure which plan fits?</h2>
              <p className="mt-4 text-muted-foreground">
                Start on Free — you can upgrade anytime. Pro unlocks assisted social posts, cinematic reels and full analytics.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link to="/signup" className="px-6 py-3 bg-foreground text-background text-[11px] uppercase tracking-[0.22em] hover:opacity-90">
                  Start Free
                </Link>
                <Link to="/curators/apply" className="px-6 py-3 border border-foreground text-[11px] uppercase tracking-[0.22em] hover:bg-foreground hover:text-background transition">
                  Apply as Curator
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <MobileBottomNav />
    </div>
  );
};

export default Pricing;
