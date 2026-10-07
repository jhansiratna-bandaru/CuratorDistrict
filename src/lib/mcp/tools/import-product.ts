import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import {
  supabaseForUser,
  resolveShopContext,
  invokeFunction,
  rewriteAffiliateTag,
  slugify,
} from "../supabase";
import { ENHANCE_STYLES, promptForStyle } from "../../enhanceStyles";

const styleIds = ENHANCE_STYLES.map((s) => s.id);

async function findOrCreateCategory(supabase: any, name?: string) {
  if (!name?.trim()) return null;
  const clean = name.trim();
  const { data: found } = await supabase.from("categories").select("id").ilike("name", clean).maybeSingle();
  if (found) return found.id as string;
  const { data: created } = await supabase.from("categories").insert({ name: clean }).select("id").single();
  return (created?.id as string) || null;
}

async function findOrCreateBrand(supabase: any, name?: string) {
  if (!name?.trim()) return null;
  const clean = name.trim();
  const { data: found } = await supabase.from("brands").select("id").ilike("name", clean).maybeSingle();
  if (found) return found.id as string;
  const { data: created } = await supabase
    .from("brands")
    .insert({ name: clean, slug: slugify(clean), is_active: true, display_order: 0, show_on_home: false })
    .select("id")
    .single();
  return (created?.id as string) || null;
}

async function findOrCreateCollection(supabase: any, ownerId: string | null, name?: string) {
  if (!name?.trim() || !ownerId) return null;
  const clean = name.trim();
  const { data: found } = await supabase
    .from("collections")
    .select("id")
    .eq("owner_id", ownerId)
    .or(`name.ilike.${clean},slug.eq.${slugify(clean)}`)
    .maybeSingle();
  if (found) return found.id as string;
  const { data: created } = await supabase
    .from("collections")
    .insert({ owner_id: ownerId, name: clean, slug: slugify(clean), is_active: true, display_order: 0 })
    .select("id")
    .single();
  return (created?.id as string) || null;
}

