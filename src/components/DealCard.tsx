import { openDealUrl } from "@/lib/openDeal";
import { isCustomizableProduct } from "@/lib/customizableProduct";
import { needsDesignBeforePurchase } from "@/lib/purchaseRules";
import { useState, useEffect, forwardRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ExternalLink, ShoppingBag, Star, Shirt, Sofa } from "lucide-react";
import type { ProcessedProduct } from "@/lib/productHelpers";
import { useCurrency } from "@/hooks/useCurrency";
import { trackAffiliateClick } from "@/hooks/useData";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import WishlistButton from "@/components/WishlistButton";
import ShareDialog from "@/components/ShareDialog";
import ProductInteractions from "@/components/ProductInteractions";
import VisualizeDialog, { type VisualizeMode } from "@/components/VisualizeDialog";
import { visualizeCapability } from "@/lib/visualize";
import { useCardConfig, RATIO_CLASS, CLAMP_CLASS } from "@/lib/cardConfig";
import { productShareUrl } from "@/lib/shareUrl";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { useFlashSale, formatCountdown } from "@/hooks/useFlashSales";

interface DealCardProps {
  product: ProcessedProduct;
  index?: number;
  curatorName?: string;
  curatorSlug?: string;
  ownerId?: string | null;
  showBadge?: "new" | "saved" | null;
  savedCount?: number;
  homePresentation?: "standard" | "feature";
  highlighted?: boolean;
}

// Cached curator map so cards can display "by <curator>"
const useCuratorMap = () => {
  return useQuery({
    queryKey: ["curator-map"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug");
      const map: Record<string, { name: string; slug: string }> = {};
      (data || []).forEach((r: any) => {
        map[r.user_id] = { name: r.display_name, slug: r.shop_slug };
      });
      return map;
    },
    staleTime: 5 * 60 * 1000,
  });
};

const buildHighlightedSalesCopy = (product: ProcessedProduct) => {
  const storedCopy = (product.fullDescription || product.shortDescription || "").trim();
  if (storedCopy.length >= 300) return storedCopy;

  const productName = product.title.replace(/\s+/g, " ").trim();
  const category = product.category && product.category !== "Uncategorized"
    ? product.category.toLowerCase()
    : "everyday";
  const brandLead = product.brand ? ` from ${product.brand}` : "";
  const valueLead = product.discountPercent > 0
    ? ` With a current saving of ${product.discountPercent}%, it offers a timely way to shop with value in mind.`
    : "";
  const salesCopy = `${productName}${brandLead} is a curated ${category} find selected for shoppers who value useful details, confident design, and everyday practicality.${valueLead} Explore how it could fit your space or routine, then open the product page to review current specifications, availability, and purchase options.`;

  return storedCopy ? `${storedCopy} ${salesCopy}` : salesCopy;
};

