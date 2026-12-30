import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { canCreateCampaign, isReportReader } from '../lib/rbac';
import { EmptyState, PageHeader, SearchBar, StatusBadge } from '../components/ui';

const statusMap: Record<string, string> = {
  draft: '草稿',
  pending: '待发布',
  published: '已发布',
  scheduled: '定时中',
  running: '进行中',
  paused: '已暂停',
  finished: '已结束',
};

const filters = [
  { key: '', label: '全部' },
  { key: 'draft', label: '草稿' },
  { key: 'pending', label: '待发布' },
  { key: 'running', label: '进行中' },
  { key: 'scheduled', label: '定时中' },
  { key: 'finished', label: '已结束' },
];

function campLink(c: { id: string; status: string }) {
  return c.status === 'draft' ? `/campaigns/${c.id}/edit` : `/campaigns/${c.id}`;
}

export default function Campaigns() {
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const canCreate = canCreateCampaign(user?.role);
  const reader = isReportReader(user?.role);
  const [list, setList] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  function openCampaign(c: { id: string; status: string }) {
    // 草稿：直接进入创建向导并载入已保存数据
    navigate(campLink(c));
  }

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (status) qs.set('status', status);
      const data = await api<{ list: any[] }>(`/campaigns?${qs.toString()}`);
      setList(data.list);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load().catch(console.error);
  }, [status]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of list) m[c.status] = (m[c.status] || 0) + 1;
    return m;
  }, [list]);

  async function copyCamp(id: string) {
    try {
      const data = await api<{ id: string }>(`/campaigns/${id}/copy`, { method: 'POST', body: '{}' });
      setMsg('已生成副本，正在跳转…');
      await load();
      window.location.href = `/campaigns/${data.id}/edit`;
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  async function removeCamp(id: string) {
    if (!confirm('确认删除该演练？')) return;
    try {
      await api(`/campaigns/${id}`, { method: 'DELETE' });
      setMsg('已删除');
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Campaign Ops"
        title="演练投放"
        desc={
          reader
            ? '报告阅读者可查看演练状态并进入报表'
            : '自定义伪装、分组定向、批量定时发送与紧急回收'
        }
        actions={
          canCreate ? (
            <Link to="/campaigns/new" className="btn-primary">
              创建演练
            </Link>
          ) : (
            <Link to="/reports" className="btn-ghost">
              前往报表
            </Link>
          )
        }
      />

      {msg && <div className="alert-ok animate-fade-up">{msg}</div>}

      <div className="flex flex-wrap items-center gap-3">
        <SearchBar value={q} onChange={setQ} onSearch={load} placeholder="搜索演练名称…" />
        <div className="tab-bar">
          {filters.map((f) => (
            <button
              key={f.key || 'all'}
              className={status === f.key ? 'tab-item-active' : 'tab-item'}
              onClick={() => setStatus(f.key)}
            >
              {f.label}
              {f.key && counts[f.key] ? (
                <span className="ml-1 font-mono text-[10px] opacity-70">{counts[f.key]}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {/* mobile cards */}
      <div className="grid gap-3 md:hidden">
        {list.map((c) => (
          <div
            key={c.id}
            className="card-hover cursor-pointer p-4"
            onClick={() => openCampaign(c)}
            role="link"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openCampaign(c);
              }
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-medium text-sand-50 hover:text-mint-300">{c.name}</span>
                {c.status === 'draft' && (
                  <div className="mt-0.5 text-[10px] text-mint-400/80">点击继续编辑已保存内容</div>
                )}
              </div>
              <StatusBadge status={c.status} label={statusMap[c.status] || c.status} />
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-sand-200/50">
              <span>{c.carrier_type}</span>
              <span>目标 {c.target_count}</span>
              <span>
                点击/中招 {c.stats?.clicked || 0}/{c.stats?.submitted || 0}
              </span>
            </div>
            <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="btn-ghost btn-sm" onClick={() => openCampaign(c)}>
                {c.status === 'draft' ? '继续编辑' : '详情'}
              </button>
              {canCreate && (
                <>
                  <button className="btn-ghost btn-sm" onClick={() => copyCamp(c.id)}>
                    复制
                  </button>
                  <button className="btn-danger btn-sm" onClick={() => removeCamp(c.id)}>
                    删除
                  </button>
                </>
              )}
              <Link
                className="btn-ghost btn-sm"
                to="/reports"
                onClick={() => sessionStorage.setItem('report_campaign_id', c.id)}
              >
                报告
              </Link>
            </div>
          </div>
        ))}
        {!loading && !list.length && (
          <div className="card">
            <EmptyState
              title="还没有演练"
              desc={reader ? '暂无演练可阅览，请等待业务侧创建' : '从模板快速创建一场仿真钓鱼邮件演练'}
              action={
                canCreate ? (
                  <Link to="/campaigns/new" className="btn-primary">
                    立即创建
                  </Link>
                ) : undefined
              }
            />
          </div>
        )}
      </div>

      <div className="table-wrap hidden md:block">
        <table className="data-table">
          <thead>
            <tr>
              <th>名称</th>
              <th>状态</th>
              <th>载体</th>
              <th>目标人数</th>
              <th>点击 / 中招</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr
                key={c.id}
                className="cursor-pointer hover:bg-white/[0.03]"
                onClick={() => openCampaign(c)}
              >
                <td>
                  <span className="font-medium text-sand-50 hover:text-mint-300">{c.name}</span>
                  {c.status === 'draft' && (
                    <div className="mt-0.5 text-[10px] text-mint-400/80">点击继续编辑已保存内容</div>
                  )}
                </td>
                <td>
                  <StatusBadge status={c.status} label={statusMap[c.status] || c.status} />
                </td>
                <td className="text-sand-200/70">{c.carrier_type}</td>
                <td className="tabular-nums">{c.target_count}</td>
                <td className="tabular-nums">
                  <span className="text-mint-300">{c.stats?.clicked || 0}</span>
                  <span className="text-sand-200/30"> / </span>
                  <span className="text-amber-300">{c.stats?.submitted || 0}</span>
                </td>
                <td className="font-mono text-xs text-sand-200/45">{c.created_at}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className="btn-ghost btn-sm" onClick={() => openCampaign(c)}>
                      {c.status === 'draft' ? '继续编辑' : '详情'}
                    </button>
                    {canCreate && (
                      <>
                        <button className="btn-ghost btn-sm" onClick={() => copyCamp(c.id)}>
                          复制
                        </button>
                        <button className="btn-danger btn-sm" onClick={() => removeCamp(c.id)}>
                          删除
                        </button>
                      </>
                    )}
                    <Link
                      className="btn-ghost btn-sm"
                      to="/reports"
                      onClick={() => sessionStorage.setItem('report_campaign_id', c.id)}
                    >
                      报告
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !list.length && (
          <EmptyState
            title="还没有演练"
            desc={reader ? '暂无演练可阅览，请等待业务侧创建' : '从模板快速创建一场仿真钓鱼邮件演练'}
            action={
              canCreate ? (
                <Link to="/campaigns/new" className="btn-primary">
                  立即创建
                </Link>
              ) : undefined
            }
          />
        )}
      </div>
    </div>
  );
}
