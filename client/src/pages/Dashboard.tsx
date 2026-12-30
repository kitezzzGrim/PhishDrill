import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { EmptyState, KpiCard, LoadingBlock, PageHeader, SectionCard, StatusBadge } from '../components/ui';

const tipStyle = {
  background: 'rgba(255, 255, 255, 0.98)',
  border: '1px solid rgba(79, 70, 229, 0.16)',
  borderRadius: 12,
  fontSize: 12,
  boxShadow: '0 10px 28px rgba(15,23,42,0.14)',
  padding: '8px 12px',
};

const trafficLabel: Record<string, string> = {
  green: '绿',
  yellow: '黄',
  red: '红',
  unknown: '—',
};

const etLabel: Record<string, string> = {
  opened: '打开',
  clicked: '点击',
  credential_submit: '中招',
  attachment_download: '下载',
  reported: '举报',
  educated: '教育',
  quiz_submit: '测验',
};

export default function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [detail, setDetail] = useState<{ title: string; rows: any[] } | null>(null);

  // 指标下钻：点击数字弹出对应人员明细
  async function openDetail(type: string, title: string, department?: string) {
    try {
      const q = department ? `&department=${encodeURIComponent(department)}` : '';
      const r = await api(`/dashboard/detail?type=${type}${q}`);
      setDetail({ title, rows: r.rows || [] });
    } catch {
      setDetail({ title, rows: [] });
    }
  }

  useEffect(() => {
    api('/dashboard/overview').then(setData).catch(console.error);
    const t = setInterval(() => api('/dashboard/overview').then(setData).catch(() => {}), 15000);
    return () => clearInterval(t);
  }, []);

  if (!data) return <LoadingBlock rows={4} />;

  const openRate = data.funnel.delivered
    ? +((data.funnel.opened / data.funnel.delivered) * 100).toFixed(1)
    : 0;
  const kpis = [
    {
      label: '邮件打开率',
      dType: 'opened',
      value: `${openRate}%`,
      tone: 'sky' as const,
      hint: '打开演练邮件的员工占比',
    },
    { label: '点击钓鱼链接比例', value: `${data.kpi.clickRate}%`, tone: 'sky' as const, dType: 'clicked' },
    { label: '上当提交信息比例', value: `${data.kpi.submitRate}%`, tone: 'amber' as const, dType: 'submitted' },
    {
      label: '覆盖员工数',
      value: data.kpi.personCount,
      tone: 'mint' as const,
      dType: 'persons',
      hint: '当前纳入演练范围的员工总数',
    },
  ];

  const funnel = [
    { name: '送达', value: data.funnel.delivered || 0 },
    { name: '打开', value: data.funnel.opened || 0 },
    { name: '点击', value: data.funnel.clicked || 0 },
    { name: '中招', value: data.funnel.submitted || 0 },
    { name: '举报', value: data.funnel.reported || 0 },
    { name: '已教育', value: data.funnel.educated || 0 },
  ];

  return (
    <div className="page-shell">
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setDetail(null)}>
          <div className="card flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden p-0" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <h3 className="text-lg font-semibold text-sand-50">
                {detail.title}（{detail.rows.length} 人）
              </h3>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setDetail(null)}>
                关闭
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="data-table w-full">
                <thead>
                  <tr><th>姓名</th><th>部门</th><th>邮箱</th><th>演练</th><th>时间</th><th>状态</th></tr>
                </thead>
                <tbody>
                  {detail.rows.map((r: any, i: number) => (
                    <tr key={i}>
                      <td className="font-medium">{r.name}</td>
                      <td>{r.department || '—'}</td>
                      <td className="text-xs">{r.email || '—'}</td>
                      <td className="text-xs">{r.campaign || '—'}</td>
                      <td className="text-xs tabular-nums">{r.time || "—"}</td>
                      <td>{r.status || '—'}</td>
                    </tr>
                  ))}
                  {!detail.rows.length && (
                    <tr><td colSpan={6} className="py-8 text-center text-sm text-slate-400">暂无数据</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      <PageHeader
        eyebrow="安全演练数据概览"
        title="钓鱼演练总体情况"
        desc="各部门员工安全意识表现一目了然 · 数据每 15 秒自动更新"
        actions={
          <>
            <Link to="/campaigns/new" className="btn-primary">
              创建演练
            </Link>
          </>
        }
      />

      {/* 核心指标横幅：容易上当比例（给领导看的结论） */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 p-6 text-white shadow-lg animate-fade-up">
        <div className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute right-44 -bottom-16 h-36 w-36 rounded-full bg-cyan-300/25 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="min-w-[240px]">
            <div className="text-sm font-semibold tracking-wide text-indigo-100/90">容易上当的员工比例 · 核心指标</div>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              <span className="font-display text-6xl font-extrabold leading-none tabular-nums drop-shadow-sm">
                {data.kpi.phishPronePercentage}%
              </span>
              <span className="mb-1 max-w-[230px] text-sm leading-snug text-indigo-100/85">
                每 100 名员工中约有 {data.kpi.phishPronePercentage} 人会点击钓鱼链接或提交信息
              </span>
            </div>
            <div className="mt-3 text-xs text-indigo-100/75">数值越低，员工安全意识越好 · 数据每 15 秒自动更新</div>
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="min-w-[104px] cursor-pointer rounded-xl bg-white/15 px-4 py-3 text-center backdrop-blur transition hover:bg-white/25" onClick={() => openDetail('clicked', '点击钓鱼链接人员明细')}>
              <div className="text-[11px] text-indigo-100/90">点击钓鱼链接</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">{data.funnel.clicked || 0} 人</div>
            </div>
            <div className="min-w-[104px] cursor-pointer rounded-xl bg-white/15 px-4 py-3 text-center backdrop-blur transition hover:bg-white/25" onClick={() => openDetail('submitted', '上当提交信息人员明细')}>
              <div className="text-[11px] text-indigo-100/90">上当提交信息</div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums">{data.funnel.submitted || 0} 人</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k: any) =>
          k.dType ? (
            <div key={k.label} className="cursor-pointer" onClick={() => openDetail(k.dType, k.label.replace("比例", "") + "人员明细")}>
              <KpiCard label={k.label} value={k.value} tone={k.tone as any} hint={k.hint} />
            </div>
          ) : (
            <KpiCard key={k.label} label={k.label} value={k.value} tone={k.tone as any} hint={k.hint} />
          )
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="cursor-pointer" onClick={() => (window.location.href = "/campaigns")}>
          <KpiCard label="演练总场次" value={data.kpi.campaignCount} />
        </div>
        <div className="cursor-pointer" onClick={() => (window.location.href = "/campaigns")}>
          <KpiCard label="正在进行的演练" value={data.kpi.running} tone="sky" />
        </div>
        <div className="cursor-pointer" onClick={() => openDetail('delivered', '累计投递邮件明细')}>
          <KpiCard label="累计投递演练邮件" value={data.funnel.delivered || 0} tone="amber" hint="历史累计送达员工的演练邮件数" />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="近 30 天风险行为趋势"
          extra={
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />点击
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" />中招
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" />举报
              </span>
            </div>
          }
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trend}>
                <defs>
                  <linearGradient id="c1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(15,23,42,0.08)" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tipStyle} />
                <Area type="monotone" dataKey="clicks" stroke="#4f46e5" fill="url(#c1)" name="点击" strokeWidth={2} />
                <Area type="monotone" dataKey="submits" stroke="#f59e0b" fill="transparent" name="中招" strokeWidth={2} />
                <Area type="monotone" dataKey="reports" stroke="#38bdf8" fill="transparent" name="举报" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="演练全流程一览"
          extra={
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400" />事件数
              </span>
            </div>
          }
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel}>
                <defs>
                  <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(15,23,42,0.08)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tipStyle} />
                <Bar
                  dataKey="value"
                  fill="url(#barGrad)"
                  radius={[8, 8, 0, 0]}
                  className="cursor-pointer"
                  onClick={(d: any) => {
                    const m: Record<string, string> = { 送达: 'delivered', 打开: 'opened', 点击: 'clicked', 中招: 'submitted', 举报: 'reported', 已教育: 'educated' };
                    if (d?.name && m[d.name]) openDetail(m[d.name], `${d.name}人员明细`);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="各部门安全意识表现（红黄绿）">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>部门</th>
                  <th>灯号</th>
                  <th>易上当%</th>
                  <th>上当%</th>
                  <th>举报%</th>
                </tr>
              </thead>
              <tbody>
                {data.deptRank.map((d: any) => (
                  <tr key={d.department} className="cursor-pointer hover:bg-white/[0.04]" onClick={() => openDetail('phishprone', `${d.department} · 易上当人员明细`, d.department)}>
                    <td className="font-medium">{d.department}</td>
                    <td>
                      <StatusBadge
                        status={d.traffic === 'red' ? 'critical' : d.traffic === 'yellow' ? 'high' : 'low'}
                        label={trafficLabel[d.traffic] || d.traffic}
                      />
                    </td>
                    <td className="tabular-nums font-semibold">{d.phish_prone || 0}%</td>
                    <td className="tabular-nums font-semibold text-amber-600">{d.submit_rate || 0}%</td>
                    <td className="tabular-nums font-semibold text-sky-600">{d.report_rate || 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.deptRank.length && (
              <EmptyState
                title="暂无演练数据"
                desc="创建并启动一场演练后，各部门红黄绿表现将在此展示"
                action={
                  <Link to="/campaigns/new" className="btn-primary btn-sm">
                    去创建
                  </Link>
                }
              />
            )}
          </div>
        </SectionCard>

        <SectionCard title="实时动态" extra={
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-emerald-500" />
                LIVE
              </span>
            }>
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {data.recentAlerts.map((a: any, i: number) => (
              <div
                key={i}
                className={`rounded-xl border px-3 py-2.5 text-sm ${
                  a.event_type === 'reported'
                    ? 'border-sky-200 bg-sky-50'
                    : 'border-slate-200 bg-gradient-to-r from-amber-50 to-transparent'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{a.name || '未知'}</span>
                  <span className="font-mono text-[10px] text-slate-400">{a.event_time}</span>
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {a.department} ·{' '}
                  <span className="font-medium text-amber-600">{etLabel[a.event_type] || a.event_type}</span> ·{' '}
                  {a.network_type} · {a.campaign_name}
                </div>
              </div>
            ))}
            {!data.recentAlerts.length && <EmptyState title="暂无动态" desc="出现点击、上当、举报时会即时显示" />}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="各部门风险行为热力图">
        {data.heatmap?.matrix?.length ? (
          <div className="overflow-x-auto">
            <table className="data-table text-xs">
              <thead>
                <tr>
                  <th>部门</th>
                  {(data.heatmap.eventTypes || []).map((et: string) => (
                    <th key={et}>{etLabel[et] || et}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.heatmap.matrix.map((row: any) => (
                  <tr key={row.department}>
                    <td className="font-medium whitespace-nowrap">{row.department}</td>
                    {(data.heatmap.eventTypes || []).map((et: string) => {
                      const v = Number(row[et] || 0);
                      const max = Math.max(1, Number(row._max) || 1, ...data.heatmap.matrix.map((r: any) => r._max || 0));
                      const intensity = v / max;
                      const bg =
                        v === 0
                          ? 'transparent'
                          : `rgba(245, 158, 11, ${0.12 + intensity * 0.55})`;
                      return (
                        <td key={et} className="tabular-nums text-center" style={{ background: bg }}>
                          {v || '·'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-400">颜色越深表示该部门风险行为越多（近 90 天）。</p>
          </div>
        ) : (
          <EmptyState title="暂无热力数据" desc="产生打开/点击/中招等行为后将自动汇总" />
        )}
      </SectionCard>

      {(data.hourHeat || []).length > 0 && (
        <SectionCard title="各时段风险行为分布">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.hourHeat}>
                <CartesianGrid stroke="rgba(15,23,42,0.08)" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tipStyle} />
                <Bar dataKey="risk_events" fill="#f59e0b" name="点击/中招" radius={[4, 4, 0, 0]} />
                <Bar dataKey="reports" fill="#38bdf8" name="举报" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
