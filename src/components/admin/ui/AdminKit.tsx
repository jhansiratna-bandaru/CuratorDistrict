// Shared building blocks for every admin page. Styles live in src/styles/reference-ui.css (scoped to .admin-interface).
import { ReactNode } from "react";
import { Inbox } from "lucide-react";
export { PageHeading, Panel, Kpi } from "../analytics/AnalyticsParts";

/** Page wrapper: heading + vertical rhythm. Use once per admin page. */
export function AdminPage({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="admin-stack">
      <div className="admin-page-heading">
        <div className="min-w-0">
          <h2 className="text-foreground">{title}</h2>
          {description && <p className="text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="admin-page-actions">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/** Responsive form grid: 1 column on phones, `cols` columns from tablet up. */
export function FormGrid({ cols = 2, children }: { cols?: 1 | 2 | 3; children: ReactNode }) {
  return <div className={`admin-form-grid admin-form-grid--${cols}`}>{children}</div>;
}

/** Label + control + optional help text. `full` spans the whole grid row. */
export function Field({ label, htmlFor, hint, full, children }: { label: string; htmlFor?: string; hint?: ReactNode; full?: boolean; children: ReactNode }) {
  return (
    <div className={full ? "admin-field admin-field--full" : "admin-field"}>
      <label htmlFor={htmlFor} className="text-foreground">{label}</label>
      {children}
      {hint && <p className="text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Buttons at the end of a form; stack full-width on phones. */
export function ActionBar({ children, align = "end" }: { children: ReactNode; align?: "start" | "end" | "between" }) {
  return <div className={`admin-actions admin-actions--${align}`}>{children}</div>;
}

export function EmptyState({ title, text, action, icon: Icon = Inbox }: { title: string; text?: string; action?: ReactNode; icon?: any }) {
  return (
    <div className="admin-emptystate">
      <Icon className="h-6 w-6 text-muted-foreground" strokeWidth={1.5} />
      <p className="text-foreground font-medium">{title}</p>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
      {action}
    </div>
  );
}

export type Tone = "neutral" | "good" | "warn" | "bad" | "info";
export function StatusPill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`admin-pill admin-pill--${tone}`}>{children}</span>;
}

/** Wide tables scroll sideways on phones instead of breaking the page. */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="admin-table-wrap">{children}</div>;
}

/** Simple sub-navigation inside a page (e.g. Posts / Configuration). */
export function SubTabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { id: T; label: string; count?: number }[] }) {
  return (
    <div className="admin-subtabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} className={value === t.id ? "admin-subtab admin-subtab--on" : "admin-subtab"} onClick={() => onChange(t.id)}>
          {t.label}{t.count !== undefined && <span className="admin-subtab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
