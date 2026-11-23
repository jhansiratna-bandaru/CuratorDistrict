import { useMemo, useState, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useSubadminBySlug, useSubadminProducts } from "@/hooks/useSubadmin";
import { processProduct } from "@/lib/productHelpers";
import CollectionProductGrid from "@/components/CollectionProductGrid";
import BrandHeader from "@/components/BrandHeader";
import MobileBottomNav from "@/components/MobileBottomNav";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { getShopTemplate } from "@/lib/shopTemplates";
import { parseBadge, logoFor } from "@/lib/badgeBrands";
import {
  Store,
  ArrowLeft,
  BadgeCheck,
  Instagram,
  Youtube,
  Globe,
  Share2,
  Heart,
  Settings,
  Search,
  Sparkles,
} from "lucide-react";
import { Helmet } from "react-helmet-async";

/**
 * Full curator storefront page.
 * - Banner (template-driven) with avatar, tagline, badges, stats & socials
 * - Tab bar (Shop / Collections / About / Reviews)
 * - Left sidebar: collections/categories, about, affiliate disclosure, top brands
 * - Right main: featured collections + products grid
 */
export default function SubshopPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { data: shop, isLoading } = useSubadminBySlug(slug);
  const { data: products, isLoading: prodLoading } = useSubadminProducts(shop?.user_id);
  const [activeTab, setActiveTab] = useState<"shop" | "collections" | "about" | "reviews">("shop");
  const [activeCat, setActiveCat] = useState<string | "all">("all");
  const [activeCollection, setActiveCollection] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const productsRef = useRef<HTMLElement | null>(null);
  const scrollToProducts = () => {
    setTimeout(() => {
      productsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };


  const template = getShopTemplate((shop as any)?.template);
  const socials = ((shop as any)?.socials ?? {}) as {
    instagram?: string;
    youtube?: string;
    tiktok?: string;
    website?: string;
    pinterest?: string;
  };
  const badges: string[] = ((shop as any)?.badges ?? []) as string[];
  const brands: string[] = ((shop as any)?.brands ?? []) as string[];
  const verified = !!(shop as any)?.verified;
  const bannerUrl = (shop as any)?.banner_url as string | undefined;
  const avatarUrl = (shop as any)?.avatar_url as string | undefined;
  const followerCount = ((shop as any)?.follower_count as number) || 0;
  const tagline = (shop as any)?.tagline as string | undefined;
  const bio = (shop as any)?.bio as string | undefined;
  const isOwner = user?.id && shop?.user_id === user.id;
  const canEdit = !!(isOwner || isAdmin);

  const processed = useMemo(() => (products ?? []).map(processProduct), [products]);
  // Only shops that list Amazon/affiliate finds need the Amazon Associate note.
  const hasAffiliateProducts = processed.some((p) => p.storeType !== "own");

  // Curator-created collections (from Shop Studio) + their product membership
  const { data: curatedCollections } = useQuery({
    queryKey: ["shop-curated-collections", shop?.user_id],
    enabled: !!shop?.user_id,
    queryFn: async () => {
      const { data: cols } = await supabase
        .from("collections" as any)
        .select("id, name, slug, cover_url, description")
        .eq("owner_id", shop!.user_id)
        .eq("is_active", true)
        .order("display_order", { ascending: true });
      const list = ((cols as any) || []) as any[];
      if (list.length === 0) return [];
      const { data: links } = await supabase
        .from("product_collections" as any)
        .select("collection_id, product_id")
        .in("collection_id", list.map((c) => c.id));
      const rows = ((links as any) || []) as any[];
      return list.map((c) => ({
        ...c,
        productIds: rows.filter((r) => r.collection_id === c.id).map((r) => r.product_id as string),
      }));
    },
  });

  const curated = (curatedCollections || []).filter((c: any) => c.productIds.length > 0);

  // Build categories from products (with counts)
  const collections = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    (products ?? []).forEach((p: any) => {
      const c = p.categories?.name;
      if (!c) return;
      const prev = map.get(c);
      if (prev) prev.count += 1;
      else map.set(c, { name: c, count: 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [products]);

  const activeCuratedCollection = curated.find((c: any) => c.id === activeCollection) || null;

  const filtered = processed.filter((p) => {
    const okCollection = !activeCollection || !!activeCuratedCollection?.productIds.includes(p.id);
    const okCat =
      activeCat === "all" || (products ?? []).find((raw: any) => raw.id === p.id)?.categories?.name === activeCat;
    const okSearch = !searchTerm || p.title.toLowerCase().includes(searchTerm.toLowerCase());
    return okCollection && okCat && okSearch;
  });

  // Featured tiles — curator collections first, otherwise top categories
  const featuredCollections = useMemo(() => {
    const map: Record<string, { name: string; count: number; image: string }> = {};
    (products ?? []).forEach((p: any) => {
      const c = p.categories?.name;
      if (!c) return;
      if (!map[c]) map[c] = { name: c, count: 0, image: p.image_url };
      map[c].count += 1;
    });
    return Object.values(map).slice(0, 5);
  }, [products]);

  const curatedTiles = curated.map((c: any) => ({
    id: c.id as string,
    name: c.name as string,
    count: c.productIds.length as number,
    image:
      (c.cover_url as string) ||
      (products ?? []).find((p: any) => c.productIds.includes(p.id))?.image_url ||
      "",
  }));


  // Reviews stub — pull average rating from products list
  const avgRating = useMemo(() => {
    const list = processed.filter((p) => p.rating > 0);
    if (list.length === 0) return { avg: 4.9, count: 0 };
    const avg = list.reduce((s, p) => s + p.rating, 0) / list.length;
    return { avg: Number(avg.toFixed(1)), count: list.length };
  }, [processed]);

  // Realtime social share
  const onShareShop = async () => {
    const url = `${window.location.origin}/shop/${shop?.shop_slug}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: shop?.display_name, url });
        return;
      } catch {
        /* ignore */
      }
    }
    await navigator.clipboard.writeText(url);
    alert("Shop link copied");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
        Loading shop…
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen bg-background">
        <SideMenu />
        <BrandHeader /><MobileBottomNav />
        <div className="max-w-md mx-auto text-center py-24 px-4">
          <Store className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
          <h1 className="text-xl font-bold text-foreground mb-2">Shop not found</h1>
          <p className="text-sm text-muted-foreground mb-4">
            The shop "/{slug}" doesn't exist or has been disabled.
          </p>
          <Link
            to="/"
            className="text-primary text-sm font-medium hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="h-3 w-3" /> Back to all deals
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  const initials = shop.display_name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{`${shop.display_name} | Curator District`}</title>
        <meta name="description" content={(tagline || bio || `Shop ${shop.display_name} on Curator District.`).slice(0, 155)} />
      </Helmet>
      <SideMenu />
      <BrandHeader /><MobileBottomNav />

      {/* Editorial banner — full-bleed */}
      <section className="relative border-b border-border bg-background">
        {bannerUrl && (
          <div className="absolute inset-0 -z-0">
            <img src={bannerUrl} alt="" className="w-full h-full object-cover opacity-65" />
            <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-background/40 to-background/90" />
          </div>
        )}
        <div className="relative w-full px-4 md:px-12 py-10 md:py-20">
          <p className="editorial-eyebrow text-[11px] uppercase tracking-[0.28em] text-foreground/60 mb-4">
            Curator · Curator District
          </p>
          <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[220px,minmax(0,1fr)] gap-8 md:gap-14 items-end">
            <div className="h-40 w-40 md:h-52 md:w-52 rounded-full border border-border bg-card overflow-hidden shadow-card flex items-center justify-center">
              {avatarUrl ? (
                <img src={avatarUrl} alt={shop.display_name} className="h-full w-full object-cover" />
              ) : (
                <p className="font-display text-5xl md:text-6xl text-foreground/80">{initials}</p>
              )}
            </div>

            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="min-w-0 break-words font-display text-foreground leading-[0.98]">
                  {shop.display_name}
                </h1>
                {verified && <BadgeCheck className="h-7 w-7 text-foreground/70" />}
              </div>
              {tagline && (
                <p className="mt-4 font-display italic text-2xl md:text-3xl text-foreground/85 max-w-2xl leading-snug">
                  {tagline}
                </p>
              )}
              {bio && (
                <p className="mt-4 text-[15px] text-foreground/70 max-w-2xl leading-relaxed">
                  {bio}
                </p>
              )}

              {badges.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {badges.map((b) => {
                    const { brand, text } = parseBadge(b);
                    return (
                      <span
                        key={b}
                        className="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full border border-border bg-card text-[11px] uppercase tracking-[0.16em] text-foreground/70"
                      >
                        {brand && (
                          <img
                            src={logoFor(brand.domain)}
                            alt=""
                            className="h-4 w-4 rounded-sm object-contain bg-white ring-1 ring-black/10"
                          />
                        )}
                        {text}
                      </span>
                    );
                  })}
                </div>
              )}

              <div className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
                <Stat value={followerCount ? formatCount(followerCount) : "—"} label="Followers" />
                <Stat value={String(collections.length)} label="Collections" />
                <Stat value={String(processed.length)} label="Products" />
                <Stat
                  value={avgRating.count > 0 ? `${Math.round(avgRating.avg * 20)}%` : "—"}
                  label="Positive"
                />
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  onClick={onShareShop}
                  className="uppercase inline-flex items-center gap-2 px-6 py-3 rounded-full bg-foreground text-background text-[11px] tracking-[0.22em] font-semibold hover:opacity-90 transition-opacity"
                >
                  <Heart className="h-3.5 w-3.5" /> Follow
                </button>
                <button
                  onClick={onShareShop}
                  className="uppercase inline-flex items-center gap-2 px-6 py-3 rounded-full border border-foreground text-foreground text-[11px] tracking-[0.22em] font-semibold hover:bg-foreground hover:text-background transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>

                <div className="ml-1 flex items-center gap-2">
                  {socials.instagram && (
                    <SocialIcon href={socials.instagram} label="Instagram">
                      <Instagram className="h-4 w-4" />
                    </SocialIcon>
                  )}
                  {socials.youtube && (
                    <SocialIcon href={socials.youtube} label="YouTube">
                      <Youtube className="h-4 w-4" />
                    </SocialIcon>
                  )}
                  {socials.website && (
                    <SocialIcon href={socials.website} label="Website">
                      <Globe className="h-4 w-4" />
                    </SocialIcon>
                  )}
                </div>

                {canEdit && (
                  <button
                    onClick={() => navigate(`/shop/${shop.shop_slug}/edit`)}
                    className="uppercase ml-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border text-foreground/70 text-[11px] tracking-[0.22em] hover:bg-secondary transition-colors"
                  >
                    <Settings className="h-3.5 w-3.5" /> Edit
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tab bar + search — full bleed */}
      <div className="border-b border-border bg-background sticky top-16 md:top-[92px] z-30">
        <div className="w-full min-w-0 px-4 md:px-12 flex items-center justify-between gap-4">
          <div className="flex min-w-0 overflow-x-auto items-center gap-5 md:gap-8">
            {(["shop", "collections", "about", "reviews"] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setActiveTab(t);
                  if (t === "shop") {
                    setActiveCollection(null);
                    setActiveCat("all");
                  }
                }}

                className={`shrink-0 py-4 text-[12px] uppercase tracking-[0.22em] font-semibold border-b-2 transition-colors ${
                  activeTab === t
                    ? "border-foreground text-foreground"
                    : "border-transparent text-foreground/50 hover:text-foreground"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="hidden md:flex items-center relative">
            <Search className="absolute left-3 h-3.5 w-3.5 text-muted-foreground" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search in ${shop.display_name}…`}
              className="w-80 pl-9 pr-24 py-2 text-sm rounded-full bg-secondary/60 border border-border focus:outline-none focus:ring-1 focus:ring-foreground/40"
            />
            <button
              type="button"
              onClick={() => {
                const v = searchTerm.trim();
                navigate(v ? `/ai?q=${encodeURIComponent(v)}` : "/ai");
              }}
              title="Ask AI to build a shopping list"
              className="absolute right-1 flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-90"
            >
              <Sparkles className="h-3 w-3" /> Ask AI
            </button>
          </div>
        </div>
      </div>

      <main className="w-full min-w-0 px-4 md:px-12 py-8 grid md:grid-cols-[240px,minmax(0,1fr)] gap-6 md:gap-10">
        {/* Sidebar */}
        <aside className="left-nav hidden md:block space-y-6">
          {curated.length > 0 && (
            <div className="rounded-2xl border border-border bg-card/70 backdrop-blur p-4">
              <h3 className="left-nav-label text-muted-foreground mb-3">
                Curated Collections
              </h3>
              <ul className="space-y-1">
                {curated.map((c: any) => (
                  <li key={c.id}>
                    <button
                      onClick={() => {
                        setActiveCollection((prev) => (prev === c.id ? null : c.id));
                        scrollToProducts();
                      }}

                      className={`left-nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg ${
                        activeCollection === c.id
                          ? "left-nav-item--active bg-primary/10 text-primary"
                          : "text-foreground/75 hover:bg-secondary/60"
                      }`}
                    >
                      <span className="truncate">{c.name}</span>
                      <span className="text-xs opacity-60">{c.productIds.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card/70 backdrop-blur p-4">
            <h3 className="left-nav-label text-muted-foreground mb-3">
              Categories
            </h3>
            <ul className="space-y-1">
              <li>

                <button
                  onClick={() => setActiveCat("all")}
                  className={`left-nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg ${
                    activeCat === "all"
                      ? "left-nav-item--active bg-primary/10 text-primary"
                      : "text-foreground/75 hover:bg-secondary/60"
                  }`}
                >
                  <span>All Collections</span>
                  <span className="text-xs opacity-60">{processed.length}</span>
                </button>
              </li>
              {collections.map((c) => (
                <li key={c.name}>
                  <button
                    onClick={() => setActiveCat(c.name)}
                    className={`left-nav-item w-full flex items-center justify-between px-3 py-2 rounded-lg ${
                      activeCat === c.name
                        ? "left-nav-item--active bg-primary/10 text-primary"
                        : "text-foreground/75 hover:bg-secondary/60"
                    }`}
                  >
                    <span>{c.name}</span>
                    <span className="text-xs opacity-60">{c.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* The bio and tagline already show in the banner above, so they aren't repeated here. */}

          {hasAffiliateProducts && (
            <div className="rounded-2xl border border-border bg-card/70 backdrop-blur p-4">
              <h3 className="left-nav-label text-muted-foreground mb-2">
                Affiliate Disclosure
              </h3>
              <p className="left-nav-item text-muted-foreground leading-relaxed">
                As an Amazon Associate, this curator earns from qualifying purchases at no extra cost
                to you.
              </p>
            </div>
          )}

          {brands.length > 0 && (
            <div className="rounded-2xl border border-border bg-card/70 backdrop-blur p-4">
              <h3 className="left-nav-label text-muted-foreground mb-3">
                Top Brands
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {brands.map((b) => (
                  <span
                    key={b}
                  className="left-nav-item px-2.5 py-1 rounded-lg bg-secondary/60 border border-border text-foreground/80"
                  >
                    {b}
                  </span>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main */}
        <div className="min-w-0">
          {activeTab === "about" ? (
            <div className="prose prose-sm max-w-none">
              <h2 className="font-display text-2xl">About {shop.display_name}</h2>
              <p className="text-foreground/80">{bio || tagline || "No description yet."}</p>
            </div>
          ) : activeTab === "reviews" ? (
            <div className="rounded-2xl border border-border p-6">
              <p className="text-4xl font-display">{avgRating.avg}</p>
              <p className="text-sm text-muted-foreground mt-1">
                Based on {avgRating.count} product ratings
              </p>
            </div>
          ) : (
            <>
              {activeTab === "collections" && curatedTiles.length > 0 && (
                <section className="mb-10">
                  <div className="flex items-end justify-between mb-4">
                    <h2 className="text-lg font-display font-semibold">Collections</h2>
                    {activeCollection && (
                      <button
                        onClick={() => setActiveCollection(null)}
                        className="text-xs font-semibold text-primary hover:opacity-70"
                      >
                        Clear filter
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {curatedTiles.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setActiveCat("all");
                          setActiveCollection((prev) => (prev === c.id ? null : c.id));
                          scrollToProducts();
                        }}
                        className="group text-left"
                      >

                        <div
                          className={`aspect-square rounded-2xl overflow-hidden border bg-secondary/40 ${
                            activeCollection === c.id ? "border-primary ring-2 ring-primary/25" : "border-border"
                          }`}
                        >
                          {c.image && (
                            <img
                              src={c.image}
                              alt={c.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          )}
                        </div>
                        <p className="mt-2 text-sm font-semibold text-foreground line-clamp-1">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{c.count} Products</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {activeTab === "shop" && curatedTiles.length === 0 && featuredCollections.length > 0 && (
                <section className="mb-10">
                  <div className="flex items-end justify-between mb-4">
                    <h2 className="text-lg font-display font-semibold">Featured Collections</h2>
                    <button
                      onClick={() => setActiveTab("collections")}
                      className="text-xs font-semibold text-primary hover:opacity-70"
                    >
                      View all
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    {featuredCollections.map((c) => (
                      <button
                        key={c.name}
                        onClick={() => {
                          setActiveTab("shop");
                          setActiveCat(c.name);
                        }}
                        className="group text-left"
                      >
                        <div className="aspect-square rounded-2xl overflow-hidden border border-border bg-secondary/40">
                          <img
                            src={c.image}
                            alt={c.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <p className="mt-2 text-sm font-semibold text-foreground line-clamp-1">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{c.count} Products</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section ref={productsRef} className="scroll-mt-40">
                <div className="flex items-end justify-between mb-4">
                  <h2 className="text-lg font-display font-semibold">
                    {activeCuratedCollection?.name || (activeCat === "all" ? "All Products" : activeCat)}
                  </h2>

                  <p className="text-xs text-muted-foreground">
                    {filtered.length} {filtered.length === 1 ? "product" : "products"}
                  </p>
                </div>

                {prodLoading ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    Loading products…
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground text-sm">
                    No products {activeCat !== "all" ? `in ${activeCat}` : "yet"}.
                  </div>
                ) : (
                  <CollectionProductGrid
                    products={filtered}
                    sidebar
                    curatorName={shop.display_name}
                    curatorSlug={shop.shop_slug}
                    ownerId={shop.user_id}
                  />
                )}
              </section>
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

const Stat = ({ value, label }: { value: string; label: string }) => (
  <div>
    <p className="text-2xl md:text-3xl font-display font-bold text-foreground leading-none">
      {value}
    </p>
    <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mt-1">{label}</p>
  </div>
);

const SocialIcon = ({
  href,
  label,
  children,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
}) => {
  const l = label.toLowerCase();
  const style: React.CSSProperties =
    l === "instagram"
      ? {
          background:
            "radial-gradient(circle at 30% 110%, #FFD776 0%, #FF7A3D 25%, #E63970 50%, #C42D82 70%, #7A3FB0 100%)",
        }
      : l === "youtube"
        ? { backgroundColor: "#FF0000" }
        : l === "x" || l === "twitter"
          ? { backgroundColor: "#000" }
          : l === "whatsapp"
            ? { backgroundColor: "#25D366" }
            : l === "pinterest"
              ? { backgroundColor: "#E60023" }
              : l === "tiktok"
                ? { backgroundColor: "#010101" }
                : { backgroundColor: "#0F172A" };
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      style={style}
      className="h-9 w-9 flex items-center justify-center rounded-full text-white shadow-sm hover:scale-110 transition-transform"
    >
      {children}
    </a>
  );
};

function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
