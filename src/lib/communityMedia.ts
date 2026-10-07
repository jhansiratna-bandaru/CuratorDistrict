import { supabase } from "@/integrations/supabase/client";

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

export const IMAGE_TYPES = /^image\/(png|jpe?g|webp|gif|avif)$/i;
export const VIDEO_TYPES = /^video\/(mp4|webm|quicktime|ogg)$/i;

export type UploadedMedia = { url: string; kind: "image" | "video" };

export function mediaKind(file: File): "image" | "video" | null {
  if (IMAGE_TYPES.test(file.type)) return "image";
  if (VIDEO_TYPES.test(file.type)) return "video";
  return null;
}

/** Upload a photo or video for community posts, comments and chat. */
export async function uploadCommunityMedia(file: File): Promise<UploadedMedia> {
  const kind = mediaKind(file);
  if (!kind) throw new Error("Please choose a photo (PNG, JPG, WEBP, GIF) or a video (MP4, WEBM, MOV).");
  const limit = kind === "image" ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size > limit) {
    throw new Error(kind === "image" ? "Photos must be under 20 MB." : "Videos must be under 100 MB.");
  }
  const ext = (file.name.split(".").pop() || (kind === "image" ? "jpg" : "mp4")).toLowerCase();
  const path = `community/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage
    .from("product-images")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return { url: data.publicUrl, kind };
}

export const isVideoUrl = (url: string) => /\.(mp4|webm|mov|ogg)(\?|$)/i.test(url);
