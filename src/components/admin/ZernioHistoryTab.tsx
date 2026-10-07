import { useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Loader2, CheckCircle, AlertCircle, Film, Send, Trash2, Bell, BellOff, RefreshCw, X,
} from "lucide-react";
import {
  subscribeJobs, getJobs, clearFinishedJobs, ensureNotifPermission, cancelJob,
} from "@/lib/zernioJobs";

interface PushRow {
  id: string;
  product_id: string;
  platform: string;
  pushed_at: string;
  product_title?: string;
  product_image?: string | null;
}

interface VideoRow {
  product_id: string;
  status: string;
  video_url: string | null;
  updated_at: string;
  product_title?: string;
  product_image?: string | null;
}

const fmt = (iso: string) => {
  const d = new Date(iso);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString();
};

export default function ZernioHistoryTab() {
  const jobs = useSyncExternalStore(subscribeJobs, getJobs, getJobs);

  const [pushes, setPushes] = useState<PushRow[]>([]);
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifGranted, setNotifGranted] = useState(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission === "granted"
      : false,
  );

  const load = async () => {
    setLoading(true);

    const { data: pushRows } = await supabase
      .from("product_pushes")
      .select("id, product_id, platform, pushed_at")
      .order("pushed_at", { ascending: false })
      .limit(100);

    const { data: vidRows } = await supabase
      .from("product_ad_videos")
      .select("product_id, status, video_url, updated_at")
      .order("updated_at", { ascending: false })
      .limit(50);

    // batch product info
    const ids = Array.from(
      new Set([
        ...(pushRows || []).map((r: any) => r.product_id),
        ...(vidRows || []).map((r: any) => r.product_id),
      ]),
    );
    let prodMap: Record<string, { title: string; image_url: string | null }> = {};
    if (ids.length) {
      const { data: prods } = await supabase
        .from("products")
        .select("id, title, image_url")
        .in("id", ids);
      (prods || []).forEach((p: any) => {
        prodMap[p.id] = { title: p.title, image_url: p.image_url };
      });
    }

    setPushes(
      (pushRows || []).map((r: any) => ({
        ...r,
        product_title: prodMap[r.product_id]?.title,
        product_image: prodMap[r.product_id]?.image_url,
      })),
    );
    setVideos(
      (vidRows || []).map((r: any) => ({
        ...r,
        product_title: prodMap[r.product_id]?.title,
        product_image: prodMap[r.product_id]?.image_url,
      })),
    );
    setLoading(false);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  // refresh persistent history when a job finishes
  useEffect(() => {
    if (jobs.some((j) => j.status === "succeeded" || j.status === "failed")) {
      load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs.map((j) => `${j.id}:${j.status}`).join(",")]);

  const requestNotif = async () => {
    const ok = await ensureNotifPermission();
    setNotifGranted(ok);
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Send className="h-6 w-6 text-primary" /> Zernio · History
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Live progress of background jobs and a log of recent pushes & video generations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={requestNotif}
            className="px-3 py-2 rounded-xl bg-secondary text-foreground text-sm font-semibold border border-border inline-flex items-center gap-2"
          >
            {notifGranted ? <Bell className="h-4 w-4 text-green-600" /> : <BellOff className="h-4 w-4" />}
            {notifGranted ? "Notifications on" : "Enable notifications"}
          </button>
          <button
            onClick={load}
            className="px-3 py-2 rounded-xl bg-secondary text-foreground text-sm font-semibold border border-border inline-flex items-center gap-2"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Active / recent jobs */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-foreground">Background jobs (this session)</h3>
          {jobs.length > 0 && (
            <button
              onClick={clearFinishedJobs}
              className="px-2.5 py-1 rounded-lg bg-secondary text-foreground text-xs font-semibold border border-border inline-flex items-center gap-1.5"
            >
              <Trash2 className="h-3 w-3" /> Clear finished
            </button>
          )}
        </div>
        {jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No background jobs running. Start a push from the Settings tab.</p>
        ) : (
          <ul className="space-y-2">
            {jobs.map((j) => (
              <li key={j.id} className="rounded-xl border border-border bg-secondary/40 p-3">
                <div className="flex items-start gap-3">
                  {j.product_image ? (
                    <img src={j.product_image} alt="" className="w-12 h-12 rounded-lg object-cover" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-muted" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-background border border-border text-muted-foreground inline-flex items-center gap-1">
                        {j.kind === "video" ? <Film className="h-3 w-3" /> : <Send className="h-3 w-3" />}
                        {j.kind}
                      </span>
                      <span className="font-medium text-sm text-foreground line-clamp-1">{j.product_title}</span>
                      {j.status === "running" || j.status === "queued" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                      ) : j.status === "succeeded" ? (
                        <CheckCircle className="h-3.5 w-3.5 text-green-600" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{j.message}</p>
                    {(j.status === "running" || j.status === "queued") && (
                      <div className="mt-2 h-1.5 w-full rounded-full bg-background overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all"
                          style={{ width: `${j.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                  {(j.status === "running" || j.status === "queued") && (
                    <button
                      onClick={() => {
                        if (confirm(`Stop ${j.kind} job for "${j.product_title}"?`)) {
                          cancelJob(j.id);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-destructive/10 text-destructive text-xs font-semibold border border-destructive/20 inline-flex items-center gap-1 hover:bg-destructive/20 transition-colors shrink-0"
                      title="Cancel job"
                    >
                      <X className="h-3.5 w-3.5" /> Stop
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Push log */}
      <section className="space-y-2">
        <h3 className="font-semibold text-foreground">Recent pushes</h3>
        {loading ? (
          <p className="text-sm text-muted-foreground inline-flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : pushes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No pushes recorded yet.</p>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left p-2 font-medium">Product</th>
                  <th className="text-left p-2 font-medium">Platform</th>
                  <th className="text-left p-2 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {pushes.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="p-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {p.product_image ? (
                          <img src={p.product_image} alt="" className="w-8 h-8 rounded object-cover" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-muted" />
                        )}
                        <span className="line-clamp-1 text-foreground">{p.product_title || p.product_id}</span>
                      </div>
                    </td>
                    <td className="p-2">
                      <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium capitalize">
                        {p.platform}
                      </span>
                    </td>
                    <td className="p-2 text-xs text-muted-foreground">{fmt(p.pushed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Video log */}
      <section className="space-y-2">
        <h3 className="font-semibold text-foreground">Recent video generations</h3>
        {videos.length === 0 ? (
          <p className="text-sm text-muted-foreground">No videos yet.</p>
        ) : (
          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left p-2 font-medium">Product</th>
                  <th className="text-left p-2 font-medium">Status</th>
                  <th className="text-left p-2 font-medium">Updated</th>
                  <th className="text-left p-2 font-medium">Preview</th>
                </tr>
              </thead>
              <tbody>
                {videos.map((v) => (
                  <tr key={v.product_id} className="border-t border-border">
                    <td className="p-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {v.product_image ? (
                          <img src={v.product_image} alt="" className="w-8 h-8 rounded object-cover" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-muted" />
                        )}
                        <span className="line-clamp-1 text-foreground">{v.product_title || v.product_id}</span>
                      </div>
                    </td>
                    <td className="p-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                          v.status === "ready"
                            ? "bg-green-500/10 text-green-600"
                            : v.status === "failed"
                              ? "bg-destructive/10 text-destructive"
                              : "bg-primary/10 text-primary"
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="p-2 text-xs text-muted-foreground">{fmt(v.updated_at)}</td>
                    <td className="p-2">
                      {v.video_url ? (
                        <a
                          href={v.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline"
                        >
                          Open MP4
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
