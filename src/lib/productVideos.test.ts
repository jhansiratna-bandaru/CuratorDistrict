import { describe, expect, it } from "vitest";
import { validateProductVideo, videoFrameStyle } from "./productVideos";

const MB = 1024 * 1024;

describe("product video rules", () => {
  it("accepts MP4, WebM and MOV up to 200 MB", () => {
    expect(validateProductVideo({ type: "video/mp4", size: 200 * MB }, 0)).toBeNull();
    expect(validateProductVideo({ type: "video/quicktime", size: 10 * MB }, 0)).toBeNull();
    expect(validateProductVideo({ type: "video/webm", size: 10 * MB }, 0)).toBeNull();
  });
  it("rejects files over 200 MB", () => {
    expect(validateProductVideo({ type: "video/mp4", size: 200 * MB + 1 }, 0)).not.toBeNull();
  });
  it("rejects non-video files", () => {
    expect(validateProductVideo({ type: "image/png", size: MB }, 0)).not.toBeNull();
  });
  it("allows at most 3 videos per product", () => {
    expect(validateProductVideo({ type: "video/mp4", size: MB }, 2)).toBeNull();
    expect(validateProductVideo({ type: "video/mp4", size: MB }, 3)).not.toBeNull();
  });
  it("keeps the video's own shape for portrait and landscape", () => {
    expect(videoFrameStyle(9 / 16).aspectRatio).toBe(String(9 / 16));
    expect(videoFrameStyle(16 / 9).width).toBe(`min(100%, calc(75vh * ${16 / 9}))`);
  });
});
