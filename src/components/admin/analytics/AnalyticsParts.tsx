import { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RANGE_PRESETS, RangeId, percentChange } from "@/lib/analyticsRange";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

let countryNames: Intl.DisplayNames | null = null;
try { countryNames = new Intl.DisplayNames(["en"], { type: "region" }); } catch { countryNames = null; }
export const countryName = (code: string) => {
  if (!code || code === "—") return "Unknown";
  try { return countryNames?.of(code.toUpperCase()) || code; } catch { return code; }
};
export const flag = (code: string) =>
  /^[A-Za-z]{2}$/.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : "🌍";

export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="admin-page-heading">
      <div className="min-w-0">
        <h2 className="text-foreground">{title}</h2>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="admin-page-actions">{actions}</div>}
    </div>
  );
}

export function RangePicker({ value, onChange, from, to, onFrom, onTo }: {
  value: RangeId; onChange: (r: RangeId) => void;
  from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void;
}) {
  return (
    <div className="admin-range">
      <div className="admin-range-chips" role="group" aria-label="Date range">
        {RANGE_PRESETS.map((p) => (
          <Button key={p.id} type="button" variant="ghost" size="sm" aria-pressed={value === p.id}
            className={value === p.id ? "admin-chip admin-chip--on" : "admin-chip"} onClick={() => onChange(p.id)}>
            {p.label}
          </Button>
        ))}
      </div>
      {value === "custom" && (
        <div className="admin-range-dates">
          <label>From<input type="date" value={from} onChange={(e) => onFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} onChange={(e) => onTo(e.target.value)} /></label>
        </div>
      )}
    </div>
  );
}

export function Kpi({ label, value, current, previous, hint, icon: Icon, loading }: {
  label: string; value: ReactNode; current?: number; previous?: number; hint?: string; icon?: any; loading?: boolean;
}) {
  const change = current !== undefined && previous !== undefined ? percentChange(current, previous) : undefined;
  return (
    <div className="admin-kpi">
      <div className="admin-kpi-top">
        <span className="text-muted-foreground">{label}</span>
        {Icon && <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.6} />}
      </div>
      {loading ? <Skeleton className="h-8 w-20 mt-2" /> : <p className="admin-kpi-value text-foreground">{value}</p>}
      <div className="admin-kpi-foot">
        {change !== undefined && !loading && (
          <span className={change === null ? "admin-delta" : change > 0 ? "admin-delta admin-delta--up" : change < 0 ? "admin-delta admin-delta--down" : "admin-delta"}>
            {change === null ? <>New</> : change > 0 ? <><ArrowUpRight className="h-3 w-3" />{change}%</> : change < 0 ? <><ArrowDownRight className="h-3 w-3" />{Math.abs(change)}%</> : <><Minus className="h-3 w-3" />0%</>}
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </div>
    </div>
  );
}

export function Panel({ title, action, children, className = "" }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`admin-panel ${className}`}>
      <header><h3 className="text-foreground">{title}</h3>{action}</header>
      <div className="admin-panel-body">{children}</div>
    </section>
  );
}

export function BarList({ rows, format, empty = "No data in this period yet.", suffix }: {
  rows: { label: string; value: number; visitors?: number }[]; format?: (label: string) => ReactNode; empty?: string; suffix?: string;
}) {
  if (!rows?.length) return <p className="admin-empty text-muted-foreground">{empty}</p>;
  const max = Math.max(...rows.map((r) => Number(r.value) || 0), 1);
  return (
    <ul className="admin-barlist">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="admin-barlist-row">
            <span className="truncate text-foreground">{format ? format(r.label) : r.label}</span>
            <span className="text-muted-foreground shrink-0">{Number(r.value).toLocaleString()}{suffix ? ` ${suffix}` : ""}{r.visitors !== undefined ? ` · ${r.visitors} visitors` : ""}</span>
          </div>
          <div className="admin-barlist-track"><div style={{ width: `${(Number(r.value) / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function TrendChart({ data, bucket, series }: {
  data: { date: string; [k: string]: any }[]; bucket: "day" | "week";
  series: { key: string; label: string; color: string }[];
}) {
  if (!data?.length) return <p className="admin-empty text-muted-foreground">No activity in this period yet.</p>;
  const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return (
    <div className="admin-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="date" tickFormatter={fmt} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} minTickGap={18} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={44} />
          <Tooltip
            labelFormatter={(d) => (bucket === "week" ? `Week of ${fmt(String(d))}` : fmt(String(d)))}
            contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 }}
          />
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} fill={`url(#fill-${s.key})`} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
      <div className="admin-chart-legend">
        {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}
      </div>
    </div>
  );
}

export const money = (n: number, currency = "USD") => {
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(n); }
  catch { return `${currency} ${n.toFixed(2)}`; }
};
