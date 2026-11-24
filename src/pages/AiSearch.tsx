import { Helmet } from "react-helmet-async";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Sparkles, ArrowRight, Loader2, Wand2 } from "lucide-react";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import CollectionProductGrid from "@/components/CollectionProductGrid";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useProducts } from "@/hooks/useData";
import { processProducts } from "@/lib/productHelpers";
import { useToast } from "@/hooks/use-toast";
import discoveryVideoAsset from "@/assets/guided-discovery-background.mp4.asset.json";

interface PlanSection {
  title: string;
  why: string;
  productIds: string[];
}

interface RecCollection {
  id: string;
  name: string;
  curator: string;
  slug: string | null;
  shopSlug: string | null;
  coverUrl: string | null;
  count: number;
  why: string;
  productIds: string[];
}

interface AiResult {
  intro: string;
  budgetNote: string;
  collections: RecCollection[];
  plan: PlanSection[];
  followUps: string[];
}

const EXAMPLES = [
  "I'm moving into my first apartment",
  "I have a Golden Doodle puppy",
  "I want to organize my pantry under $150",
  "Gifts under $50",
  "A minimalist home office",
  "Business casual clothes for work",
  "I'm a new mom",
  "I'm remodeling my bathroom",
];

const discoveryVideo = discoveryVideoAsset.url;

