/** Rules for product videos uploaded alongside product photos. */
export const PRODUCT_VIDEO_MAX_MB = 200;
export const PRODUCT_VIDEO_MAX_COUNT = 3;
export const PRODUCT_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export const validateProductVideo = (file: { type: string; size: number }, existing: number): string | null => {
  if (existing >= PRODUCT_VIDEO_MAX_COUNT) return `You can add up to ${PRODUCT_VIDEO_MAX_COUNT} videos per product.`;
  if (!PRODUCT_VIDEO_TYPES.includes(file.type)) return "Use an MP4, WebM or MOV video.";
  if (file.size > PRODUCT_VIDEO_MAX_MB * 1024 * 1024) return `Videos must be ${PRODUCT_VIDEO_MAX_MB} MB or smaller.`;
  return null;
};

/**
 * Size a video frame to its own shape: the frame keeps the video's ratio,
 * never grows taller than `maxHeightVh` of the screen, and never wider than its column.
 */
export const videoFrameStyle = (ratio: number | undefined, maxHeightVh = 75) => {
  const r = ratio && Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
  return { aspectRatio: String(r), width: `min(100%, calc(${maxHeightVh}vh * ${r}))`, maxHeight: `${maxHeightVh}vh` };
};

/** Ask the browser to paint the first frame (needed on iPhone for a preview). */
export const videoPreviewSrc = (url: string) => (url.includes("#") ? url : `${url}#t=0.1`);
