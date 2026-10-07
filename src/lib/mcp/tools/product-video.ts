import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser, invokeFunction } from "../supabase";

export default defineTool({
  name: "generate_product_video",
  title: "Generate a product ad video",
  description:
    "Start an AI ad video (reel/story) for a product using its hero image. Admin only. Generation runs in the background — poll with check_product_video until the status is ready.",
  inputSchema: {
    product_id: z.string().uuid().describe("Product to animate."),
    prompt: z
      .string()
      .optional()
      .describe("Cinematic direction: camera motion, lighting, mood. Auto-written if omitted."),
    duration: z.union([z.literal(5), z.literal(10)]).optional().describe("Clip length in seconds. Default 5."),
    aspect_ratio: z.enum(["9:16", "16:9", "1:1"]).optional().describe("Default 9:16 for reels."),
    force: z.boolean().optional().describe("Regenerate even if a video already exists."),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const res = await invokeFunction<any>(ctx, "generate-kling-video", {
      action: "generate",
      product_id: input.product_id,
      prompt: input.prompt,
      duration: input.duration,
      aspect_ratio: input.aspect_ratio,
      force: input.force === true,
    });
    if (!res?.success) {
      return { content: [{ type: "text", text: res?.message || "Video generation failed." }], isError: true };
    }
    return {
      content: [
        {
          type: "text",
          text:
            res.status === "ready"
              ? `Video ready: ${res.video_url}`
              : "Video generation started. Poll check_product_video in ~60 seconds.",
        },
      ],
      structuredContent: { status: res.status, video_url: res.video_url ?? null },
    };
  },
});

export const checkTool = defineTool({
  name: "check_product_video",
  title: "Check product video status",
  description: "Check whether a product's AI ad video has finished generating and get its URL.",
  inputSchema: { product_id: z.string().uuid() },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: async ({ product_id }, ctx) => {
    if (!ctx.isAuthenticated()) {
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    }
    const supabase = supabaseForUser(ctx);
    const { data: row } = await supabase
      .from("product_ad_videos")
      .select("status, video_url")
      .eq("product_id", product_id)
      .maybeSingle();
    if (!row) {
      return { content: [{ type: "text", text: "No video generation found for this product." }], isError: true };
    }
    let status = row.status as string;
    let videoUrl = row.video_url as string | null;
    if (status !== "ready") {
      try {
        const res = await invokeFunction<any>(ctx, "generate-kling-video", {
          action: "status",
          product_id,
        });
        status = res?.status || status;
        videoUrl = res?.video_url ?? videoUrl;
      } catch {
        // fall back to the stored row
      }
    }
    return {
      content: [{ type: "text", text: `Status: ${status}${videoUrl ? `\n${videoUrl}` : ""}` }],
      structuredContent: { status, video_url: videoUrl },
    };
  },
});
