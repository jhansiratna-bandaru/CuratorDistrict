import { useEffect } from "react";
import { useParams } from "react-router-dom";

const SUPABASE_URL =
  (import.meta as any).env?.VITE_SUPABASE_URL || "https://enynfmlvgwnnnoveovni.supabase.co";

/** /l/:code — hands off to the deeplink function, which redirects to the affiliate URL. */
const DeepLinkRedirect = () => {
  const { code } = useParams();

  useEffect(() => {
    if (!code) return;
    window.location.replace(`${SUPABASE_URL}/functions/v1/deeplink?c=${encodeURIComponent(code)}`);
  }, [code]);

  return (
    <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
      Taking you to the deal…
    </div>
  );
};

export default DeepLinkRedirect;
