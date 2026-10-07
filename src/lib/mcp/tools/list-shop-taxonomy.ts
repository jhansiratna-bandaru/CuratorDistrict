import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, resolveShopContext } from "../supabase";

export default defineTool({
  name: "list_shop_taxonomy",
  title: "List categories, brands and collections",
  description:
    "List the categories, brands and collections available in Curator District, plus the shop the caller publishes into. Call this before importing so products can be filed under existing names.",
  inputSchema: {
    shop_slug: z
      .string()
      .optional()
      .describe("Admins only: publish/read in the context of another curator shop slug."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ shop_slug }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const shop = await resolveShopContext(ctx, shop_slug);
    const supabase = supabaseForUser(ctx);

    const [cats, brands, collections] = await Promise.all([
      supabase.from("categories").select("id, name").order("name"),
      supabase.from("brands").select("id, name, slug").eq("is_active", true).order("name"),
      shop.ownerId
        ? supabase.from("collections").select("id, name, slug").eq("owner_id", shop.ownerId).order("name")
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const payload = {
      shop: { name: shop.shopName, owner_id: shop.ownerId, role: shop.role, associate_tag: shop.associateTag },
      categories: (cats as any).data || [],
      brands: (brands as any).data || [],
      collections: (collections as any).data || [],
    };
    return {
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  },
});
