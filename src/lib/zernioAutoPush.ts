// Helper: auto-push a newly created product through Zernio if admin enabled it.
// Reads admin_settings: zernio_auto_push_enabled + zernio_auto_push_platforms.
// Silently no-ops if disabled or misconfigured.

import { supabase } from "@/integrations/supabase/client";

export async function autoPushProductIfEnabled(productId: string): Promise<void> {
  try {
    const { data } = await supabase
      .from("admin_settings")
      .select("key, value")
      .in("key", ["zernio_auto_push_enabled", "zernio_auto_push_platforms"]);

    const map: Record<string, string> = {};
    data?.forEach((r: any) => { map[r.key] = r.value; });

    if (map.zernio_auto_push_enabled !== "true") return;

    let platforms: string[] = [];
    try { platforms = JSON.parse(map.zernio_auto_push_platforms || "[]"); } catch {}
    if (!platforms.length) return;

    await supabase.functions.invoke("zernio-push", {
      body: { action: "push_product", product_id: productId, platforms },
    });
  } catch (e) {
    // Don't block product creation on push failures
    console.warn("[autoPush] failed:", e);
  }
}
