import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, apiUrl } from '../lib/api';
import { useAuth } from '../store/auth';
import { isReportReader } from '../lib/rbac';
import ReportDocPreview from '../components/ReportDocPreview';
import { fetchBlobDownload } from '../lib/download';

const TABS = [
  { id: 'overview', label: '总览漏斗' },
  { id: 'quadrant', label: '行为四象限' },
  { id: 'department', label: '部门分析' },
  { id: 'position', label: '岗位分析' },
  { id: 'rank', label: '职级分析' },
  { id: 'timeline', label: '时间分布' },
  { id: 'network', label: '设备网络' },
  { id: 'risk', label: '风险人员' },
  { id: 'training', label: '培训闭环' },
  { id: 'trend', label: '历史对比' },
] as const;

const PIE_COLORS = ['#4f46e5', '#22d3ee', '#f59e0b', '#38bdf8', '#f87171', '#a78bfa'];

/** 模板化报告维度（与后端 HTML 模块 id 对齐） */
const REPORT_DIMENSIONS = [
  {
    id: 'overview',
    title: '执行概况',
    desc: '演练基本信息与核心指标、保密封面、服务流程',
    required: true,
  },
  {
    id: 'department',
    title: '部门风险分析',
    desc: '部门/岗位/职级点击率排名与风险热点',
    required: false,
  },
  {
    id: 'risk_people',
    title: '高危人员画像',
    desc: '点击/中招人员清单（附件，受伦理约束）',
    required: false,
  },
  {
    id: 'timeline',
    title: '时间分布分析',
    desc: '24 小时打开/点击/提交分布',
    required: false,
  },
  {
    id: 'carrier',
    title: '载体效果对比',
    desc: '载体类型点击率、中招率与场景说明',
    required: false,
  },
  {
    id: 'device',
    title: '设备指纹分析',
    desc: '操作系统、浏览器与网络类型分布',
    required: false,
  },
  {
    id: 'funnel',
    title: '行为链路漏斗',
    desc: '送达→打开→点击→下载→中招→举报；含四象限与韧性因子',
    required: false,
  },
  {
    id: 'geo',
    title: '地理分布分析',
    desc: '访问来源网段分布（可扩展省市库）',
    required: false,
  },
  {
    id: 'recommendations',
    title: '整改建议与培训方案',
    desc: '按风险/象限/测验自动生成差异化整改与路线图',
    required: false,
  },
  {
    id: 'history',
    title: '历史对比分析',
    desc: '与上场已结束演练的易感/点击/举报/韧性对比',
    required: false,
  },
] as const;

const DEFAULT_MODULES = REPORT_DIMENSIONS.filter((d) => d.id !== 'geo').map((d) => d.id);

const CAMP_STATUS_LABEL: Record<string, string> = {
  draft: '草稿',
  scheduled: '已排程',
  running: '进行中',
  paused: '已暂停',
  finished: '已结束',
  recalled: '已回收',
};

const CAMP_STATUS_ORDER = ['running', 'paused', 'finished', 'scheduled', 'recalled', 'draft'];