const AiSearch = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = searchParams.get("q") || "";
  const { toast } = useToast();

  const [input, setInput] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiResult | null>(null);
  const [history, setHistory] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [askedFor, setAskedFor] = useState<string>("");
  const ranFor = useRef<string | null>(null);

  const { data: rawProducts } = useProducts();

  const productMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof processProducts>[number]>();
    processProducts((rawProducts || []) as any).forEach((p) => map.set(p.id, p));
    return map;
  }, [rawProducts]);

  const run = async (q: string, keepHistory = false) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setAskedFor(trimmed);
    try {
      const nextHistory = keepHistory ? history : [];
      const { data, error } = await supabase.functions.invoke("ai-shopping-search", {
        body: { query: trimmed, history: nextHistory },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setResult(data as AiResult);
      setHistory([
        ...nextHistory,
        { role: "user", content: trimmed },
        { role: "assistant", content: (data as AiResult).intro || "" },
      ]);
    } catch (err: any) {
      toast({
          title: "Search couldn't be completed",
        description: err?.message || "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initial && ranFor.current !== initial) {
      ranFor.current = initial;
      setInput(initial);
      run(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    ranFor.current = input.trim();
    setSearchParams({ q: input.trim() });
    run(input, false);
  };

  const refine = (text: string) => {
    setInput(text);
    ranFor.current = text;
    run(text, true);
  };

  const hasResults = result && (result.plan.length > 0 || result.collections.length > 0);

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0 bg-background">
      <Helmet><title>AI search · Curator District</title></Helmet>
      <SideMenu />
      <BrandHeader />

      <main className="relative isolate flex-1 w-full overflow-hidden">
        <video
          src={discoveryVideo}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-background/25" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background/10 via-background/20 to-background/50" />

        {/* Prompt panel */}
        <section className="relative flex min-h-[calc(100vh-6rem)] items-center border-b border-border/50">
          <div className="max-w-3xl mx-auto px-5 py-14 md:py-20 text-center">
            <p className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.28em] text-primary mb-4">
              <Sparkles className="h-3.5 w-3.5" /> Your shopping edit
            </p>
            <h1 className="font-display text-3xl md:text-5xl leading-[1.05] text-foreground mb-3">
              Tell us the moment. We'll build the plan.
            </h1>
            <p className="text-sm md:text-base text-muted-foreground mb-8">
              Not a product search — describe your situation, goal or budget and we'll assemble a
              curated shopping plan from our curators' collections.
            </p>

            <form onSubmit={submit} className="ai-discovery-input-glow ai-discovery-input-glow--panel relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) submit(e as any);
                }}
                rows={2}
                placeholder="e.g. I'm moving into my first apartment and have $300"
                className="w-full resize-none rounded-2xl border border-border bg-background px-5 py-4 pr-14 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
              <button
                type="submit"
                disabled={loading || input.trim().length < 2}
                aria-label="Find my picks"
                className="absolute right-3 bottom-3 h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="flex flex-wrap gap-2 justify-center mt-5">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  onClick={() => {
                    setInput(ex);
                    ranFor.current = ex;
                    setSearchParams({ q: ex });
                    run(ex);
                  }}
                  className="text-[11px] px-3.5 py-1.5 rounded-full border border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors bg-background"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="relative mx-auto max-w-6xl px-5 py-10 md:py-14">
          {loading && (
            <div className="space-y-6">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4">
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />
                ))}
              </div>
            </div>
          )}

          {!loading && result && (
            <div className="space-y-14">
              {/* Intro */}
              {(result.intro || result.budgetNote) && (
                <div className="rounded-2xl border border-border bg-card p-6 md:p-8 shadow-card">
                  <p className="editorial-eyebrow text-primary mb-2">Your shopping plan</p>
                  <p className="font-display text-xl md:text-2xl text-foreground leading-snug mb-3">
                    {askedFor}
                  </p>
                  {result.intro && (
                    <p className="text-sm text-muted-foreground leading-relaxed">{result.intro}</p>
                  )}
                  {result.budgetNote && (
                    <p className="text-sm text-foreground mt-3 font-medium">{result.budgetNote}</p>
                  )}
                </div>
              )}

              {/* Recommended collections */}
              {result.collections.length > 0 && (
                <section>
                  <h2 className="font-display text-2xl text-foreground mb-1">Recommended collections</h2>
                  <p className="text-sm text-muted-foreground mb-6">
                    Curated sets that match your request — and why we picked them.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {result.collections.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-2xl border border-border bg-card overflow-hidden shadow-card"
                      >
                        <div className="flex gap-4 p-4">
                          {c.coverUrl && (
                            <img
                              src={c.coverUrl}
                              alt={c.name}
                              loading="lazy"
                              className="h-20 w-20 rounded-xl object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-display text-lg text-foreground leading-tight">
                              ⭐ {c.name}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {c.curator ? `${c.curator} · ` : ""}
                              {c.count} {c.count === 1 ? "product" : "products"}
                            </p>
                            {c.why && (
                              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                                {c.why}
                              </p>
                            )}
                            {c.shopSlug && (
                              <Link
                                to={`/shop/${c.shopSlug}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary mt-3 hover:underline"
                              >
                                Open collection <ArrowRight className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Plan sections */}
              {result.plan.map((section, si) => {
                const items = section.productIds
                  .map((id) => productMap.get(id))
                  .filter(Boolean) as ReturnType<typeof processProducts>;
                if (items.length === 0) return null;
                return (
                  <section key={`${section.title}-${si}`}>
                    <div className="flex items-baseline gap-3 mb-1 flex-wrap">
                      <h2 className="font-display text-2xl text-foreground">{section.title}</h2>
                      <span className="text-xs text-muted-foreground">{items.length} picks</span>
                    </div>
                    {section.why && (
                      <p className="text-sm text-muted-foreground mb-6 max-w-2xl leading-relaxed">
                        {section.why}
                      </p>
                    )}
                    <CollectionProductGrid products={items} />
                  </section>
                );
              })}

              {/* Refinements */}
              {result.followUps.length > 0 && (
                <section className="rounded-2xl border border-dashed border-border p-6 bg-secondary/30">
                  <p className="inline-flex items-center gap-2 text-sm font-semibold text-foreground mb-3">
                    <Wand2 className="h-4 w-4 text-primary" /> Refine your plan
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {result.followUps.map((f) => (
                      <button
                        key={f}
                        onClick={() => refine(f)}
                        className="text-xs px-4 py-2 rounded-full border border-border bg-background text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {!hasResults && (
                <div className="text-center py-20 border border-dashed border-border rounded-2xl">
                  <p className="font-display text-lg text-foreground mb-2">
                    Nothing in the catalog fits that yet
                  </p>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Try a broader description, or browse our curators' collections while we add more
                    picks.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <Footer />
      <MobileBottomNav />
    </div>
  );
};

export default AiSearch;
