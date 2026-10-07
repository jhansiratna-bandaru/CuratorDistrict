import { useActiveBanners } from "@/hooks/useData";
import BannerMedia, { BannerMediaItem } from "./BannerMedia";

interface BannerStripProps {
  /** Show only on mobile (md:hidden). Defaults to true so it complements the desktop side rail. */
  mobileOnly?: boolean;
  /** Index into the active banners list — lets us show different banners between sections. */
  index?: number;
  className?: string;
}

const BannerStrip = ({ mobileOnly = true, index = 0, className = "" }: BannerStripProps) => {
  const { data: banners } = useActiveBanners();
  if (!banners || banners.length === 0) return null;

  const banner = banners[index % banners.length] as BannerMediaItem;
  if (!banner) return null;

  const isInteractive = banner.media_type !== "embed"; // embed iframes capture clicks themselves
  const Wrapper: any = banner.link_url && isInteractive ? "a" : "div";
  const wrapperProps =
    banner.link_url && isInteractive
      ? { href: banner.link_url, target: "_blank", rel: "noopener noreferrer" }
      : {};

  // Embeds (Instagram reels, YouTube) need a fixed aspect so the iframe can render
  const isEmbed = banner.media_type === "embed";
  const isVideo = banner.media_type === "video";
  const aspect = isEmbed ? "aspect-[9/16] max-h-[420px] mx-auto max-w-xs" : isVideo ? "max-h-48" : "";

  return (
    <section
      className={`${mobileOnly ? "md:hidden" : ""} container mx-auto px-4 py-3 ${className}`}
      aria-label="Sponsored banner"
    >
      <Wrapper
        {...wrapperProps}
        className="block rounded-2xl overflow-hidden border border-border shadow-sm hover:shadow-md transition-shadow"
      >
        <BannerMedia
          banner={banner}
          aspect={aspect}
          className={isVideo ? "max-h-48" : ""}
        />
      </Wrapper>
    </section>
  );
};

export default BannerStrip;
