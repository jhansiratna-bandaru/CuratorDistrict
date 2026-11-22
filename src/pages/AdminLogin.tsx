import { useEffect, useState } from "react";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import cdLogo from "@/assets/cd-logo.png";

const AdminLogin = () => {
  const { signIn, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [googleBusy, setGoogleBusy] = useState(false);

  // Route by server-checked role; Google accounts without access are signed out.
  const routeByRole = async (fromGoogle: boolean) => {
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) return false;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: uid, _role: "admin" });
    if (isAdmin) { navigate("/admin"); return true; }
    const { data: isSub } = await supabase.rpc("has_role", { _user_id: uid, _role: "subadmin" as any });
    if (isSub) { navigate("/subadmin"); return true; }
    if (fromGoogle) {
      await supabase.auth.signOut();
      setError("This Google account doesn't have admin access. Use the same email as your admin login.");
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (sessionStorage.getItem("cd_admin_google") !== "1") return;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      sessionStorage.removeItem("cd_admin_google");
      await routeByRole(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogle = async () => {
    setError("");
    setGoogleBusy(true);
    sessionStorage.setItem("cd_admin_google", "1");
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + "/admin/login",
    });
    if (result.error) {
      sessionStorage.removeItem("cd_admin_google");
      setError(String((result.error as any)?.message || result.error));
      setGoogleBusy(false);
      return;
    }
    if (result.redirected) return;
    sessionStorage.removeItem("cd_admin_google");
    await routeByRole(true);
    setGoogleBusy(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await signIn(email, password);
    if (error) {
      setError(error.message);
      setSubmitting(false);
      return;
    }
    // Determine where to route based on role
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (uid) {
      const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: uid, _role: "admin" });
      if (isAdmin) { navigate("/admin"); setSubmitting(false); return; }
      const { data: isSub } = await supabase.rpc("has_role", { _user_id: uid, _role: "subadmin" as any });
      if (isSub) { navigate("/subadmin"); setSubmitting(false); return; }
    }
    navigate("/admin");
    setSubmitting(false);
  };

  return (
    <div className="admin-interface min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <img src={cdLogo} alt="Curator District" className="h-12 w-auto object-contain mx-auto mb-3" />

          <h1 className="admin-brand-name text-foreground">Curator District</h1>
          <p className="admin-brand-role text-muted-foreground mt-1">Admin Login</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card rounded-2xl border border-border p-6 space-y-4">
          <div>
            <label className="text-sm font-medium text-foreground">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full mt-1 px-4 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-foreground" required />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full mt-1 px-4 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 text-foreground" required minLength={6} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={submitting || loading}
            className="w-full bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50">
            {submitting ? "Signing in..." : "Sign In"}
          </button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" />
          </div>
          <button type="button" onClick={handleGoogle} disabled={googleBusy}
            style={{ background: "#FFFFFF", border: "1px solid #747775", color: "#1F1F1F" }}
            className="w-full flex items-center justify-center gap-[10px] px-3 py-2.5 rounded-xl text-sm font-medium disabled:opacity-60">
            <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
            {googleBusy ? "Opening Google..." : "Sign in with Google"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminLogin;
