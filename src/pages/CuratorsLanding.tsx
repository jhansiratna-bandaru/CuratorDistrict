import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  Store, Users, Megaphone, Percent, CalendarHeart, Crown, ArrowRight, Check, Sparkles,
  Scissors, ShoppingBag, Instagram, Package, Gift, BookOpen,
} from "lucide-react";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import RotatingBanner from "@/components/RotatingBanner";
import banner1 from "@/assets/curator-banner-1.jpg";
import banner2 from "@/assets/curator-banner-2.jpg";
import banner3 from "@/assets/curator-banner-3.jpg";
import { APPLICATION_REPLY_TIME, PRO_PLAN_PRICE, SELLER_FEES } from "@/lib/sellerInfo";

const BANNERS = [banner1, banner2, banner3];

const BENEFITS = [
  { icon: Store, title: "Free shop setup", body: "Your own storefront at curatordistrict.com/shop/yourname — live in minutes, no code, no hosting bills." },
  {
    icon: Percent,
    title: SELLER_FEES.commission ? `${SELLER_FEES.commission} commission` : "Keep more of every sale",
    body: "No paid plan needed to start selling or curating. Every fee is listed below.",
  },
  { icon: Users, title: "Social curator network", body: "Join groups, chat and collaborate with sellers and creators who share your niche." },
  { icon: CalendarHeart, title: "Networking events", body: "Live shopping shows, collab drops and curator meet-ups to grow your audience together." },
  { icon: Crown, title: "Lifelong influencer perks", body: "Founding curators keep their perks for life — priority placement, badges and early features." },
  { icon: Megaphone, title: "Built-in promotion", body: "Every product gets found inside Curator District. Pro adds AI posts, carousels and reels." },
];

const WHO = [
  { icon: Scissors, label: "Handmade sellers" },
  { icon: ShoppingBag, label: "Boutique owners" },
  { icon: Package, label: "Etsy & Shopify sellers" },
  { icon: Instagram, label: "Influencers" },
  { icon: Sparkles, label: "Niche creators" },
];

const STEPS = [
  ["Apply in 2 minutes", "Tell us about you and what you sell or curate."],
  ["We set you up", "We personally help you create your shop — no complicated setup."],
  ["Add your products", "Import from Amazon, your own stock, or made-to-order items."],
  ["Grow together", "Promote with AI content, go live, and join the curator community."],
];

const FAQ = [
  ["Is it really free?", "Yes. Opening and running your shop costs nothing to start."],
  ["Do I need my own products?", "No. You can sell your own products, curate affiliate finds, or both."],
  ["I already sell on Etsy or Shopify — can I join?", "Absolutely. Curator District adds a new audience and community on top of your existing store."],
  ["How long does setup take?", `We reply to applications within ${APPLICATION_REPLY_TIME}. Once you're approved, most shops are ready the same day.`],
];

// Rows with no value yet stay hidden (see SELLER_FEES in src/lib/sellerInfo.ts).
const COST_ROWS: [string, string | null][] = [
  ["Opening your shop", "Free"],
  ["Commission on your sales", SELLER_FEES.commission],
  ["Card processing", SELLER_FEES.cardProcessing],
  ["Pro tools", `${PRO_PLAN_PRICE} if you want them. You never need Pro to sell.`],
];
const COSTS = COST_ROWS.filter((row): row is [string, string] => Boolean(row[1]));

