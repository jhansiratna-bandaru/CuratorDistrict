import { Helmet } from "react-helmet-async";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Loader2, ArrowLeft, Sparkles, Check, User, AtSign, Phone, Globe,
  Instagram, Youtube, Store, Users, Tag, 
} from "lucide-react";
import { z } from "zod";
import { APPLICATION_REPLY_TIME } from "@/lib/sellerInfo";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import BrandHeader from "@/components/BrandHeader";
import MobileBottomNav from "@/components/MobileBottomNav";
import Footer from "@/components/Footer";
import RotatingBanner from "@/components/RotatingBanner";
import banner1 from "@/assets/curator-banner-1.jpg";
import banner2 from "@/assets/curator-banner-2.jpg";
import banner3 from "@/assets/curator-banner-3.jpg";
import texture from "@/assets/curator-texture.jpg";

const BANNERS = [banner1, banner2, banner3];

const opt = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

const schema = z.object({
  full_name: z.string().trim().min(2, "Please enter your full name").max(100),
  email: z.string().trim().email("Please enter a valid email").max(255),
  phone: z.string().trim().min(6, "Please enter a valid mobile number").max(24),
  country: opt(80),
  desired_shop_name: opt(80),
  instagram: opt(255),
  tiktok: opt(255),
  youtube: opt(255),
  pinterest: opt(255),
  website: opt(255),
  niche: opt(120),
  audience_size: opt(60),
  message: opt(1500),
  seller_type: opt(60),
  sell_what: opt(40),
  sell_where: opt(80),
});

type FormState = z.input<typeof schema>;

const EMPTY: FormState = {
  full_name: "", email: "", phone: "", country: "", desired_shop_name: "",
  instagram: "", tiktok: "", youtube: "", pinterest: "", website: "",
  niche: "", audience_size: "", message: "", seller_type: "", sell_what: "", sell_where: "",
};

const SELL_WHAT = ["My own products", "Other brands' products (affiliate)", "Both"];
const SELL_WHERE = ["Etsy", "Shopify", "Amazon", "Instagram / TikTok", "Markets & fairs", "Not selling yet"];

const SELLER_TYPES = ["Handmade seller", "Boutique owner", "Etsy / Shopify seller", "Influencer", "Niche creator", "Other"];

const AUDIENCE = ["Under 1k", "1k – 10k", "10k – 50k", "50k – 250k", "250k+"];

