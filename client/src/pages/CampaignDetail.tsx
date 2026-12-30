import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, apiUrl } from '../lib/api';
import { useAuth } from '../store/auth';
import { KpiCard, PageHeader, SectionCard, StatusBadge } from '../components/ui';
import { canCreateCampaign, canOperateCampaign, isReportReader } from '../lib/rbac';

const statusHint: Record<string, string> = {
  draft: '草稿：可直接「启动投放」',
  pending: '待发布：可直接「启动投放」',
  published: '已发布：可立即或定时启动投放',
  scheduled: '定时中：到达预定时间后自动投递',
  running: '投放中',
  paused: '已暂停',
  finished: '已结束',
};

const statusMap: Record<string, string> = {
  draft: '草稿',
  pending: '待发布',
  published: '已发布',
  scheduled: '定时中',
  running: '进行中',
  paused: '已暂停',
  finished: '已结束',
};

export default function CampaignDetail() {
  const { id } = useParams();
  const location = useLocation();
  const fromCreate = !!(location.state as any)?.fromCreate;
  const user = useAuth((s) => s.user);
  const canOperate = canOperateCampaign(user?.role);
  const canCreate = canCreateCampaign(user?.role);
  const reader = isReportReader(user?.role);
  const [data, setData] = useState<any>(null);
  const [rt, setRt] = useState<any>(null);
  const [review, setReview] = useState<any>(null);
  const [life, setLife] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const [workshopNotes, setWorkshopNotes] = useState('');

  async function load() {
    const d = await api(`/campaigns/${id}`);
    setData(d);
    return d;
  }

  async function loadRt() {
    const d = await api(`/campaigns/${id}/realtime`);
    setRt(d);
  }

  async function loadReview() {
    try {
      const d = await api(`/campaigns/${id}/review`);
      setReview(d);
    } catch {
      /* draft may lack data */
    }
  }

  async function loadLife() {
    try {
      const d = await api(`/campaigns/${id}/lifecycle`);
      setLife(d);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    load().catch(console.error);
    loadRt().catch(console.error);
    loadReview().catch(() => {});
    loadLife().catch(() => {});
    const t = setInterval(() => {
      loadRt().catch(() => {});
      loadLife().catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [id]);

  async function act(path: string, label: string, body: Record<string, string> = {}) {
    try {
      const res = await api<any>(`/campaigns/${id}/${path}`, { method: 'POST', body: JSON.stringify(body) });
      const hint =
        (res && typeof res === 'object' && (res.message || res.hint)) ||
        (typeof res === 'string' ? res : '') ||
        label;
      setMsg(hint);
      await load();
      await loadRt();
      await loadReview();
      await loadLife();
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  async function planNext() {
    try {
      const res = await api<{ next_campaign_id: string; target_count: number }>(`/campaigns/${id}/plan-next`, {
        method: 'POST',
        body: JSON.stringify({
          summary: '复盘完成并规划下一轮强化演练',
          workshop_notes: workshopNotes,
        }),
      });
      setMsg(`已生成下一轮草稿（${res.target_count} 人），正在跳转…`);
      await loadReview();
      window.location.href = `/campaigns/${res.next_campaign_id}/edit`;
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  if (!data) return <div>加载中...</div>;

  const stats = rt?.stats || data.stats || {};
  const st = data.status;
  const token = useAuth.getState().token;

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Live Campaign"
        title={data.name}
        desc={`${statusHint[st] || ''} · ${data.sender_name} <${data.sender_email}>`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/campaigns" className="btn-ghost btn-sm">
              返回列表
            </Link>
            <a
              className="btn-ghost btn-sm"
              href="#"
              onClick={(e) => {
                e.preventDefault();
                fetch(apiUrl(`/api/campaigns/${id}/policy-export?format=txt`), {
                  headers: { Authorization: `Bearer ${token}` },
                })
                  .then(async (r) => {
                    const text = await r.text();
                    const blob = new Blob([text], { type: 'text/plain' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `policy-${id?.slice(0, 8)}.txt`;
                    a.click();
                    URL.revokeObjectURL(url);
                  })
                  .catch((err) => setMsg(err.message));
              }}
            >
              导出 SOC/网关策略
            </a>
            {st === 'draft' && canCreate && (
              <Link className="btn-ghost" to={`/campaigns/${id}/edit`}>
                继续编辑
              </Link>
            )}
            {['draft', 'pending', 'published', 'paused', 'scheduled'].includes(st) && canOperate && (
              <button className="btn-primary" onClick={() => act('start', '已启动/已预约投放')}>
                {data.send_type === 'scheduled' ? '预约投放' : '启动投放'}
              </button>
            )}
            {st === 'running' && canOperate && (
              <button className="btn-ghost" onClick={() => act('pause', '已暂停')}>
                暂停
              </button>
            )}
            {['running', 'paused', 'scheduled', 'published'].includes(st) && canOperate && (
              <button className="btn-ghost" onClick={() => act('finish', '已结束')}>
                结束
              </button>
            )}
            {['running', 'scheduled', 'published'].includes(st) && canOperate && (
              <button className="btn-danger" onClick={() => act('emergency-recall', '已紧急回收')}>
                紧急回收
              </button>
            )}
            <Link
              className="btn-ghost"
              to="/reports"
              onClick={() => sessionStorage.setItem('report_campaign_id', id || '')}
            >
              {reader ? '阅读分析报告' : '分析报告'}
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={st} label={statusMap[st] || st} />
        {life?.phase && <span className="badge-mint">当前阶段 · {life.phase}</span>}
        {typeof life?.readiness === 'number' && (
          <span className="badge-muted">闭环完成度 {life.readiness}%</span>
        )}
        {data.send_type === 'scheduled' && (
          <span className="badge-amber">定时 {data.send_time || '未设置'}</span>
        )}
        <span className="badge-muted">每 5 秒刷新实时数据</span>
      </div>

      {life && (
        <SectionCard
          title="完整演练流程（事前 → 事中 → 事后）"
          extra={
            life.next_action?.label ? <span className="badge-amber">{life.next_action.label}</span> : null
          }
        >
          <div className="grid gap-4 lg:grid-cols-3">
            {(['事前', '事中', '事后'] as const).map((phase) => {
              const block = life.phases?.[phase];
              const active = life.phase === phase;
              return (
                <div
                  key={phase}
                  className={`rounded-xl border p-3 ${
                    active ? 'border-mint-500/40 bg-mint-500/10' : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between text-sm font-medium">
                    <span>{phase}</span>
                    <span className="font-mono text-xs text-sand-200/45">
                      {block?.done || 0}/{block?.total || 0}
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {(block?.items || []).map((it: any) => (
                      <li key={it.id} className="flex gap-2">
                        <span className={it.done ? 'text-mint-300' : 'text-sand-200/35'}>
                          {it.done ? '✓' : '○'}
                        </span>
                        <span>
                          <span className={it.done ? 'text-sand-100' : 'text-sand-200/55'}>{it.label}</span>
                          {it.hint && (
                            <span className="mt-0.5 block text-[10px] text-sand-200/35">{it.hint}</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          {st === 'finished' && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                className="btn-primary btn-sm"
                to="/reports"
                onClick={() => sessionStorage.setItem('report_campaign_id', id || '')}
              >
                生成/阅读分析报告
              </Link>
              {canOperate && (
                <button className="btn-ghost btn-sm" onClick={planNext}>
                  规划下一轮
                </button>
              )}
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard title="事前 · 演练方案">
        <div className="grid gap-3 text-sm md:grid-cols-2">
          <div>
            <div className="text-sand-200/45 text-xs">发件伪装</div>
            <div className="mt-1">
              {data.sender_name} &lt;{data.sender_email}&gt;
            </div>
          </div>
        </div>
      </SectionCard>

      {msg && <div className="alert-ok">{msg}</div>}
      {!data.smtp_config_id && (
        <div className="alert-warn">
          当前演练未绑定邮箱 SMTP 通道：启动后只会「模拟送达」，真实收件箱不会收到邮件。请到「继续编辑」→ 载体步骤选用/配置互联网邮箱后再发布启动。
        </div>
      )}
      {data.smtp_config_id && (
        <div className="alert-ok">
          已绑定 SMTP 通道，启动投放后将真实发信（请确认发件授权码有效，并检查收件箱/垃圾箱）。
        </div>
      )}
      {st === 'draft' && canOperate && (
        <div className="alert-ok">
          {fromCreate ? '创建已完成。' : ''}
          邮件不会在创建瞬间发出。点「启动投放」即自动发布并开始发信。
        </div>
      )}
      {st === 'published' && canOperate && (
        <div className="alert-ok">
          已发布，请点击右上角「启动投放」才会开始发信。
        </div>
      )}
      {['running', 'scheduled', 'published'].includes(st) && (
        <div className="alert-warn">
          行为追踪依赖 API 常驻在线。若关闭本机软件/开发窗口，员工点击钓鱼链接后数据将无法写入。
          演练进行中请使用常驻服务：仓库根目录执行{' '}
          <code className="text-xs">npm run always-on:start</code>
          ，并把系统设置中的对外地址设为员工可访问的局域网 IP（勿用仅本机 localhost）。详见 DEPLOY.md。
        </div>
      )}

      {(rt?.alerts || []).map((a: any, i: number) => (
        <div key={i} className={a.level === 'high' ? 'alert-err' : 'alert-warn'}>
          {a.message}
        </div>
      ))}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
        {[
          ['目标', stats.total, 'mint'],
          ['已发送', stats.sent, 'mint'],
          ['打开', stats.opened, 'sky'],
          ['点击', stats.clicked, 'sky'],
          ['中招', stats.submitted, 'amber'],
          ['教育', stats.educated, 'mint'],
          ['举报', stats.reported, 'sky'],
          ['重复点击', stats.repeat_clickers, 'red'],
        ].map(([k, v, tone]) => (
          <KpiCard key={k as string} label={k as string} value={v || 0} tone={tone as any} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="部门点击率">
          <div className="space-y-2 text-sm">
            {(rt?.dept || []).map((d: any) => (
              <div
                key={d.department}
                className="flex justify-between rounded-xl border border-white/[0.05] bg-white/[0.03] px-3 py-2"
              >
                <span>{d.department}</span>
                <span className="text-sand-200/60">
                  点击 {d.clicked}/{d.total} · 中招 {d.submitted}
                </span>
              </div>
            ))}
            {!rt?.dept?.length && <div className="py-6 text-center text-sand-200/40">暂无数据</div>}
          </div>
        </SectionCard>
        <SectionCard title="高频 / 高危人员">
          <div className="space-y-2 text-sm">
            {(rt?.highRisk || []).map((p: any, i: number) => (
              <div key={i} className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2">
                {p.name} · {p.department} · 点击{p.click_count}次
                {p.submitted_at ? ' · 已提交凭证' : ''}
              </div>
            ))}
            {!rt?.highRisk?.length && <div className="py-6 text-center text-sand-200/40">暂无高危行为</div>}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="事后 · 复盘与下一轮">
        <div className="space-y-3 text-sm">
          <p className="text-sand-200/55">
            将高频失败点注入网关/SOC 策略建议，记录工作坊纪要，并针对高危人员生成更高难度下一轮草稿。
          </p>
          {review?.policy && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 font-mono text-xs space-y-1">
              <div>网关规则 {(review.policy.mail_gateway_rules || []).length} 条</div>
              <div>SOC 规则 {(review.policy.soc_rules || []).length} 条</div>
              <div>
                高频关键词：{(review.policy.high_frequency_failures?.keywords || []).slice(0, 8).join('、') || '—'}
              </div>
            </div>
          )}
          {canOperate && (
            <>
              <textarea
                className="input min-h-[72px]"
                placeholder="工作坊纪要 / 整改动作…"
                value={workshopNotes}
                onChange={(e) => setWorkshopNotes(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" onClick={planNext} disabled={!canCreate}>
                  保存复盘并规划下一轮
                </button>
              </div>
            </>
          )}
          {reader && (
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 px-3 py-2 text-sky-100/90">
              报告阅读者视角：可导出 SOC/网关策略；下一轮规划由业务操作员执行。
            </div>
          )}
          {(review?.reviews || []).length > 0 && (
            <div className="text-xs text-sand-200/45">
              历史复盘：
              {review.reviews.map((r: any) => (
                <div key={r.id} className="mt-1">
                  [{r.created_at}] {r.summary}
                  {r.next_campaign_id ? ` → 下一轮 ${r.next_campaign_id.slice(0, 8)}` : ''}
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      <div className="table-wrap">
        <div className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold">参与人员与追踪令牌</div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>姓名</th>
                <th>部门</th>
                <th>状态</th>
                <th>打开 / 点击</th>
                <th>现场测验</th>
                <th>模拟链接</th>
              </tr>
            </thead>
            <tbody>
              {data.targets?.map((t: any) => (
                <tr key={t.id}>
                  <td className="font-medium">{t.name}</td>
                  <td>{t.department}</td>
                  <td>
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="tabular-nums">
                    {t.open_count}/{t.click_count}
                  </td>
                  <td>
                    {t.quiz_at != null || t.quiz_score != null ? (
                      <span className={t.quiz_passed ? 'text-mint-300' : 'text-amber-300'}>
                        {t.quiz_score ?? '—'}分
                        <span className="ml-1 text-[10px] text-sand-200/45">
                          {t.quiz_passed ? '通过' : '未通过'}
                        </span>
                      </span>
                    ) : (
                      <span className="text-sand-200/35">未考</span>
                    )}
                  </td>
                  <td>
                    <a
                      className="text-mint-300 hover:underline"
                      href={apiUrl(`/api/track/click/${t.track_token}?intent=education`)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      模拟邮件确认→测验
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SectionCard title="实时行为流" extra={<span className="badge-mint">LIVE</span>}>
        <div className="max-h-80 space-y-2 overflow-y-auto text-sm">
          {(rt?.recent || []).map((b: any, i: number) => {
            let meta: any = {};
            try {
              meta = typeof b.metadata === 'string' ? JSON.parse(b.metadata || '{}') : b.metadata || {};
            } catch {
              meta = {};
            }
            const typeLabel: Record<string, string> = {
              opened: '打开',
              clicked: '点击',
              credential_submit: '中招提交',
              attachment_download: '附件下载',
              reported: '举报',
              educated: '完成教育',
              quiz_submit: '现场测验',
            };
            const quizHint =
              b.event_type === 'quiz_submit' && meta.score != null
                ? ` · ${meta.score}分/${meta.correct ?? '?'}/${meta.total ?? 5}${meta.passed ? ' 通过' : ' 未通过'}`
                : '';
            const FIELD_LABELS: Record<string, string> = {
              gift: '礼包', receiver: '收货人', phone: '联系电话', address: '邮寄地址',
              username: '账号', oldpwd: '旧密码', newpwd: '新密码', newpwd1: '确认密码',
              company: '公司', department: '部门', position: '岗位',
            };
            const fieldEntries =
              b.event_type === 'credential_submit' && meta.fields && typeof meta.fields === 'object'
                ? Object.entries(meta.fields).filter(([, v]) => String(v || '').length > 0)
                : [];
            return (
              <div key={i} className="rounded-xl bg-white/[0.03] px-3 py-2 font-mono text-xs sm:text-sm">
                <span className="text-sand-200/40">[{b.event_time}]</span> {b.name || '-'} ·{' '}
                <span className="text-mint-300">{typeLabel[b.event_type] || b.event_type}</span>
                {quizHint} · {b.os_info}/{b.browser_info} · {b.network_type} · {b.ip_address}
                {fieldEntries.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 border-t border-white/[0.06] pt-1.5">
                    {fieldEntries.map(([k, v]) => (
                      <span key={k} className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[11px]">
                        <span className="text-sand-200/50">{FIELD_LABELS[k] || k}:</span>{' '}
                        <span className="text-amber-200">{String(v)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