export default function CuratorsLanding() {
  return (
    <div className="min-h-screen flex flex-col bg-background pb-16 md:pb-0">
      <Helmet>
        <title>Open your shop for free | Curator District</title>
        <meta name="description" content="Open a free shop on Curator District. Sell your own products, share finds you love, and grow with a community of independent sellers." />
      </Helmet>
      <BrandHeader />
      <main className="flex-1">
        <RotatingBanner images={BANNERS} className="border-b border-border">
          <div className="container mx-auto px-5 md:px-10 py-16 md:py-28 max-w-5xl">
            <p className="editorial-eyebrow text-muted-foreground mb-5 flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5" /> For creators, boutiques & curators
            </p>
            <h1 className="font-display text-4xl md:text-7xl leading-[1.02] text-foreground max-w-4xl">
              Open your shop <em className="italic">for free.</em>
            </h1>
            <p className="mt-6 text-base md:text-lg text-muted-foreground max-w-2xl">
              Curator District is a digital shopping mall for independent creators, boutique owners, and product curators.
              Open your shop for free, connect with a community of similar sellers, promote your products, and grow
              together — with no complicated setup.
            </p>
            <div className="mt-9 flex flex-col sm:flex-row gap-3">
              <Link to="/curators/apply" className="inline-flex items-center justify-center gap-2 px-9 py-4 rounded-full bg-primary text-primary-foreground text-[11px] uppercase tracking-[0.22em] font-semibold hover:opacity-90 transition">
                Open my free shop <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/curators/guides" className="inline-flex items-center justify-center gap-2 px-9 py-4 rounded-full border border-foreground text-foreground text-[11px] uppercase tracking-[0.22em] font-semibold hover:bg-foreground hover:text-background transition">
                <BookOpen className="h-4 w-4" /> Free seller guides
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
              {["No setup fees", "No code", "Personal onboarding"].map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-primary" /> {t}</li>
              ))}
            </ul>
          </div>
        </RotatingBanner>

        <section className="border-b border-border bg-secondary/40">
          <div className="container mx-auto px-5 md:px-10 py-8 flex flex-wrap items-center justify-center gap-3">
            <span className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground mr-2">Made for</span>
            {WHO.map(({ icon: Icon, label }) => (
              <span key={label} className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border bg-background text-xs text-foreground">
                <Icon className="h-3.5 w-3.5 text-primary" /> {label}
              </span>
            ))}
          </div>
        </section>

        <section className="py-16 md:py-24">
          <div className="container mx-auto px-5 md:px-10 max-w-6xl">
            <p className="editorial-eyebrow text-muted-foreground mb-3">Why Curator District</p>
            <h2 className="font-display text-3xl md:text-5xl text-foreground leading-tight max-w-3xl">Everything you need to sell — and people to grow with.</h2>
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-border border border-border">
              {BENEFITS.map(({ icon: Icon, title, body }) => (
                <div key={title} className="bg-background p-7">
                  <Icon className="h-6 w-6 text-primary" />
                  <h3 className="mt-5 font-display text-xl text-foreground">{title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="pb-16 md:pb-24">
          <div className="container mx-auto px-5 md:px-10 max-w-3xl">
            <p className="editorial-eyebrow text-muted-foreground mb-3">What it costs</p>
            <h2 className="font-display text-3xl md:text-4xl text-foreground">No surprises.</h2>
            <dl className="mt-8 divide-y divide-border border-y border-border text-sm">
              {COSTS.map(([label, value]) => (
                <div key={label} className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 py-4">
                  <dt className="font-semibold text-foreground">{label}</dt>
                  <dd className="text-muted-foreground sm:text-right">{value}</dd>
                </div>
              ))}
            </dl>
            <Link to="/pricing" className="mt-5 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-foreground hover:underline underline-offset-4">
              See every plan <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <section className="py-16 md:py-24 bg-secondary/40 border-y border-border">
          <div className="container mx-auto px-5 md:px-10 max-w-6xl">
            <h2 className="font-display text-3xl md:text-5xl text-foreground">From interest to open shop in four steps.</h2>
            <ol className="mt-12 grid grid-cols-1 md:grid-cols-4 gap-6">
              {STEPS.map(([t, b], i) => (
                <li key={t} className="border-t-2 border-foreground pt-5">
                  <span className="font-display text-3xl text-primary tabular-nums">0{i + 1}</span>
                  <h3 className="mt-3 font-semibold text-foreground">{t}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{b}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="py-16 md:py-24">
          <div className="container mx-auto px-5 md:px-10 max-w-6xl grid md:grid-cols-2 gap-6">
            <Link to="/curators/ambassadors" className="group border border-border rounded-3xl p-8 bg-card hover:border-foreground transition">
              <Gift className="h-7 w-7 text-primary" />
              <h3 className="mt-5 font-display text-2xl text-foreground">Curator Ambassador Program</h3>
              <p className="mt-2 text-sm text-muted-foreground">Invite sellers and creators you know. Earn rewards for every shop that opens through your link.</p>
              <span className="mt-6 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-foreground">Become an ambassador <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" /></span>
            </Link>
            <Link to="/curators/guides" className="group border border-border rounded-3xl p-8 bg-card hover:border-foreground transition">
              <BookOpen className="h-7 w-7 text-primary" />
              <h3 className="mt-5 font-display text-2xl text-foreground">Free seller guides</h3>
              <p className="mt-2 text-sm text-muted-foreground">"How to Start Selling Online" and "30 Products You Can Curate Today" — free, instant access.</p>
              <span className="mt-6 inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-foreground">Get the guides <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition" /></span>
            </Link>
          </div>
        </section>

        <section className="pb-16 md:pb-24">
          <div className="container mx-auto px-5 md:px-10 max-w-3xl">
            <h2 className="font-display text-3xl md:text-4xl text-foreground">Questions</h2>
            <div className="mt-8 divide-y divide-border border-y border-border">
              {FAQ.map(([q, a]) => (
                <details key={q} className="py-5 group">
                  <summary className="cursor-pointer font-semibold text-foreground list-none flex justify-between">{q}<span className="text-muted-foreground group-open:rotate-45 transition">+</span></summary>
                  <p className="mt-2 text-sm text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-foreground text-background">
          <div className="container mx-auto px-5 md:px-10 py-16 md:py-20 text-center max-w-3xl">
            <h2 className="font-display text-3xl md:text-5xl">Your shop is waiting.</h2>
            <p className="mt-4 text-sm opacity-80">Free to open. Personal help with setup. A community to grow with.</p>
            <Link to="/curators/apply" className="inline-flex items-center gap-2 mt-8 px-10 py-4 rounded-full bg-primary text-primary-foreground text-[11px] uppercase tracking-[0.22em] font-semibold hover:opacity-90 transition">
              Open my free shop <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
