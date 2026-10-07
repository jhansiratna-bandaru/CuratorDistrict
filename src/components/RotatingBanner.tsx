import { useEffect, useState } from "react";

interface RotatingBannerProps {
  images: string[];
  /** ms between slides */
  interval?: number;
  className?: string;
  /** opacity of the image layer, 0-100 */
  opacity?: number;
  children?: React.ReactNode;
  /** overlay gradient classes */
  overlayClassName?: string;
}

/**
 * Auto-rotating background image layer with a soft cross-fade.
 * Purely decorative — content is rendered above it.
 */
const RotatingBanner = ({
  images,
  interval = 5000,
  className = "",
  opacity = 100,
  children,
  overlayClassName = "bg-gradient-to-b from-background/70 via-background/80 to-background",
}: RotatingBannerProps) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (images.length < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % images.length), interval);
    return () => clearInterval(t);
  }, [images.length, interval]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div className="absolute inset-0" aria-hidden>
        {images.map((src, i) => (
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-[1400ms] ease-in-out"
            style={{ opacity: i === index ? opacity / 100 : 0 }}
          />
        ))}
        <div className={`absolute inset-0 ${overlayClassName}`} />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
};

export default RotatingBanner;
