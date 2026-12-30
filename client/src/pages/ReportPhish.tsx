import { FormEvent, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiUrl } from '../lib/api';

export default function ReportPhish() {
  const [params] = useSearchParams();
  const presetToken = params.get('token') || '';
  const [form, setForm] = useState({
    reporter_name: '',
    reporter_email: '',
    subject: '',
    body: presetToken ? `演练追踪令牌：${presetToken}` : '',
    token: presetToken,
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ matched?: boolean; message?: string } | null>(null);
  const [error, setError] = useState('');

  const mailbox = useMemo(() => 'security-report@demo.local', []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch(apiUrl('/api/track/report'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, source: 'web_pab' }),
      });
      const data = await res.json();
      if (data.code !== 0) throw new Error(data.message || '提交失败');
      setResult({ matched: data.data?.matched, message: data.message });
      setForm((f) => ({ ...f, subject: '', body: '', token: '' }));
    } catch (err: any) {
      setError(err.message || '提交失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-16 top-16 h-72 w-72 rounded-full bg-mint-500/18 blur-3xl animate-float-glow" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-cyan-500/12 blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.04)_1px,transparent_1px)] bg-[size:56px_56px]" />
      </div>
      <div className="tech-frame relative w-full max-w-lg p-7 shadow-glow animate-fade-up sm:p-8">
        <div className="mb-2 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-mint-400/85">
          <span className="h-1 w-1 rounded-full bg-mint-400 animate-pulse-soft" />
          Phish Alert · Web
        </div>
        <h1 className="font-display text-2xl font-bold text-sand-50">举报可疑邮件</h1>
        <p className="mt-2 text-sm leading-relaxed text-sand-200/60">
          相当于邮件客户端举报按钮（PAB）。粘贴邮件主题/正文或演练链接，系统将匹配追踪令牌并计入「正确识别」。
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">您的姓名（可选）</label>
              <input
                className="input"
                value={form.reporter_name}
                onChange={(e) => setForm({ ...form, reporter_name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">您的邮箱（可选）</label>
              <input
                className="input"
                type="email"
                value={form.reporter_email}
                onChange={(e) => setForm({ ...form, reporter_email: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">邮件主题</label>
            <input
              className="input"
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="例如：【紧急】邮箱容量即将用尽"
            />
          </div>
          <div>
            <label className="label">正文摘要 / 可疑链接</label>
            <textarea
              className="input min-h-[120px]"
              required
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              placeholder="粘贴正文片段，或包含 /l/令牌 的链接"
            />
          </div>
          <div>
            <label className="label">追踪令牌（如已知）</label>
            <input
              className="input font-mono text-xs"
              value={form.token}
              onChange={(e) => setForm({ ...form, token: e.target.value })}
              placeholder="可选，系统也会从正文自动提取"
            />
          </div>
          {error && <div className="alert-err">{error}</div>}
          {result && (
            <div className={result.matched ? 'alert-ok' : 'alert-warn'}>
              {result.message}
              {result.matched ? ' · 已计入演练举报率' : ' · 未匹配演练令牌，仍已登记供安全运营复核'}
            </div>
          )}
          <button className="btn-primary w-full !py-2.5" disabled={loading}>
            {loading ? '提交中…' : '提交举报'}
          </button>
        </form>

        <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-sand-200/55">
          也可转发至组织举报邮箱：<span className="text-mint-300">{mailbox}</span>
          <div className="mt-2">
            <Link to="/login" className="text-mint-300 hover:underline">
              管理员登录
            </Link>
            {' · '}
            <a href="/education" className="text-mint-300 hover:underline">
              安全科普
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
