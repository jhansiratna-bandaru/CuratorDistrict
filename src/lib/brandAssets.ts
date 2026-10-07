import { supabase } from "@/integrations/supabase/client";

/** Upload a brand asset (logo / influencer photo) and return its public URL. */
export async function uploadBrandAsset(file: File, folder = "brand-kit"): Promise<string> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase();
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from("product-images")
    .upload(path, file, { contentType: file.type || "image/png", upsert: true });
  if (error) throw error;
  return supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}
