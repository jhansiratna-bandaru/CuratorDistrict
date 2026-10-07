// Turns a Lovable AI Gateway non-OK response into a user-readable message.
export function aiGatewayMessage(status: number, bodyText: string, fallback = "AI service error"): string {
  let parsed: any = null;
  try { parsed = JSON.parse(bodyText); } catch { /* not JSON */ }

  const type = String(parsed?.type || parsed?.error?.type || "");
  const detail = String(
    parsed?.details || parsed?.message || parsed?.error?.message || parsed?.title || "",
  ).trim();

  if (status === 429) return "AI is rate limited right now — please retry in a few seconds.";
  if (status === 402 || type === "credit_limit_reached" || status === 403) {
    return detail
      ? `AI credits unavailable: ${detail}`
      : "AI credits have run out for this workspace. Add credits to continue.";
  }
  if (detail) return detail;
  return fallback;
}
