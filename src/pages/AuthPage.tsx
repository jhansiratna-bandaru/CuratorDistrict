import { Helmet } from "react-helmet-async";
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { lovable } from "@/integrations/lovable";
import { Loader2, Mail, Lock, Sparkles, Shield } from "lucide-react";
import Navbar from "@/components/Navbar";

const AuthPage = ({ mode }: { mode: "login" | "signup" }) => {
  const { user, loading, signIn, signUp } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);

  // Only same-origin relative paths are honoured as a post-login destination.
  const rawNext = params.get("next") || "";
  const nextPath = /^\/(?!\/)/.test(rawNext) ? rawNext : "/profile";

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (user) return <Navigate to={nextPath} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const fn = mode === "login" ? signIn : signUp;
    const { error } = await fn(email, password);
    setBusy(false);
    if (error) {
      toast({ title: mode === "login" ? "Login failed" : "Sign up failed", description: error.message, variant: "destructive" });
    } else if (mode === "signup") {
      toast({ title: "✨ Check your email", description: "We sent a confirmation link to verify your address." });
    } else {
      toast({ title: "Welcome back!" });
      navigate(nextPath);
    }
  };

  const handleGoogle = async () => {
    setOauthBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + nextPath,
    });
    if (result.error) {
      setOauthBusy(false);
      toast({ title: "Google sign-in failed", description: String((result.error as any)?.message || result.error), variant: "destructive" });
      return;
    }
    if (result.redirected) return;
    setOauthBusy(false);
    navigate(nextPath);
  };

  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>Sign in · Curator District</title></Helmet>
      <Navbar />
      <div className="container mx-auto px-4 py-10 md:py-16 flex items-center justify-center">
        <div className="w-full max-w-md bg-card rounded-3xl border border-border shadow-card p-6 md:p-8">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl gradient-warm mb-3 shadow-warm">
              <Sparkles className="h-6 w-6 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-foreground tracking-tight">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {mode === "login"
                ? "Sign in to access your wishlist & price alerts."
                : "Save deals, track price drops, and never miss an offer."}
            </p>
          </div>

          <button
            onClick={handleGoogle}
            disabled={oauthBusy}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-background border border-border text-sm font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-60"
          >
            {oauthBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
            )}
            Continue with Google
          </button>

          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-border" />
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">or {mode === "login" ? "sign in" : "sign up"} with email</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
              />
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full gradient-teal text-white py-2.5 rounded-xl text-sm font-bold hover:opacity-90 disabled:opacity-60 transition-all active:scale-[0.98] inline-flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="text-center text-xs text-muted-foreground mt-5">
            {mode === "login" ? (
              <>New here? <Link to="/signup" className="text-primary font-semibold hover:underline">Create an account</Link></>
            ) : (
              <>Already have an account? <Link to="/login" className="text-primary font-semibold hover:underline">Sign in</Link></>
            )}
          </p>

          <div className="mt-5 pt-5 border-t border-border">
            <Link
              to="/admin/login"
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Shield className="h-4 w-4" />
              Login as admin
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
