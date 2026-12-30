import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import {
  EmptyState,
  KpiCard,
  LoadingBlock,
  PageHeader,
  SearchBar,
  SectionCard,
} from '../components/ui';

const FIELD_LABELS: Record<string, string> = {
  gift: '礼包',
  gift_choice: '福利选择',
  receiver: '收货人',
  phone: '联系电话',
  address: '邮寄地址',
  username: '账号',
  oa_username: 'OA账号',
  oldpwd: '旧密码',
  newpwd: '新密码',
  newpwd1: '确认密码',
  company: '公司',
  department: '部门',
  position: '岗位',
};

interface CredRow {
  id: string;
  event_time: string;
  person_name: string | null;
  email: string | null;
  department: string | null;
  company: string | null;
  position: string | null;
  campaign_id: string;
  campaign_name: string | null;
  ip_address: string | null;
  network_type: string | null;
  browser_info: string | null;
  os_info: string | null;
  via: string | null;
  fields: Record<string, string>;
}

function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export default function Credentials() {
  const [rows, setRows] = useState<CredRow[]>([]);
  const [total, setTotal] = useState(0);
  const [allTotal, setAllTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [q, setQ] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api('/campaigns?page_size=100')
      .then((d: any) => setCampaigns(d?.list || []))
      .catch(() => setCampaigns([]));
    api('/credentials?page_size=1')
      .then((d: any) => setAllTotal(d?.total ?? 0))
      .catch(() => setAllTotal(0));
  }, []);

  const load = useCallback(
    async (p = page, cid = campaignId, kw = q) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(p), page_size: String(pageSize) });
        if (cid) params.set('campaign_id', cid);
        if (kw.trim()) params.set('q', kw.trim());
        const d: any = await api(`/credentials?${params.toString()}`);
        setRows(d?.list || []);
        setTotal(d?.total ?? 0);
        setPage(d?.page ?? p);
      } catch {
        setRows([]);
        setTotal(0);
      } finally {
        setLoading(false);
      }
    },
    [page, pageSize, campaignId, q]
  );

  useEffect(() => {
    load(1, campaignId, q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const uniquePeople = useMemo(() => new Set(rows.map((r) => r.person_name)).size, [rows]);

  async function exportAll() {
    setExporting(true);
    try {
      const all: CredRow[] = [];
      const params = new URLSearchParams({ page_size: '200' });
      if (campaignId) params.set('campaign_id', campaignId);
      if (q.trim()) params.set('q', q.trim());
      const first: any = await api(`/credentials?${params.toString()}`);
      const totalN = first?.total ?? 0;
      all.push(...(first?.list || []));
      const pages = Math.ceil(totalN / 200);
      for (let p = 2; p <= pages; p++) {
        const params2 = new URLSearchParams(params.toString());
        params2.set('page', String(p));
        const d: any = await api(`/credentials?${params2.toString()}`);
        all.push(...(d?.list || []));
      }
      const fieldKeys = Array.from(
        new Set(all.flatMap((r) => Object.keys(r.fields || {})))
      ).filter((k) => k !== 'action');
      const header = [
        '时间',
        '姓名',
        '部门',
        '公司',
        '岗位',
        '演练',
        ...fieldKeys.map((k) => FIELD_LABELS[k] || k),
        '来源',
        '设备',
        '网络',
        'IP',
      ];
      const lines = [header.map(csvEscape).join(',')];
      for (const r of all) {
        const row = [
          r.event_time,
          r.person_name || '',
          r.department || '',
          r.company || '',
          r.position || '',
          r.campaign_name || '',
          ...fieldKeys.map((k) => r.fields?.[k] || ''),
          r.via === 'email_cta' ? '邮件按钮' : '落地页',
          `${r.os_info || ''}/${r.browser_info || ''}`,
          r.network_type || '',
          r.ip_address || '',
        ];
        lines.push(row.map(csvEscape).join(','));
      }
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `中招凭证_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Credential Evidence"
        title="中招凭证"
        desc="集中查看所有中招提交的账号密码与登记信息（明文取证），可按演练或关键字筛选并导出。"
        actions={
          <>
            <button className="btn-ghost btn-sm" onClick={() => load()} disabled={loading}>
              刷新
            </button>
            <button className="btn-primary btn-sm" onClick={exportAll} disabled={exporting}>
              {exporting ? '导出中…' : '导出 CSV'}
            </button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="全量中招提交" value={allTotal} hint="所有演练累计提交凭证数" tone="red" />
        <KpiCard label="当前筛选命中" value={total} hint="按演练/关键字过滤后的记录数" tone="amber" />
        <KpiCard label="本页涉及人员" value={uniquePeople} hint={`第 ${page}/${totalPages} 页 · 每页 ${pageSize} 条`} />
      </div>

      <SectionCard
        title="提交明细"
        extra={
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input"
              value={campaignId}
              onChange={(e) => {
                setCampaignId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部演练</option>
              {campaigns.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <SearchBar
              value={q}
              onChange={setQ}
              onSearch={() => {
                setPage(1);
                load(1, campaignId, q);
              }}
              placeholder="搜索姓名 / 邮箱 / 账号 / 电话…"
            />
          </div>
        }
      >
        {loading ? (
          <LoadingBlock rows={5} />
        ) : rows.length === 0 ? (
          <EmptyState title="暂无中招凭证" desc="还没有人提交账号密码或登记信息。" />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>人员</th>
                    <th>演练</th>
                    <th>提交内容</th>
                    <th>设备 / 网络 / IP</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const entries = Object.entries(r.fields || {}).filter(
                      ([k, v]) => k !== 'action' && String(v || '').length > 0
                    );
                    return (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap font-mono text-xs">{r.event_time}</td>
                        <td>
                          <div className="font-medium">{r.person_name || '-'}</div>
                          <div className="text-xs text-sand-200/40">
                            {[r.department, r.company, r.position].filter(Boolean).join(' · ') || r.email}
                          </div>
                        </td>
                        <td className="max-w-[200px] truncate text-xs">{r.campaign_name || '-'}</td>
                        <td className="min-w-[260px]">
                          {entries.length ? (
                            <div className="flex max-w-[420px] flex-wrap gap-1.5">
                              {entries.map(([k, v]) => (
                                <span
                                  key={k}
                                  className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px]"
                                >
                                  <span className="text-sand-200/50">{FIELD_LABELS[k] || k}:</span>{' '}
                                  <span className="text-amber-200">{String(v)}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-sand-200/40">仅点击，无字段</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-xs">
                          <div>
                            {r.os_info || '-'}/{r.browser_info || '-'}
                          </div>
                          <div className="text-sand-200/40">
                            {r.network_type || '-'} · {r.ip_address || '-'}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <div className="text-xs text-sand-200/40">
                共 {total} 条 · 第 {page}/{totalPages} 页
              </div>
              <div className="flex gap-2">
                <button
                  className="btn-ghost btn-sm"
                  disabled={page <= 1}
                  onClick={() => load(page - 1)}
                >
                  上一页
                </button>
                <button
                  className="btn-ghost btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => load(page + 1)}
                >
                  下一页
                </button>
              </div>
            </div>
          </>
        )}
      </SectionCard>
    </div>
  );
}
