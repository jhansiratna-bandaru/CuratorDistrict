import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2, Globe, Download, CheckCircle, ExternalLink,
  Image as ImageIcon, Zap, Smartphone, Shirt, Home, Sparkles,
  BookOpen, Dumbbell, ShoppingBag, Monitor, UtensilsCrossed,
} from "lucide-react";

interface GlobalProduct {
  url: string;
  title: string;
  description: string;
  price: number | null;
  originalPrice: number | null;
  image: string | null;
  rating: number | null;
  discount: number | null;
  currencySymbol: string;
  selected?: boolean;
}

const DEAL_CATEGORIES = [
  { id: "all", label: "🔥 All Deals", icon: Zap },
  { id: "electronics", label: "Electronics", icon: Monitor },
  { id: "mobile", label: "Mobiles", icon: Smartphone },
  { id: "fashion", label: "Fashion", icon: Shirt },
  { id: "home", label: "Home & Kitchen", icon: Home },
  { id: "beauty", label: "Beauty", icon: Sparkles },
  { id: "books", label: "Books", icon: BookOpen },
  { id: "sports", label: "Sports & Fitness", icon: Dumbbell },
  { id: "grocery", label: "Grocery", icon: UtensilsCrossed },
  { id: "computers", label: "Computers", icon: Monitor },
];

