import BannerMedia, { type BannerMediaItem } from "./BannerMedia";
import { ExternalLink } from "lucide-react";

interface InlineBannerCardProps {
  banner: BannerMediaItem;
  homePresentation?: boolean;
}

const InlineBannerCard = ({ banner, homePresentation = false }: InlineBannerCardProps) => {
  const content = (
    <div className={`group flex h-full w-full flex-col overflow-hidden border border-black bg-card transition-all duration-300 ${homePresentation ? "home-sponsored-card rounded-[0.35rem]" : "relative rounded-2xl shadow-card hover:shadow-card-hover"}`}>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <BannerMedia
          banner={banner}
          aspect={homePresentation ? "aspect-[4/3]" : "aspect-square"}
          className="h-full w-full"
          mediaClassName="group-hover:scale-105 transition-transform duration-500"
        />
        <span className="absolute left-2 top-2 rounded-full border border-border bg-background/90 px-2 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur">
          Sponsored
        </span>
        {banner.title && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background/95 via-background/70 to-transparent p-3">
            <p className="line-clamp-2 text-xs font-semibold text-foreground md:text-sm">{banner.title}</p>
          </div>
        )}
      </div>
      {homePresentation && (
        <div className="flex items-center justify-center gap-2 border-t border-[#E5E5E5] bg-[#F7F7F5] px-2 py-2.5 text-[10px] font-medium text-foreground">
          <ExternalLink className="h-3.5 w-3.5" />
          Shop Now
        </div>
      )}
    </div>
  );

  const wrapperCls =
    "block w-[156px] sm:w-[170px] md:w-auto shrink-0 snap-start";

  if (banner.link_url) {
    return (
      <a
        href={banner.link_url}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className={wrapperCls}
      >
        {content}
      </a>
    );
  }

  return <div className={wrapperCls}>{content}</div>;
};

export default InlineBannerCard;
