import { useActiveBanners } from "@/hooks/useData";
import BannerMedia, { BannerMediaItem } from "./BannerMedia";

/**
 * Right-side rail of sponsored banners. Lives in the page flow as a sticky
 * column — scrolls naturally with the page until it reaches the top, then
 * pins. Hidden on mobile (use <BannerStrip /> + inline banners instead).
 */
const BannerSideRail = () => {
  const { data: banners } = useActiveBanners();
  if (!banners || banners.length === 0) return null;

  // Show all hero/side-rail banners — user can scroll the page to reveal more
  const items = (banners as BannerMediaItem[]);

  return (
    <aside
      className="hidden lg:block w-44 xl:w-52 shrink-0 pl-2 pr-3 py-4"
      aria-label="Sponsored banners"
    >
      <div className="sticky top-24 space-y-3 max-h-[calc(100vh-7rem)] overflow-y-auto scrollbar-hide pb-4">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-1">
          Sponsored
        </p>
        {items.map((banner) => {
          const isEmbed = banner.media_type === "embed";
          const isVideo = banner.media_type === "video";
          const interactive = !isEmbed;
          const Wrapper: any = banner.link_url && interactive ? "a" : "div";
          const wrapperProps =
            banner.link_url && interactive
              ? { href: banner.link_url, target: "_blank", rel: "noopener noreferrer sponsored" }
              : {};
          const aspect = isEmbed ? "aspect-[9/16]" : isVideo ? "aspect-[3/4]" : "";
          return (
            <Wrapper
              key={banner.id}
              {...wrapperProps}
              className="block rounded-xl overflow-hidden border border-border bg-card shadow-sm hover:shadow-card-hover transition-shadow"
            >
              <BannerMedia banner={banner} aspect={aspect} />
              {banner.title && (
                <div className="px-2 py-1.5 bg-card">
                  <p className="text-[11px] font-semibold text-foreground line-clamp-2 leading-tight">
                    {banner.title}
                  </p>
                </div>
              )}
            </Wrapper>
          );
        })}
      </div>
    </aside>
  );
};

export default BannerSideRail;
