import { ArrowRight, CheckCircle2, ExternalLink, ShoppingBag, XCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/useCart";
import { useCurrency } from "@/hooks/useCurrency";
import { useFlashSales, useNow } from "@/hooks/useFlashSales";
import { trackAffiliateClick } from "@/hooks/useData";
import { useToast } from "@/hooks/use-toast";
import { openDealUrl } from "@/lib/openDeal";
import { needsDesignBeforePurchase } from "@/lib/purchaseRules";
import type { DiscoveredLook } from "@/lib/lookDiscovery";
import type { ProcessedProduct } from "@/lib/productHelpers";
import { activeFlashPrice } from "../../supabase/functions/_shared/shop-checkout-rules";

export default function LookShoppingDialog({ look, onClose }: {
  look: DiscoveredLook | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { add } = useCart();
  const { toast } = useToast();
  const { formatPrice } = useCurrency();
  const { data: flashSales } = useFlashSales();
  const hasRelevantSale = Boolean(look?.products.some((product) =>
    product.storeType === "own" && flashSales?.some((sale) => sale.product_id === product.id),
  ));
  const now = useNow(hasRelevantSale);

  if (!look) return null;

  const priceFor = (product: ProcessedProduct) => {
    if (product.storeType !== "own") return product.bestPrice;
    const sale = flashSales?.find((row) => row.product_id === product.id && activeFlashPrice(product.bestPrice, row, now) != null);
    return sale ? activeFlashPrice(product.bestPrice, sale, now) ?? product.bestPrice : product.bestPrice;
  };
  const total = look.products.reduce((sum, product) => sum + Math.max(0, priceFor(product)), 0);
  const hasOptions = look.products.some((product) => product.variants?.length);
  const isAvailable = (product: ProcessedProduct) => product.storeType === "own"
    ? product.bestPrice > 0 || Boolean(product.variants?.some((variant) => variant.available))
    : product.listings.length > 0;

  const buy = (product: ProcessedProduct) => {
    if (product.storeType === "own") {
      if (needsDesignBeforePurchase(product) || product.variants?.length) {
        onClose();
        navigate(`/product/${product.id}`);
        return;
      }
      const { replaced } = add({
        productId: product.id,
        title: product.title,
        image: product.image,
        price: priceFor(product),
        ownerId: product.ownerId,
      });
      if (replaced) toast({ title: "Bag updated", description: "Your bag now holds items from this store only." });
      onClose();
      navigate("/cart");
      return;
    }

    const best = product.listings.reduce((current, listing) => !current || listing.price < current.price ? listing : current, product.listings[0]);
    if (!best) return;
    if (best.affiliateUrl && best.affiliateUrl !== "#") openDealUrl(best.affiliateUrl);
    trackAffiliateClick(best.id, product.id).catch(() => {});
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-5 pr-12 text-left md:px-7">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Curated by {look.curator.name}</p>
          <DialogTitle className="font-display text-2xl md:text-3xl">{look.name}</DialogTitle>
          <DialogDescription>{look.description || `${look.products.length} pieces selected to work together.`}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-2 md:px-7">
          {look.products.map((product) => {
            const available = isAvailable(product);
            const requiresOptions = product.storeType === "own" && (needsDesignBeforePurchase(product) || Boolean(product.variants?.length));
            return (
              <article key={product.id} className="grid grid-cols-[76px_minmax(0,1fr)] gap-3 border-b border-border py-4 last:border-0 sm:grid-cols-[92px_minmax(0,1fr)_auto] sm:gap-4">
                <Link to={`/product/${product.id}`} onClick={onClose} className="h-[92px] overflow-hidden bg-secondary sm:h-[110px]">
                  <img src={product.image} alt={product.title} className="h-full w-full object-cover" loading="lazy" />
                </Link>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{product.category}</p>
                  <Link to={`/product/${product.id}`} onClick={onClose} className="mt-1 line-clamp-2 text-sm font-medium leading-snug text-foreground hover:underline">{product.title}</Link>
                  <p className="mt-2 text-base font-bold text-foreground">{product.variants?.length ? "From " : ""}{formatPrice(priceFor(product))}</p>
                  <p className={`mt-1 flex items-center gap-1 text-[11px] ${available ? "text-deal-green" : "text-muted-foreground"}`}>
                    {available ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {available ? (product.storeType === "own" ? "Available from this shop" : `Available on ${product.bestPlatform}`) : "Currently unavailable"}
                  </p>
                </div>
                <div className="col-span-2 flex items-center sm:col-span-1 sm:self-center">
                  <Button size="sm" variant={product.storeType === "own" ? "default" : "outline"} disabled={!available} onClick={() => buy(product)} className="w-full sm:w-auto">
                    {product.storeType === "own" ? <ShoppingBag className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
                    {!available ? "Unavailable" : requiresOptions ? "Choose options" : product.storeType === "own" ? "Add to bag" : "View deal"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="shrink-0 border-t border-border bg-secondary/35 px-5 py-4 md:px-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Complete look</p>
              <p className="text-xl font-bold text-foreground">{hasOptions ? "From " : ""}{formatPrice(total)}</p>
            </div>
            <Button variant="outline" asChild>
              <Link to={`/shop/${look.curator.slug}`} onClick={onClose}>Visit {look.curator.name}<ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">Items from different sellers are purchased separately. Shipping and taxes are calculated at checkout; external seller prices may change.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
