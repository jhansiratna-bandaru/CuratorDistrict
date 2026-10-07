import { useNavigate } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import heroWatch from "@/assets/hero-luxury-watch.jpg";
import heroBag from "@/assets/hero-luxury-bag.jpg";
import heroPerfume from "@/assets/hero-luxury-perfume.jpg";
import heroSneakers from "@/assets/hero-luxury-sneakers.jpg";

type Slide = { id: string; title: string; image_url: string; link_url: string | null };

/**
 * Editorial hero — full-bleed image with overlaid serif headline.
 * Height tuned so product tiles peek above the fold, prompting scroll.
 */
const HeroSection = () => {
  const navigate = useNavigate();

  const { data: dbSlides = [] } = useQuery({
    queryKey: ["banners", "hero_image"],
    queryFn: async () => {
      const { data } = await supabase
        .from("banners")
        .select("id, title, image_url, link_url")
        .eq("placement", "hero_image")
        .eq("is_active", true)
        .eq("media_type", "image")
        .order("display_order", { ascending: true });
      return (data ?? []).filter((b: any) => !!b.image_url) as Slide[];
    },
    staleTime: 60_000,
  });

  // Fallback / additional bundled banners so there's always variety
  const bundled: Slide[] = useMemo(
    () => [
      { id: "b-watch", title: "The Icon Edit", image_url: heroWatch, link_url: "/search?q=watch" },
      { id: "b-bag", title: "House of Leather", image_url: heroBag, link_url: "/search?q=bags" },
      { id: "b-perfume", title: "Signature Scents", image_url: heroPerfume, link_url: "/search?q=perfume" },
      { id: "b-sneakers", title: "Gold Standard", image_url: heroSneakers, link_url: "/search?q=sneakers" },
    ],
    [],
  );

  const slides: Slide[] = useMemo(() => [...dbSlides, ...bundled], [dbSlides, bundled]);

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (slides.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(t);
  }, [slides.length]);

  const total = slides.length;

  return (
    <section className="relative">
      {/* Height accounts for transparent header (80/92px) plus content area */}
      <div className="relative w-full h-[calc(78vh+80px)] md:h-[calc(68vh+92px)] min-h-[520px] max-h-[780px] overflow-hidden bg-secondary">
        {slides.length === 0 ? (
          <div className="absolute inset-0 gradient-curator" />
        ) : (
          slides.map((s, i) => (
            <div
              key={s.id}
              className={`absolute inset-0 transition-opacity duration-[1400ms] ease-out ${
                i === idx ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            >
              <img
                src={s.image_url}
                alt={s.title}
                loading={i === 0 ? "eager" : "lazy"}
                className="absolute inset-0 w-full h-full object-cover object-top md:object-center"
              />
            </div>
          ))
        )}

        {/* Mobile: keep the image clear at the top, wash only the lower band behind the copy.
            Desktop: left-to-right wash. */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent md:bg-gradient-to-r md:from-black/80 md:via-black/45 md:to-transparent" />
        <div className="absolute inset-x-0 top-0 h-24 md:h-56 bg-gradient-to-b from-black/55 to-transparent" />

        {/* Overlaid content — bottom-anchored on mobile so the banner image stays visible */}
        <div className="absolute inset-0 flex flex-col justify-end md:justify-center pb-16 md:pb-0 pt-24 md:pt-36">
          <div className="w-full px-6 md:px-16">
            <p className="editorial-eyebrow !text-[15px] text-white/85 mb-3 md:mb-6">
              Curator District · The Curator Network
            </p>
            <h1 className="font-display text-white leading-[1.02] tracking-[-0.02em] text-[36px] sm:text-[50px] md:text-[70px] lg:text-[88px] max-w-5xl">
              Discover what you <em className="italic font-normal">love</em>.
              <br />
              Share what you <em className="italic font-normal">love</em>.
            </h1>
            <p className="mt-3 md:mt-7 text-white/85 text-[17px] md:text-[21px] max-w-xl leading-relaxed">
              Curated by people. Linked for you.
            </p>

            <div className="mt-5 md:mt-9 flex items-center gap-3 md:gap-4 flex-wrap">
              <button
                onClick={() => navigate("/search?q=")}
                className="px-6 md:px-9 py-3 md:py-4 rounded-full bg-white text-black text-[14px] md:text-[16px] uppercase tracking-[0.22em] font-semibold hover:bg-white/90 transition"
              >
                Shop the Feed
              </button>
              <button
                onClick={() => navigate("/curators/apply")}
                className="px-6 md:px-9 py-3 md:py-4 rounded-full border border-white/60 text-white text-[14px] md:text-[16px] uppercase tracking-[0.22em] font-semibold hover:bg-white hover:text-black transition"
              >
                Become a Curator
              </button>
            </div>
          </div>
        </div>


        {total > 1 && (
          <div className="absolute bottom-5 md:bottom-7 left-1/2 -translate-x-1/2 flex gap-2 z-10">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setIdx(i)}
                aria-label={`Slide ${i + 1}`}
                className={`h-[2px] transition-all duration-500 ${
                  i === idx ? "w-10 bg-white" : "w-5 bg-white/40"
                }`}
              />
            ))}
          </div>
        )}


      </div>

      {/* Editorial marquee line — updated taglines */}
      <div className="border-y border-border bg-background">
        <div className="w-full px-6 md:px-16 py-3 flex items-center justify-between gap-6 text-[10px] md:text-[12px] uppercase tracking-[0.24em] text-muted-foreground overflow-hidden whitespace-nowrap">
          <span>Your links, your shop</span>
          <span className="hidden md:inline">·</span>
          <span className="hidden md:inline">Turn your taste into a storefront</span>
          <span className="hidden md:inline">·</span>
          <span>Curated by people</span>
          <span className="hidden md:inline">·</span>
          <span className="hidden md:inline">Linked for you</span>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
