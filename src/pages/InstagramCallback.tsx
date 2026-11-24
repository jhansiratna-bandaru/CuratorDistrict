import { INSTAGRAM_REDIRECT_URI } from "@/lib/instagramRedirect";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";

const InstagramCallback = () => {
  const navigate = useNavigate();
  const [msg, setMsgRaw] = useState("Connecting your Instagram…");
  const [done, setDone] = useState(false);
  const [back, setBack] = useState("/");
  const setMsg = (m: string, finished = true) => { setMsgRaw(m); setDone(finished); };
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const q = new URLSearchParams(window.location.search);
    const back = sessionStorage.getItem("ig_oauth_return") || "/";
    setBack(back);
    const expected = sessionStorage.getItem("ig_oauth_state");
    if (q.get("error")) { setMsg(q.get("error_description") || "Instagram sign-in was cancelled."); return; }
    if (!q.get("code") || !expected || q.get("state") !== expected) { setMsg("This sign-in link is invalid or expired. Please try again."); return; }
    sessionStorage.removeItem("ig_oauth_state");
    supabase.functions.invoke("meta-instagram", {
      body: { action: "oauth_exchange", code: q.get("code"), redirect_uri: INSTAGRAM_REDIRECT_URI },
    }).then(async ({ data, error }) => {
      if (error || data?.error) { setMsg(error ? await functionErrorMessage(error, "Instagram sign-in failed") : data.error); return; }
      setMsg(`Connected @${data.username}. Taking you back…`, false);
      setTimeout(() => navigate(back, { replace: true }), 1200);
    });
  }, [navigate]);
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-3 p-6 text-center">
      {!done && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
      <p className="text-sm text-foreground">{msg}</p>
      {done && (
        <button onClick={() => navigate(back, { replace: true })} className="rounded-xl border border-border px-4 py-2 text-sm">
          Go back
        </button>
      )}
    </main>
  );
};
export default InstagramCallback;
