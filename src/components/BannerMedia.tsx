import { useEffect, useRef, useState } from "react";

export interface BannerMediaItem {
  id: string;
  title: string;
  image_url: string | null;
  media_url: string | null;
  media_type: "image" | "video" | "embed" | string;
  link_url: string | null;
}

/** Convert popular share URLs into embeddable iframe URLs. */
function toEmbedUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, "");

    // Instagram reels / posts
    if (host.endsWith("instagram.com")) {
      // strip trailing slash, append /embed
      const path = u.pathname.replace(/\/$/, "");
      return `https://www.instagram.com${path}/embed`;
    }

    // YouTube
    if (host === "youtu.be") {
      const id = u.pathname.slice(1);
      return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&modestbranding=1&playsinline=1`;
    }
    if (host.endsWith("youtube.com")) {
      const id = u.searchParams.get("v") || u.pathname.split("/").pop() || "";
      return `https://www.youtube.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&modestbranding=1&playsinline=1`;
    }

    // TikTok
    if (host.endsWith("tiktok.com")) {
      const parts = u.pathname.split("/");
      const id = parts[parts.length - 1];
      return `https://www.tiktok.com/embed/v2/${id}`;
    }

    return raw;
  } catch {
    return raw;
  }
}

interface BannerMediaProps {
  banner: BannerMediaItem;
  className?: string;
  /** Tailwind classes for the inner media element */
  mediaClassName?: string;
  aspect?: string; // e.g. "aspect-video", "aspect-[3/4]"
  /** Stretch media to absolutely fill its (positioned) wrapper instead of a fixed aspect */
  fill?: boolean;
}

const BannerMedia = ({ banner, className = "", mediaClassName = "", aspect, fill = false }: BannerMediaProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    // Try to autoplay muted videos (most browsers allow this)
    if (videoRef.current) {
      videoRef.current.play().catch(() => {});
    }
  }, [banner.media_url]);

  const wrapperClass = `${aspect ?? ""} ${className}`.trim();

  if (banner.media_type === "video" && banner.media_url) {
    // When the browser cannot decode the video (e.g. HEVC without hardware
    // support), fall back to the banner image or a quiet placeholder instead
    // of a blank player.
    const fallback = (
      <div className={`flex items-center justify-center bg-secondary ${fill ? "absolute inset-0" : className}`}>
        {banner.image_url ? (
          <img src={banner.image_url} alt={banner.title} loading="lazy" className="h-full w-full object-cover" />
        ) : null}
      </div>
    );
    if (videoFailed) return fallback;
    return (
      <div className={wrapperClass}>
        <video
          ref={videoRef}
          src={banner.media_url}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          onError={() => setVideoFailed(true)}
          className={`w-full h-full object-cover ${mediaClassName}`}
        />
      </div>
    );
  }

  if (banner.media_type === "embed" && banner.media_url) {
    return (
      <div className={wrapperClass}>
        <iframe
          src={toEmbedUrl(banner.media_url)}
          title={banner.title}
          loading="lazy"
          allow="autoplay; encrypted-media; picture-in-picture; web-share"
          allowFullScreen
          className={`w-full h-full border-0 ${mediaClassName}`}
        />
      </div>
    );
  }

  // image fallback
  const src = banner.image_url || banner.media_url || "";
  if (!src) return null;
  return (
    <img
      src={src}
      alt={banner.title}
      loading="lazy"
      className={fill
        ? `absolute inset-0 h-full w-full object-cover ${mediaClassName}`
        : `w-full h-auto object-cover ${mediaClassName} ${className}`.trim()}
    />
  );
};

export default BannerMedia;
