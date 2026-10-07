import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import CuratorAppsTab from "@/components/admin/CuratorAppsTab";
import {
  Activity, Eye, Users, Globe, Smartphone, MapPin, Loader2, RefreshCw, Inbox, BarChart3,
} from "lucide-react";

type Range = "today" | "7d" | "30d" | "all";

interface ViewRow {
  path: string;
  page_title: string | null;
  session_id: string;
  referrer: string | null;
  device: string | null;
  country_code: string | null;
  region: string | null;
  created_at: string;
}

const RANGES: { id: Range; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "all", label: "All time" },
];

const rangeStart = (r: Range) => {
  const now = new Date();
  if (r === "today") return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  if (r === "7d") return new Date(now.getTime() - 7 * 864e5).toISOString();
  if (r === "30d") return new Date(now.getTime() - 30 * 864e5).toISOString();
  return new Date(0).toISOString();
};

let countryNames: Intl.DisplayNames | null = null;
try {
  countryNames = new Intl.DisplayNames(["en"], { type: "region" });
} catch {
  countryNames = null;
}
const countryLabel = (code: string) => {
  if (code === "—") return "Unknown";
  try {
    return countryNames?.of(code) || code;
  } catch {
    return code;
  }
};
const flag = (code: string) =>
  code.length === 2
    ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)))
    : "🌍";

const regionLabel = (r: string) => {
  if (r === "—") return "Unknown";
  const posix = r.match(/^([A-Z]{2})@POSIX$/i);
  if (posix) {
    return `${countryLabel(posix[1].toUpperCase())} (POSIX fallback)`;
  }
  return r.replace(/_/g, " ");
};

const tally = (rows: ViewRow[], key: (r: ViewRow) => string | null | undefined) => {
  const map = new Map<string, { views: number; sessions: Set<string> }>();
  rows.forEach((r) => {
    const k = (key(r) || "—").toString();
    const e = map.get(k) || { views: 0, sessions: new Set<string>() };
    e.views += 1;
    e.sessions.add(r.session_id);
    map.set(k, e);
  });
  return [...map.entries()]
    .map(([label, v]) => ({ label, views: v.views, visitors: v.sessions.size }))
    .sort((a, b) => b.views - a.views);
};

