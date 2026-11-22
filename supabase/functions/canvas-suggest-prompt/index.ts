import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { SEEDANCE_DIRECTOR_SKILL } from "../_shared/seedance-director-skill.ts";
import { aiGatewayMessage } from "../_shared/ai-gateway-error.ts";
import { aiFetch } from "../_shared/ai-fetch.ts";
import { requireStaff } from "../_shared/caller.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured");
    const body = await req.json();
    const kind: "storyboard" | "previz" = body?.kind === "previz" ? "previz" : "storyboard";
    const sceneText = String(body?.sceneText || "").slice(0, 4000);
    const shotTitle = String(body?.shotTitle || "").slice(0, 200);
    const shotAction = String(body?.shotAction || "").slice(0, 1600);
    const storyboardPrompt = String(body?.storyboardPrompt || "").slice(0, 1800);
    const shotDescription = String(body?.shotDescription || body?.description || "").slice(0, 1400);
    const shotDialogue = String(body?.shotDialogue || body?.dialogue || "").slice(0, 800);
    const shotCameraMovement = String(body?.shotCameraMovement || body?.cameraMovement || "").slice(0, 300);
    const shotLens = String(body?.shotLens || body?.lens || "").slice(0, 160);
    const shotLighting = String(body?.shotLighting || body?.lighting || "").slice(0, 300);
    const shotMood = String(body?.shotMood || body?.mood || "").slice(0, 240);
    const shotBeat = String(body?.shotBeat || body?.beat || "").slice(0, 300);
    const shotType = String(body?.shotType || "").slice(0, 60);
    const shotAngle = String(body?.shotAngle || "").slice(0, 60);
    const characters: Array<{ name: string; description?: string }> = Array.isArray(body?.characters) ? body.characters.slice(0, 8) : [];
    const locations: Array<{ name: string; description?: string }> = Array.isArray(body?.locations) ? body.locations.slice(0, 4) : [];
    const visualStyle = String(body?.visualStyle || "Cinematic Realism").slice(0, 100);
    const aspectRatio = String(body?.aspectRatio || "16:9").slice(0, 12);
    const durationSec = Math.max(3, Math.min(15, Number(body?.durationSec) || 5));
    const hasStoryboardFrame = Boolean(body?.hasStoryboardFrame);

    const charBlock = characters.length
      ? characters.map((c) => `- @${c.name}${c.description ? `: ${c.description}` : ""}`).join("\n")
      : "- (none specified)";
    const locBlock = locations.length
      ? locations.map((l) => `- @${l.name}${l.description ? `: ${l.description}` : ""}`).join("\n")
      : "- (none specified)";

    let system = "";
    let user = "";
    if (kind === "storyboard") {
      system = `You are a cinematic concept artist. Write ONE single-paragraph image prompt (110–170 words) that a top text-to-image model can render as a production-grade storyboard frame for ONE specific shot. STRICT SHOT ISOLATION: render only what is described in the SHOT-LEVEL fields below — shot action, beat, description, framing, lens, lighting, mood, listed characters and listed location. Do NOT depict other characters, other locations, crowds, extras, scene-wide geography, or anything that is not explicitly named in the shot fields. Refer to characters as @name and the location as @name. Do NOT include camera moves or sound — this is a still frame.\n\nMANDATORY OPENING: The FIRST sentence of the paragraph MUST explicitly state, in this exact order: (1) the VISUAL STYLE provided below verbatim, (2) the LOCATION as @name, and (3) every CHARACTER as @name with a brief in-frame action. Never omit the visual style, the @location or any @character — they are non-negotiable anchors. If any one of them is missing from your output, the prompt is invalid.\n\nSINGLE-FRAME RULE — ABSOLUTELY CRITICAL: Output describes ONE single cinematic still frame only. NEVER request, imply, or describe a grid, contact sheet, storyboard sheet, panel layout, 2x2, 3x3, 4x4, collage, multi-panel, split-screen, comic strip, sequence of frames, before/after, side-by-side, montage, mood board, or any composition that shows more than one image. Do NOT use words like "grid", "panels", "frames" (plural), "sheet", "collage", "sequence", "montage", "split-screen", "diptych", "triptych". The output is one continuous photographic frame — full bleed, edge to edge, no borders, no captions, no labels, no text overlays.\n\nMANDATORY for every character in frame, write explicitly:\n  • FACIAL EXPRESSION — exact emotion, brow, eyes (gaze direction + openness), mouth, jaw tension, micro-expression motivated by the beat (e.g. "@JOHN: jaw clenched, brow furrowed, eyes narrowed off-camera-left in suppressed rage").\n  • FRAME PLACEMENT / BLOCKING — where the character sits in the frame using thirds (left third / center / right third), foreground / midground / background, screen-direction they face, body posture, head tilt, and spatial relationship to other characters and key props (e.g. "@MARY foreground-right third facing camera-left, @JOHN midground-left third in profile, eyelines locked").\nThese two fields are non-negotiable and must appear for EACH listed character. Output prose only, no preamble, no markdown, no bullet list in the final answer — weave the expressions and placements naturally into the single paragraph.`;
      const sbShotDetails = [
        shotBeat ? `Beat / intention: ${shotBeat}` : "",
        `Shot action and blocking: ${shotAction}`,
        shotDescription ? `Physical staging, placement, gestures, reactions: ${shotDescription}` : "",
        shotLighting ? `Lighting: ${shotLighting}` : "",
        shotLens ? `Lens: ${shotLens}` : "",
        shotMood ? `Mood: ${shotMood}` : "",
      ].filter(Boolean).join("\n");
      user = `VISUAL STYLE: ${visualStyle}\nASPECT: ${aspectRatio}\nSHOT TYPE: ${shotType || "wide"}  ANGLE: ${shotAngle || "eye level"}\nSHOT TITLE: ${shotTitle}\n\nSHOT-LEVEL DETAILS (the ONLY source of truth for what to draw):\n${sbShotDetails}\n\nCHARACTERS PRESENT IN THIS SHOT (only these may appear, no extras):\n${charBlock}\n\nLOCATION FOR THIS SHOT (only this environment may appear):\n${locBlock}\n\n${sceneText ? `Shot-only continuity notes (supporting context, do NOT expand beyond what the shot fields above describe):\n${sceneText}\n\n` : ""}Write the storyboard image prompt for this single shot now.`;
    } else {
      system = SEEDANCE_DIRECTOR_SKILL;
      const refRows: string[] = [];
      if (hasStoryboardFrame) refRows.push(`<<<image_1>>> Storyboard Frame: approved composition, staging, lighting and starting frame for this exact shot`);
      characters.forEach((c) => refRows.push(`<<<image_${refRows.length + 1}>>> Character: ${c.name}${c.description ? ` — ${c.description}` : ""}`));
      locations.forEach((l) => refRows.push(`<<<image_${refRows.length + 1}>>> Location: ${l.name}${l.description ? ` — ${l.description}` : ""}`));
      const refLines = refRows.join("\n");
      const camNote = (shotType || shotAngle || shotCameraMovement || shotLens)
        ? `Camera direction (MUST appear in final prompt): ${[shotType, shotAngle, shotCameraMovement, shotLens].filter(Boolean).join(", ").toLowerCase()}.`
        : "";
      const castNote = characters.length
        ? `Characters present in this shot (ONLY these people may appear — no extras, no background cast, no unnamed people):\n${charBlock}`
        : `No characters present in this shot. Do not add any people.`;
      const locNote = locations.length
        ? `Location present in this shot (ONLY this environment may be named or shown):\n${locBlock}`
        : `No shot-specific location reference was provided. Do not name or introduce any location that is not explicitly visible in the storyboard prompt or shot action.`;
      const refNote = refLines ? `Attached reference images:\n${refLines}\nPrepend a <<<image_n>>> legend before the first section label and refer to each subject with (<<<image_n>>>) on first mention.` : "";
      const shotDetails = [
        shotBeat ? `Beat / intention: ${shotBeat}` : "",
        storyboardPrompt ? `Approved storyboard prompt for this exact shot: ${storyboardPrompt}` : "",
        `Shot action and blocking: ${shotAction}`,
        shotDescription ? `Physical staging, placement, gestures, direction of travel, reactions: ${shotDescription}` : "",
        shotDialogue ? `Dialogue to perform with lip-sync: ${shotDialogue}` : `Dialogue: none. Do not invent spoken lines.`,
        shotLighting ? `Lighting: ${shotLighting}` : "",
        shotMood ? `Mood / performance temperature: ${shotMood}` : "",
      ].filter(Boolean).join("\n");
      user = [
        `Scene description for ONE single shot only. Duration: ${durationSec} seconds. Aspect ratio: ${aspectRatio}. Visual style: ${visualStyle}.`,
        `PRODUCTION-GRADE CINEMATIC OUTPUT (MANDATORY): This shot will be rendered by Seedance 2.0 Pro for theatrical/film delivery. The Style & Mood section must explicitly call for: photoreal live-action cinematography, anamorphic film look, ARRI Alexa 65 / RED Komodo sensor character, true 24fps motion cadence with natural motion blur, shallow depth of field with creamy bokeh, motivated practical and key lighting, physically accurate skin tones, micro-detail in fabric/hair/eyes, atmospheric haze where appropriate, controlled lens flares, refined teal-and-amber or scene-appropriate color grade, subtle film grain, and zero AI artifacts (no morphing faces, no warping limbs, no melting props, no slideshow, no Ken Burns, no frozen subjects, no plastic skin, no waxy eyes). Treat every frame as a final-pixel deliverable.`,
        `SINGLE-SHOT MODE (MANDATORY — overrides the Cut Rules in your skill): This is ONE continuous take of ${durationSec} seconds. Do NOT use "Hard cut to", do NOT change shot size or camera mode mid-clip, do NOT add inserts, do NOT split into beats. The Dynamic Description must describe ONE uninterrupted camera shot with continuous motion from t=0 to t=${durationSec}s. The camera framing, angle, lens and movement specified below are LOCKED for the entire clip and MUST appear verbatim in the final prompt.`,
        `STRICT SHOT ISOLATION: Build the Seedance prompt only from the shot details, approved storyboard prompt, characters list and location list below. Do not mention other characters, other locations, whole-scene geography, crowds, extras, or anything merely present elsewhere in the scene. If a character/location is not listed below or named in the exact shot action, it must not appear.`,
        `LOCKED CAMERA (verbatim, must appear in EN prompt exactly as written, do not paraphrase or replace):`,
        shotType ? `  • Shot size / framing: ${shotType}` : "",
        shotAngle ? `  • Camera angle: ${shotAngle}` : "",
        shotCameraMovement ? `  • Camera movement: ${shotCameraMovement}` : `  • Camera movement: locked-off / static — no zoom, no pan, no dolly unless explicitly stated in the shot action.`,
        shotLens ? `  • Lens: ${shotLens}` : "",
        camNote,
        `Shot title: ${shotTitle}`,
        shotDetails,
        castNote,
        locNote,
        refNote,
        sceneText ? `Shot-only continuity notes (do not expand beyond these notes):\n${sceneText}` : "",
        hasStoryboardFrame ? `Starting frame is LOCKED to the attached storyboard image (<<<image_1>>>): the very first frame of the video must match its composition, staging, character positions, wardrobe, lighting and lens exactly. The action then unfolds from that exact frame for the full ${durationSec} seconds.` : "",
        `Dynamic Description rules for this single shot: present tense, one continuous take, NO "Hard cut to", NO scene changes, NO beat labels. Describe — in time order — the locked camera behavior (using the exact movement above), the on-screen character blocking (entry direction, screen position, facing, gaze, gestures, prop interaction, exit direction), reactions, dialogue performance when provided, and cause/effect. Follow the Seedance 2.0 section order exactly (Style & Mood → Narrative Summary → Dynamic Description → Static Description → Audio).`,
        `MANDATORY PERFORMANCE & BLOCKING DETAIL (must appear in BOTH the Dynamic Description and the Static Description for EVERY character listed): (1) FACIAL EXPRESSION at the start, middle and end of the take — exact emotion, brow position, eye direction + openness, mouth shape, jaw tension, breathing, micro-expression beats motivated by the action and dialogue (no generic "looks worried" — be specific). (2) FRAME PLACEMENT / BLOCKING — where each character sits in the frame using thirds (left third / center / right third), foreground / midground / background, screen-direction they face, body posture, head tilt, eye-line target, distance from camera, and spatial relationship to other characters and key props. State this for the opening frame and update it any time the character moves during the ${durationSec}-second take. Do not collapse multiple characters into a single shared description — call each one out by @name.`,
        `Return the JSON array [{"lang":"en","prompt":"..."},{"lang":"zh","prompt":"..."}] now. No other text.`,
      ].filter(Boolean).join("\n\n");
    }

    const resp = await aiFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.1-pro-preview",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.4,
        max_tokens: kind === "previz" ? 12000 : 4000,
      }),
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error("[canvas-suggest-prompt]", resp.status, t);
      return new Response(JSON.stringify({ error: aiGatewayMessage(resp.status, t, "Prompt generation failed") }), { status: resp.status === 429 ? 429 : 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const data = await resp.json();
    const finishReason = String(data?.choices?.[0]?.finish_reason || data?.choices?.[0]?.finishReason || "");
    if (finishReason === "length" || finishReason === "MAX_TOKENS") {
      console.warn("[canvas-suggest-prompt] output truncated, finish_reason=", finishReason, "kind=", kind);
    }
    let raw = String(data?.choices?.[0]?.message?.content || "").trim();
    if (!raw) return new Response(JSON.stringify({ error: "Empty prompt" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    let prompt = raw;
    if (kind === "previz") {
      const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenced) raw = fenced[1].trim();
      raw = raw.replace(/^[`\s]+|[`\s]+$/g, "");
      const lb = raw.indexOf("[");
      const rb = raw.lastIndexOf("]");
      const inner = lb >= 0 && rb > lb ? raw.slice(lb, rb + 1) : raw;
      let picked = "";
      try {
        const arr = JSON.parse(inner);
        if (Array.isArray(arr)) {
          const en = arr.find((x) => String(x?.lang || "").toLowerCase().startsWith("en"));
          const any = arr.find((x) => x && typeof x.prompt === "string");
          picked = String((en?.prompt ?? any?.prompt ?? "")).trim();
        }
      } catch (_) { /* fall through to regex recovery */ }

      if (!picked) {
        const m = raw.match(/"lang"\s*:\s*"en"\s*,\s*"prompt"\s*:\s*"((?:\\.|[^"\\])*)"?/);
        if (m) {
          try { picked = JSON.parse(`"${m[1]}"`); }
          catch { picked = m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"'); }
        }
      }
      prompt = picked || raw;
    }

    return new Response(JSON.stringify({ prompt }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("[canvas-suggest-prompt] error", err);
    return new Response(JSON.stringify({ error: (err as Error).message || "Unknown error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