const DealCard = forwardRef<HTMLDivElement, DealCardProps>(({
  product,
  index = 0,
  curatorName,
  curatorSlug,
  ownerId,
  showBadge = null,
  savedCount,
  homePresentation,
  highlighted = false,
}, ref) => {
  const { formatPrice } = useCurrency();
  const navigate = useNavigate();
  const { add } = useCart();
  const { toast } = useToast();
  const [shareOpen, setShareOpen] = useState(false);
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [visualizeMode, setVisualizeMode] = useState<VisualizeMode | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const { data: curatorMap } = useCuratorMap();
  const cfg = useCardConfig();
  const auto = visualizeCapability(product.title, product.category, product.tags);
  const capability =
    product.visualizeMode === "off"
      ? { tryOn: false, room: false }
      : product.visualizeMode === "tryon"
        ? { tryOn: true, room: false }
        : product.visualizeMode === "room"
          ? { tryOn: false, room: true }
          : auto;

  useEffect(() => {
    if (!shareOpen || whatsappUrl) return;
    supabase
      .from("admin_settings")
      .select("value")
      .eq("key", "whatsapp_group_url")
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value) setWhatsappUrl(data.value);
      });
  }, [shareOpen, whatsappUrl]);

  const bestListing = product.listings.reduce(
    (best, l) => (!best || l.price < best.price ? l : best),
    product.listings[0],
  );

  const isOwnStore = product.storeType === "own";
  // Own-shop only; for products with options the sale lowers the "From" price (checkout re-applies it).
  const flash = useFlashSale(product.id, product.bestPrice, isOwnStore);
  const displayPrice = flash?.price ?? product.bestPrice;
  const wasPrice = flash ? Math.max(product.originalPrice, product.bestPrice) : product.originalPrice;
  const productHref = `/product/${product.id}`;

  const goToAmazon = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOwnStore) {
      if (needsDesignBeforePurchase(product) || product.variants?.length) {
        navigate(`/product/${product.id}`);
        return;
      }
      const { replaced } = add({
        productId: product.id,
        title: product.title,
        image: product.image,
        price: displayPrice,
        ownerId: product.ownerId,
      });
      if (replaced) {
        toast({ title: "Bag updated", description: "Your bag now holds items from this store only." });
      }
      navigate("/cart");
      return;
    }
    if (!bestListing) return;
    if (bestListing.affiliateUrl && bestListing.affiliateUrl !== "#") {
      openDealUrl(bestListing.affiliateUrl);
    }
    trackAffiliateClick(bestListing.id, product.id).catch(() => {});
  };

  const goToProductPage = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigate(`/product/${product.id}`);
  };

  const openShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShareOpen(true);
  };

  const shareLink = productShareUrl(product.id);
  const amazonListing =
    product.listings.find(
      (l) => /amazon/i.test(l.platform) || /amazon|amzn/i.test(l.affiliateUrl || ""),
    ) || bestListing;

  const discountTxt = product.discountPercent > 0 ? `${product.discountPercent}% OFF — ` : "";
  const priceLine =
    product.originalPrice > product.bestPrice
      ? `(${discountTxt}was ${formatPrice(product.originalPrice)})`
      : "";
  const saveLine =
    product.originalPrice > product.bestPrice
      ? `\n💰 You save ${formatPrice(product.originalPrice - product.bestPrice)}`
      : "";
  const richText = `🔥 ${product.title}\n\n💥 Now ONLY ${formatPrice(product.bestPrice)} ${priceLine}${saveLine}\n\n🛒 Grab the deal:\n👉 ${shareLink}`;

  // Curator lookup
  const resolved =
    (ownerId && curatorMap?.[ownerId]) ||
    (curatorName ? { name: curatorName, slug: curatorSlug || "" } : null);
  const curator = resolved || { name: "ShopNyraHomeCo", slug: "shopnyrahomeco" };

  const platform = amazonListing?.platform || "Amazon";
  const rating = product.rating || amazonListing?.rating || 0;
  const reviewCount = product.reviewCount || amazonListing?.reviewCount || 0;
  const formattedReviews =
    reviewCount >= 1000 ? `${(reviewCount / 1000).toFixed(1)}K` : `${reviewCount}`;
  const showHighlightedDescription = highlighted || homePresentation === "feature";
  const storedHighlightedDescription = (product.fullDescription || product.shortDescription || "").trim();
  const captionCacheKey = JSON.stringify(["cd-spotlight-caption-v1", product.id, product.title, storedHighlightedDescription]);
  const { data: aiSpotlightCaption } = useQuery({
    queryKey: ["spotlight-caption", product.id, product.title, storedHighlightedDescription],
    enabled: homePresentation === "feature",
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        const cached = localStorage.getItem(captionCacheKey);
        if (cached) return cached;
      } catch { /* Storage is optional. */ }
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: { mode: "spotlight", product_id: product.id },
      });
      // Caption is optional decoration: if AI is unavailable (e.g. out of credits),
      // quietly fall back to the stored description instead of surfacing an error.
      if (error || data?.error) return "";
      const caption = typeof data?.result === "string" ? data.result.trim() : "";
      if (!caption) return "";
      try { localStorage.setItem(captionCacheKey, caption); } catch { /* Storage is optional. */ }
      return caption;
    },
  });
  const highlightedDescription = showHighlightedDescription
    ? storedHighlightedDescription || buildHighlightedSalesCopy(product)
    : "";
  const descriptionNeedsExpansion = highlightedDescription.length > 360;
  const visibleDescription =
    descriptionNeedsExpansion && !descriptionExpanded
      ? `${highlightedDescription.slice(0, 360).trimEnd()}…`
      : highlightedDescription;
  const cardRadius = Math.min(cfg.cornerRadius || 8, 12);

  return (
    <div
      ref={ref}
      onClick={goToProductPage}
      className={`deal-card ${homePresentation ? `home-deal-card home-deal-card--${homePresentation}` : ""} cursor-pointer group flex flex-col w-[180px] sm:w-[220px] md:w-auto shrink-0 snap-start overflow-hidden border border-border bg-card p-2 ${
        cfg.cardStyle === "shadow" ? "shadow-lg" : ""
      }`}
      style={{ borderRadius: `${cardRadius}px` }}
    >
      {/* Editorial full-bleed image tile */}
      <div
        className={`deal-card__media relative ${RATIO_CLASS[cfg.imageRatio]} ${homePresentation ? "min-h-0 flex-1" : ""} overflow-hidden bg-card`}
        style={{ borderRadius: `${cardRadius}px` }}
      >
        {product.isHidden && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-background/70">
            <span className="text-[10px] uppercase tracking-[0.24em] text-foreground border border-foreground/40 px-3 py-1 bg-background">
              Expired
            </span>
          </div>
        )}
        <Link to={productHref} onClick={(e) => e.stopPropagation()} className="block h-full w-full" aria-label={product.title}>
        <img
          src={product.image}
          alt={product.title}
          className={`w-full h-full object-cover ${cfg.imageZoomOnHover ? "group-hover:scale-[1.04]" : ""} transition-transform duration-[900ms] ease-out ${
            product.isHidden ? "grayscale opacity-70" : ""
          }`}
          loading="lazy"
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/placeholder.svg";
          }}
        />
        </Link>

        {/* Bottom overlay wash — appears on hover, holds the CTA */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

        {/* Top-left NEW / saved / discount marks */}
        {isCustomizableProduct(product) && (
          <span className="absolute left-0 top-10 z-10 inline-flex max-w-full items-center gap-1 bg-primary px-2 py-1 text-[9px] font-bold text-primary-foreground">
            <Shirt className="h-3 w-3 shrink-0" aria-hidden="true" /> Customizable
          </span>
        )}
        {homePresentation === "feature" && <span className="home-spotlight-badge">SPOTLIGHT</span>}
        {homePresentation !== "feature" && showBadge === "new" && cfg.showNewBadge && (
          <span
            style={{ backgroundColor: cfg.badgeBg, color: cfg.badgeText }}
            className="absolute top-3 left-3 text-[9px] font-bold uppercase tracking-[0.22em] px-2.5 py-1">
            New
          </span>
        )}
        {showBadge === "saved" && typeof savedCount === "number" && (
          <span className="absolute top-3 left-3 bg-white/95 text-foreground text-[10px] font-semibold px-2.5 py-1 flex items-center gap-1">
            <span className="text-primary">♥</span> {savedCount}
          </span>
        )}
        {flash && !product.isHidden && (
          <span
            className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 bg-destructive px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-destructive-foreground"
            aria-label={`Flash sale ends in ${formatCountdown(flash.remaining)}`}
          >
            Flash sale · <span className="tabular-nums">{formatCountdown(flash.remaining)}</span>
          </span>
        )}
        {homePresentation !== "feature" && !showBadge && !flash && !product.isHidden && product.discountPercent > 0 && cfg.showDiscountBadge && (
          <span
            style={{ backgroundColor: cfg.badgeBg, color: cfg.badgeText }}
            className="home-discount-badge absolute top-3 left-3 text-[10px] font-bold tracking-wider px-2.5 py-1">
            −{product.discountPercent}%
          </span>
        )}

        {/* Wishlist — top right */}
        {cfg.showWishlist && (
          <div className="absolute top-2.5 right-2.5 z-10">
            <WishlistButton productId={product.id} />
          </div>
        )}

        {homePresentation === "feature" && (
          <div className="home-feature-story pointer-events-none absolute inset-x-0 bottom-0 text-right">
            <p className="ml-auto font-display italic">{aiSpotlightCaption || product.title.split(/[,|]/)[0].split(/\s+/).slice(0, 7).join(" ")}</p>
            <p className="ml-auto mt-3">{product.brand || product.category} · The curator edit</p>
          </div>
        )}

        {/* Hover CTA over image */}
        {cfg.showHoverCta && (
        <Button variant="ghost"
          onClick={goToAmazon}
          className="deal-card-editorial-action hidden md:block absolute left-1/2 bottom-4 -translate-x-1/2 px-5 py-2.5 rounded-full bg-white text-black text-[10px] opacity-0 group-hover:opacity-100 transition-opacity duration-500 whitespace-nowrap"
        >
          {isOwnStore ? cfg.ctaLabelOwn : cfg.ctaLabelAffiliate}
        </Button>
        )}
      </div>

      {/* Editorial info block — serif title, curator italic byline */}
      <div className={`deal-card-info ${homePresentation ? "pt-2.5 md:pt-3" : "pt-4 md:pt-5"} px-0.5 flex flex-col ${homePresentation ? "" : "flex-1"}`}>
        {cfg.showBrand && product.brand && (() => {
          const inner = product.brandLogo ? (
            <img
              src={product.brandLogo}
              alt={`${product.brand} logo`}
              loading="lazy"
              className="h-4 md:h-5 w-auto max-w-[90px] object-contain object-left opacity-80"
            />
          ) : (
            <span className="text-[9.5px] md:text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              {product.brand}
            </span>
          );
          return product.brandSlug ? (
            <Button variant="ghost"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/brand/${product.brandSlug}`);
              }}
              className="mb-1 flex items-center hover:opacity-100 transition-opacity"
              aria-label={product.brand}
            >
              {inner}
            </Button>
          ) : (
            <span className="mb-1 flex items-center">{inner}</span>
          );
        })()}

        {cfg.showTitle && (
          <h3 className={`deal-card-editorial-copy deal-card-editorial-title text-[11px] md:text-[12px] text-foreground leading-relaxed ${CLAMP_CLASS[cfg.titleLines] || "line-clamp-2"} font-normal`}>
            <Link to={productHref} onClick={(e) => e.stopPropagation()} className="hover:underline underline-offset-2">
              {product.title}
            </Link>
          </h3>
        )}


        {/* Curator byline */}
        {cfg.showCurator && (curator.slug ? (
          <Button variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/shop/${curator.slug}`);
            }}
            className="deal-card-editorial-copy mt-1.5 text-[8px] md:text-[9px] text-muted-foreground hover:text-foreground transition-colors"
          >
            {isOwnStore ? "sold by" : "curated by"} <span>{curator.name}</span>
          </Button>
        ) : (
          <p className="deal-card-editorial-copy mt-1.5 text-[8px] md:text-[9px] text-muted-foreground">
            {isOwnStore ? "sold by" : "curated by"} {curator.name}
          </p>
        ))}

        {/* Price row — minimal, ShopMy-style */}
        <div className="price-typography mt-2.5 flex items-baseline gap-2">
          {cfg.showPrice && (
            <span className="text-[13px] md:text-[14px] font-semibold text-foreground tracking-tight">
              {displayPrice > 0 ? formatPrice(displayPrice) : "View"}
            </span>
          )}
          {(cfg.showOriginalPrice || flash) && wasPrice > displayPrice && (
            <span className="text-[11px] text-muted-foreground line-through">
              {formatPrice(wasPrice)}
            </span>
          )}
          {cfg.showRating && rating > 0 && (
            <span className="ml-auto inline-flex items-center gap-0.5 text-[11px] text-muted-foreground">
              <Star className="h-3 w-3 fill-current" />
              <span className="text-foreground/80">{rating.toFixed(1)}</span>
              {reviewCount > 0 && <span>({formattedReviews})</span>}
            </span>
          )}
        </div>

        {/* Mobile persistent CTA */}
        {cfg.showMobileCta && !homePresentation && (
        <Button variant="ghost"
          onClick={goToAmazon}
          className="deal-card-editorial-action mt-3 md:hidden w-full text-[9px] py-2.5 border border-foreground text-foreground hover:bg-foreground hover:text-background transition-colors"
        >
          {isOwnStore ? cfg.ctaLabelOwn : cfg.ctaLabelAffiliate}
        </Button>
        )}

        {/* AI preview options */}
        {cfg.showVisualize && !homePresentation && (capability.tryOn || capability.room) && (
          <Button variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              setVisualizeMode(capability.tryOn ? "tryon" : "room");
            }}
            className="deal-card-editorial-action mt-2 w-full flex items-center justify-center gap-2 text-[9px] py-2.5 border border-foreground/25 text-foreground hover:bg-secondary/60 transition-colors"
          >
            {capability.tryOn ? (
              <>
                <Shirt className="h-3.5 w-3.5" /> Try On
              </>
            ) : (
              <>
                <Sofa className="h-3.5 w-3.5" /> View in Room
              </>
            )}
          </Button>
        )}

        {homePresentation && (
          <div className="home-card-action deal-card-editorial-action mt-3 grid w-full grid-cols-1 border-t border-border bg-secondary text-[9px] text-foreground sm:grid-cols-[1fr_auto]">
            <Button variant="ghost"
              onClick={(event) => void goToAmazon(event)}
              className="flex min-w-0 items-center justify-center gap-2 px-2 py-2.5 transition-colors hover:bg-muted"
            >
              {isOwnStore ? <ShoppingBag className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
              {isOwnStore ? cfg.ctaLabelOwn : cfg.ctaLabelAffiliate}
            </Button>
            {cfg.showVisualize && (capability.tryOn || capability.room) && (
              <Button variant="ghost"
                onClick={(event) => {
                  event.stopPropagation();
                  setVisualizeMode(capability.tryOn ? "tryon" : "room");
                }}
                className="flex items-center justify-center gap-1.5 border-t border-border px-2 py-2.5 transition-colors hover:bg-muted sm:border-l sm:border-t-0"
                aria-label={capability.tryOn ? "Try On" : "View in Room"}
              >
                {capability.tryOn ? <Shirt className="h-3.5 w-3.5" /> : <Sofa className="h-3.5 w-3.5" />}
                <span className="sm:hidden">{capability.tryOn ? "Try On" : "View in Room"}</span>
              </Button>
            )}
          </div>
        )}

        {showHighlightedDescription && highlightedDescription && (
          <p className="home-feature-description mt-3 flex-1 border-t border-foreground/10 pt-3 text-[12px] leading-[1.55] text-muted-foreground">
            {visibleDescription}
            {descriptionNeedsExpansion && (
              <>
                {" "}
                <Button variant="ghost"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setDescriptionExpanded((expanded) => !expanded);
                  }}
                  className="font-semibold text-foreground underline decoration-foreground/35 underline-offset-2 hover:decoration-foreground"
                  aria-expanded={descriptionExpanded}
                >
                  {descriptionExpanded ? "Less" : "More"}
                </Button>
              </>
            )}
          </p>
        )}

        <div className={`card-interactions ${homePresentation ? "mt-1.5" : "mt-auto"} pt-2`}>
          <ProductInteractions
            productId={product.id}
            productTitle={product.title}
            onShare={openShare}
            showLikes={cfg.showLikes}
            showComments={cfg.showComments}
            showShare={cfg.showShare}
          />
        </div>
      </div>

      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        title={product.title}
        productPageUrl={shareLink}
        amazonUrl={amazonListing?.affiliateUrl || null}
            productId={product.id}
        whatsappRichText={richText}
      />

      {visualizeMode && (
        <VisualizeDialog
          open={!!visualizeMode}
          onOpenChange={(v) => !v && setVisualizeMode(null)}
          mode={visualizeMode}
          productImage={product.image}
          productTitle={product.title}
        />
      )}
    </div>
  );
});
DealCard.displayName = "DealCard";

export default DealCard;
