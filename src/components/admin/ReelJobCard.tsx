import { useEffect, useState } from "react";
import { Clapperboard, Loader2, RefreshCw, CheckCircle2, MessageSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  fetchReelJob,
  retryReelJob,
  setReelJobStatus,
  type ReelJob,
  type ReelStatus,
} from "@/lib/postChatConfig";

const LABELS: Record<ReelStatus, string> = {
  draft: "Draft",
  queued: "Queued",
  generating: "Generating",
  qc: "Quality check",
  ready_for_review: "Ready for review",
  approved: "Approved",
  publishing: "Publishing",
  published: "Published",
  failed: "Could not start",
};

const LIVE: ReelStatus[] = ["queued", "generating", "qc", "publishing"];

interface Props {
  jobId: string;
  workspace: string;
  /** Shown before the first poll returns */
  initialStatus?: ReelStatus;
  onRequestChanges: () => void;
  onRegenerate: () => void;
}

/** Small in-conversation production tracker for a reel sent to the automation. */
const ReelJobCard = ({ jobId, workspace, initialStatus = "queued", onRequestChanges, onRegenerate }: Props) => {
  const { toast } = useToast();
  const [job, setJob] = useState<ReelJob | null>(null);
  const [busy, setBusy] = useState(false);
  const status: ReelStatus = (job?.status as ReelStatus) || initialStatus;

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const j = await fetchReelJob(jobId);
      if (active && j) setJob(j);
    };
    poll();
    const id = setInterval(() => {
      if (LIVE.includes((job?.status as ReelStatus) || initialStatus)) poll();
    }, 10000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [jobId, job?.status, initialStatus]);

  const retry = async () => {
    setBusy(true);
    try {
      await retryReelJob(jobId);
      setJob((j) => (j ? { ...j, status: "generating", error: null } : j));
      toast({ title: "Sent to production again" });
    } catch (e: any) {
      toast({ title: "Still could not start", description: e?.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    setBusy(true);
    try {
      await setReelJobStatus(jobId, "approved", "approved");
      setJob((j) => (j ? { ...j, status: "approved", approval_status: "approved" } : j));
      toast({ title: "Approved for publishing" });
    } catch (e: any) {
      toast({ title: "Could not approve", description: e?.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const ready = status === "ready_for_review" || status === "approved" || status === "published";

  return (
    <div className="mt-2 rounded-xl border border-border bg-background p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Clapperboard className="h-3.5 w-3.5 text-primary" />
        <p className="text-xs font-semibold text-foreground">
          {ready ? "Reel ready for review" : "Creating your reel…"}
        </p>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {workspace} · Status: {LABELS[status]}
        {LIVE.includes(status) && <Loader2 className="inline h-3 w-3 animate-spin ml-1.5 align-[-2px]" />}
      </p>

      {job?.hook && <p className="text-[11px] text-foreground">Hook: {job.hook}</p>}
      {job?.caption && <p className="text-[11px] text-muted-foreground">{job.caption}</p>}

      {job?.asset_url && (
        <video src={job.asset_url} controls className="w-40 rounded-lg border border-border" />
      )}

      {status === "failed" && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-destructive">
            Reel generation could not be started. Your brief is saved.
          </p>
          <button
            onClick={retry}
            disabled={busy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-foreground text-background text-[10px] font-semibold disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Retry
          </button>
        </div>
      )}

      {ready && status !== "published" && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={approve}
            disabled={busy || status === "approved"}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-foreground text-background text-[10px] font-semibold disabled:opacity-40"
          >
            <CheckCircle2 className="h-3 w-3" /> {status === "approved" ? "Approved" : "Approve & Publish"}
          </button>
          <button
            onClick={onRequestChanges}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-[10px] font-semibold text-foreground"
          >
            <MessageSquare className="h-3 w-3" /> Request changes
          </button>
          <button
            onClick={onRegenerate}
            disabled={busy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border text-[10px] font-semibold text-foreground disabled:opacity-40"
          >
            <RefreshCw className="h-3 w-3" /> Regenerate
          </button>
        </div>
      )}
    </div>
  );
};

export default ReelJobCard;
