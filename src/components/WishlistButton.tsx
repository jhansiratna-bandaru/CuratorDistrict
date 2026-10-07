import { Heart, Loader2 } from "lucide-react";
import { useState } from "react";
import { useWishlist } from "@/hooks/useWishlist";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";

interface Props {
  productId: string;
  size?: "sm" | "md";
  className?: string;
}

const WishlistButton = ({ productId, size = "sm", className = "" }: Props) => {
  const { user } = useAuth();
  const { isWishlisted, toggle } = useWishlist();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const active = isWishlisted(productId);

  const dim = size === "md" ? "h-5 w-5" : "h-4 w-4";
  const pad = size === "md" ? "p-2" : "p-1.5";

  return (
    <button
      onClick={async (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!user) {
          toast({ title: "Sign in to save deals", description: "Create a free account to build your wishlist." });
          navigate("/login");
          return;
        }
        setBusy(true);
        const res = await toggle(productId);
        setBusy(false);
        if ("error" in res) {
          toast({ title: "Couldn't update wishlist", description: res.error, variant: "destructive" });
        } else {
          toast({
            title: res.added ? "💖 Added to wishlist" : "Removed from wishlist",
          });
        }
      }}
      title={active ? "Remove from wishlist" : "Save to wishlist"}
      aria-label={active ? "Remove from wishlist" : "Save to wishlist"}
      className={`rounded-full bg-card/95 backdrop-blur shadow-sm border border-border/60 hover:scale-110 active:scale-95 transition-all ${pad} ${className}`}
    >
      {busy ? (
        <Loader2 className={`${dim} animate-spin text-muted-foreground`} />
      ) : (
        <Heart
          className={`${dim} transition-colors ${
            active ? "fill-rose-500 text-rose-500" : "text-muted-foreground"
          }`}
        />
      )}
    </button>
  );
};

export default WishlistButton;
