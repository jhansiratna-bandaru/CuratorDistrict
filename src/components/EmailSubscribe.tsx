import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Mail, CheckCircle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const EmailSubscribe = () => {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success">("idle");
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus("loading");
    const { error } = await supabase.from("email_subscribers").insert({ email: email.trim().toLowerCase() });

    if (error) {
      if (error.code === "23505") {
        toast({ title: "You're already subscribed!" });
      } else {
        toast({ title: "Failed to subscribe", variant: "destructive" });
      }
      setStatus("idle");
      return;
    }

    setStatus("success");
    setEmail("");
    setTimeout(() => setStatus("idle"), 4000);
  };

  return (
    <section className="w-full min-w-0 py-5 md:py-8">
      <div className="container mx-auto px-4 md:px-6">
        <div className="bg-primary/5 border border-primary/15 rounded-2xl p-5 md:p-8 text-center max-w-xl mx-auto">
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
            <Mail className="h-5 w-5 text-primary" />
          </div>
          <h3 className="text-sm md:text-base font-bold text-foreground mb-1">
            Never Miss a Deal
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Get notified when we find amazing deals for you
          </p>

          {status === "success" ? (
            <div className="flex items-center justify-center gap-2 text-primary">
              <CheckCircle className="h-4 w-4" />
              <span className="text-sm font-medium">You're subscribed! 🎉</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2 max-w-sm mx-auto">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                className="min-w-0 w-full flex-1 px-3.5 py-2.5 rounded-lg bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                disabled={status === "loading"}
                className="bg-primary text-primary-foreground px-4 py-2.5 rounded-lg text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 shrink-0"
              >
                {status === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Subscribe"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

export default EmailSubscribe;
