import { Helmet } from "react-helmet-async";
import { useMemo, useState } from "react";
import { Layers3, Search, SlidersHorizontal, Store, X } from "lucide-react";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import MobileBottomNav from "@/components/MobileBottomNav";
import Footer from "@/components/Footer";
import LookCard from "@/components/LookCard";
import LookShoppingDialog from "@/components/LookShoppingDialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { useAllLooks } from "@/hooks/useAllLooks";
import { filterLooks, lookCategories, type DiscoveredLook } from "@/lib/lookDiscovery";

export default function LooksPage() {
  const { data: looks = [], isLoading, error } = useAllLooks();
  const [query, setQuery] = useState("");
  const [curatorId, setCuratorId] = useState("all");
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<DiscoveredLook | null>(null);

  const curators = useMemo(() => Array.from(new Map(looks.map((look) => [look.curator.ownerId, look.curator])).values())
    .sort((a, b) => a.name.localeCompare(b.name)), [looks]);
  const categories = useMemo(() => lookCategories(looks), [looks]);
  const filtered = useMemo(() => filterLooks(looks, { query, curatorId, category }), [looks, query, curatorId, category]);
  const hasFilters = Boolean(query.trim()) || curatorId !== "all" || category !== "all";
  const clearFilters = () => { setQuery(""); setCuratorId("all"); setCategory("all"); };

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <Helmet><title>Shop the Look · Curator District</title></Helmet>
      <SideMenu />
      <BrandHeader />
      <main>
        <section className="border-b border-border bg-secondary/25">
          <div className="grid w-full gap-8 px-4 py-10 md:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.6fr)] md:items-end md:px-8 md:py-16">
            <div>
              <p className="editorial-eyebrow flex items-center gap-2 text-primary"><Layers3 className="h-4 w-4" />The district edit</p>
              <h1 className="mt-3 max-w-4xl font-display text-4xl leading-[1.02] text-foreground md:text-6xl">Shop the Look.<br /><span className="italic">Every piece, one vision.</span></h1>
              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">Explore complete edits from curators across every store. Open a look to see each piece, its current availability, and where to buy it.</p>
            </div>
            <div className="flex gap-8 border-l border-border pl-5 md:justify-end md:pl-8">
              <div><p className="font-display text-4xl text-foreground">{looks.length}</p><p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Curated looks</p></div>
              <div><p className="font-display text-4xl text-foreground">{curators.length}</p><p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Curator shops</p></div>
            </div>
          </div>
        </section>

        <section className="w-full px-4 py-8 md:px-8 md:py-12" aria-label="Browse all looks">
          <div className="mb-8 grid gap-3 border-b border-border pb-6 md:grid-cols-[minmax(240px,1fr)_220px_220px]">
            <label className="relative block">
              <span className="sr-only">Search looks</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search looks, pieces, brands or curators" className="h-11 rounded-none border-x-0 border-t-0 bg-transparent pl-10 shadow-none focus-visible:ring-0" />
            </label>
            <Select value={curatorId} onValueChange={setCuratorId}>
              <SelectTrigger className="h-11 rounded-none border-x-0 border-t-0 bg-transparent shadow-none focus:ring-0"><Store className="mr-2 h-4 w-4 text-muted-foreground" /><SelectValue placeholder="All curators" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All curators</SelectItem>{curators.map((curator) => <SelectItem key={curator.ownerId} value={curator.ownerId}>{curator.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="h-11 rounded-none border-x-0 border-t-0 bg-transparent shadow-none focus:ring-0"><SlidersHorizontal className="mr-2 h-4 w-4 text-muted-foreground" /><SelectValue placeholder="All categories" /></SelectTrigger>
              <SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground" role="status">{isLoading ? "Loading looks…" : `${filtered.length} ${filtered.length === 1 ? "look" : "looks"}`}</p>
            {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}><X className="h-3.5 w-3.5" />Clear filters</Button>}
          </div>

          {isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="aspect-[4/5] animate-pulse bg-secondary" />)}</div>
          ) : error ? (
            <div className="border border-border py-16 text-center"><h2 className="font-display text-2xl text-foreground">Looks couldn’t be loaded</h2><p className="mt-2 text-sm text-muted-foreground">Please refresh the page and try again.</p></div>
          ) : filtered.length ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((look, index) => <LookCard key={look.id} look={look} onShop={setSelected} eager={index < 3} />)}</div>
          ) : (
            <div className="border border-border py-16 text-center">
              <Layers3 className="mx-auto h-8 w-8 text-muted-foreground" />
              <h2 className="mt-4 font-display text-2xl text-foreground">{looks.length ? "No looks match those filters" : "New looks are being curated"}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{looks.length ? "Try another search or clear the filters to see every look." : "Check back soon for complete edits from our curator shops."}</p>
              {hasFilters && <Button variant="outline" className="mt-5" onClick={clearFilters}>Clear filters</Button>}
            </div>
          )}
        </section>
      </main>
      <Footer />
      <MobileBottomNav />
      <LookShoppingDialog look={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
