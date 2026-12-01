import { supabase } from "@/integrations/supabase/client";

/** Calls the video-ads function and surfaces the server's own message on failure. */
export async function callVideoAds(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("video-ads", { body });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context?.json())?.message || msg; } catch { /* keep default */ }
    throw new Error(msg);
  }
  if (data && data.success === false) throw new Error(data.message || "Something went wrong.");
  return data;
}