export default function CuratorsApply() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [params] = useSearchParams();
  const refCode = (params.get("ref") || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || null;
  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      toast({
        title: "Check your form",
        description: Object.values(parsed.error.flatten().fieldErrors).flat()[0] as string,
        variant: "destructive",
      });
      return;
    }
    setBusy(true);
    const d = parsed.data;
    const nn = (v?: string) => (v && v.trim() ? v.trim() : null);
    const { error } = await supabase.from("curator_applications").insert([{
      full_name: d.full_name,
      email: d.email,
      phone: d.phone,
      country: nn(d.country),
      desired_shop_name: nn(d.desired_shop_name),
      instagram: nn(d.instagram),
      tiktok: nn(d.tiktok),
      youtube: nn(d.youtube),
      pinterest: nn(d.pinterest),
      website: [nn(d.website), nn(d.sell_where) && `Sells on: ${d.sell_where}`].filter(Boolean).join(" · ") || null,
      social_handle: nn(d.instagram) ?? nn(d.tiktok) ?? nn(d.website),
      niche: nn(d.niche),
      audience_size: nn(d.audience_size),
      message: nn(d.message),
      seller_type: [nn(d.sell_what), nn(d.seller_type)].filter(Boolean).join(" · ") || null,
      referral_code: refCode,
    }] as any);
    setBusy(false);
    if (error) {
      toast({ title: "Could not submit", description: error.message, variant: "destructive" });
      return;
    }
    setDone(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Helmet><title>Apply to open a shop · Curator District</title></Helmet>
      <BrandHeader /><MobileBottomNav />
      <main className="flex-1">
        <RotatingBanner images={BANNERS} className="border-b border-border">
          <div className="container mx-auto px-5 md:px-10 py-14 md:py-20 max-w-4xl">
            <Link to="/curators" className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-muted-foreground hover:text-foreground mb-8">
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>

            <div className="max-w-2xl">
              <p className="editorial-eyebrow text-muted-foreground mb-4 flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5" /> Become a Curator
              </p>
              <h1 className="font-serif text-4xl md:text-6xl leading-[1.05] text-foreground">
                Open your own <em className="italic">shop</em> on Curator District.
              </h1>
              <p className="mt-5 text-sm md:text-base text-muted-foreground">
                Hand-pick the finds you actually love, share them with our community, and earn on every sale.
                Applications are reviewed personally — the more you tell us, the faster we can say yes.
              </p>
            </div>
          </div>
        </RotatingBanner>

        <section className="relative container mx-auto px-5 md:px-10 py-12 md:py-16 max-w-4xl">
          <img
            src={texture}
            alt=""
            aria-hidden
            loading="lazy"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.18] -z-10"
          />


          {done ? (
            <div className="mt-12 bg-card border border-border rounded-3xl p-10 text-center">
              <div className="mx-auto h-14 w-14 rounded-full bg-foreground text-background flex items-center justify-center">
                <Check className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-2xl md:text-3xl mt-6 text-foreground">Thank you.</h2>
              <p className="mt-3 text-sm text-muted-foreground max-w-md mx-auto">
                Your application is in. We'll personally reach out within {APPLICATION_REPLY_TIME} to help set up your free shop. In the meantime, keep browsing the finds.
              </p>
              <Link to="/" className="inline-block mt-8 px-8 py-3 border border-foreground text-[11px] uppercase tracking-[0.24em] hover:bg-foreground hover:text-background transition">
                Back to deals
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-10 md:mt-14 space-y-4">
              <Card
                step="01"
                title="About you"
                subtitle="How we reach you once you're approved."
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Full name" required icon={User} value={form.full_name!} onChange={set("full_name")} placeholder="Ada Lovelace" />
                  <Field label="Email address" required type="email" icon={AtSign} value={form.email!} onChange={set("email")} placeholder="ada@example.com" />
                  <Field label="Mobile number" required type="tel" icon={Phone} value={form.phone!} onChange={set("phone")} placeholder="(555) 123-4567" />
                  <Field label="Country / city" icon={Globe} value={form.country!} onChange={set("country")} placeholder="Austin, TX" />
                </div>
              </Card>

              <Card
                step="02"
                title="Your shop"
                subtitle="What you'd curate and who follows you."
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Preferred shop name" icon={Store} value={form.desired_shop_name!} onChange={set("desired_shop_name")} placeholder="curatordistrict.com/shop/yourname" />
                  <Field label="Niche / focus" icon={Tag} value={form.niche!} onChange={set("niche")} placeholder="Beauty, Tech, Home…" />
                </div>
                <div className="mt-5">
                  <Label icon={Store}>What will you sell?</Label>
                  <div className="flex flex-wrap gap-2">
                    {SELL_WHAT.map((a) => (
                      <button key={a} type="button" onClick={() => set("sell_what")(form.sell_what === a ? "" : a)}
                        className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-[0.16em] border transition ${form.sell_what === a ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"}`}>
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-5">
                  <Label icon={Store}>Where do you sell now?</Label>
                  <div className="flex flex-wrap gap-2">
                    {SELL_WHERE.map((a) => (
                      <button key={a} type="button" onClick={() => set("sell_where")(form.sell_where === a ? "" : a)}
                        className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-[0.16em] border transition ${form.sell_where === a ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"}`}>
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-5">
                  <Label icon={Store}>I am a…</Label>
                  <div className="flex flex-wrap gap-2">
                    {SELLER_TYPES.map((a) => (
                      <button key={a} type="button" onClick={() => set("seller_type")(form.seller_type === a ? "" : a)}
                        className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-[0.16em] border transition ${form.seller_type === a ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"}`}>
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
                {form.sell_what !== "My own products" && (
                <div className="mt-5">
                  <Label icon={Users}>Total audience size</Label>
                  <div className="flex flex-wrap gap-2">
                    {AUDIENCE.map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => set("audience_size")(form.audience_size === a ? "" : a)}
                        className={`px-4 py-2 rounded-full text-[11px] uppercase tracking-[0.16em] border transition ${
                          form.audience_size === a
                            ? "bg-foreground text-background border-foreground"
                            : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
                        }`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
                )}
              </Card>

              <Card
                step="03"
                title="Social handles"
                subtitle="Add every platform you're active on — at least one helps a lot."
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Instagram" icon={Instagram} value={form.instagram!} onChange={set("instagram")} placeholder="@yourhandle" />
                  <Field label="TikTok" value={form.tiktok!} onChange={set("tiktok")} placeholder="@yourhandle" />
                  <Field label="YouTube" icon={Youtube} value={form.youtube!} onChange={set("youtube")} placeholder="youtube.com/@channel" />
                  <Field label="Pinterest" value={form.pinterest!} onChange={set("pinterest")} placeholder="pinterest.com/you" />
                  <div className="md:col-span-2">
                    <Field label="Website / blog" icon={Globe} value={form.website!} onChange={set("website")} placeholder="https://…" />
                  </div>
                </div>
              </Card>

              <Card
                step="04"
                title="Tell us more"
                subtitle="A short note goes further than a long one."
              >
                <Label>Why you, why now?</Label>
                <textarea
                  rows={5}
                  maxLength={1500}
                  value={form.message}
                  onChange={(e) => set("message")(e.target.value)}
                  placeholder="What kind of deals would you curate? Why would your community love this?"
                  className="w-full px-4 py-3 rounded-xl bg-secondary/50 border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-foreground focus:border-foreground transition"
                />
                <p className="mt-2 text-[11px] text-muted-foreground text-right">{(form.message || "").length}/1500</p>
              </Card>

              <div className="flex flex-col md:flex-row md:items-center gap-4 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-2 px-10 py-4 bg-foreground text-background text-[11px] uppercase tracking-[0.24em] font-medium hover:opacity-90 transition disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Submit application
                </button>
                <p className="text-[11px] text-muted-foreground">
                  We review every application personally. Expect a reply within {APPLICATION_REPLY_TIME}.
                </p>
              </div>
            </form>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}

function Card({ step, title, subtitle, children }: { step: string; title: string; subtitle: string; children: React.ReactNode }) {
  const bg = BANNERS[(parseInt(step, 10) - 1 + BANNERS.length) % BANNERS.length];
  return (
    <section className="relative overflow-hidden bg-card/80 backdrop-blur-sm border border-border rounded-3xl p-6 md:p-9">
      <img
        src={bg}
        alt=""
        aria-hidden
        loading="lazy"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.09]"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-card/70 via-card/85 to-card/95" aria-hidden />
      <div className="relative">
        <div className="flex items-baseline gap-4 mb-6 pb-5 border-b border-border">
          <span className="font-serif text-2xl md:text-3xl text-muted-foreground/50 leading-none">{step}</span>
          <div>
            <h2 className="font-serif text-xl md:text-2xl text-foreground leading-tight">{title}</h2>
            <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

function Label({ children, icon: Icon, required }: { children: React.ReactNode; icon?: any; required?: boolean }) {
  return (
    <label className="text-[11px] uppercase tracking-[0.18em] font-bold text-foreground mb-2 flex items-center gap-1.5">
      {Icon && <Icon className="h-3.5 w-3.5" />} {children}
      {required && <span className="text-deal-orange">*</span>}
    </label>
  );
}

function Field({
  label, value, onChange, type = "text", placeholder, icon, required,
}: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; placeholder?: string; icon?: any; required?: boolean;
}) {
  return (
    <div>
      <Label icon={icon} required={required}>{label}</Label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-4 py-3 rounded-xl bg-secondary/50 border border-border text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-foreground focus:border-foreground transition"
      />
    </div>
  );
}
