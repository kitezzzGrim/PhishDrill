import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { collectFingerprint } from '../lib/fingerprint';
import { apiUrl } from '../lib/api';

export default function InlineForm() {
  const { token } = useParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const title = useMemo(() => '账号安全验证', []);

  // 标签标题用模板名（仅读元信息，不记行为）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl(`/api/track/meta/${token}`));
        const d = await res.json();
        if (!cancelled && d.code === 0) {
          const nm = d.data?.template_name || d.data?.campaign_name;
          if (nm) document.title = nm;
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const fingerprint = await collectFingerprint();
      const res = await fetch(apiUrl('/api/track/submit'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, username, password, fingerprint }),
      });
      const data = await res.json();
      location.href = data.data?.redirect || `/education?token=${token}`;
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f3f5f8] px-4 text-slate-800">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-xl bg-white p-8 shadow-lg">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">请输入账号密码以继续访问系统资源</p>
        <label className="mt-6 block text-sm">账号</label>
        <input
          className="mt-1 w-full rounded-lg border px-3 py-2"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label className="mt-4 block text-sm">密码</label>
        <input
          className="mt-1 w-full rounded-lg border px-3 py-2"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button
          className="mt-6 w-full rounded-lg bg-blue-600 py-2.5 text-white disabled:opacity-60"
          disabled={loading}
        >
          {loading ? '提交中...' : '确认'}
        </button>
      </form>
    </div>
  );
}
