import { Home, Heart, Sparkles, Store, User, X, Layers3 } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type Shop = { display_name: string; shop_slug: string; avatar_url: string | null };

const MobileBottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;
  const { user, isAdmin } = useAuth();
  const [shopsOpen, setShopsOpen] = useState(false);

  const { data: shops } = useQuery({
    queryKey: ["curator-shops-mobile"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("display_name, shop_slug, avatar_url")
        .eq("is_active", true)
        .order("display_name", { ascending: true });
      return (data as Shop[]) ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const items = [
    { icon: Home, label: "Home", active: path === "/", action: () => navigate("/") },
    { icon: Store, label: "Shops", active: shopsOpen || path.startsWith("/shop") || path === "/looks", action: () => setShopsOpen(true) },
    { icon: Sparkles, label: "Discover", active: path.startsWith("/ai"), action: () => navigate("/ai"), highlight: true },
    { icon: Heart, label: "Saved", active: path.startsWith("/wishlist"), action: () => navigate("/wishlist") },
    {
      icon: User,
      label: user ? (isAdmin ? "Admin" : "Account") : "Sign In",
      active: path.startsWith("/profile") || path.startsWith("/login") || path.startsWith("/admin"),
      action: () => {
        if (user && isAdmin) navigate("/admin");
        else if (user) navigate("/profile");
        else navigate("/login");
      },
    },
  ];

  return createPortal(
    <>
      <AnimatePresence>
        {shopsOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShopsOpen(false)}
              className="md:hidden fixed inset-0 z-[9998] bg-foreground/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="md:hidden fixed left-0 right-0 bottom-0 z-[9999] max-h-[70vh] overflow-y-auto rounded-t-3xl border-t border-border bg-background/95 backdrop-blur-2xl shadow-2xl pb-24"
            >
              <div className="sticky top-0 flex items-center justify-between px-5 pt-4 pb-3 bg-background/80 backdrop-blur-xl">
                <div>
                  <p className="font-display text-lg leading-none text-foreground">Curator Shops</p>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground mt-1.5">
                    Shop their world
                  </p>
                </div>
                <Button variant="ghost" size="icon"
                  aria-label="Close"
                  onClick={() => setShopsOpen(false)}
                  className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center"
                >
                  <X className="h-4 w-4 text-foreground" />
                </Button>
              </div>
              <div className="px-3 pb-3">
                <Button variant="ghost"
                  onClick={() => {
                    setShopsOpen(false);
                    navigate("/looks");
                  }}
                  className="mb-2 w-full flex items-center gap-3 border border-border bg-secondary/50 px-3 py-2.5 rounded-2xl hover:bg-secondary"
                >
                  <span className="h-10 w-10 rounded-full bg-background flex items-center justify-center shrink-0 ring-1 ring-border">
                    <Layers3 className="h-4 w-4 text-primary" />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block text-sm font-medium text-foreground">Shop the Look</span>
                    <span className="block text-[10px] text-muted-foreground">Complete edits from every store</span>
                  </span>
                </Button>
                {(shops ?? []).map((s) => (
                  <Button variant="ghost"
                    key={s.shop_slug}
                    onClick={() => {
                      setShopsOpen(false);
                      navigate(`/shop/${s.shop_slug}`);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-secondary active:scale-[0.99] transition-all"
                  >
                    <span className="h-10 w-10 rounded-full overflow-hidden bg-secondary flex items-center justify-center shrink-0 ring-1 ring-border">
                      {s.avatar_url ? (
                        <img src={s.avatar_url} alt={s.display_name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="font-display text-sm text-foreground">{s.display_name?.[0] ?? "N"}</span>
                      )}
                    </span>
                    <span className="text-sm text-foreground text-left truncate">{s.display_name}</span>
                  </Button>
                ))}
                {(!shops || shops.length === 0) && (
                  <p className="px-4 py-6 text-center text-xs text-muted-foreground">No shops yet.</p>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav aria-label="Mobile navigation" className="mobile-bottom-nav md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-1 pointer-events-none">
        <div className="pointer-events-auto relative overflow-hidden rounded-[26px] border border-white/40 bg-background/70 backdrop-blur-2xl shadow-[0_10px_40px_-12px_hsl(var(--foreground)/0.35)]">
          {/* glossy sheen */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/60 to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/10" />
          <div className="relative flex items-stretch justify-around px-1.5 py-2">
            {items.map((item) => (
              <Button variant="ghost"
                key={item.label}
                onClick={item.action}
                className="relative flex h-auto flex-col items-center gap-1 flex-1 min-w-0 px-0 py-1"
              >
                {item.active && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: "spring", damping: 26, stiffness: 320 }}
                    className="absolute inset-0 rounded-2xl bg-foreground/[0.07] ring-1 ring-white/50"
                  />
                )}
                <item.icon
                  className={`relative h-[18px] w-[18px] transition-colors ${
                    item.highlight
                      ? "text-primary"
                      : item.active
                        ? "text-foreground"
                        : "text-muted-foreground"
                  }`}
                  strokeWidth={item.active ? 2 : 1.5}
                />
                <span
                  className={`relative text-[9px] uppercase tracking-[0.14em] leading-none truncate ${
                    item.active ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {item.label}
                </span>
              </Button>
            ))}
          </div>
        </div>
      </nav>
    </>, document.body
  );
};

export default MobileBottomNav;
