import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader, SearchBar, StatusBadge, LoadingBlock } from '../components/ui';
import { parseFlexibleCsv, parseImportFile, summarizeCsvParse } from '../lib/csvImport';

const RANK_LABEL: Record<string, string> = {
  staff: '员工',
  manager: '经理',
  executive: '高管',
  员工: '员工',
  经理: '经理',
  高管: '高管',
};

function rankLabel(v?: string) {
  if (!v) return '—';
  return RANK_LABEL[v] || RANK_LABEL[String(v).toLowerCase()] || v;
}

export default function Persons() {
  const [data, setData] = useState<any>({ list: [], total: 0 });
  const [q, setQ] = useState('');
  const [company, setCompany] = useState('');
  const [companies, setCompanies] = useState<{ company: string; count: number }[]>([]);
  const [csv, setCsv] = useState(
    '姓名,邮箱,单位,部门\n测试员工,test@demo.local,演示集团,测试部'
  );
  const [msg, setMsg] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const PAGE_SIZE = 50;

  async function load(p?: number, comp?: string) {
    const target = p ?? page;
    const c = comp ?? company;
    setLoading(true);
    try {
      const res = await api(`/persons?q=${encodeURIComponent(q)}&company=${encodeURIComponent(c)}&page=${target}&page_size=${PAGE_SIZE}`);
      setData(res);
      setPage(target);
      setTotalPages(Math.max(1, Math.ceil(res.total / PAGE_SIZE)));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api('/persons/companies')
      .then((res: any) => setCompanies(Array.isArray(res) ? res : res?.list || []))
      .catch(() => {});
    load().catch(console.error);
  }, []);

  async function openProfile(id: string) {
    setProfile(await api(`/persons/${id}`));
  }

  async function importCsv() {
    const parsed = parseFlexibleCsv(csv);
    const sum = summarizeCsvParse(parsed);
    if (!parsed.normalized.length) {
      setMsg('未解析到有效数据行');
      return;
    }
    const res = await api<{ success: number; skipped: number }>('/persons/import', {
      method: 'POST',
      body: JSON.stringify({ rows: parsed.normalized }),
    });
    setMsg(
      `导入成功 ${res.success}，跳过 ${res.skipped}（识别分隔符 ${sum.delimiterLabel}，映射 ${sum.mapLabel || '自动'}）`
    );
    await load();
  }

  async function recalc() {
    await api('/persons/recalc-risk', { method: 'POST', body: '{}' });
    setMsg('风险评分已刷新');
    await load();
  }

  async function delSelected() {
    const ids = Array.from(sel);
    if (!ids.length) return;
    if (!window.confirm(`确定删除选中的 ${ids.length} 名员工？删除后不可恢复。`)) return;
    let okc = 0;
    let failc = 0;
    for (const id of ids) {
      try {
        await api(`/persons/${id}`, { method: 'DELETE' });
        okc += 1;
      } catch {
        failc += 1;
      }
    }
    setSel(new Set());
    setMsg(`批量删除完成：成功 ${okc}，失败 ${failc}`);
    await load();
  }

  function openEdit(p: any) {
    setEditing({
      id: p.id,
      name: p.name || '',
      email: p.email || '',
      company: p.company || '',
      department: p.department || '',
      position: p.position || '',
      employee_id: p.employee_id || '',
    });
  }

  async function saveEdit() {
    const d = editing;
    if (!d.name.trim() || !d.email.trim()) {
      setMsg('姓名和邮箱不能为空');
      return;
    }
    try {
      await api(`/persons/${d.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: d.name.trim(),
          email: d.email.trim(),
          company: d.company.trim(),
          department: d.department.trim(),
          position: d.position.trim(),
          employee_id: d.employee_id.trim(),
        }),
      });
      setMsg(`已保存修改：${d.name}`);
      setEditing(null);
      await load();
    } catch (err: any) {
      setMsg(err.message || '保存失败');
    }
  }

  const riskClass =
    profile?.risk_level === 'critical'
      ? 'text-red-300'
      : profile?.risk_level === 'high'
        ? 'text-amber-300'
        : profile?.risk_level === 'medium'
          ? 'text-sky-300'
          : 'text-mint-300';

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="People Risk"
        title="人员管理"
        desc={`点击姓名查看 360° 安全画像 · 当前 ${data.total} 人`}
        actions={
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={recalc}>
              刷新风险评分
            </button>
            <button
              className="btn-ghost text-red-400 hover:text-red-300 disabled:opacity-40"
              disabled={sel.size === 0}
              onClick={delSelected}
            >
              删除选中{sel.size > 0 ? `（${sel.size}）` : ''}
            </button>
          </div>
        }
      />

      {msg && <div className="alert-ok">{msg}</div>}

      <div className="flex flex-wrap items-center gap-2">
        <SearchBar value={q} onChange={setQ} onSearch={() => load(1)} placeholder="姓名 / 邮箱 / 岗位…" />
        <select
          className="input w-auto min-w-[160px] cursor-pointer"
          value={company}
          onChange={(e) => {
            setCompany(e.target.value);
            load(1, e.target.value);
          }}
        >
          <option value="">全部单位（{data.total}）</option>
          {companies.map((c) => (
            <option key={c.company} value={c.company}>
              {c.company}（{c.count}）
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingBlock rows={4} />
      ) : (
      <div className="table-wrap overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-10">
                <input
                  type="checkbox"
                  className="accent-indigo-600"
                  checked={sel.size > 0 && sel.size === data.list.length}
                  onChange={(e) =>
                    setSel(e.target.checked ? new Set(data.list.map((x: any) => x.id)) : new Set())
                  }
                />
              </th>
              <th>姓名</th>
              <th>邮箱</th>
              <th>单位</th>
              <th>部门</th>
              <th>岗位</th>
              <th>风险</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data.list.map((p: any) => (
              <tr key={p.id}>
                <td>
                  <input
                    type="checkbox"
                    className="accent-indigo-600"
                    checked={sel.has(p.id)}
                    onChange={(e) => {
                      const n = new Set(sel);
                      if (e.target.checked) n.add(p.id);
                      else n.delete(p.id);
                      setSel(n);
                    }}
                  />
                </td>
                <td>
                  <button className="font-medium text-mint-300 hover:underline" onClick={() => openProfile(p.id)}>
                    {p.name}
                  </button>
                </td>
                <td className="font-mono text-xs text-sand-200/70">{p.email}</td>
                <td>{p.company || '—'}</td>
                <td>{p.department}</td>
                <td>{p.position}</td>
                <td>
                  <StatusBadge status={p.risk_level} label={`${p.risk_score} · ${p.risk_level}`} />
                </td>
                <td>
                  <div className="flex gap-2">
                    <button className="btn-ghost btn-sm" onClick={() => openProfile(p.id)}>
                      画像
                    </button>
                    <button className="btn-ghost btn-sm" onClick={() => openEdit(p)}>
                      编辑
                    </button>
                    <button
                      className="btn-ghost btn-sm text-red-400 hover:text-red-300"
                      onClick={async () => {
                        if (!window.confirm(`确定删除员工「${p.name}」（${p.email}）？删除后不可恢复。`)) return;
                        try {
                          await api(`/persons/${p.id}`, { method: 'DELETE' });
                          setMsg(`已删除员工：${p.name}`);
                          load();
                        } catch (e: any) {
                          setMsg(e.message || '删除失败');
                        }
                      }}
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}

      {!loading && data.total > PAGE_SIZE && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-sand-200/50">
            共 {data.total} 人 · 第 {page} / {totalPages} 页 · 每页 {PAGE_SIZE} 人
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => load(page - 1)}>
              上一页
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                className={
                  n === page
                    ? 'btn-sm bg-mint-400 text-ink-900 font-bold'
                    : 'btn-ghost btn-sm'
                }
                onClick={() => load(n)}
              >
                {n}
              </button>
            ))}
            <button
              className="btn-ghost btn-sm"
              disabled={page >= totalPages}
              onClick={() => load(page + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      )}

      <div className="card p-5">
        <h2 className="panel-title mb-3">
          <span className="h-1.5 w-1.5 rounded-full bg-mint-400" />
          批量导入员工邮箱清单
        </h2>
        <p className="mb-3 text-xs text-sand-200/50">
          必填列：
          <span className="text-mint-200">姓名、邮箱</span>
          。单位、部门、岗位均为可选（列顺序：姓名,邮箱,单位,部门,岗位）。推荐直接上传{' '}
          <span className="text-mint-200">Excel（.xlsx）</span>
          ；CSV 会自动识别 UTF-8 / GBK 与逗号/分号分隔。可下载模板后填写上传。
        </p>
        <textarea
          className="input min-h-[120px] font-mono text-xs"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={importCsv}>
            导入粘贴内容
          </button>
          <a className="btn-primary" href="/通讯录导入模板.xlsx" download="通讯录导入模板.xlsx">
            下载清单模板
          </a>
          <label className="btn-primary cursor-pointer">
            上传清单
            <input
              type="file"
              accept=".xlsx,.xls,.xlsm,.csv,.txt,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const parsed = await parseImportFile(f);
                  const sum = summarizeCsvParse(parsed);
                  if (!parsed.normalized.length) {
                    setMsg('未解析到有效数据行');
                    return;
                  }
                  const res = await api<{ success: number; skipped: number }>('/persons/import', {
                    method: 'POST',
                    body: JSON.stringify({ rows: parsed.normalized }),
                  });
                  setMsg(
                    `导入成功 ${res.success}，跳过 ${res.skipped}（${parsed.source === 'excel' ? 'Excel' : `分隔符 ${sum.delimiterLabel}`}，映射 ${sum.mapLabel || '自动'}，有效邮箱 ${sum.emailCount}）`
                  );
                  await load();
                } catch (err: any) {
                  setMsg(err.message || '文件识别失败');
                }
              }}
            />
          </label>
        </div>
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={() => setEditing(null)}
        >
          <div
            className="card w-full max-w-md p-6 animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-mint-400/80">Edit Person</div>
            <h2 className="mt-1 font-display text-xl font-bold">修改员工信息</h2>
            <div className="mt-4 grid grid-cols-1 gap-3">
              <div>
                <label className="label">姓名</label>
                <input
                  className="input"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">邮箱</label>
                <input
                  className="input"
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">单位</label>
                  <input
                    className="input"
                    value={editing.company}
                    onChange={(e) => setEditing({ ...editing, company: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">部门</label>
                  <input
                    className="input"
                    value={editing.department}
                    onChange={(e) => setEditing({ ...editing, department: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="label">岗位</label>
                <input
                  className="input"
                  value={editing.position}
                  onChange={(e) => setEditing({ ...editing, position: e.target.value })}
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setEditing(null)}>
                取消
              </button>
              <button className="btn-primary" onClick={saveEdit}>
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {profile && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
          onClick={() => setProfile(null)}
        >
          <div
            className="h-full w-full max-w-xl animate-fade-up overflow-y-auto border-l border-white/10 bg-ink-900/95 p-6 shadow-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-mint-400/80">360 Profile</div>
                <h2 className="mt-1 font-display text-xl font-bold">{profile.name}</h2>
                <p className="mt-1 text-sm text-sand-200/60">
                  {profile.department} · {profile.position}
                </p>
              </div>
              <button className="btn-ghost" onClick={() => setProfile(null)}>
                关闭
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="kpi-card">
                <div className="text-[11px] uppercase tracking-wider text-sand-200/45">风险评分</div>
                <div className={`mt-1 font-display text-2xl font-semibold ${riskClass}`}>
                  {profile.risk_score}
                  <span className="ml-2 text-sm font-normal opacity-70">({profile.risk_level})</span>
                </div>
              </div>
              <div className="kpi-card">
                <div className="text-[11px] uppercase tracking-wider text-sand-200/45">历史演练</div>
                <div className="mt-1 font-display text-2xl font-semibold text-mint-300">
                  {profile.campaign_count || 0}
                </div>
                <div className="text-[11px] text-sand-200/40">最近 {profile.last_campaign_at || '—'}</div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-sm">
              <div>邮箱：{profile.email}</div>
              <div className="mt-1">单位：{profile.company || '—'}</div>
            </div>

            <h3 className="mt-6 text-sm font-semibold">行为时间线</h3>
            <div className="mt-2 max-h-64 space-y-2 overflow-y-auto text-sm">
              {(profile.behaviors || []).slice(0, 40).map((b: any) => (
                <div key={b.id} className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2">
                  <div className="flex justify-between gap-2">
                    <span className="text-mint-300">{b.event_type}</span>
                    <span className="font-mono text-[10px] text-sand-200/40">{b.event_time}</span>
                  </div>
                  <div className="mt-1 text-xs text-sand-200/60">
                    {b.campaign_name || '—'} · {b.os_info}/{b.browser_info} · {b.network_type} · {b.ip_address}
                  </div>
                </div>
              ))}
              {!profile.behaviors?.length && (
                <div className="py-6 text-center text-sand-200/40">暂无行为记录</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
