// Same placeholder rules as supabase/functions/admin-email/render.ts.
export type EmailVars = Record<string, string | null | undefined>;

export const TEMPLATE_VARIABLES = [
  { key: "first_name", label: "First name" },
  { key: "name", label: "Full name" },
  { key: "email", label: "Email" },
  { key: "shop_name", label: "Shop name" },
  { key: "shop_url", label: "Shop link" },
];

export function firstName(full?: string | null): string {
  const n = (full || "").trim().split(/\s+/)[0];
  return n || "there";
}

export function fillTemplate(text: string, vars: EmailVars): string {
  return (text || "").replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, key: string) => {
    const v = vars[key.toLowerCase()];
    return v == null ? "" : String(v);
  });
}

export function buildVars(name: string | null | undefined, email: string, extra: EmailVars = {}): EmailVars {
  return { name: (name || "").trim() || "there", first_name: firstName(name), email, ...extra };
}
