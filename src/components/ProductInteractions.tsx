import { useEffect, useState } from "react";
import { Heart, MessageCircle, Share2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import CommentsDialog from "@/components/CommentsDialog";

function getDeviceId(): string {
  try {
    const k = "nisiaura_device_id";
    let v = localStorage.getItem(k);
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem(k, v);
    }
    return v;
  } catch {
    return "anon";
  }
}

interface Props {
  productId: string;
  productTitle: string;
  onShare: (e: React.MouseEvent) => void;
  showLikes?: boolean;
  showComments?: boolean;
  showShare?: boolean;
}

/** Compact like + comment + share row used on product tiles. Public counts, anonymous device-based likes. */
export default function ProductInteractions({
  productId,
  productTitle,
  onShare,
  showLikes = true,
  showComments = true,
  showShare = true,
}: Props) {
  const [likeCount, setLikeCount] = useState(0);
  const [commentCount, setCommentCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const deviceId = getDeviceId();


  useEffect(() => {
    let cancel = false;
    (async () => {
      const [{ count: lc }, { count: cc }, { data: mine }] = await Promise.all([
        supabase.from("product_likes").select("id", { count: "exact", head: true }).eq("product_id", productId),
        supabase.from("product_comments").select("id", { count: "exact", head: true }).eq("product_id", productId),
        supabase.from("product_likes").select("id").eq("product_id", productId).eq("device_id", deviceId).maybeSingle(),
      ]);
      if (cancel) return;
      setLikeCount(lc ?? 0);
      setCommentCount(cc ?? 0);
      setLiked(!!mine);
    })();
    return () => { cancel = true; };
  }, [productId, deviceId]);

  const toggleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    if (liked) {
      setLiked(false); setLikeCount((c) => Math.max(0, c - 1));
      await supabase.from("product_likes").delete().eq("product_id", productId).eq("device_id", deviceId);
    } else {
      setLiked(true); setLikeCount((c) => c + 1);
      await supabase.from("product_likes").insert([{ product_id: productId, device_id: deviceId }]);
    }
    setBusy(false);
  };

  if (!showLikes && !showComments && !showShare) return null;

  return (
    <>
      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
        {showLikes && (
          <button onClick={toggleLike} className="inline-flex items-center gap-1 hover:text-foreground transition-colors" aria-label="Like">
            <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current text-rose-500" : ""}`} />
            <span className={liked ? "text-rose-500" : ""}>{likeCount}</span>
          </button>
        )}
        {showComments && (
          <button onClick={(e) => { e.stopPropagation(); setCommentsOpen(true); }} className="inline-flex items-center gap-1 hover:text-foreground transition-colors" aria-label="Comments">
            <MessageCircle className="h-3.5 w-3.5" /> {commentCount}
          </button>
        )}
        {showShare && (
          <button onClick={onShare} className="ml-auto inline-flex items-center gap-1 hover:text-foreground transition-colors" aria-label="Share">
            <Share2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <CommentsDialog open={commentsOpen} onOpenChange={setCommentsOpen} productId={productId} productTitle={productTitle} />
    </>
  );
}

