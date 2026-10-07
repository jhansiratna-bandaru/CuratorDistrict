import { useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ArrowLeft, Loader2, ArrowRight } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";

type GuideId = "start-selling" | "30-products";

const GUIDES: Record<GuideId, { title: string; blurb: string; sections: { h: string; items: string[] }[] }> = {
  "start-selling": {
    title: "How to Start Selling Online",
    blurb: "A simple, no-jargon path from idea to first sale.",
    sections: [
      { h: "1. Pick your focus", items: ["Choose one niche you genuinely love — it shows in your picks.", "Write one sentence describing who you sell to.", "List 10 products you'd recommend to a friend today."] },
      { h: "2. Open your shop", items: ["Apply for a free Curator District shop.", "Add a clear profile photo, banner and a short bio.", "Add your first 10 products — your own, affiliate finds, or both."] },
      { h: "3. Make it look good", items: ["Use clean product photos (our AI enhancer can help).", "Write titles that say what it is, not just the brand.", "Group products into 2–3 collections."] },
      { h: "4. Tell people", items: ["Share your shop link in your Instagram bio and stories.", "Post one product reel or carousel a day for a week.", "Join a Curator Community group in your niche."] },
      { h: "5. Keep going", items: ["Check analytics weekly — double down on what gets clicks.", "Go live once a month to show products in action.", "Collaborate with another curator for a joint drop."] },
    ],
  },
  "30-products": {
    title: "30 Products You Can Curate Today",
    blurb: "Proven, giftable, easy-to-share ideas across popular niches.",
    sections: [
      { h: "Home & living", items: ["Scented soy candles", "Linen throw blankets", "Ceramic planters", "Minimal wall clocks", "Reed diffusers", "Handwoven baskets"] },
      { h: "Beauty & self-care", items: ["Vitamin C serums", "Silk pillowcases", "Jade rollers", "Bath salts gift sets", "Lip care kits", "Hair claw clips"] },
      { h: "Fitness & wellness", items: ["Resistance bands", "Yoga mats", "Insulated water bottles", "Foam rollers", "Smart skipping ropes", "Protein shaker bottles"] },
      { h: "Tech & desk", items: ["Wireless chargers", "Laptop stands", "Mechanical keyboards", "Cable organisers", "Desk lamps", "Phone tripods"] },
      { h: "Gifts & handmade", items: ["Personalised jewellery", "Handmade journals", "Custom mugs", "Macramé wall hangings", "Printed tote bags", "Handmade soaps"] },
    ],
  },
};

const schema = z.object({ email: z.string().trim().email("Enter a valid email").max(255), full_name: z.string().trim().max(100).optional() });

export default function CuratorsGuides() {
  const { toast } = useToast();
  const [picked, setPicked] = useState<GuideId>("start-selling");
  const [form, setForm] = useState({ email: "", full_name: "" });
  const [busy, setBusy] = useState(false);
  const [unlocked, setUnlocked] = useState<GuideId | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = schema.safeParse(form);
    if (!p.success) { toast({ title: "Check your email", variant: "destructive" }); return; }
    setBusy(true);
    const { error } = await supabase.from("lead_magnet_signups" as any).insert({ email: p.data.email.toLowerCase(), full_name: p.data.full_name || null, guide: picked });
    setBusy(false);
    if (error) { toast({ title: "Something went wrong", description: error.message, variant: "destructive" }); return; }
    setUnlocked(picked);
  };

  const g = unlocked ? GUIDES[unlocked] : null;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <BrandHeader />
      <main className="flex-1 container mx-auto px-5 md:px-10 py-12 md:py-20 max-w-4xl">
        <Link to="/curators" className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </Link>
        {g ? (
          <article>
            <BookOpen className="h-8 w-8 text-primary" />
            <h1 className="mt-4 font-display text-4xl md:text-5xl text-foreground">{g.title}</h1>
            <p className="mt-3 text-muted-foreground">{g.blurb}</p>
            <div className="mt-10 space-y-8">
              {g.sections.map((s) => (
                <section key={s.h}>
                  <h2 className="font-display text-2xl text-foreground">{s.h}</h2>
                  <ul className="mt-3 grid sm:grid-cols-2 gap-2">
                    {s.items.map((i) => <li key={i} className="text-sm text-foreground border border-border rounded-xl px-4 py-3 bg-card">{i}</li>)}
                  </ul>
                </section>
              ))}
            </div>
            <div className="mt-12 flex flex-wrap gap-3">
              <Link to="/curators/apply" className="inline-flex items-center gap-2 px-8 py-3.5 rounded-full bg-primary text-primary-foreground text-[11px] uppercase tracking-[0.22em] font-semibold">Open my free shop <ArrowRight className="h-4 w-4" /></Link>
              <button onClick={() => setUnlocked(null)} className="px-8 py-3.5 rounded-full border border-border text-[11px] uppercase tracking-[0.22em] text-foreground">Get the other guide</button>
            </div>
          </article>
        ) : (
          <>
            <h1 className="font-display text-4xl md:text-6xl text-foreground leading-[1.05]">Free seller guides</h1>
            <p className="mt-4 text-muted-foreground max-w-xl">Pick a guide, enter your email, and read it instantly.</p>
            <div className="mt-10 grid sm:grid-cols-2 gap-4">
              {(Object.keys(GUIDES) as GuideId[]).map((id) => (
                <button key={id} type="button" onClick={() => setPicked(id)}
                  className={`text-left border rounded-3xl p-6 transition ${picked === id ? "border-foreground bg-card" : "border-border hover:border-foreground/50"}`}>
                  <BookOpen className="h-6 w-6 text-primary" />
                  <h3 className="mt-4 font-display text-xl text-foreground">{GUIDES[id].title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{GUIDES[id].blurb}</p>
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="mt-8 flex flex-col sm:flex-row gap-3">
              <input placeholder="Your name (optional)" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="sm:w-48 px-4 py-3 rounded-full bg-background border border-border text-sm text-foreground" />
              <input type="email" required placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="flex-1 px-4 py-3 rounded-full bg-background border border-border text-sm text-foreground" />
              <button disabled={busy} className="inline-flex items-center justify-center gap-2 px-8 py-3 rounded-full bg-primary text-primary-foreground text-[11px] uppercase tracking-[0.22em] font-semibold disabled:opacity-50">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Read the guide
              </button>
            </form>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
