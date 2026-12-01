import { useState } from "react";
import { ArrowRight, Layers3 } from "lucide-react";
import { Link } from "react-router-dom";
import { useAllLooks } from "@/hooks/useAllLooks";
import type { DiscoveredLook } from "@/lib/lookDiscovery";
import LookCard from "@/components/LookCard";
import LookShoppingDialog from "@/components/LookShoppingDialog";

export default function TrendingLooksSection() {
  const { data: looks = [], isLoading } = useAllLooks();
  const [selected, setSelected] = useState<DiscoveredLook | null>(null);

  if (!isLoading && !looks.length) return null;

  return (
    <section className="border-y border-border bg-secondary/25 py-12 md:py-16" aria-labelledby="trending-looks-heading">
      <div className="w-full px-4 md:px-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="editorial-eyebrow flex items-center gap-1.5 text-primary"><Layers3 className="h-3.5 w-3.5" />Across the district</p>
            <h2 id="trending-looks-heading" className="mt-2 font-display text-3xl text-foreground md:text-4xl">Trending Looks</h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">Complete edits curated across our shops. Discover the pieces, then shop each one.</p>
          </div>
          <Link to="/looks" className="hidden shrink-0 items-center gap-2 border-b border-foreground pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground hover:text-primary hover:border-primary sm:inline-flex">
            Explore all looks <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="aspect-[4/5] animate-pulse bg-secondary" />)}</div>
        ) : (
          <div className="grid grid-cols-[repeat(3,minmax(82vw,1fr))] gap-3 overflow-x-auto pb-3 snap-x snap-mandatory sm:grid-cols-[repeat(3,minmax(60vw,1fr))] md:grid-cols-3 md:overflow-visible md:pb-0">
            {looks.slice(0, 3).map((look, index) => (
              <div key={look.id} className="snap-start"><LookCard look={look} onShop={setSelected} eager={index === 0} /></div>
            ))}
          </div>
        )}
        <Link to="/looks" className="mt-5 inline-flex items-center gap-2 border-b border-foreground pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground sm:hidden">
          Explore all looks <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <LookShoppingDialog look={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
