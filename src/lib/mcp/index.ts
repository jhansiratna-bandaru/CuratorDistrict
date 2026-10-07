import { auth, defineMcp } from "@lovable.dev/mcp-js";
import importProduct from "./tools/import-product";
import listShopTaxonomy from "./tools/list-shop-taxonomy";
import listProducts from "./tools/list-products";
import updateProduct from "./tools/update-product";
import generateProductVideo, { checkTool as checkProductVideo } from "./tools/product-video";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "curator-district",
  title: "Curator District",
  version: "0.1.0",
  instructions:
    "Admin and curator tools for Curator District, an affiliate product discovery storefront. Use import_product to turn a product URL into a published product (AI copy, SEO slug, AI-enhanced photo, category/brand/collection). Call list_shop_taxonomy first to see existing categories, brands and collections. Use list_products / update_product to review and edit, and generate_product_video / check_product_video for AI ad reels.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listShopTaxonomy, importProduct, listProducts, updateProduct, generateProductVideo, checkProductVideo],
});
