// Keep in sync with src/lib/emailTemplate.ts (browser preview uses the same rules).
export type EmailVars = Record<string, string | null | undefined>;

export function firstName(full?: string | null): string {
  const n = (full || "").trim().split(/\s+/)[0];
  return n || "there";
}

/** Replace {{variable}} placeholders; unknown variables become empty text. */
export function fillTemplate(text: string, vars: EmailVars): string {
  return (text || "").replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, key: string) => {
    const v = vars[key.toLowerCase()];
    return v == null ? "" : String(v);
  });
}

export function buildVars(name: string | null | undefined, email: string, extra: EmailVars = {}): EmailVars {
  return { name: (name || "").trim() || "there", first_name: firstName(name), email, ...extra };
}
