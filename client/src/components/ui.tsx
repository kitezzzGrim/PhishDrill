import { Link } from 'react-router-dom';
import { ReactNode } from 'react';

export function PageHeader({
  title,
  desc,
  actions,
  eyebrow,
}: {
  title: string;
  desc?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-indigo-500">
            <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-glow-sm animate-pulse-soft" />
            {eyebrow}
          </div>
        )}
        <h1 className="page-title">{title}</h1>
        {desc && <p className="page-desc">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionCard({
  title,
  extra,
  children,
  className = '',
}: {
  title: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`card p-5 sm:p-6 ${className}`}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="panel-title">
          <span className="relative flex h-2 w-2 items-center justify-center">
            <span className="absolute h-2 w-2 rounded-full bg-indigo-200" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-glow-sm" />
          </span>
          {title}
        </h2>
        {extra}
      </div>
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  tone = 'mint',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: 'mint' | 'amber' | 'red' | 'sky';
}) {
  const toneCls =
    tone === 'amber'
      ? 'text-amber-500'
      : tone === 'red'
        ? 'text-red-500'
        : tone === 'sky'
          ? 'text-sky-500'
          : 'text-indigo-600';
  const barCls =
    tone === 'amber'
      ? 'from-amber-400 to-orange-500'
      : tone === 'red'
        ? 'from-red-400 to-rose-500'
        : tone === 'sky'
          ? 'from-sky-400 to-cyan-500'
          : 'from-indigo-500 to-cyan-500';
  const chipCls =
    tone === 'amber'
      ? 'bg-amber-50 text-amber-600'
      : tone === 'red'
        ? 'bg-red-50 text-red-600'
        : tone === 'sky'
          ? 'bg-sky-50 text-sky-600'
          : 'bg-indigo-50 text-indigo-600';
  return (
    <div className="kpi-card animate-fade-up group">
      <div className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${barCls} opacity-70 transition group-hover:opacity-100`} />
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-semibold text-slate-500">{label}</div>
        <span className={`inline-flex h-6 w-6 items-center justify-center rounded-md ${chipCls}`}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            {tone === 'mint' ? (
              <path d="M22 12h-4l-3 9L9 3l-3 9H2" strokeLinecap="round" strokeLinejoin="round" />
            ) : tone === 'red' ? (
              <path d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
            ) : tone === 'sky' ? (
              <path d="M2 12h4l3-9 4 18 3-9h6" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <path d="M12 20V10M18 20V4M6 20v-4" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>
        </span>
      </div>
      <div className={`mt-2 font-display text-[2rem] font-bold tabular-nums tracking-tight ${toneCls}`}>
        {value}
      </div>
      {hint && <div className="mt-1.5 text-xs leading-relaxed text-slate-400">{hint}</div>}
    </div>
  );
}

const statusTone: Record<string, string> = {
  draft: 'badge-muted',
  pending: 'badge-amber',
  published: 'badge-sky',
  scheduled: 'badge-sky',
  running: 'badge-mint',
  paused: 'badge-amber',
  finished: 'badge-muted',
  active: 'badge-mint',
  low: 'badge-mint',
  medium: 'badge-sky',
  high: 'badge-amber',
  critical: 'badge-red',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={statusTone[status] || 'badge-muted'}>{label || status}</span>;
}

export function EmptyState({
  title,
  desc,
  action,
}: {
  title: string;
  desc?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-box">
      <div className="relative mb-1">
        <div className="absolute inset-0 rounded-2xl bg-indigo-200 blur-xl animate-pulse-soft" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-cyan-50 text-indigo-500">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" />
          </svg>
        </div>
      </div>
      <div className="text-sm font-medium text-slate-700">{title}</div>
      {desc && <div className="max-w-sm text-xs leading-relaxed text-slate-400">{desc}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  onSearch,
  placeholder = '搜索…',
}: {
  value: string;
  onChange: (v: string) => void;
  onSearch?: () => void;
  placeholder?: string;
}) {
  return (
    <div className="flex w-full max-w-md gap-2">
      <div className="search-bar">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0 text-slate-400">
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
          <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSearch?.()}
        />
        {value && (
          <button
            type="button"
            className="text-xs text-slate-400 transition hover:text-slate-700"
            onClick={() => {
              onChange('');
              setTimeout(() => onSearch?.(), 0);
            }}
          >
            清除
          </button>
        )}
      </div>
      {onSearch && (
        <button className="btn-ghost" onClick={onSearch}>
          搜索
        </button>
      )}
    </div>
  );
}

export function QuickLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-indigo-600 transition hover:text-indigo-500 hover:underline underline-offset-2">
      {children}
    </Link>
  );
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-fade-up">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton h-16 w-full" style={{ animationDelay: `${i * 80}ms` }} />
      ))}
    </div>
  );
}
