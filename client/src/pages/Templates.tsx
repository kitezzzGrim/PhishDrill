import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader } from '../components/ui';
import { canCreateCampaign } from '../lib/rbac';
import { useAuth } from '../store/auth';
import { EmailTemplatePreviewModal } from '../components/EmailTemplatePreview';

const diffLabel: Record<string, string> = {
  easy: '入门',
  medium: '常规',
  hard: '高仿真',
};

export default function Templates() {
  const canEdit = canCreateCampaign(useAuth((s) => s.user)?.role);
  const authToken = useAuth((s) => s.token);
  const [list, setList] = useState<any[]>([]);
  const [cats, setCats] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [show, setShow] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewLandingUrl, setPreviewLandingUrl] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: '身份凭证',
    difficulty: 'medium',
    subject: '',
    body_html: '<p>{{name}}，请点击 <a href="{{track_link}}">这里</a> 完成验证。</p>',
    sender_name: 'IT服务台',
    sender_email: 'it@corp.local',
    sender_role: 'IT',
    preview_text: '',
  });

  async function load() {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (category) qs.set('category', category);
    if (difficulty) qs.set('difficulty', difficulty);
    const [t, c] = await Promise.all([
      api(`/templates?${qs.toString()}`),
      api('/templates/categories'),
    ]);
    setList(Array.isArray(t) ? t : []);
    setCats(Array.isArray(c) ? c : []);
  }

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const stats = useMemo(() => {
    const hard = list.filter((t) => t.difficulty === 'hard').length;
    const he = list.filter((t) => (t.tags || []).includes('high-efficacy')).length;
    return { total: list.length, hard, he };
  }, [list]);

  /** 按名称匹配落地页：优先同名，其次去尾部括注后同名，再次「·」前缀一致（如 企业 VPN 系列） */
  async function matchLanding(name?: string) {
    if (!name) return '';
    try {
      const arr = await api('/landing-pages');
      const list = Array.isArray(arr) ? arr : [];
      const norm = (s: any) => String(s || '').replace(/\s+/g, '');
      const n = norm(name);
      const pre = (s: any) => norm(s).split('·')[0];
      const stripTail = (v: string) => v.replace(/（[^）]*）$/, '');
      const base = stripTail(n);
      const hit =
        list.find((x: any) => norm(x.name) === n) ||
        list.find((x: any) => stripTail(norm(x.name)) === base) ||
        list.find((x: any) => pre(x.name) && pre(x.name) === pre(name));
      if (!hit || !authToken) return '';
      return `${window.location.origin}/api/landing-pages/${hit.id}/preview?t=${encodeURIComponent(authToken)}`;
    } catch {
      return '';
    }
  }

  async function openPreview(t: any) {
    setPreviewBusy(true);
    try {
      // 保证每条模板都能拿到完整正文（列表偶发缺字段时回源拉取）
      let full = t;
      if (!t?.body_html && t?.id) {
        full = await api(`/templates/${t.id}`);
      } else if (t?.id) {
        try {
          const fresh = await api(`/templates/${t.id}`);
          if (fresh?.body_html) full = fresh;
        } catch {
          /* 使用列表数据即可 */
        }
      }
      setPreview(full);
      setPreviewLandingUrl(await matchLanding(full?.name));
    } catch (e: any) {
      setPreview({
        ...t,
        body_html: `<p>预览加载失败：${e?.message || '未知错误'}</p>`,
      });
      setPreviewLandingUrl('');
    } finally {
      setPreviewBusy(false);
    }
  }

  async function create() {
    await api('/templates', {
      method: 'POST',
      body: JSON.stringify({ ...form, status: 'approved', tags: ['custom'] }),
    });
    setShow(false);
    await load();
  }

  return (
    <div className="page-shell">
      <PageHeader
        eyebrow="Template Library"
        title="钓鱼邮件模板库"
        desc="每条模板均可预览完整邮件效果。基于 2024–2026 高发手法：M365/SSO、BEC、共享文档、电子签、薪资税务、快递与 IM 告警"
        actions={
          canEdit ? (
            <button className="btn-primary" onClick={() => setShow(true)}>
              新建模板
            </button>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="kpi-card text-sm">
          可用模板 <div className="mt-2 font-display text-2xl font-semibold text-mint-300">{stats.total}</div>
        </div>
        <div className="kpi-card text-sm">
          高仿真 hard <div className="mt-2 font-display text-2xl font-semibold text-amber-300">{stats.hard}</div>
        </div>
        <div className="kpi-card text-sm">
          高有效标签 <div className="mt-2 font-display text-2xl font-semibold text-sky-300">{stats.he}</div>
        </div>
      </div>

      <div className="surface-toolbar">
        <input className="input max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索名称/主题" />
        <select className="input max-w-[160px]" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">全部分类</option>
          {cats.map((c: any) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.count})
            </option>
          ))}
        </select>
        <select className="input max-w-[140px]" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
          <option value="">全部难度</option>
          <option value="easy">easy 入门</option>
          <option value="medium">medium 常规</option>
          <option value="hard">hard 高仿真</option>
        </select>
        <button className="btn-ghost" onClick={load}>
          筛选
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {list.map((t) => (
          <div
            key={t.id}
            className="card-hover flex cursor-pointer flex-col p-5"
            onClick={() => openPreview(t)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openPreview(t);
              }
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="badge-mint">{t.category}</span>
              <span
                className={
                  t.difficulty === 'hard' ? 'badge-red' : t.difficulty === 'easy' ? 'badge-mint' : 'badge-amber'
                }
              >
                {diffLabel[t.difficulty] || t.difficulty}
              </span>
            </div>
            <h3 className="mt-3 font-semibold leading-snug">{t.name}</h3>
            <p className="mt-2 line-clamp-2 text-sm text-sand-200/60">{t.subject}</p>
            {t.preview_text && (
              <p className="mt-2 line-clamp-2 text-xs text-sky-200/70">{t.preview_text}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-1">
              {(t.tags || []).slice(0, 4).map((tag: string) => (
                <span key={tag} className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-sand-200/45">
                  {tag}
                </span>
              ))}
            </div>
            <div className="mt-auto pt-4 text-xs text-sand-200/40">
              {t.sender_name} &lt;{t.sender_email}&gt;
            </div>
            <button
              type="button"
              className="btn-primary btn-sm mt-3 w-full"
              disabled={previewBusy}
              onClick={(e) => {
                e.stopPropagation();
                openPreview(t);
              }}
            >
              {previewBusy ? '加载中…' : '预览邮件'}
            </button>
          </div>
        ))}
      </div>

      {!list.length && (
        <div className="card p-8 text-center text-sm text-sand-200/50">暂无模板，请调整筛选或新建模板</div>
      )}

      {preview && (
    <EmailTemplatePreviewModal
      template={preview}
      previewLandingUrl={previewLandingUrl}
      onClose={() => setPreview(null)}
    />
  )}

      {show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
            <h2 className="mb-4 text-lg font-semibold">新建模板</h2>
            <div className="space-y-3">
              <div>
                <label className="label">难度</label>
                <select
                  className="input"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                >
                  <option value="easy">easy 入门</option>
                  <option value="medium">medium 常规</option>
                  <option value="hard">hard 高仿真</option>
                </select>
              </div>
              {(['name', 'category', 'subject', 'sender_name', 'sender_email', 'preview_text'] as const).map((k) => (
                <div key={k}>
                  <label className="label">{k}</label>
                  <input
                    className="input"
                    value={(form as any)[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                </div>
              ))}
              <div>
                <label className="label">body_html</label>
                <textarea
                  className="input min-h-[160px] font-mono text-xs"
                  value={form.body_html}
                  onChange={(e) => setForm({ ...form, body_html: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() =>
                    setPreview({
                      name: form.name || '新建模板预览',
                      subject: form.subject,
                      body_html: form.body_html,
                      sender_name: form.sender_name,
                      sender_email: form.sender_email,
                      category: form.category,
                      difficulty: form.difficulty,
                    })
                  }
                >
                  预览
                </button>
                <button className="btn-ghost" onClick={() => setShow(false)}>
                  取消
                </button>
                <button className="btn-primary" onClick={create}>
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
