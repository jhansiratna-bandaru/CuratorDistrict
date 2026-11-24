import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { supabase } from "@/integrations/supabase/client";

export type N8nEvent = "manual" | "on_product_add" | "on_publish";

export interface N8nWorkflow {
  id: string;
  name: string;
  webhook_url: string;
  /** When the workflow should fire */
  event: N8nEvent;
  /** manual = only via the Run button, auto = fires on the event */
  mode: "auto" | "manual";
  enabled: boolean;
  /** Optional extra JSON merged into the payload */
  extra?: string;
}

export const N8N_KEY = "n8n_workflows";

export async function loadN8nWorkflows(): Promise<N8nWorkflow[]> {
  const { data, error } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", N8N_KEY)
    .maybeSingle();
  if (error) throw error;
  if (!data?.value) return [];
  try {
    const parsed = JSON.parse(data.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveN8nWorkflows(list: N8nWorkflow[]) {
  const { error } = await supabase
    .from("admin_settings")
    .upsert({ key: N8N_KEY, value: JSON.stringify(list) }, { onConflict: "key" });
  if (error) throw error;
}

async function buildPayload(productId?: string) {
  if (!productId) return {};
  const { data } = await supabase
    .from("products")
    .select("id, title, slug, short_description, image_url, platform_listings(price, original_price, affiliate_url)")
    .eq("id", productId)
    .maybeSingle();
  if (!data) return { product_id: productId };
  const listing: any = (data as any).platform_listings?.[0];
  return {
    product_id: data.id,
    title: (data as any).title,
    slug: (data as any).slug,
    description: (data as any).short_description,
    image_url: (data as any).image_url,
    price: listing?.price ?? null,
    original_price: listing?.original_price ?? null,
    affiliate_url: listing?.affiliate_url ?? null,
    product_url: `${PUBLIC_SITE_URL}/product/${(data as any).slug || data.id}`,
  };
}

/** Send one workflow's webhook via the edge proxy (avoids browser CORS). */
export async function triggerN8nWorkflow(wf: N8nWorkflow, productId?: string) {
  let extra: any = {};
  if (wf.extra?.trim()) {
    try { extra = JSON.parse(wf.extra); } catch { throw new Error(`"${wf.name}": Extra JSON isn't valid JSON. Fix it in n8n automation.`); }
    if (!extra || typeof extra !== "object" || Array.isArray(extra)) throw new Error(`"${wf.name}": Extra JSON must be an object like {"key": "value"}.`);
  }
  const payload = { ...(await buildPayload(productId)), ...extra, workflow: wf.name, event: wf.event };
  const { data, error } = await supabase.functions.invoke("n8n-trigger", {
    body: { webhook_url: wf.webhook_url, payload },
  });
  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.message || "Workflow failed");
  return data;
}

/** Fire every enabled auto workflow bound to an event. */
export async function runN8nWorkflows(event: N8nEvent, productId?: string) {
  const list = await loadN8nWorkflows().catch((e) => { console.warn("n8n workflows not loaded", e); return [] as N8nWorkflow[]; });
  const matches = list.filter((w) => w.enabled && w.mode === "auto" && w.event === event);
  await Promise.allSettled(matches.map((w) => triggerN8nWorkflow(w, productId)));
  return matches.length;
}