export default defineTool({
  name: "import_product",
  title: "Import a product from a URL",
  description:
    "Import one product into Curator District from an Amazon (or other store) product URL. Scrapes title, price, discount and gallery, optionally rewrites the copy with AI, builds an SEO slug, optionally re-shoots the main photo with AI in the requested style, files it under a category / brand / collection and publishes it with the shop's affiliate tag. Call once per URL.",
  inputSchema: {
    url: z.string().min(8).describe("Full product URL to import."),
    category: z.string().optional().describe("Category name. Created if it does not exist."),
    brand: z.string().optional().describe("Brand name. Created if it does not exist."),
    collection: z.string().optional().describe("Collection name in the shop. Created if it does not exist."),
    rewrite_copy: z.boolean().optional().describe("Rewrite title and description with AI. Default true."),
    copy_instructions: z
      .string()
      .optional()
      .describe("Extra instructions for the AI copywriter, e.g. tone, length, angle."),
    enhance_image: z.boolean().optional().describe("Re-shoot the main product photo with AI. Default true."),
    enhance_style: z
      .enum(styleIds as [string, ...string[]])
      .optional()
      .describe(`Image enhancement preset. One of: ${styleIds.join(", ")}. Default lifestyle.`),
    enhance_instructions: z
      .string()
      .optional()
      .describe("Free-text scene/style instructions for the image enhancement, appended to the preset."),
    title: z.string().optional().describe("Override the product title instead of using the scraped/AI one."),
    slug: z.string().optional().describe("Override the URL slug."),
    is_featured: z.boolean().optional().describe("Feature this product on the homepage."),
    shop_slug: z.string().optional().describe("Admins only: publish into another curator shop by slug."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const shop = await resolveShopContext(ctx, input.shop_slug);
    const supabase = supabaseForUser(ctx);
    const steps: string[] = [];

    // 1. Scrape
    const fetched = await invokeFunction<any>(ctx, "fetch-product-details", { url: input.url });
    if (!fetched?.success) {
      return {
        content: [{ type: "text", text: fetched?.error || "Could not fetch that product page." }],
        isError: true,
      };
    }
    const p = fetched.product;
    steps.push("fetched product details");

    // 2. Copy
    let title = (input.title || p.title || "").trim();
    let description = (p.description || "").trim();
    if (input.rewrite_copy !== false) {
      try {
        const [t, d] = await Promise.all([
          input.title
            ? Promise.resolve(null)
            : invokeFunction<any>(ctx, "ai-rewrite-product", {
                mode: "title",
                title,
                description,
                instruction: input.copy_instructions,
              }),
          invokeFunction<any>(ctx, "ai-rewrite-product", {
            mode: "description",
            title,
            description,
            instruction: input.copy_instructions,
          }),
        ]);
        const newTitle = (t?.text || t?.result || "").toString().trim();
        const newDesc = (d?.text || d?.result || "").toString().trim();
        if (newTitle) title = newTitle;
        if (newDesc) description = newDesc;
        steps.push("rewrote copy with AI");
      } catch {
        steps.push("copy rewrite failed — kept original text");
      }
    }
    if (!title) {
      return { content: [{ type: "text", text: "No product title could be resolved." }], isError: true };
    }

    // 3. Slug
    const slug = slugify(input.slug || title) || slugify(p.title || "product");

    // 4. Image
    const gallery: string[] = Array.isArray(p.images) ? p.images : [];
    let bestImage: string = p.image || gallery[0] || "";
    if (input.enhance_image !== false && bestImage) {
      try {
        const prompt = [promptForStyle(input.enhance_style), input.enhance_instructions?.trim()]
          .filter(Boolean)
          .join(" ");
        const enh = await invokeFunction<any>(ctx, "ai-enhance-image", {
          image_url: bestImage,
          title,
          description,
          prompt,
        });
        if (enh?.url) {
          bestImage = enh.url;
          steps.push(`enhanced image (${input.enhance_style || "lifestyle"})`);
        } else {
          steps.push("image enhancement returned nothing — kept original photo");
        }
      } catch {
        steps.push("image enhancement failed — kept original photo");
      }
    }

    // 5. Taxonomy
    const categoryId = await findOrCreateCategory(supabase, input.category);
    const brandId = await findOrCreateBrand(supabase, input.brand);
    const collectionId = await findOrCreateCollection(supabase, shop.ownerId, input.collection);

    // 6. Publish
    let platform: any = null;
    const { data: existingPlatform } = await supabase
      .from("platforms").select("id").ilike("name", "%amazon%").limit(1).maybeSingle();
    platform = existingPlatform;
    if (!platform) {
      const { data: newP } = await supabase
        .from("platforms")
        .insert({ name: "Amazon", website_url: "https://www.amazon.com", is_active: true })
        .select("id").single();
      platform = newP;
    }

    const images = Array.from(new Set([bestImage, ...gallery].filter(Boolean))).slice(0, 10);
    const { data: product, error: prodErr } = await supabase
      .from("products")
      .insert({
        title,
        slug,
        short_description: description || null,
        image_url: bestImage || null,
        image_urls: images.length ? images : null,
        category_id: categoryId,
        brand_id: brandId,
        rating: p.rating || null,
        is_featured: input.is_featured === true,
        owner_id: shop.ownerId,
      })
      .select("id, title, slug")
      .single();
    if (prodErr) {
      return { content: [{ type: "text", text: `Could not publish product: ${prodErr.message}` }], isError: true };
    }

    const { error: listErr } = await supabase.from("platform_listings").insert({
      product_id: product.id,
      platform_id: platform?.id,
      price: Number(p.price) || 0,
      original_price: p.original_price ? Number(p.original_price) : null,
      affiliate_url: rewriteAffiliateTag(p.url || input.url, shop.associateTag),
      in_stock: true,
    });
    if (listErr) steps.push(`price listing failed: ${listErr.message}`);

    if (collectionId) {
      const { error: linkErr } = await supabase
        .from("product_collections")
        .insert({ product_id: product.id, collection_id: collectionId });
      if (linkErr) steps.push("collection link failed");
    }

    const result = {
      product_id: product.id,
      title: product.title,
      slug: product.slug,
      price: Number(p.price) || 0,
      original_price: p.original_price ?? null,
      image_url: bestImage,
      shop: shop.shopName,
      category: input.category ?? null,
      brand: input.brand ?? null,
      collection: input.collection ?? null,
      steps,
    };
    return {
      content: [{ type: "text", text: `Published "${product.title}".\n${JSON.stringify(result, null, 2)}` }],
      structuredContent: result,
    };
  },
});
