import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import AiPostPreviewDialog from "@/components/admin/AiPostPreviewDialog";

/**
 * Embedded AI Post & Publish surface used by the Chrome extension.
 * Session tokens + product id arrive in the URL hash so nothing is logged in history.
 * Uses the exact same preview/publish pipeline (and admin post settings) as the admin panel.
 */
const ExtPost = () => {
  const [productId, setProductId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(
      (window.location.hash || "").replace(/^#/, "") || window.location.search.replace(/^\?/, ""),
    );
    const product = params.get("product");
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!product) {
      setError("No product specified.");
      return;
    }
    setProductId(product);

    const init = async () => {
      if (access_token && refresh_token) {
        const { error } = await supabase.auth.setSession({ access_token, refresh_token });
        if (error) {
          setError("Session expired — sign in again in the extension.");
          return;
        }
      }
      // scrub tokens from the address bar
      try {
        window.history.replaceState(null, "", window.location.pathname);
      } catch {
        /* noop */
      }
      setReady(true);
    };
    init();
  }, []);

  const close = () => {
    try {
      window.parent.postMessage({ type: "cd-post-close" }, "*");
    } catch {
      /* noop */
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-sm text-destructive">{error}</div>
    );
  }

  if (!ready || !productId) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Preparing your post…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <AiPostPreviewDialog productId={productId} onClose={close} />
    </div>
  );
};

export default ExtPost;
