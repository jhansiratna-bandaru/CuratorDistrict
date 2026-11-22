import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, X, Maximize2, Play } from "lucide-react";
import { videoFrameStyle, videoPreviewSrc } from "@/lib/productVideos";

interface Props {
  images: string[];
  videos?: string[];
  alt: string;
}

type Media = { kind: "image" | "video"; src: string };

/** Product photo + video slideshow with thumbnails, hover zoom and a full-screen viewer. */
const ProductGallery = ({ images, videos = [], alt }: Props) => {
  const imgs = images.filter(Boolean);
  const vids = videos.filter(Boolean);
  // Lead photo first, then videos, then the remaining photos.
  const list: Media[] = [
    ...imgs.slice(0, 1).map((src) => ({ kind: "image" as const, src })),
    ...vids.map((src) => ({ kind: "video" as const, src })),
    ...imgs.slice(1).map((src) => ({ kind: "image" as const, src })),
  ];
  const [idx, setIdx] = useState(0);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const drag = useRef<{ x: number; y: number } | null>(null);
  const touchX = useRef<number | null>(null);

  const count = list.length;
  const go = (d: number) => {
    setIdx((i) => (i + d + count) % count);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setHover(null);
  };

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!count) return <div className="w-full h-full bg-secondary" />;
  const item = list[Math.min(idx, count - 1)];
  const isVideo = item.kind === "video";
  const setZ = (z: number) => {
    const n = Math.min(4, Math.max(1, z));
    setZoom(n);
    if (n === 1) setPan({ x: 0, y: 0 });
  };
  const rememberRatio = (src: string, el: HTMLVideoElement) => {
    if (el.videoWidth && el.videoHeight) setRatios((r) => ({ ...r, [src]: el.videoWidth / el.videoHeight }));
  };

  const arrows = (big = false) => count > 1 && (
    <>
      <button aria-label="Previous" onClick={(e) => { e.stopPropagation(); go(-1); }}
        className={`absolute left-2 top-1/2 -translate-y-1/2 z-10 ${big ? "h-11 w-11 bg-background" : "h-9 w-9 bg-background/85 border border-border"} rounded-full flex items-center justify-center text-foreground`}>
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button aria-label="Next" onClick={(e) => { e.stopPropagation(); go(1); }}
        className={`absolute right-2 top-1/2 -translate-y-1/2 z-10 ${big ? "h-11 w-11 bg-background" : "h-9 w-9 bg-background/85 border border-border"} rounded-full flex items-center justify-center text-foreground`}>
        <ChevronRight className="h-5 w-5" />
      </button>
    </>
  );

  const thumbs = (size: string, activeCls: string, idleCls: string) => list.map((m, i) => (
    <button key={m.src + i} aria-label={m.kind === "video" ? `Video ${i + 1}` : `Image ${i + 1}`} onClick={() => { setIdx(i); setZ(1); }}
      className={`relative ${size} shrink-0 rounded-lg border-2 overflow-hidden bg-card ${i === idx ? activeCls : idleCls}`}>
      {m.kind === "video" ? (
        <>
          <video src={videoPreviewSrc(m.src)} muted playsInline preload="metadata" className="w-full h-full object-cover pointer-events-none" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="h-6 w-6 rounded-full bg-background/85 flex items-center justify-center text-foreground"><Play className="h-3 w-3 fill-current" /></span>
          </span>
        </>
      ) : (
        <img src={m.src} alt="" className="w-full h-full object-contain" />
      )}
    </button>
  ));

  return (
    <div className="space-y-2">
      {isVideo ? (
        <div className="relative bg-card rounded-xl border border-border overflow-hidden flex items-center justify-center">
          <div className="relative mx-auto bg-secondary" style={videoFrameStyle(ratios[item.src])}>
            <video
              key={item.src}
              src={item.src}
              className="absolute inset-0 w-full h-full object-contain"
              controls
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => rememberRatio(item.src, e.currentTarget)}
            />
          </div>
          {arrows()}
          {count > 1 && (
            <span className="absolute top-2 left-1/2 -translate-x-1/2 text-[11px] px-2 py-0.5 rounded-full bg-background/85 border border-border text-foreground">
              {idx + 1} / {count}
            </span>
          )}
        </div>
      ) : (
        <div
          className="relative bg-card rounded-xl border border-border overflow-hidden aspect-square cursor-zoom-in group"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setHover({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
          }}
          onMouseLeave={() => setHover(null)}
          onClick={() => setFull(true)}
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current == null || count < 2) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (Math.abs(dx) > 40) { e.preventDefault(); go(dx < 0 ? 1 : -1); }
            touchX.current = null;
          }}
        >
          <img
            src={item.src}
            alt={alt}
            className="w-full h-full object-contain p-2 transition-transform duration-150"
            style={hover ? { transform: "scale(2)", transformOrigin: `${hover.x}% ${hover.y}%` } : undefined}
          />
          <span className="absolute top-2 right-2 h-8 w-8 rounded-full bg-background/80 border border-border flex items-center justify-center text-foreground">
            <Maximize2 className="h-4 w-4" />
          </span>
          {arrows()}
          {count > 1 && (
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[11px] px-2 py-0.5 rounded-full bg-background/85 border border-border text-foreground">
              {idx + 1} / {count}
            </span>
          )}
        </div>
      )}

      {count > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {thumbs("h-16 w-16", "border-primary", "border-border opacity-70")}
        </div>
      )}

      {full && (
        <div className="fixed inset-0 z-[200] bg-foreground/90 flex flex-col" onClick={() => setFull(false)}>
          <div className="flex items-center justify-end gap-2 p-3" onClick={(e) => e.stopPropagation()}>
            {!isVideo && (
              <>
                <button aria-label="Zoom out" onClick={() => setZ(zoom - 0.5)} className="h-10 w-10 rounded-full bg-background text-foreground flex items-center justify-center"><ZoomOut className="h-5 w-5" /></button>
                <span className="text-background text-sm w-12 text-center">{Math.round(zoom * 100)}%</span>
                <button aria-label="Zoom in" onClick={() => setZ(zoom + 0.5)} className="h-10 w-10 rounded-full bg-background text-foreground flex items-center justify-center"><ZoomIn className="h-5 w-5" /></button>
              </>
            )}
            <button aria-label="Close" onClick={() => setFull(false)} className="h-10 w-10 rounded-full bg-background text-foreground flex items-center justify-center"><X className="h-5 w-5" /></button>
          </div>
          <div
            className="flex-1 relative overflow-hidden touch-none"
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={() => !isVideo && setZ(zoom > 1 ? 1 : 2.5)}
            onWheel={(e) => !isVideo && setZ(zoom * Math.exp(-e.deltaY * 0.0015))}
            onPointerDown={(e) => { if (isVideo) return; if (zoom > 1) drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; else touchX.current = e.clientX; }}
            onPointerMove={(e) => { if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }); }}
            onPointerUp={(e) => {
              drag.current = null;
              if (zoom === 1 && touchX.current != null && count > 1) {
                const dx = e.clientX - touchX.current;
                if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
              }
              touchX.current = null;
            }}
          >
            {isVideo ? (
              <video key={item.src} src={item.src} controls autoPlay playsInline
                className="absolute inset-0 m-auto max-w-full max-h-full object-contain" />
            ) : (
              <img src={item.src} alt={alt} draggable={false}
                className="absolute inset-0 m-auto max-w-full max-h-full object-contain select-none"
                style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, cursor: zoom > 1 ? "grab" : "zoom-in" }} />
            )}
            {arrows(true)}
          </div>
          {count > 1 && (
            <div className="flex gap-2 justify-center p-3 overflow-x-auto" onClick={(e) => e.stopPropagation()}>
              {thumbs("h-14 w-14", "border-primary", "border-transparent opacity-60")}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ProductGallery;