const GlobalAmazonTab = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [marketplace, setMarketplace] = useState("amazon.com");
  const [activeCategory, setActiveCategory] = useState("all");
  const [fetching, setFetching] = useState(false);
  const [results, setResults] = useState<GlobalProduct[]>([]);
  const [importing, setImporting] = useState(false);

  const fetchDeals = async (category: string) => {
    setActiveCategory(category);
    setFetching(true);
    setResults([]);
    try {
      const { data, error } = await supabase.functions.invoke("amazon-global-fetch", {
        body: { action: "fetch_deals", category, marketplace, limit: 15 },
      });
      if (error) throw error;
      if (data?.products) {
        setResults(data.products.map((p: any) => ({ ...p, selected: false })));
        if (data.products.length === 0) {
          toast({ title: "No deals found", description: "Try another category or marketplace." });
        } else {
          toast({ title: `Found ${data.products.length} deals!` });
        }
      }
    } catch (err: any) {
      toast({ title: "Fetch failed", description: err.message, variant: "destructive" });
    }
    setFetching(false);
  };

  const toggleSelect = (index: number) => {
    const updated = [...results];
    updated[index] = { ...updated[index], selected: !updated[index].selected };
    setResults(updated);
  };

  const selectAll = () => setResults(results.map((r) => ({ ...r, selected: true })));
  const deselectAll = () => setResults(results.map((r) => ({ ...r, selected: false })));

  const handleImport = async () => {
    const selected = results.filter((r) => r.selected);
    if (selected.length === 0) {
      toast({ title: "Select products to import", variant: "destructive" });
      return;
    }
    setImporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("amazon-global-fetch", {
        body: {
          action: "import",
          products: selected.map((p) => ({
            title: p.title,
            description: p.description,
            price: p.price,
            originalPrice: p.originalPrice,
            image: p.image,
            rating: p.rating,
            discount: p.discount,
            url: p.url,
          })),
        },
      });
      if (error) throw error;
      if (data?.success) {
        toast({
          title: `✅ Imported ${data.imported} products`,
          description: data.failed > 0 ? `${data.failed} failed` : "All products imported & auto-categorized!",
        });
        queryClient.invalidateQueries({ queryKey: ["products"] });
        setResults(results.filter((r) => !r.selected));
      }
    } catch (err: any) {
      toast({ title: "Import failed", description: err.message, variant: "destructive" });
    }
    setImporting(false);
  };

  const selectedCount = results.filter((r) => r.selected).length;

  return (
    <div>
      <h2 className="text-xl md:text-2xl font-bold text-foreground mb-1 flex items-center gap-2">
        <Globe className="h-5 w-5 md:h-6 md:w-6 text-primary" /> Global Amazon Deals
      </h2>
      <p className="text-sm text-muted-foreground mb-5">
        Fetch trending deals & offers from Amazon globally. Select a category and marketplace to start.
      </p>

      {/* Marketplace selector */}
      <div className="bg-card rounded-2xl border border-border p-4 shadow-card max-w-3xl mb-4">
        <label className="text-xs font-medium text-muted-foreground mb-2 block">Amazon Marketplace</label>
        <select
          value={marketplace}
          onChange={(e) => setMarketplace(e.target.value)}
          className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
        >
          <option value="amazon.com">🇺🇸 Amazon.com (US)</option>
          <option value="amazon.in">🇮🇳 Amazon.in (India)</option>
          <option value="amazon.co.uk">🇬🇧 Amazon.co.uk (UK)</option>
          <option value="amazon.de">🇩🇪 Amazon.de (Germany)</option>
          <option value="amazon.ca">🇨🇦 Amazon.ca (Canada)</option>
          <option value="amazon.co.jp">🇯🇵 Amazon.co.jp (Japan)</option>
        </select>
      </div>

      {/* Deal Category Buttons */}
      <div className="max-w-3xl mb-5">
        <label className="text-xs font-medium text-muted-foreground mb-2 block">Fetch Deals by Category</label>
        <div className="flex flex-wrap gap-2">
          {DEAL_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id && results.length > 0;
            return (
              <button
                key={cat.id}
                onClick={() => fetchDeals(cat.id)}
                disabled={fetching}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:border-primary/40 hover:bg-primary/5"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading */}
      {fetching && (
        <div className="max-w-3xl flex flex-col items-center justify-center py-16 bg-card rounded-2xl border border-border">
          <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
          <p className="text-sm text-muted-foreground">Fetching deals from Amazon...</p>
          <p className="text-[11px] text-muted-foreground/60 mt-1">This may take a few seconds</p>
        </div>
      )}

      {/* Results */}
      {!fetching && results.length > 0 && (
        <div className="max-w-3xl">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <p className="text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{results.length}</span> deals found
              {selectedCount > 0 && <> · <span className="font-bold text-primary">{selectedCount} selected</span></>}
            </p>
            <div className="flex gap-2">
              <button onClick={selectedCount === results.length ? deselectAll : selectAll}
                className="text-xs text-primary hover:underline font-medium">
                {selectedCount === results.length ? "Deselect All" : "Select All"}
              </button>
              <button
                onClick={handleImport}
                disabled={selectedCount === 0 || importing}
                className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-xs font-bold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {importing ? "Importing..." : `Import ${selectedCount} Deals`}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {results.map((product, idx) => (
              <div
                key={idx}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 transition-all md:p-4 ${
                  product.selected ? "border-accent bg-accent/5" : "border-[#E5E5E5] hover:border-accent/40"
                }`}
                onClick={() => toggleSelect(idx)}
              >
                {/* Checkbox */}
                <div className={`mt-1 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                  product.selected ? "border-accent bg-accent" : "border-[#E5E5E5]"
                }`}>
                  {product.selected && <CheckCircle className="h-3.5 w-3.5 text-primary-foreground" />}
                </div>

                {/* Image */}
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] md:h-16 md:w-16">
                  {product.image ? (
                    <img src={product.image} alt="" className="w-full h-full object-contain" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-muted-foreground/30" />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs md:text-sm font-medium text-foreground line-clamp-2 leading-snug">{product.title}</h4>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    {product.price != null && (
                      <span className="text-sm font-bold text-foreground">
                        {product.currencySymbol}{product.price.toFixed(2)}
                      </span>
                    )}
                    {product.originalPrice != null && product.originalPrice > (product.price || 0) && (
                      <span className="text-[11px] text-muted-foreground line-through">
                        {product.currencySymbol}{product.originalPrice.toFixed(2)}
                      </span>
                    )}
                    {product.discount && product.discount > 0 && (
                      <span className="text-[10px] font-bold text-deal-red bg-deal-red/10 px-1.5 py-0.5 rounded">
                        {product.discount}% off
                      </span>
                    )}
                    {product.rating != null && (
                      <span className="text-[10px] text-muted-foreground">⭐ {product.rating}</span>
                    )}
                  </div>
                </div>

                {/* View link */}
                <a
                  href={product.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-[10px] font-semibold text-muted-foreground bg-secondary px-2.5 py-1.5 rounded-lg hover:bg-secondary/80 transition-colors flex items-center gap-1 shrink-0 mt-1"
                >
                  <ExternalLink className="h-3 w-3" /> View
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty state when no results and not fetching */}
      {!fetching && results.length === 0 && (
        <div className="max-w-3xl bg-card rounded-2xl border border-border p-8 text-center">
          <ShoppingBag className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground mb-1">No deals loaded yet</p>
          <p className="text-xs text-muted-foreground/70">Click any category above to fetch live Amazon deals</p>
        </div>
      )}

      {/* Info */}
      <div className="bg-card rounded-2xl border border-border p-5 shadow-card max-w-3xl mt-6">
        <h3 className="text-sm font-bold text-foreground mb-3">How it Works</h3>
        <ol className="space-y-2 text-xs text-muted-foreground">
          <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">1</span> Select a marketplace and click a deal category</li>
          <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">2</span> Deals are fetched directly from Amazon — no links needed</li>
          <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">3</span> Select the deals you want and click Import</li>
          <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">4</span> Products are auto-categorized and shown to your users instantly</li>
        </ol>
        <div className="mt-3 p-3 bg-secondary rounded-xl">
          <p className="text-[11px] text-muted-foreground">
            <strong>Tip:</strong> Replace imported Amazon URLs with your Associates affiliate links from the Products tab to earn commissions.
          </p>
        </div>
      </div>
    </div>
  );
};

export default GlobalAmazonTab;
