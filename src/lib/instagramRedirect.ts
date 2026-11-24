import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
// Meta must get the exact same redirect address everywhere, so always use the live site.
export const INSTAGRAM_REDIRECT_URI = `${PUBLIC_SITE_URL}/instagram/callback`;
