import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Gift, Copy, Check, Loader2, ArrowLeft, Users, Trophy, Star } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import BrandHeader from "@/components/BrandHeader";
import MobileBottomNav from "@/components/MobileBottomNav";
import Footer from "@/components/Footer";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(100),
  email: z.string().trim().email("Enter a valid email").max(255),
  instagram: z.string().trim().max(100).optional(),
});

const REWARDS = [
  { icon: Users, title: "1 shop opened", body: "Ambassador badge on your profile and shop." },
  { icon: Star, title: "5 shops opened", body: "Featured placement on the Curator District home page." },
  { icon: Trophy, title: "15 shops opened", body: "Lifetime founding-curator perks and invites to private events." },
];

const makeCode = (name: string) =>
  `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "curator"}-${Math.random().toString(36).slice(2, 6)}`;

export default function CuratorsAmbassadors() {
  const { toast } = useToast();
  const [form, setForm] = useState({ full_name: "", email: "", instagram: "" });
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const link = code ? `${PUBLIC_SITE_URL}/curators/apply?ref=${code}` : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = schema.safeParse(form);
    if (!p.success) {
      toast({ title: "Check your details", description: Object.values(p.error.flatten().fieldErrors).flat()[0], variant: "destructive" });
      return;
    }
    setBusy(true);
    const c = makeCode(p.data.full_name);
    const { error } = await supabase.from("curator_ambassadors" as any).insert({
      full_name: p.data.full_name, email: p.data.email.toLowerCase(), instagram: p.data.instagram || null, code: c,
    });
    setBusy(false);
    if (error) {
      toast({
        title: "Could not join",
        description: error.code === "23505" ? "This email is already in the referral program. Contact support for your link." : error.message,
        variant: "destructive",
      });
      return;
    }
    setCode(c);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <BrandHeader /><MobileBottomNav />
      <main className="flex-1 container mx-auto px-5 md:px-10 py-12 md:py-20 max-w-5xl">
        <Link to="/curators" className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        <div className="grid md:grid-cols-2 gap-10">
          <div>
            <Gift className="h-8 w-8 text-primary" />
            <h1 className="mt-5 font-display text-4xl md:text-6xl leading-[1.05] text-foreground">Curator District Referral Program</h1>
            <p className="mt-5 text-muted-foreground">
              Know a handmade seller, boutique owner or creator who'd love a free shop? Share your personal link.
              Every shop that opens through it counts toward your rewards.
            </p>
            <div className="mt-8 space-y-3">
              {REWARDS.map(({ icon: Icon, title, body }) => (
                <div key={title} className="flex gap-4 border border-border rounded-2xl p-4 bg-card">
                  <Icon className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <div><div className="font-semibold text-foreground">{title}</div><div className="text-sm text-muted-foreground">{body}</div></div>
                </div>
              ))}
            </div>
          </div>
          <div className="border border-border rounded-3xl p-6 md:p-8 bg-card self-start">
            {code ? (
              <div>
                <h2 className="font-display text-2xl text-foreground">You're in!</h2>
                <p className="mt-2 text-sm text-muted-foreground">Share this link. Save it somewhere — it's your personal referral link.</p>
                <div className="mt-5 flex gap-2">
                  <input readOnly value={link} className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-secondary border border-border text-xs text-foreground" />
                  <button
                    onClick={() => { navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                    className="px-4 rounded-xl bg-primary text-primary-foreground" aria-label="Copy link"
                  >{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                <h2 className="font-display text-2xl text-foreground">Get your referral link</h2>
                {([["full_name", "Full name", "text"], ["email", "Email", "email"], ["instagram", "Instagram (optional)", "text"]] as const).map(([k, l, t]) => (
                  <div key={k}>
                    <label className="text-xs font-medium text-foreground mb-1 block">{l}</label>
                    <input type={t} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-foreground" />
                  </div>
                ))}
                <button disabled={busy} className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-primary text-primary-foreground text-[11px] uppercase tracking-[0.22em] font-semibold disabled:opacity-50">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Join the referral program
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
