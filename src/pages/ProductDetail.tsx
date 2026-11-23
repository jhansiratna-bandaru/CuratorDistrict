import { openDealUrl } from "@/lib/openDeal";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useCart } from "@/hooks/useCart";
import { useState, useEffect } from "react";
import { useProduct, trackAffiliateClick, useSimilarProducts } from "@/hooks/useData";
import { processProduct, processProducts } from "@/lib/productHelpers";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import DealCard from "@/components/DealCard";
import ShareDialog from "@/components/ShareDialog";
import CuratorOffers from "@/components/CuratorOffers";
import CustomDesignUploader from "@/components/CustomDesignUploader";
import { useCurrency } from "@/hooks/useCurrency";
import { productShareUrl } from "@/lib/shareUrl";
import { Star, ExternalLink, ArrowLeft, TrendingDown, CheckCircle, Bell, Sparkles, Share2 } from "lucide-react";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import ProductGallery from "@/components/ProductGallery";
import { Button } from '@/components/ui/button';
import { useWishlist } from "@/hooks/useWishlist";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useFlashSale, formatCountdown } from "@/hooks/useFlashSales";
import { Helmet } from "react-helmet-async";

const formatPriceTime = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
};

const ProductDetail = () => {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const idOrSlug = id || slug || "";
  const { data: rawProduct, isLoading } = useProduct(idOrSlug);
  const productId = (rawProduct as any)?.id;
  const { data: similarRaw } = useSimilarProducts(rawProduct?.category_id, productId);
  const { formatPrice } = useCurrency();
  const { add } = useCart();
  const navigate = useNavigate();
  const [shareOpen, setShareOpen] = useState(false);
  const [artworkUrl, setArtworkUrl] = useState<string | null>(null);
  const [customText, setCustomText] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [redirecting, setRedirecting] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("go") === "1",
  );

  useEffect(() => {
    supabase.from("admin_settings").select("value").eq("key", "whatsapp_group_url").maybeSingle()
      .then(({ data }) => { if (data?.value) setWhatsappUrl(data.value); });
  }, []);

  // URL masking — when a shared link includes ?go=1, redirect the visitor
  // straight to the best Amazon affiliate URL after tracking the click.
  useEffect(() => {
    if (!redirecting || !rawProduct) return;
    const listings = ((rawProduct as any).platform_listings || []) as Array<{
      id: string; price: number; affiliate_url: string; platform?: string;
    }>;
    const amazon = listings.find(
      (l) => /amazon/i.test(l.platform || "") || /amazon|amzn/i.test(l.affiliate_url || ""),
    ) || listings.reduce<any>((best, l) => (!best || l.price < best.price ? l : best), null);
    if (amazon?.affiliate_url && amazon.affiliate_url !== "#") {
      trackAffiliateClick(amazon.id, (rawProduct as any).id).finally(() => {
        window.location.replace(amazon.affiliate_url);
      });
    } else {
      setRedirecting(false);
    }
  }, [redirecting, rawProduct]);

  const processedTop = rawProduct ? processProduct(rawProduct as any) : null;
  const flash = useFlashSale(
    processedTop?.id ?? "",
    processedTop?.bestPrice ?? 0,
    processedTop?.storeType === "own",
  );
  const { user } = useAuth();
  const { isWishlisted, toggle } = useWishlist();
  const { toast } = useToast();
  const [trackBusy, setTrackBusy] = useState(false);

  const trackPrice = async () => {
    if (!processedTop) return;
    if (!user) {
      toast({ title: "Sign in to track prices", description: "We'll keep 30-day price trends for items you save." });
      navigate("/login");
      return;
    }
    if (isWishlisted(processedTop.id)) { navigate("/wishlist"); return; }
    setTrackBusy(true);
    const res = await toggle(processedTop.id);
    setTrackBusy(false);
    if ("error" in res) toast({ title: "Couldn't start tracking", description: res.error, variant: "destructive" });
    else toast({ title: "Price tracking on", description: "See its 30-day price changes anytime in Saved." });
  };

  if (redirecting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="h-10 w-10 mx-auto mb-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">Opening the deal…</p>
        </div>
      </div>
    );
  }

  const similarProducts = processProducts(similarRaw || [])
    .filter((p) => p.listings.length > 0)
    .slice(0, 8);

  const handleViewDeal = async (listingId: string, affiliateUrl: string) => {
    if (affiliateUrl && affiliateUrl !== "#") openDealUrl(affiliateUrl);
    trackAffiliateClick(listingId, productId).catch(() => {});
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col pb-16 md:pb-0">
        <><SideMenu /><BrandHeader /></>
        <main className="flex-1 container mx-auto px-4 py-6">
          <Skeleton className="h-5 w-28 mb-5" />
          <div className="grid md:grid-cols-2 gap-6">
            <Skeleton className="aspect-square rounded-xl" />
            <div className="space-y-3">
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-10 w-1/3" />
            </div>
          </div>
        </main>
        <Footer />
        <MobileBottomNav />
      </div>
    );
  }

  if (!rawProduct) {
    return (
      <div className="min-h-screen flex flex-col pb-16 md:pb-0">
        <><SideMenu /><BrandHeader /></>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-lg font-semibold text-foreground mb-1">Product not found</p>
            <Link to="/" className="text-sm text-primary hover:underline">Go back home</Link>
          </div>
        </div>
        <Footer />
        <MobileBottomNav />
      </div>
    );
  }

  const product = processedTop!;
  const variants = product.variants ?? [];
  const selectedVariant = variants.find(v => v.productId === selectedVariantId);
  const purchaseId = selectedVariant?.productId ?? product.id;
  const purchasePrice = selectedVariant
    ? (flash ? flash.optionPrice(selectedVariant.price) : selectedVariant.price)
    : flash?.price ?? product.bestPrice;
  const purchaseTitle = selectedVariant ? `${product.title} — ${selectedVariant.title}` : product.title;
  const purchaseImage = selectedVariant?.image || product.image;
  const variantRequired = variants.length > 0 && !selectedVariant?.available;
  const lowestPrice = product.listings.length > 0
    ? Math.min(...product.listings.map((l) => l.price))
    : 0;
  // Amazon asks that its prices show when they were last checked.
  const amazonPriceListing = product.storeType === "affiliate"
    ? product.listings.find((l) => /amazon/i.test(l.platform) || /amazon|amzn/i.test(l.affiliateUrl || ""))
    : undefined;
  const amazonPriceAsOf = formatPriceTime(amazonPriceListing?.priceFetchedAt);

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      <Helmet>
        <title>{`${product.title} | Curator District`}</title>
        <meta name="description" content={(product.shortDescription || product.fullDescription || product.title).slice(0, 155)} />
      </Helmet>
      <><SideMenu /><BrandHeader /></>
      <main className="flex-1 container mx-auto px-4 py-6">
        <Link to="/search?q=" className="inline-flex items-center gap-1 text-xs text-primary hover:underline mb-5">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to results
        </Link>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-10">
          <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="self-start">
            <ProductGallery
              images={Array.from(new Set([purchaseImage, ...(product.images || [])].filter(Boolean)))}
              videos={product.videos || []}
              alt={product.title}
            />
          </motion.div>

          <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {product.tags.map((tag) => (
                <span key={tag} className={`text-[10px] font-semibold px-2 py-1 rounded-md ${
                  tag === "Price Drop" ? "bg-deal-green/10 text-deal-green" : "bg-primary/10 text-primary"
                }`}>
                  {tag === "Price Drop" && <TrendingDown className="h-3 w-3 inline mr-0.5" />}
                  {tag}
                </span>
              ))}
            </div>
            {product.brand && (
              <div className="flex items-center gap-2">
                {product.brandLogo && (
                  <img src={product.brandLogo} alt={product.brand} className="h-5 w-5 object-contain" />
                )}
                {product.brandSlug ? (
                  <Link to={`/brand/${product.brandSlug}`}
                    className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground hover:text-foreground transition-colors">
                    {product.brand}
                  </Link>
                ) : (
                  <span className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">{product.brand}</span>
                )}
              </div>
            )}
            <h1 className="text-lg md:text-[22px] font-bold text-foreground leading-tight">{product.title}</h1>
            {product.rating > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`h-4 w-4 ${i < Math.round(product.rating) ? "fill-accent text-accent" : "text-border"}`} />
                  ))}
                </div>
                <span className="text-sm font-medium text-foreground">{product.rating}</span>
                {product.reviewCount > 0 && (
                  <span className="text-xs text-muted-foreground">({product.reviewCount.toLocaleString()} reviews)</span>
                )}
              </div>
            )}
            <div className="price-typography flex items-end gap-2">
              <span className="text-2xl font-extrabold text-foreground">{variants.length && !selectedVariant ? 'From ' : ''}${purchasePrice.toFixed(2)}</span>
              {flash && (
                <span className="text-base text-muted-foreground line-through">${(selectedVariant ? selectedVariant.price : Math.max(product.originalPrice, product.bestPrice)).toFixed(2)}</span>
              )}
              {!flash && product.originalPrice > product.bestPrice && (
                <>
                  <span className="text-base text-muted-foreground line-through">${product.originalPrice}</span>
                  <span className="text-xs font-bold bg-accent text-accent-foreground px-2 py-0.5 rounded-md">
                    -{product.discountPercent}%
                  </span>
                </>
              )}
            </div>
            {amazonPriceAsOf && (
              <p className="text-[11px] text-muted-foreground">
                Amazon price as of {amazonPriceAsOf}. Prices can change. The price on Amazon when you buy is the one you pay.
              </p>
            )}
            {flash && (
              <p className="inline-flex items-center gap-2 bg-destructive px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-destructive-foreground" role="status">
                Flash sale · ends in <span className="tabular-nums">{formatCountdown(flash.remaining)}</span>
              </p>
            )}
            {product.shortDescription && (
              <p className="text-[13px] md:text-sm text-foreground/90 leading-relaxed font-medium">{product.shortDescription}</p>
            )}
            {product.fullDescription && (
              <p className="text-[13px] md:text-sm text-muted-foreground leading-relaxed">{product.fullDescription}</p>
            )}
            {product.bestPlatform !== "N/A" && (
              <div className="flex items-center gap-1.5 text-xs text-deal-green font-medium">
                <CheckCircle className="h-3.5 w-3.5" /> Best price on {product.bestPlatform}
              </div>
            )}
            {product.storeType === "own" && product.allowCustomDesign && (
              <CustomDesignUploader
                productImage={product.image}
                note={product.customDesignNote}
                artworkUrl={artworkUrl}
                customText={customText}
                onArtwork={setArtworkUrl}
                onText={setCustomText}
              />
            )}
            {variants.length > 0 && <label className="block space-y-2 text-sm font-semibold text-foreground">
              <span>Size / colour</span>
              <select aria-label="Size / colour" value={selectedVariant?.productId ?? ''} onChange={e => setSelectedVariantId(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-3 text-foreground">
                <option value="">Select a variant</option>
                {variants.map(v => <option key={v.productId} value={v.productId} disabled={!v.available}>{v.title} — ${(flash ? flash.optionPrice(v.price) : v.price).toFixed(2)}{!v.available ? ' · Unavailable' : ''}</option>)}
              </select>
            </label>}
            {/* Primary CTAs: Buy Now (own store) or View Deal (affiliate) + Share */}
            <div className="flex items-stretch gap-2 pt-1">
              {product.storeType === "own" ? (
                <Button
                  disabled={variantRequired || (product.allowCustomDesign && !artworkUrl)}
                  onClick={() => {
                    add({
                      productId: purchaseId,
                      title: purchaseTitle,
                      image: purchaseImage,
                      price: purchasePrice,
                      ownerId: product.ownerId,
                      customization: product.allowCustomDesign || product.podProvider
                        ? { artwork_url: artworkUrl ?? undefined, custom_text: customText.trim() || undefined, pod: product.podProvider ?? undefined }
                        : undefined,
                    });
                    navigate("/cart");
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 gradient-gold text-primary-foreground font-bold text-sm px-4 py-3.5 rounded-full shadow-warm hover:opacity-90 transition active:scale-[0.98] disabled:opacity-50"
                >
                  {variantRequired ? 'Select a variant' : product.allowCustomDesign && !artworkUrl ? "Upload your design first" : "Buy Now"}
                </Button>
              ) : (
                product.listings.length > 0 && (
                  <button
                    onClick={() => {
                      const best = product.listings.reduce((b, l) => (!b || l.price < b.price ? l : b), product.listings[0]);
                      if (best) handleViewDeal(best.id, best.affiliateUrl);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 gradient-gold text-primary-foreground font-bold text-sm px-4 py-3.5 rounded-full shadow-warm hover:opacity-90 transition active:scale-[0.98]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    View Deal
                  </button>
                )
              )}
              <button
                onClick={() => setShareOpen(true)}
                aria-label="Share this deal"
                className="inline-flex items-center justify-center px-4 py-3.5 rounded-full border border-border bg-secondary text-foreground hover:border-primary hover:bg-primary/5 transition active:scale-[0.98]"
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={trackPrice}
              disabled={trackBusy}
              aria-pressed={isWishlisted(product.id)}
              className="flex items-center gap-1.5 text-xs font-medium text-accent bg-accent/10 px-3 py-2 rounded-lg hover:bg-accent/20 transition-colors w-fit disabled:opacity-60"
            >
              <Bell className="h-3.5 w-3.5" /> {isWishlisted(product.id) ? "Tracking price · View in Saved" : "Track Price"}
            </button>
          </motion.div>
        </div>

        {/* Comparison table */}
        {!variants.length && <CuratorOffers productId={product.id} listings={product.listings} />}

        {/* Comparison table */}
        {product.listings.length > 0 && !variants.length && (
          <section className="mb-10">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-xl">📊</span>
              <div>
                <h2 className="font-display text-lg text-foreground">Price Comparison</h2>
                <p className="text-xs text-muted-foreground">The lowest price is highlighted.</p>
              </div>
            </div>
            <div className="rounded-2xl border border-border overflow-hidden shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full bg-card text-sm">
                  <thead>
                    <tr className="bg-gradient-to-r from-secondary via-secondary/70 to-secondary text-foreground">
                      <th className="text-left px-4 py-3 font-bold text-[11px] uppercase tracking-[0.12em]">Platform</th>
                      <th className="text-left px-4 py-3 font-bold text-[11px] uppercase tracking-[0.12em]">Price</th>
                      <th className="text-left px-4 py-3 font-bold text-[11px] uppercase tracking-[0.12em] hidden sm:table-cell">Delivery</th>
                      <th className="text-left px-4 py-3 font-bold text-[11px] uppercase tracking-[0.12em] hidden sm:table-cell">Rating</th>
                      <th className="text-right px-4 py-3 font-bold text-[11px] uppercase tracking-[0.12em]">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {product.listings.map((listing) => {
                      const isLowest = listing.price === lowestPrice;
                      return (
                        <tr
                          key={listing.id}
                          className={`border-t border-border transition ${
                            isLowest
                              ? "bg-gradient-to-r from-primary/10 via-primary/5 to-transparent"
                              : "hover:bg-secondary/40"
                          }`}
                        >
                          <td className="px-4 py-3.5 font-semibold text-foreground text-sm">
                            <div className="flex items-center gap-2">
                              {listing.platform}
                              {isLowest && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground">
                                  LOWEST
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="price-typography px-4 py-3.5">
                            <span className={`font-extrabold text-base ${isLowest ? "text-primary" : "text-foreground"}`}>
                              ${listing.price}
                            </span>
                            {!isLowest && (
                              <span className="text-[10px] text-muted-foreground ml-1.5">
                                (+${(listing.price - lowestPrice).toFixed(2)})
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground hidden sm:table-cell">{listing.deliveryTime}</td>
                          <td className="px-4 py-3.5 hidden sm:table-cell">
                            {listing.rating > 0 && (
                              <div className="flex items-center gap-1">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                <span className="text-xs font-medium">{listing.rating}</span>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              onClick={() => {
                                if (product.storeType === "own") {
                                  if (product.allowCustomDesign && !artworkUrl) {
                                    window.scrollTo({ top: 0, behavior: "smooth" });
                                    return;
                                  }
                                  add({
                                    productId: product.id,
                                    title: product.title,
                                    image: product.image,
                                    price: listing.price,
                                    ownerId: product.ownerId,
                                    customization: product.allowCustomDesign || product.podProvider
                                      ? { artwork_url: artworkUrl ?? undefined, custom_text: customText.trim() || undefined, pod: product.podProvider ?? undefined }
                                      : undefined,
                                  });
                                  navigate("/cart");
                                  return;
                                }
                                handleViewDeal(listing.id, listing.affiliateUrl);
                              }}
                              className={`inline-flex items-center gap-1 text-[11px] font-bold px-3.5 py-2 rounded-full transition ${
                                isLowest
                                  ? "gradient-gold text-primary-foreground hover:opacity-90 shadow-warm"
                                  : "bg-foreground text-background hover:bg-primary"
                              }`}
                            >
                              {product.storeType === "own" ? (
                                "Buy Now"
                              ) : (
                                <>
                                  View Deal <ExternalLink className="h-3 w-3" />
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* Suggested products */}
        {similarProducts.length > 0 && (
          <section className="mb-10">
            <h2 className="text-base font-bold text-foreground mb-3 flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-primary/10">
                <Sparkles className="h-4 w-4 text-primary" />
              </div>
              You Might Also Like
            </h2>
            <div className="editorial-product-grid">
              {similarProducts.map((product, i) => (
                <DealCard key={product.id} product={product} index={i} />
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
      <MobileBottomNav />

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
    </div>
  );
};

export default ProductDetail;