function authHeader(): Record<string, string> {
  const token = useAuth.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function downloadExport(path: string, filename: string) {
  await fetchBlobDownload(apiUrl(`/api${path}`), filename, { headers: authHeader() });
}

export default function Reports() {
  const reader = isReportReader(useAuth((s) => s.user)?.role);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [archive, setArchive] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [selected, setSelected] = useState('');
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('overview');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [modules, setModules] = useState<string[]>([...DEFAULT_MODULES]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewBusy, setPreviewBusy] = useState(false);
  const [campQuery, setCampQuery] = useState('');
  const [campsLoading, setCampsLoading] = useState(true);

  useEffect(() => {
    const preset = sessionStorage.getItem('report_campaign_id');
    setCampsLoading(true);
    api<{ list: any[]; total?: number }>('/campaigns?page_size=200')
      .then((d) => {
        const list = Array.isArray(d?.list) ? d.list : [];
        setCampaigns(list);
        if (preset && list.some((c) => c.id === preset)) {
          setSelected(preset);
          sessionStorage.removeItem('report_campaign_id');
        } else if (!selected && list[0]) {
          setSelected(list[0].id);
        }
      })
      .catch((e: any) => setMsg(e.message || '加载已创建演练失败'))
      .finally(() => setCampsLoading(false));
    api('/reports/archive').then(setArchive).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleModule(id: string, required?: boolean) {
    if (required) return;
    setModules((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function openFormalPreview(quiet = false) {
    if (!selected) return;
    setPreviewBusy(true);
    if (!quiet) setMsg('');
    try {
      const qs = new URLSearchParams();
      if (modules.length) qs.set('modules', modules.join(','));
      qs.set('toolbar', '0');
      if (reader) qs.set('board', '1');
      const res = await fetch(
        apiUrl(`/api/reports/campaign/${selected}/export.html?${qs.toString()}`),
        { headers: authHeader() }
      );
      if (!res.ok) throw new Error('加载正式报告失败');
      const html = await res.text();
      setPreviewHtml(html);
      setPreviewOpen(true);
      if (!quiet) setMsg('已打开正式报告预览，可下载 Word / PDF');
    } catch (e: any) {
      setMsg(e.message || '预览失败');
    } finally {
      setPreviewBusy(false);
    }
  }

  async function generate() {
    if (!selected) return;
    setLoading(true);
    setPreviewBusy(true);
    setMsg('');
    try {
      const data = await api<{ report: any }>(`/reports/campaign/${selected}/compose`, {
        method: 'POST',
        body: JSON.stringify({ modules, board: reader }),
      });
      setReport(data.report);
      setArchive(await api('/reports/archive'));
      setTab('overview');
      // 生成后立即打开正式报告预览
      const qs = new URLSearchParams();
      if (modules.length) qs.set('modules', modules.join(','));
      qs.set('toolbar', '0');
      if (reader) qs.set('board', '1');
      const res = await fetch(
        apiUrl(`/api/reports/campaign/${selected}/export.html?${qs.toString()}`),
        { headers: authHeader() }
      );
      if (!res.ok) throw new Error('报告已生成，但预览加载失败');
      const html = await res.text();
      setPreviewHtml(html);
      setPreviewOpen(true);
      setMsg('报告已生成并打开预览，可在预览中下载 Word / PDF');
    } catch (e: any) {
      try {
        const data = await api<{ report: any }>(`/reports/campaign/${selected}`);
        setReport(data.report);
        setMsg(e.message || '已回退为默认生成');
        await openFormalPreview(true);
      } catch (e2: any) {
        setMsg(e2.message || e.message || '生成失败');
      }
    } finally {
      setLoading(false);
      setPreviewBusy(false);
    }
  }

  useEffect(() => {
    if (!reader || !selected) return;
    setReport(null);
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await api<{ report: any }>(`/reports/campaign/${selected}/compose`, {
          method: 'POST',
          body: JSON.stringify({ modules, board: true }),
        });
        if (!cancelled) {
          setReport(data.report);
          setTab('overview');
          setMsg('已自动加载报告摘要');
        }
      } catch {
        try {
          const data = await api<{ report: any }>(`/reports/campaign/${selected}`);
          if (!cancelled) {
            setReport(data.report);
            setMsg('已自动加载报告摘要');
          }
        } catch (e: any) {
          if (!cancelled) setMsg(e.message || '自动加载失败');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // 报告阅读者：选中演练变化时自动加载；维度变更需手动点生成
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reader, selected]);

  async function exportFile(type: 'xls' | 'summary' | 'behaviors') {
    if (!selected) return;
    try {
      if (type === 'xls') {
        await downloadExport(`/reports/campaign/${selected}/export.xls`, `演练分析报告_${selected.slice(0, 8)}.xls`);
      } else if (type === 'summary') {
        await downloadExport(
          `/reports/campaign/${selected}/export.summary.csv`,
          `多维汇总_${selected.slice(0, 8)}.csv`
        );
      } else {
        await downloadExport(`/reports/export/behaviors.csv?campaign_id=${selected}`, `行为明细_${selected.slice(0, 8)}.csv`);
      }
      setMsg('导出成功');
    } catch (e: any) {
      setMsg(e.message || '导出失败');
    }
  }

  const funnelData = useMemo(() => report?.funnel || [], [report]);
  const deptData = useMemo(() => report?.dimensions?.department || [], [report]);
  const posData = useMemo(() => report?.dimensions?.position || [], [report]);
  const rankData = useMemo(() => report?.dimensions?.rank || [], [report]);
  const netData = useMemo(() => report?.dimensions?.network || [], [report]);
  const reportableCampaigns = useMemo(() => {
    const q = campQuery.trim().toLowerCase();
    const list = campaigns.filter((c) => {
      if (!q) return true;
      const hay = `${c.name || ''} ${c.subject || ''} ${c.sender_email || ''}`.toLowerCase();
      return hay.includes(q);
    });
    return list.sort(
      (a, b) =>
        (CAMP_STATUS_ORDER.indexOf(a.status) === -1 ? 99 : CAMP_STATUS_ORDER.indexOf(a.status)) -
        (CAMP_STATUS_ORDER.indexOf(b.status) === -1 ? 99 : CAMP_STATUS_ORDER.indexOf(b.status))
    );
  }, [campaigns, campQuery]);

  const selectedCamp = useMemo(
    () => campaigns.find((c) => c.id === selected) || null,
    [campaigns, selected]
  );

  function pickCampaign(id: string) {
    setSelected(id);
    setReport(null);
    setMsg('');
  }

  return (
    <div className="page-shell">
      <div className="animate-fade-up">
        <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400/85">
          <span className="h-1 w-1 rounded-full bg-mint-400 shadow-glow-sm animate-pulse-soft" />
          Formal Report Composer
        </div>
        <h1 className="page-title">{reader ? '演练报告阅览' : '钓鱼演练报告生成'}</h1>
        <p className="page-desc">
          对标国内主流钓鱼演练平台成果评估口径（漏斗全链路、部门风险、四象限差异化处置、韧性因子、行业基准与历史对比），一键生成受控文件级报告
        </p>
      </div>

      <div className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="panel-title">
              <span className="h-1.5 w-1.5 rounded-full bg-mint-400 shadow-glow-sm" />
              选择演练
            </h2>
            <p className="mt-1.5 text-xs text-sand-200/50">
              可关联已创建的全部演练任务（共 {campaigns.length} 场），聚合数据后生成多维度分析报告
            </p>
          </div>
          <Link to="/campaigns" className="btn-ghost btn-sm">
            前往演练列表
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <select
            className="input"
            value={selected}
            disabled={campsLoading || !reportableCampaigns.length}
            onChange={(e) => pickCampaign(e.target.value)}
          >
            <option value="">
              {campsLoading
                ? '正在加载已创建演练…'
                : reportableCampaigns.length
                  ? '请选择要关联的演练…'
                  : campaigns.length
                    ? '无匹配演练，请调整搜索'
                    : '暂无已创建演练'}
            </option>
            {reportableCampaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {CAMP_STATUS_LABEL[c.status] || c.status} · 目标{' '}
                {c.target_count || c.stats?.total || 0} 人 · 送达 {c.stats?.sent ?? 0}
              </option>
            ))}
          </select>
          <input
            className="input"
            value={campQuery}
            onChange={(e) => setCampQuery(e.target.value)}
            placeholder="搜索演练名称 / 主题…"
          />
        </div>

        {!!reportableCampaigns.length && (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {reportableCampaigns.slice(0, 9).map((c) => {
              const on = c.id === selected;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => pickCampaign(c.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    on
                      ? 'border-mint-500/45 bg-mint-500/10'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="truncate text-sm font-medium text-sand-50">{c.name}</div>
                    <span className="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-sand-200/55">
                      {CAMP_STATUS_LABEL[c.status] || c.status}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-sand-200/45">
                    {c.carrier_type || 'link'} · 目标 {c.target_count || 0} · 点击{' '}
                    {c.stats?.clicked ?? 0} / 中招 {c.stats?.submitted ?? 0}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {selectedCamp && (
          <div className="rounded-xl border border-mint-500/20 bg-mint-500/5 px-4 py-3 text-xs text-mint-100/85">
            已关联：<span className="font-medium text-mint-200">{selectedCamp.name}</span>
            <span className="text-sand-200/45">
              {' '}
              · {CAMP_STATUS_LABEL[selectedCamp.status] || selectedCamp.status} · 发件{' '}
              {selectedCamp.sender_email || selectedCamp.sender_name || '—'} · 主题{' '}
              {selectedCamp.subject || '—'}
            </span>
          </div>
        )}

        {!campsLoading && !campaigns.length && (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center">
            <div className="text-sm text-sand-200/45">还没有可关联的演练</div>
            <p className="mt-2 text-xs text-sand-200/35">请先在「演练投放」中创建并执行演练，再回到此处生成报告</p>
            <Link to="/campaigns/new" className="btn-primary btn-sm mt-4 inline-flex">
              去创建演练
            </Link>
          </div>
        )}
      </div>

      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-sand-100">选择报告包含的分析维度</h2>
            <p className="mt-1 text-xs text-sand-200/50">
              已选择 {modules.length}/{REPORT_DIMENSIONS.length} 个维度
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setModules(REPORT_DIMENSIONS.map((d) => d.id))}
            >
              全选
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => setModules([...DEFAULT_MODULES])}
            >
              推荐模板
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {REPORT_DIMENSIONS.map((d) => {
            const on = modules.includes(d.id);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => toggleModule(d.id, d.required)}
                className={`rounded-xl border p-3 text-left transition ${
                  on
                    ? 'border-mint-500/40 bg-mint-500/10'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                }`}
              >
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={on}
                    readOnly
                    disabled={d.required}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-sand-100">{d.title}</span>
                      {d.required && (
                        <span className="rounded bg-mint-500/20 px-1.5 py-0.5 text-[10px] text-mint-200">
                          必选
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-sand-200/45">{d.desc}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
          <button
            className="btn-primary"
            onClick={generate}
            disabled={loading || previewBusy || !selected}
          >
            {loading || previewBusy ? '生成并预览中…' : '生成报告并预览'}
          </button>
          <button
            className="btn-ghost"
            disabled={!report || !selected || previewBusy || loading}
            onClick={() => openFormalPreview()}
          >
            {previewBusy ? '加载预览…' : '再次预览'}
          </button>
          <button className="btn-ghost" disabled={!selected} onClick={() => exportFile('xls')}>
            导出 Excel
          </button>
          <button className="btn-ghost" disabled={!selected} onClick={() => exportFile('summary')}>
            导出汇总 CSV
          </button>
          <button className="btn-ghost" disabled={!selected} onClick={() => exportFile('behaviors')}>
            导出行为明细
          </button>
        </div>
      </div>

      {msg && <div className="rounded-xl bg-mint-500/10 px-4 py-2 text-sm text-mint-300">{msg}</div>}

      <ReportDocPreview
        open={previewOpen}
        html={previewHtml}
        title={report?.title || '演练分析报告'}
        campaignId={selected}
        onClose={() => setPreviewOpen(false)}
        onMessage={setMsg}
      />

      {report && (
        <>
          <div className="card space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{report.title}</h2>
                <p className="mt-1 text-xs text-sand-200/50">
                  {report.overview.sender} · 载体 {report.overview.carrier_type} · 风险{' '}
                  {report.risk_level || '—'} · 生成于 {report.generated_at}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-xs text-sand-200/50">{report.framework?.join(' · ')}</div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  disabled={previewBusy}
                  onClick={openFormalPreview}
                >
                  {previewBusy ? '加载中…' : '再次预览'}
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-8">
              {[
                ['送达', report.stats.sent],
                ['易感 Phish-prone%', `${report.stats.phish_prone_rate ?? 0}%`],
                ['点击率', `${report.stats.click_rate}%`],
                ['下载率', `${report.stats.download_rate ?? 0}%`],
                ['中招率', `${report.stats.submit_rate}%`],
                ['举报率', `${report.stats.report_rate ?? 0}%`],
                [
                  '韧性因子',
                  `${report.stats.resilience_factor ?? '—'} · ${report.stats.resilience_label || ''}`,
                ],
                ['风险人数', report.risk_personnel?.length || 0],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-xl bg-white/5 p-3">
                  <div className="text-xs text-sand-200/50">{k}</div>
                  <div className="mt-1 font-display text-lg text-mint-300 sm:text-xl">{v}</div>
                </div>
              ))}
            </div>

            {(report.benchmarks || report.quiz?.taken > 0) && (
              <div className="grid gap-2 sm:grid-cols-2 text-sm">
                {report.benchmarks && (
                  <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-sky-100">
                    <div className="text-xs text-sky-300/80">行业基准对照</div>
                    <div className="mt-1">
                      易感 vs 基线 {report.benchmarks.ppp_vs_baseline > 0 ? '+' : ''}
                      {report.benchmarks.ppp_vs_baseline} ppt · 点击距成熟区间{' '}
                      {report.benchmarks.click_vs_mature > 0 ? '+' : ''}
                      {report.benchmarks.click_vs_mature} ppt
                    </div>
                  </div>
                )}
                {report.quiz?.taken > 0 && (
                  <div className="rounded-xl border border-mint-500/20 bg-mint-500/5 px-3 py-2 text-mint-100">
                    <div className="text-xs text-mint-300/80">落地页测验成效</div>
                    <div className="mt-1">
                      参与 {report.quiz.taken} · 及格率 {report.quiz.pass_rate}% · 均分{' '}
                      {report.quiz.avg_score ?? '—'}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-mint-500/20 bg-mint-500/5 px-4 py-3 text-sm text-mint-50/90">
              <div className="mb-1 text-xs font-medium text-mint-300">管理层摘要（执行摘要）</div>
              {report.executive_narrative || (
                <>
                  本场送达 {report.stats.sent} 人，易感比例 {report.stats.phish_prone_rate ?? 0}%，中招率{' '}
                  {report.stats.submit_rate}%，举报率 {report.stats.report_rate ?? 0}%。
                </>
              )}
            </div>

            {report.awareness && (
              <div className="grid gap-2 sm:grid-cols-3 text-sm">
                {[
                  ['意识较强', report.awareness.strong],
                  ['意识一般', report.awareness.medium],
                  ['意识薄弱', report.awareness.weak],
                ].map(([label, row]: any) => (
                  <div key={label as string} className="rounded-xl bg-white/5 px-3 py-2">
                    <div className="text-xs text-sand-200/45">{label}</div>
                    <div className="text-mint-300">
                      {row?.rate ?? 0}% · {row?.count ?? 0} 人
                    </div>
                  </div>
                ))}
              </div>
            )}

            {(report.insights?.top_risk_department || report.insights?.top_risk_position) && (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-100">
                洞察：
                {report.insights.top_risk_department && (
                  <span>
                    最高风险部门「{report.insights.top_risk_department.name}」中招率{' '}
                    {report.insights.top_risk_department.submit_rate}%
                  </span>
                )}
                {report.insights.top_risk_position && (
                  <span>
                    {report.insights.top_risk_department ? '；' : ''}
                    最高风险岗位「{report.insights.top_risk_position.name}」中招率{' '}
                    {report.insights.top_risk_position.submit_rate}%
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={tab === t.id ? 'btn-primary' : 'btn-ghost'}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="card p-5">
            {tab === 'overview' && (
              <div className="grid gap-6 xl:grid-cols-2">
                <div>
                  <h3 className="mb-3 text-sm font-semibold">转化漏斗</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={funnelData}>
                        <CartesianGrid stroke="rgba(15,23,42,0.08)" />
                        <XAxis dataKey="stage" tick={{ fill: '#64748b', fontSize: 11 }} />
                        <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                        <Tooltip contentStyle={{ background: 'rgba(255,255,255,0.97)', border: '1px solid rgba(15,23,42,0.12)' }} />
                        <Bar dataKey="value" fill="#4f46e5" name="人数" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-semibold">漏斗明细</h3>
                  <table className="w-full text-left text-sm">
                    <thead className="text-sand-200/50">
                      <tr>
                        <th className="py-2">阶段</th>
                        <th>人数</th>
                        <th>占送达</th>
                      </tr>
                    </thead>
                    <tbody>
                      {funnelData.map((r: any) => (
                        <tr key={r.stage} className="border-t border-white/5">
                          <td className="py-2">{r.stage}</td>
                          <td>{r.value}</td>
                          <td>{r.rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-4 text-xs text-sand-200/50">
                    打开→点击 {report.stats.open_to_click}% · 点击→中招 {report.stats.click_to_submit}% ·
                    韧性因子 {report.stats.resilience_factor ?? '—'}（{report.stats.resilience_label || '—'}）
                  </div>
                </div>
              </div>
            )}

            {tab === 'quadrant' && (
              <div className="space-y-4">
                <h3 className="text-sm font-semibold">行为四象限（中招 × 举报）</h3>
                <p className="text-xs text-sand-200/50">
                  对标甲方复盘「差异化处置」模型：按是否中招与是否举报拆分人群，避免全员同质化培训。
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(report.quadrant || []).map((q: any) => (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-4 ${
                        q.id === 'phished_silent'
                          ? 'border-red-500/30 bg-red-500/10'
                          : q.id === 'clean_reported'
                            ? 'border-mint-500/30 bg-mint-500/10'
                            : q.id === 'phished_reported'
                              ? 'border-amber-500/30 bg-amber-500/10'
                              : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-sm font-medium text-sand-50">{q.name}</div>
                        <div className="font-display text-2xl text-mint-300">{q.count}</div>
                      </div>
                      <div className="mt-1 text-xs text-sand-200/50">占送达 {q.rate}%</div>
                      <div className="mt-2 text-xs text-sand-200/70">{q.action}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'department' && (
              <DimensionPanel
                title="部门风险对比"
                chartData={deptData}
                nameKey="name"
                bars={[
                  { key: 'click_rate', name: '点击率%', color: '#38bdf8' },
                  { key: 'submit_rate', name: '中招率%', color: '#f59e0b' },
                  { key: 'report_rate', name: '举报率%', color: '#4f46e5' },
                ]}
                columns={[
                  ['部门', 'name'],
                  ['送达', 'sent'],
                  ['打开', 'opened'],
                  ['点击', 'clicked'],
                  ['中招', 'submitted'],
                  ['举报', 'reported'],
                  ['点击率', 'click_rate'],
                  ['中招率', 'submit_rate'],
                  ['举报率', 'report_rate'],
                ]}
              />
            )}

            {tab === 'position' && (
              <DimensionPanel
                title="岗位风险对比"
                chartData={posData}
                nameKey="name"
                bars={[
                  { key: 'click_rate', name: '点击率%', color: '#38bdf8' },
                  { key: 'submit_rate', name: '中招率%', color: '#f87171' },
                ]}
                columns={[
                  ['岗位', 'name'],
                  ['送达', 'sent'],
                  ['点击', 'clicked'],
                  ['中招', 'submitted'],
                  ['点击率', 'click_rate'],
                  ['中招率', 'submit_rate'],
                ]}
              />
            )}

            {tab === 'rank' && (
              <DimensionPanel
                title="职级风险对比"
                chartData={rankData}
                nameKey="name"
                bars={[{ key: 'submit_rate', name: '中招率%', color: '#a78bfa' }]}
                columns={[
                  ['职级', 'name'],
                  ['送达', 'sent'],
                  ['点击', 'clicked'],
                  ['中招', 'submitted'],
                  ['中招率', 'submit_rate'],
                ]}
              />
            )}

            {tab === 'timeline' && (
              <DimensionPanel
                title="24 小时行为分布"
                chartData={report.dimensions?.timeline || []}
                nameKey="hour"
                bars={[
                  { key: 'opens', name: '打开', color: '#38bdf8' },
                  { key: 'clicks', name: '点击', color: '#f59e0b' },
                  { key: 'submits', name: '中招', color: '#f87171' },
                ]}
                columns={[
                  ['时段', 'hour'],
                  ['打开', 'opens'],
                  ['点击', 'clicks'],
                  ['中招', 'submits'],
                ]}
              />
            )}

            {tab === 'network' && (
              <div className="grid gap-6 xl:grid-cols-2">
                <div>
                  <h3 className="mb-3 text-sm font-semibold">内外网行为分布</h3>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={netData} dataKey="events" nameKey="name" outerRadius={100} label>
                          {netData.map((_: any, i: number) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ background: 'rgba(255,255,255,0.97)', border: '1px solid rgba(15,23,42,0.12)' }} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div>
                  <h3 className="mb-3 text-sm font-semibold">设备 / 浏览器明细</h3>
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="text-sand-200/50">
                        <tr>
                          <th className="py-2">系统</th>
                          <th>浏览器</th>
                          <th>网络</th>
                          <th>事件</th>
                          <th>中招</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(report.dimensions?.device || []).map((r: any, i: number) => (
                          <tr key={i} className="border-t border-white/5">
                            <td className="py-2">{r.os}</td>
                            <td>{r.browser}</td>
                            <td>{r.network_type}</td>
                            <td>{r.events}</td>
                            <td>{r.submits}</td>
                          </tr>
                        ))}
                        {!report.dimensions?.device?.length && (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-sand-200/40">
                              暂无设备数据
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {tab === 'risk' && (
              <div>
                <h3 className="mb-3 text-sm font-semibold">风险人员清单（点击/中招/重复访问）</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-sand-200/50">
                      <tr>
                        <th className="py-2">姓名</th>
                        <th>邮箱</th>
                        <th>部门</th>
                        <th>岗位</th>
                        <th>职级</th>
                        <th>点击</th>
                        <th>中招</th>
                        <th>已教育</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report.risk_personnel || []).map((p: any, i: number) => (
                        <tr key={i} className="border-t border-white/5">
                          <td className="py-2">{p.name}</td>
                          <td>{p.email}</td>
                          <td>{p.department}</td>
                          <td>{p.position}</td>
                          <td>{p.rank_level}</td>
                          <td>{p.click_count}</td>
                          <td className={p.submitted_at ? 'text-amber-300' : ''}>
                            {p.submitted_at ? '是' : '否'}
                          </td>
                          <td>{p.educated_at ? '是' : '否'}</td>
                        </tr>
                      ))}
                      {!report.risk_personnel?.length && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-sand-200/40">
                            本场演练暂无风险人员
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'training' && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-white/5 p-3 text-sm">
                    分配任务 <div className="mt-1 text-xl text-mint-300">{report.training?.assigned || 0}</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 text-sm">
                    已完成 <div className="mt-1 text-xl text-mint-300">{report.training?.completed || 0}</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 text-sm">
                    待完成 <div className="mt-1 text-xl text-amber-300">{report.training?.pending || 0}</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-3 text-sm">
                    平均分{' '}
                    <div className="mt-1 text-xl text-mint-300">{report.training?.avg_score ?? '—'}</div>
                  </div>
                </div>
                <h3 className="text-sm font-semibold">整改建议</h3>
                <ul className="list-disc space-y-2 pl-5 text-sm text-sand-200/80">
                  {(report.recommendations || []).map((r: string) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <p className="text-xs text-amber-200/80">{report.ethics_note}</p>
              </div>
            )}

            {tab === 'trend' && (
              <div className="space-y-4">
                <h3 className="text-sm font-semibold">历史对比分析</h3>
                {report.trend ? (
                  <>
                    <p className="text-xs text-sand-200/50">
                      对照上场「{report.trend.previous_campaign}」（结束于{' '}
                      {report.trend.previous_finished_at || '—'}）
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="text-sand-200/50">
                          <tr>
                            <th className="py-2">指标</th>
                            <th>上场</th>
                            <th>本场</th>
                            <th>变化（百分点）</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(
                            [
                              ['易感 Phish-prone%', 'phish_prone_rate'],
                              ['点击率', 'click_rate'],
                              ['中招率', 'submit_rate'],
                              ['举报率', 'report_rate'],
                            ] as const
                          ).map(([label, key]) => {
                            const delta = report.trend.delta?.[key] ?? 0;
                            return (
                              <tr key={key} className="border-t border-white/5">
                                <td className="py-2">{label}</td>
                                <td>{report.trend.previous?.[key]}%</td>
                                <td>
                                  {key === 'phish_prone_rate'
                                    ? report.stats.phish_prone_rate
                                    : report.stats[key]}
                                  %
                                </td>
                                <td
                                  className={
                                    delta < 0
                                      ? 'text-mint-300'
                                      : delta > 0
                                        ? 'text-amber-300'
                                        : 'text-sand-200/50'
                                  }
                                >
                                  {delta > 0 ? '+' : ''}
                                  {delta}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-sm text-sand-200/45">
                    暂无已结束的历史演练可供对比，建议建立季度基线后持续跟踪趋势。
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      <div className="card p-5">
        <h2 className="mb-3 text-sm font-semibold">历史报告归档</h2>
        <div className="space-y-2 text-sm">
          {archive.map((a) => (
            <button
              key={a.id}
              className="block w-full rounded-xl bg-white/5 px-3 py-2 text-left hover:bg-white/10"
              onClick={async () => {
                const d = await api(`/reports/archive/${a.id}`);
                setReport(d.summary);
                if (a.campaign_id) setSelected(a.campaign_id);
                setTab('overview');
              }}
            >
              {a.title}
              <span className="ml-2 text-xs text-sand-200/40">{a.created_at}</span>
            </button>
          ))}
          {!archive.length && <div className="text-sand-200/40">暂无归档报告</div>}
        </div>
      </div>
    </div>
  );
}

function DimensionPanel({
  title,
  chartData,
  nameKey,
  bars,
  columns,
}: {
  title: string;
  chartData: any[];
  nameKey: string;
  bars: { key: string; name: string; color: string }[];
  columns: [string, string][];
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div>
        <h3 className="mb-3 text-sm font-semibold">{title}</h3>
        <div className="h-72">
          {chartData.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="rgba(15,23,42,0.08)" />
                <XAxis dataKey={nameKey} tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'rgba(255,255,255,0.97)', border: '1px solid rgba(15,23,42,0.12)' }} />
                <Legend />
                {bars.map((b) => (
                  <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} radius={[6, 6, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sand-200/40">暂无数据</div>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-sand-200/50">
            <tr>
              {columns.map(([label]) => (
                <th key={label} className="py-2">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chartData.map((r, i) => (
              <tr key={i} className="border-t border-white/5">
                {columns.map(([, key]) => (
                  <td key={key} className="py-2">
                    {typeof r[key] === 'number' && String(key).includes('rate') ? `${r[key]}%` : r[key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
