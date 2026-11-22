import BannerMedia, { type BannerMediaItem } from "./BannerMedia";
import { ExternalLink } from "lucide-react";

interface InlineBannerCardProps {
  banner: BannerMediaItem;
  homePresentation?: boolean;
}

const InlineBannerCard = ({ banner, homePresentation = false }: InlineBannerCardProps) => {
  const content = (
    <div className={`group flex h-full w-full flex-col overflow-hidden border border-black bg-card transition-all duration-300 ${homePresentation ? "home-sponsored-card home-deal-card p-2 rounded-[0.35rem]" : "relative rounded-2xl shadow-card hover:shadow-card-hover"}`}>
      <div className={`relative overflow-hidden bg-card ${homePresentation ? "min-h-0 flex-1 rounded-[calc(0.35rem-2px)]" : ""}`}>
        <BannerMedia
          banner={banner}
          fill={homePresentation}
          aspect={homePresentation ? undefined : "aspect-square"}
          className={homePresentation ? "absolute inset-0" : "h-full w-full"}
          mediaClassName="group-hover:scale-105 transition-transform duration-500"
        />
        <span className="absolute left-2 top-2 rounded-full border border-border bg-background/90 px-2 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur">
          Sponsored
        </span>
      </div>
      {homePresentation && (
        <div className="deal-card-info flex flex-col pt-2.5">
          {banner.title && (
            <p className="deal-card-editorial-copy deal-card-editorial-title line-clamp-2 text-[11px] md:text-[12px] font-bold text-foreground">{banner.title}</p>
          )}
          <div className="home-card-action deal-card-editorial-action mt-2 grid w-full grid-cols-1 border-t border-border bg-secondary text-[9px] text-foreground">
            <span className="flex min-w-0 items-center justify-center gap-2 px-2 py-2.5">
              <ExternalLink className="h-3.5 w-3.5" />
              Shop Now
            </span>
          </div>
        </div>
      )}
      {!homePresentation && banner.title && (
        <div className="relative">
          <p className="line-clamp-2 px-3 py-2 text-xs font-semibold text-foreground md:text-sm">{banner.title}</p>
        </div>
      )}
    </div>
  );

  const wrapperCls = homePresentation
    ? "block h-full w-full"
    : "block w-[156px] sm:w-[170px] md:w-auto shrink-0 snap-start";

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
