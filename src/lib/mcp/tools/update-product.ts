import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, invokeFunction, slugify } from "../supabase";
import { ENHANCE_STYLES, promptForStyle } from "../../enhanceStyles";

const styleIds = ENHANCE_STYLES.map((s) => s.id);

export default defineTool({
  name: "update_product",
  title: "Update a product",
  description:
    "Edit an existing product: title, description, slug, category, brand, featured/hidden state, or re-shoot its main photo with AI using a style preset and free-text instructions.",
  inputSchema: {
    product_id: z.string().uuid().describe("Product id from list_products or import_product."),
    title: z.string().optional(),
    description: z.string().optional(),
    slug: z.string().optional(),
    category: z.string().optional().describe("Existing category name to file it under."),
    brand: z.string().optional().describe("Existing brand name to tag it with."),
    is_featured: z.boolean().optional(),
    is_hidden: z.boolean().optional(),
    regenerate_image: z.boolean().optional().describe("Re-shoot the main photo with AI."),
    enhance_style: z.enum(styleIds as [string, ...string[]]).optional().describe(`One of: ${styleIds.join(", ")}`),
    enhance_instructions: z.string().optional().describe("Extra scene/style instructions for the new photo."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const { data: product, error: loadErr } = await supabase
      .from("products")
      .select("id, title, short_description, image_url")
      .eq("id", input.product_id)
      .maybeSingle();
    if (loadErr || !product) {
      return { content: [{ type: "text", text: "Product not found or not accessible." }], isError: true };
    }

    const patch: Record<string, unknown> = {};
    if (input.title) patch.title = input.title;
    if (input.description) patch.short_description = input.description;
    if (input.slug) patch.slug = slugify(input.slug);
    if (input.is_featured !== undefined) patch.is_featured = input.is_featured;
    if (input.is_hidden !== undefined) patch.is_hidden = input.is_hidden;

    if (input.category?.trim()) {
      const { data: cat } = await supabase
        .from("categories").select("id").ilike("name", input.category.trim()).maybeSingle();
      if (cat) patch.category_id = cat.id;
    }
    if (input.brand?.trim()) {
      const { data: brand } = await supabase
        .from("brands").select("id").ilike("name", input.brand.trim()).maybeSingle();
      if (brand) patch.brand_id = brand.id;
    }

    let newImage: string | null = null;
    if (input.regenerate_image && product.image_url) {
      try {
        const prompt = [promptForStyle(input.enhance_style), input.enhance_instructions?.trim()]
          .filter(Boolean)
          .join(" ");
        const enh = await invokeFunction<any>(ctx, "ai-enhance-image", {
          image_url: product.image_url,
          title: input.title || product.title,
          description: input.description || product.short_description || "",
          prompt,
        });
        if (enh?.url) {
          newImage = enh.url;
          patch.image_url = enh.url;
        }
      } catch {
        // keep the existing photo
      }
    }

    if (!Object.keys(patch).length) {
      return { content: [{ type: "text", text: "Nothing to update." }], isError: true };
    }

    const { error } = await supabase.from("products").update(patch).eq("id", input.product_id);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };

    const result = { product_id: input.product_id, updated: Object.keys(patch), new_image_url: newImage };
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      structuredContent: result,
    };
  },
});
