import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, resolveShopContext, slugify } from "../supabase";

export default defineTool({
  name: "list_products",
  title: "List products",
  description:
    "List products in Curator District, newest first. Optionally search by title. Returns ids, slugs, prices and images so other tools can act on them.",
  inputSchema: {
    search: z.string().optional().describe("Filter by words in the title."),
    limit: z.number().int().min(1).max(50).optional().describe("Maximum rows to return. Default 20."),
    shop_slug: z.string().optional().describe("Admins only: list products for another curator shop."),
    all_shops: z.boolean().optional().describe("Admins only: list across every shop instead of just one."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ search, limit, shop_slug, all_shops }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const shop = await resolveShopContext(ctx, shop_slug);
    const supabase = supabaseForUser(ctx);

    let query = supabase
      .from("products")
      .select(
        "id, title, slug, image_url, is_hidden, is_featured, created_at, categories(name), brands(name), platform_listings(price, original_price, in_stock)",
      )
      .order("created_at", { ascending: false })
      .limit(limit ?? 20);

    if (!(all_shops && shop.role === "admin") && shop.ownerId) query = query.eq("owner_id", shop.ownerId);
    if (search?.trim()) query = query.ilike("title", `%${search.trim()}%`);

    const { data, error } = await query;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    const items = (data || []).map((row: any) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      image_url: row.image_url,
      hidden: row.is_hidden,
      featured: row.is_featured,
      category: row.categories?.name ?? null,
      brand: row.brands?.name ?? null,
      price: row.platform_listings?.[0]?.price ?? null,
      original_price: row.platform_listings?.[0]?.original_price ?? null,
      in_stock: row.platform_listings?.[0]?.in_stock ?? null,
      created_at: row.created_at,
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(items, null, 2) }],
      structuredContent: { items },
    };
  },
});

export const _slugify = slugify;
