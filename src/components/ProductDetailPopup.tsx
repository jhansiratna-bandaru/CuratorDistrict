import { openDealUrl } from "@/lib/openDeal";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { trackAffiliateClick } from "@/hooks/useData";
import { supabase } from "@/integrations/supabase/client";
import { Star, ExternalLink, TrendingDown, ShoppingBag, Package, Truck, AlertTriangle, ChevronLeft, ChevronRight, Share2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ShareDialog from "@/components/ShareDialog";
import type { ProcessedProduct } from "@/lib/productHelpers";
import { useCurrency } from "@/hooks/useCurrency";
import { productShareUrl } from "@/lib/shareUrl";
import { recordProductView } from "@/lib/recentActivity";

interface ProductDetailPopupProps {
  product: ProcessedProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ProductDetailPopup = ({ product, open, onOpenChange }: ProductDetailPopupProps) => {
  const navigate = useNavigate();
  const { formatPrice } = useCurrency();
  const [currentImageIdx, setCurrentImageIdx] = useState(0);
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    supabase.from("admin_settings").select("value").eq("key", "whatsapp_group_url").maybeSingle()
      .then(({ data }) => { if (data?.value) setWhatsappUrl(data.value); });
  }, []);

  useEffect(() => {
    if (open && product) {
      recordProductView({ id: product.id, category: product.category, brand: product.brand });
    }
  }, [open, product]);
  
  if (!product) return null;

  const images = product.images && product.images.length > 0 ? product.images : [product.image];

  const handleViewDeal = async (listingId: string, url: string) => {
    if (product.storeType === "own") {
      onOpenChange(false);
      navigate(`/product/${product.id}`);
      return;
    }
    if (url && url !== "#") openDealUrl(url);
    trackAffiliateClick(listingId, product.id, product.category).catch(() => {});
  };

  const prevImage = () => setCurrentImageIdx((i) => (i > 0 ? i - 1 : images.length - 1));
  const nextImage = () => setCurrentImageIdx((i) => (i < images.length - 1 ? i + 1 : 0));

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setCurrentImageIdx(0); }}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto bg-card border-border p-0 gap-0 rounded-2xl">
        {/* Product Images */}
        <div className="relative gradient-curator p-6 border-b border-border">
          <img
            src={images[currentImageIdx] || product.image}
            alt={product.title}
            className="w-full h-52 md:h-60 object-contain mx-auto cursor-pointer drop-shadow-md"
            onClick={() => {
              const best = product.listings.find(l => l.price === product.bestPrice) || product.listings[0];
              if (best) handleViewDeal(best.id, best.affiliateUrl);
            }}
            onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder.svg'; }}
          />
          {images.length > 1 && (
            <>
              <button onClick={prevImage} className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 backdrop-blur border border-border rounded-full p-1.5 hover:bg-white shadow-card transition">
                <ChevronLeft className="h-4 w-4 text-foreground" />
              </button>
              <button onClick={nextImage} className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 backdrop-blur border border-border rounded-full p-1.5 hover:bg-white shadow-card transition">
                <ChevronRight className="h-4 w-4 text-foreground" />
              </button>
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                {images.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentImageIdx(idx)}
                    className={`h-1.5 rounded-full transition-all ${idx === currentImageIdx ? "w-5 bg-primary" : "w-1.5 bg-foreground/25"}`}
                  />
                ))}
              </div>
            </>
          )}
          {product.discountPercent > 0 && (
            <span className="absolute top-3 left-3 bg-white text-foreground text-[11px] font-bold px-2.5 py-1 rounded-full shadow-card">
              −{product.discountPercent}%
            </span>
          )}
          {product.isPriceDrop && (
            <span className="absolute top-3 right-3 bg-deal-green text-deal-green-foreground text-[11px] font-bold px-2 py-1 rounded-full flex items-center gap-1 shadow-card">
              <TrendingDown className="h-3 w-3" /> Price Drop
            </span>
          )}
        </div>

        {/* Thumbnail strip */}
        {images.length > 1 && (
          <div className="flex gap-1.5 px-4 py-2 border-b border-border overflow-x-auto">
            {images.map((img, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentImageIdx(idx)}
                className={`shrink-0 w-12 h-12 rounded-md border-2 overflow-hidden transition-all ${
                  idx === currentImageIdx ? "border-primary" : "border-border hover:border-primary/40"
                }`}
              >
                <img src={img} alt="" className="w-full h-full object-contain bg-background"
                  onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder.svg'; }} />
              </button>
            ))}
          </div>
        )}

        {/* Content */}
        <div className="p-4 md:p-5 space-y-4">
          <DialogHeader className="text-left">
            <div className="flex items-start justify-between gap-2">
              <DialogTitle className="text-base md:text-lg font-bold text-foreground leading-snug flex-1">
                {product.title}
              </DialogTitle>
              <button
                onClick={() => setShareOpen(true)}
                className="shrink-0 p-2 rounded-lg bg-secondary hover:bg-secondary/80 border border-border transition-colors"
                title="Share this deal"
                aria-label="Share this deal"
              >
                <Share2 className="h-4 w-4 text-primary" />
              </button>
            </div>
          </DialogHeader>

          {/* Rating */}
          {product.rating > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`h-3.5 w-3.5 ${i < Math.round(product.rating) ? "fill-amber-400 text-amber-400" : "text-border"}`} />
                ))}
              </div>
              <span className="text-xs text-muted-foreground">
                {product.rating.toFixed(1)} ({product.reviewCount.toLocaleString()} reviews)
              </span>
            </div>
          )}

          {/* Price */}
          <div className="rounded-2xl p-4 border border-primary/20 bg-gradient-to-br from-primary/5 via-secondary/40 to-transparent">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-foreground">
                {product.bestPrice > 0 ? formatPrice(product.bestPrice) : "View Price"}
              </span>
              {product.originalPrice > product.bestPrice && (
                <span className="text-sm text-muted-foreground line-through">
                  {formatPrice(product.originalPrice)}
                </span>
              )}
              {product.originalPrice > product.bestPrice && (
                <span className="ml-auto text-[11px] font-bold bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
                  −{product.discountPercent}%
                </span>
              )}
            </div>
            {product.originalPrice > product.bestPrice && (
              <div className="mt-3 inline-flex items-center gap-1.5 bg-deal-green text-deal-green-foreground rounded-full px-3 py-1.5">
                <TrendingDown className="h-3.5 w-3.5" />
                <span className="text-xs font-bold tracking-tight">
                  You save {formatPrice(product.originalPrice - product.bestPrice)}
                </span>
              </div>
            )}
            {product.bestPlatform !== "N/A" && (
              <p className="text-[11px] text-muted-foreground mt-2">
                Best price on <span className="font-semibold text-foreground">{product.bestPlatform}</span>
              </p>
            )}
          </div>

          {/* Description */}
          {(product.shortDescription || product.fullDescription) && (
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-1">Description</h4>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {product.fullDescription || product.shortDescription}
              </p>
            </div>
          )}

          {/* Tags */}
          {product.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {product.tags.map((tag) => (
                <span key={tag} className="text-[10px] font-medium px-2 py-0.5 rounded bg-secondary text-muted-foreground border border-border">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Platform Listings */}
          {product.listings.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-1.5">
                <Package className="h-4 w-4 text-muted-foreground" /> Available on {product.listings.length} platform{product.listings.length > 1 ? 's' : ''}
              </h4>
              <div className="space-y-2">
                {product.listings.map((listing) => {
                  const isLowest = listing.price === product.bestPrice;
                  return (
                    <div
                      key={listing.id}
                      className={`flex items-center justify-between p-3 rounded-xl border transition ${
                        isLowest
                          ? "bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/40 ring-1 ring-primary/20"
                          : "bg-background border-border"
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{listing.platform}</span>
                          {isLowest && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">
                              LOWEST
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          {listing.inStock ? (
                            <span className="text-[10px] text-deal-green font-medium">In Stock</span>
                          ) : (
                            <span className="text-[10px] text-destructive font-medium">Out of Stock</span>
                          )}
                          {listing.deliveryTime && (
                            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                              <Truck className="h-2.5 w-2.5" /> {listing.deliveryTime}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className={`text-sm font-bold ${isLowest ? "text-primary" : "text-foreground"}`}>{formatPrice(listing.price)}</span>
                          {listing.originalPrice > listing.price && (
                            <span className="text-[10px] text-muted-foreground line-through block">
                              {formatPrice(listing.originalPrice)}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); handleViewDeal(listing.id, listing.affiliateUrl); }}
                          className={`text-xs font-semibold px-3 py-2 rounded-full flex items-center gap-1 transition ${
                            isLowest
                              ? "bg-primary text-primary-foreground hover:opacity-90 shadow-warm"
                              : "bg-secondary text-foreground border border-border hover:bg-foreground hover:text-background"
                          }`}
                        >
                          <ExternalLink className="h-3 w-3" /> View
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main CTA */}
          {Boolean(product.variants?.length) && <p className="text-sm font-semibold text-foreground">{product.variants?.length} size / colour options</p>}
          {product.listings.length > 0 && (
            <button
              onClick={() => { const best = product.listings.find(l => l.price === product.bestPrice) || product.listings[0]; handleViewDeal(best.id, best.affiliateUrl); }}
              className="w-full gradient-gold text-primary-foreground py-3.5 rounded-full text-sm font-bold hover:opacity-90 transition shadow-warm flex items-center justify-center gap-2"
            >
              <ShoppingBag className="h-4 w-4" /> {product.variants?.length ? 'Select variant' : 'View Deal'} — {product.variants?.length ? 'from ' : ''}{formatPrice(product.bestPrice)}
            </button>
          )}

          {/* Disclaimer */}
          <div className="flex items-start gap-2 p-3 bg-secondary rounded-lg border border-border">
            <AlertTriangle className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
            <p className="text-[10px] text-muted-foreground leading-relaxed">
              <span className="font-semibold">Disclaimer:</span> Clicking "View Deal" will redirect you to an external website. Curator District is not responsible for the content, pricing accuracy, or transactions on third-party sites. Affiliate commissions may apply at no extra cost to you.
            </p>
          </div>
        </div>
      </DialogContent>

      {/* Share popup */}
      {(() => {
        const shareLink = productShareUrl(product.id);
        const amazonListing = product.listings.find(
          (l) => /amazon/i.test(l.platform) || /amazon|amzn/i.test(l.affiliateUrl || ""),
        );
        const discountTxt = product.discountPercent > 0 ? `${product.discountPercent}% OFF — ` : "";
        const priceLine = product.originalPrice > product.bestPrice
          ? `(${discountTxt}was ${formatPrice(product.originalPrice)})` : "";
        const saveLine = product.originalPrice > product.bestPrice
          ? `\n💰 You save ${formatPrice(product.originalPrice - product.bestPrice)}` : "";
        const richText = `🔥 ${product.title}\n\n💥 Now ONLY ${formatPrice(product.bestPrice)} ${priceLine}${saveLine}\n\n🛒 Grab the deal:\n👉 ${shareLink}`;
        return (
          <ShareDialog
            open={shareOpen}
            onOpenChange={setShareOpen}
            title={product.title}
            productPageUrl={shareLink}
            amazonUrl={amazonListing?.affiliateUrl || null}
            productId={product.id}
            whatsappRichText={richText}
          />
        );
      })()}
    </Dialog>
  );
};

export default ProductDetailPopup;