const StatCard = ({ icon: Icon, label, value, sub, accent }: any) => (
  <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
    <div className="flex items-center gap-2 text-muted-foreground">
      <Icon className={`h-4 w-4 ${accent || ""}`} />
      <span className="text-[11px] uppercase tracking-[0.14em] font-semibold">{label}</span>
    </div>
    <p className="mt-2 text-2xl md:text-3xl font-bold text-foreground">{value}</p>
    {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
  </div>
);

const BreakdownList = ({
  title, icon: Icon, rows, formatLabel, empty,
}: {
  title: string;
  icon: any;
  rows: { label: string; views: number; visitors: number }[];
  formatLabel?: (l: string) => string;
  empty: string;
}) => {
  const max = rows[0]?.views || 1;
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center gap-2 mb-3">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="font-semibold text-sm text-foreground">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground py-4">{empty}</p>
      ) : (
        <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {rows.slice(0, 12).map((r) => (
            <li key={r.label}>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-foreground">{formatLabel ? formatLabel(r.label) : r.label}</span>
                <span className="shrink-0 text-muted-foreground">
                  {r.views} <span className="opacity-60">· {r.visitors} visitors</span>
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-secondary overflow-hidden">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(r.views / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default function PageAnalyticsTab() {
  const [sub, setSub] = useState<"traffic" | "responses">("traffic");
  const [range, setRange] = useState<Range>("7d");
  const [rows, setRows] = useState<ViewRow[]>([]);
  const [live, setLive] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = async (r: Range = range) => {
    setLoading(true);
    const from = rangeStart(r);
    const PAGE = 1000;
    const all: ViewRow[] = [];
    for (let page = 0; page < 30; page++) {
      const { data, error } = await supabase
        .from("page_views")
        .select("path,page_title,session_id,referrer,device,country_code,region,created_at")
        .gte("created_at", from)
        .order("created_at", { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) break;
      const chunk = (data as ViewRow[]) || [];
      all.push(...chunk);
      if (chunk.length < PAGE) break;
    }
    setRows(all);
    setLoading(false);
  };

  const loadLive = async () => {
    const since = new Date(Date.now() - 5 * 60_000).toISOString();
    const { data } = await supabase
      .from("page_views")
      .select("session_id")
      .gte("created_at", since)
      .limit(5000);
    setLive(new Set((data || []).map((d: any) => d.session_id)).size);
  };

  useEffect(() => { load(range); }, [range]);

  useEffect(() => {
    loadLive();
    const t = window.setInterval(loadLive, 15_000);
    return () => window.clearInterval(t);
  }, []);

  const stats = useMemo(() => {
    const visitors = new Set(rows.map((r) => r.session_id)).size;
    const todayStart = rangeStart("today");
    const today = rows.filter((r) => r.created_at >= todayStart);
    return {
      views: rows.length,
      visitors,
      todayViews: today.length,
      todayVisitors: new Set(today.map((r) => r.session_id)).size,
      viewsPerVisitor: visitors ? (rows.length / visitors).toFixed(1) : "0",
    };
  }, [rows]);

  const pages = useMemo(() => tally(rows, (r) => r.path), [rows]);
  const countries = useMemo(() => tally(rows, (r) => r.country_code), [rows]);
  const regions = useMemo(() => tally(rows, (r) => r.region), [rows]);
  const devices = useMemo(() => tally(rows, (r) => r.device), [rows]);
  const referrers = useMemo(
    () => tally(
      rows.filter((r) => {
        if (!r.referrer) return true;
        try { return !new URL(r.referrer).hostname.includes("lovable.dev"); } catch { return true; }
      }),
      (r) => {
        if (!r.referrer) return "Direct";
        try { return new URL(r.referrer).hostname.replace(/^www\./, ""); } catch { return "Direct"; }
      }
    ),
    [rows]
  );

  const daily = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r) => {
      const d = r.created_at.slice(0, 10);
      map.set(d, (map.get(d) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-30);
  }, [rows]);
  const dailyMax = Math.max(1, ...daily.map((d) => d[1]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl md:text-2xl text-foreground">Page Analytics</h2>
          <p className="text-xs text-muted-foreground mt-0.5">Live reach across your storefront, landing pages and curator shops.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-green-500/15 text-green-500">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute h-2 w-2 rounded-full bg-green-500 opacity-75" />
              <span className="relative rounded-full h-2 w-2 bg-green-500" />
            </span>
            {live} online now
          </span>
          <button
            onClick={() => { load(); loadLive(); }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border border-border hover:bg-secondary transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1.5 border-b border-border">
        {[
          { id: "traffic" as const, label: "Traffic", icon: BarChart3 },
          { id: "responses" as const, label: "Curator Form Responses", icon: Inbox },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSub(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 -mb-px transition ${
              sub === t.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {sub === "responses" ? (
        <CuratorAppsTab />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {RANGES.map((r) => (
              <button
                key={r.id}
                onClick={() => setRange(r.id)}
                className={`text-xs px-3 py-1.5 rounded-full border font-medium transition ${
                  range === r.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard icon={Eye} label="Page views" value={stats.views.toLocaleString()} sub={`${RANGES.find((r) => r.id === range)?.label}`} />
                <StatCard icon={Users} label="Unique visitors" value={stats.visitors.toLocaleString()} sub={`${stats.viewsPerVisitor} pages / visitor`} />
                <StatCard icon={Activity} label="Live now" value={live} sub="Active in last 5 min" accent="text-green-500" />
                <StatCard icon={Eye} label="Today" value={stats.todayViews.toLocaleString()} sub={`${stats.todayVisitors} visitors today`} />
              </div>

              {/* Daily trend */}
              <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
                <h3 className="font-semibold text-sm text-foreground mb-4">Views per day</h3>
                {daily.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-6">No views recorded yet in this period.</p>
                ) : (
                  <div className="flex items-end gap-1 h-40">
                    {daily.map(([d, v]) => (
                      <div key={d} className="flex-1 h-full flex flex-col items-center gap-1 group min-w-0">
                        <span className="text-[10px] text-muted-foreground font-semibold">{v}</span>
                        <div className="flex-1 w-full min-h-0 flex items-end">
                          <div
                            className="w-full rounded-t bg-primary/80 group-hover:bg-primary transition-all"
                            style={{ height: `${Math.max(4, (v / dailyMax) * 100)}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-muted-foreground truncate w-full text-center">{d.slice(5)}</span>
                      </div>

                    ))}
                  </div>

                )}
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                <BreakdownList
                  title="Countries"
                  icon={Globe}
                  rows={countries}
                  formatLabel={(c) => `${flag(c)}  ${countryLabel(c)}`}
                  empty="No country data yet."
                />
                <BreakdownList
                  title="Regions / cities (timezone)"
                  icon={MapPin}
                  rows={regions}
                  formatLabel={regionLabel}
                  empty="No region data yet."
                />
                <BreakdownList title="Top pages" icon={BarChart3} rows={pages} empty="No page views yet." />
                <BreakdownList
                  title="Devices"
                  icon={Smartphone}
                  rows={devices}
                  formatLabel={(d) => (d === "—" ? "Unknown" : d[0].toUpperCase() + d.slice(1))}
                  empty="No device data yet."
                />
                <BreakdownList title="Traffic sources" icon={Globe} rows={referrers} empty="No referrer data yet." />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
