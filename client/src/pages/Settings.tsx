import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';

export default function Settings() {
  const user = useAuth((s) => s.user);
  const isAdmin = user?.role === 'admin';

  const [smtp, setSmtp] = useState<any[]>([]);
  const [sys, setSys] = useState<any>({});
  const [diag, setDiag] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [form, setForm] = useState({
    name: '163邮箱',
    host: 'smtp.163.com',
    port: 465,
    encryption: 'SSL',
    username: '',
    password: '',
    sender_name: '安全演练平台',
    sender_email: '',
    reply_to: '',
    rate_limit: 30,
  });
  const [newUser, setNewUser] = useState({
    username: '',
    password: '',
    display_name: '',
    role: 'dept_security',
    department: '',
  });
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<'ops' | 'users'>('ops');

  async function load() {
    setSmtp(await api('/settings/smtp'));
    setSys(await api('/settings/system'));
    if (isAdmin) {
      try {
        setUsers(await api('/auth/users'));
      } catch {
        /* ignore */
      }
    }
  }

  useEffect(() => {
    load().catch(console.error);
  }, [isAdmin]);

  async function saveSmtp() {
    await api('/settings/smtp', { method: 'POST', body: JSON.stringify(form) });
    setMsg('SMTP 已保存');
    await load();
  }

  async function saveSys() {
    await api('/settings/system', { method: 'PUT', body: JSON.stringify(sys) });
    setMsg('系统设置已保存');
  }

  async function runDiagnose() {
    try {
      setDiag(await api('/settings/diagnose', { method: 'POST', body: '{}' }));
      setMsg('一键诊断完成');
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  async function createUser() {
    try {
      await api('/auth/users', { method: 'POST', body: JSON.stringify(newUser) });
      setMsg(`用户 ${newUser.username} 已创建`);
      setNewUser({ username: '', password: '', display_name: '', role: 'dept_security', department: '' });
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
  }

  return (
    <div className="page-shell">
      <div className="animate-fade-up">
        <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400/85">
          <span className="h-1 w-1 rounded-full bg-mint-400 shadow-glow-sm animate-pulse-soft" />
          System Control
        </div>
        <h1 className="page-title">系统设置</h1>
        <p className="page-desc">系统参数 · SMTP 发信 · 一键诊断 · 用户管理</p>
      </div>
      {msg && <div className="alert-ok">{msg}</div>}

      <div className="tab-bar">
        {(
          [
            ['ops', '运维配置'],
            ...(isAdmin ? [['users', '用户管理'] as const] : []),
          ] as [string, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            className={tab === k ? 'tab-item-active' : 'tab-item'}
            onClick={() => setTab(k as any)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'ops' && (
        <>
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">一键诊断</h2>
              <button className="btn-primary" onClick={runDiagnose}>
                开始诊断
              </button>
            </div>
            {diag && (
              <div className="space-y-2 text-sm">
                <div className="text-xs text-sand-200/50">总评：{diag.overall}</div>
                {diag.steps?.map((s: any) => (
                  <div key={s.step} className="rounded-xl bg-white/5 px-3 py-2">
                    <span
                      className={
                        s.status === 'pass' ? 'text-mint-300' : s.status === 'warn' ? 'text-amber-300' : 'text-red-300'
                      }
                    >
                      [{s.status}]
                    </span>{' '}
                    {s.name} — {s.detail}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">系统参数</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="label">组织名称</label>
                <input
                  className="input"
                  value={sys.org_name || ''}
                  onChange={(e) => setSys({ ...sys, org_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">前端公网地址</label>
                <input
                  className="input"
                  value={sys.public_base_url || ''}
                  onChange={(e) => setSys({ ...sys, public_base_url: e.target.value })}
                  placeholder="https://phish.example.com"
                />
                <p className="mt-1 text-xs text-slate-500">
                  员工可打开的落地/教育页基址。云端可用环境变量 PUBLIC_BASE_URL 覆盖。
                </p>
              </div>
              <div>
                <label className="label">API 公网地址（追踪链接用）</label>
                <input
                  className="input"
                  value={sys.api_base_url || ''}
                  onChange={(e) => setSys({ ...sys, api_base_url: e.target.value })}
                  placeholder="同域部署可留空或与前端相同"
                />
                <p className="mt-1 text-xs text-slate-500">
                  打开像素/点击追踪用。前后端同域时与公网地址相同；也可用 API_BASE_URL 注入。
                </p>
              </div>
              <div>
                <label className="label">举报邮箱</label>
                <input
                  className="input"
                  value={sys.report_mailbox || ''}
                  onChange={(e) => setSys({ ...sys, report_mailbox: e.target.value })}
                />
              </div>
              <div>
                <label className="label">模拟发送（true=未绑 SMTP 时不真实投递）</label>
                <select
                  className="input"
                  value={sys.simulate_send || 'false'}
                  onChange={(e) => setSys({ ...sys, simulate_send: e.target.value })}
                >
                  <option value="false">false（推荐：绑定 SMTP 后真实投递）</option>
                  <option value="true">true（仅联调：无 SMTP 时模拟送达）</option>
                </select>
                <p className="mt-1 text-[11px] text-sand-200/45">
                  演练已绑定邮箱通道时始终真实发信；此开关主要影响未绑定 SMTP 的演练。
                </p>
              </div>
            </div>
            <button className="btn-primary mt-4" onClick={saveSys}>
              保存系统设置
            </button>
          </div>

          <div className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">SMTP 与拦截规避</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {Object.entries(form).map(([k, v]) => (
                <div key={k}>
                  <label className="label">{k}</label>
                  <input
                    className="input"
                    type={k === 'password' ? 'password' : 'text'}
                    value={v as any}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            <button className="btn-primary mt-4" onClick={saveSmtp}>
              添加 SMTP
            </button>
            <div className="mt-4 space-y-2 text-sm">
              {smtp.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2"
                >
                  <div>
                    {s.name} · {s.host}:{s.port} · 速率上限 {s.rate_limit}/分
                    <div className="text-xs text-sand-200/40">{s.last_test_result || '未测试'}</div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn-ghost"
                      onClick={async () => {
                        try {
                          await api(`/settings/smtp/${s.id}/test`, { method: 'POST', body: '{}' });
                          setMsg('连接测试成功');
                          await load();
                        } catch (e: any) {
                          setMsg(e.message);
                        }
                      }}
                    >
                      测试连接
                    </button>
                    <button
                      className="btn-ghost text-rose-300"
                      onClick={async () => {
                        if (!window.confirm(`确认删除 SMTP「${s.name}」？`)) return;
                        try {
                          await api(`/settings/smtp/${s.id}/remove`, { method: 'POST', body: '{}' });
                          setMsg(`已删除 ${s.name}`);
                          await load();
                        } catch (e: any) {
                          setMsg(e.message);
                        }
                      }}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'users' && isAdmin && (
        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="mb-4 text-sm font-semibold">新建账号</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {(
                [
                  ['username', '用户名'],
                  ['password', '密码'],
                  ['display_name', '显示名'],
                  ['department', '所属部门'],
                ] as const
              ).map(([k, label]) => (
                <div key={k}>
                  <label className="label">{label}</label>
                  <input
                    className="input"
                    type={k === 'password' ? 'password' : 'text'}
                    value={(newUser as any)[k]}
                    onChange={(e) => setNewUser({ ...newUser, [k]: e.target.value })}
                  />
                </div>
              ))}
              <div>
                <label className="label">角色</label>
                <select
                  className="input"
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                >
                  <option value="admin">管理员</option>
                  <option value="auditor">审计员</option>
                  <option value="dept_security">部门安全员</option>
                  <option value="operator">操作员</option>
                </select>
              </div>
            </div>
            <button className="btn-primary mt-4" onClick={createUser}>
              创建用户
            </button>
          </div>

          <div className="card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/5 text-sand-200/50">
                <tr>
                  <th className="px-4 py-3">用户名</th>
                  <th>显示名</th>
                  <th>角色</th>
                  <th>部门</th>
                  <th>创建时间</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-white/5">
                    <td className="px-4 py-2">{u.username}</td>
                    <td>{u.display_name}</td>
                    <td>{u.role}</td>
                    <td>{u.department || '—'}</td>
                    <td className="text-sand-200/50">{u.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
