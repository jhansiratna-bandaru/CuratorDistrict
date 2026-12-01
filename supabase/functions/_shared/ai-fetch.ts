// Resilient fetch for AI gateways (Lovable AI gateway, OpenRouter).
// Transient network faults ("tls handshake eof", connection reset, dns) surface
// as thrown TypeErrors from fetch — retry those with backoff instead of failing
// the whole generation. Also retries 429/5xx once the body is safe to re-send.
export async function aiFetch(
  url: string,
  init: RequestInit,
  opts: { retries?: number; baseDelayMs?: number; label?: string } = {},
): Promise<Response> {
  const retries = opts.retries ?? 3;
  const base = opts.baseDelayMs ?? 800;
  const label = opts.label || "ai-fetch";
  let lastErr: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const resp = await fetch(url, init);
      if ((resp.status === 429 || resp.status >= 500) && attempt < retries) {
        console.warn(`[${label}] transient status ${resp.status}, retry ${attempt + 1}/${retries}`);
        await sleep(base * Math.pow(2, attempt));
        continue;
      }
      return resp;
    } catch (err) {
      lastErr = err;
      const msg = String((err as Error)?.message || err);
      console.warn(`[${label}] network error (attempt ${attempt + 1}/${retries + 1}): ${msg}`);
      if (attempt === retries) break;
      await sleep(base * Math.pow(2, attempt));
    }
  }

  const msg = String((lastErr as Error)?.message || lastErr || "network error");
  throw new Error(
    /tls|handshake|connect|reset|dns|eof/i.test(msg)
      ? "Could not reach the AI service (temporary network issue). Please try again in a few seconds."
      : msg,
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
