import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';

type CatalogItem = {
  key: string;
  name: string;
  description: string;
  category: string;
  tags?: string[];
  form_fields?: any[];
  html_content: string;
};

type LandingRow = {
  id: string;
  name: string;
  description?: string;
  redirect_type: string;
  redirect_url?: string;
  status: string;
  html_content?: string;
  form_fields?: any[];
};

const REDIRECT_LABEL: Record<string, string> = {
  education: '警示教育+安全测验',
  custom: '自定义 URL',
  official: '企业官方系统',
};

export default function LandingPages() {
  const [list, setList] = useState<LandingRow[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [editing, setEditing] = useState<any>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [category, setCategory] = useState('全部');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [pages, presets] = await Promise.all([
      api<LandingRow[]>('/landing-pages'),
      api<CatalogItem[]>('/landing-pages/catalog'),
    ]);
    setList(pages);
    setCatalog(presets);
  }

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const categories = useMemo(() => {
    const set = new Set(catalog.map((c) => c.category));
    return ['全部', ...Array.from(set)];
  }, [catalog]);

  const filteredCatalog = useMemo(
    () => (category === '全部' ? catalog : catalog.filter((c) => c.category === category)),
    [catalog, category]
  );

  async function startFromTemplate(t: CatalogItem) {
    setBusy(true);
    setMsg('');
    try {
      // 若库中已有同名落地页则直接打开；否则一键创建并关联
      const existing = list.find((p) => p.name === t.name);
      if (existing) {
        setEditing(await api(`/landing-pages/${existing.id}`));
        setMsg(`已关联已有落地页「${t.name}」`);
      } else {
        const created = await api<any>('/landing-pages', {
          method: 'POST',
          body: JSON.stringify({
            name: t.name,
            description: t.description,
            html_content: t.html_content,
            form_fields: t.form_fields || [],
            redirect_type: 'education',
            redirect_url: '',
            status: 'published',
          }),
        });
        await load();
        const id = created?.id;
        if (id) setEditing(await api(`/landing-pages/${id}`));
        else {
          setEditing({
            name: t.name,
            description: t.description,
            html_content: t.html_content,
            redirect_type: 'education',
            redirect_url: '',
            form_fields: t.form_fields || [],
            template_key: t.key,
            status: 'published',
          });
        }
        setMsg(`已从模板创建并关联落地页「${t.name}」`);
      }
      setPickerOpen(false);
    } catch (e: any) {
      setMsg(e.message || '关联失败');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setMsg('');
    try {
      if (editing.id) {
        await api(`/landing-pages/${editing.id}`, { method: 'PUT', body: JSON.stringify(editing) });
      } else {
        await api('/landing-pages', { method: 'POST', body: JSON.stringify(editing) });
      }
      setEditing(null);
      await load();
      setMsg('落地页已保存');
    } catch (e: any) {
      setMsg(e.message || '保存失败');
    } finally {
      setBusy(false);
    }
  }

  async function syncCatalog() {
    setBusy(true);
    setMsg('');
    try {
      const r = await api<{ added: number; total: number }>('/landing-pages/catalog/sync', {
        method: 'POST',
        body: '{}',
      });
      await load();
      setMsg(r.added > 0 ? `已同步目录：新增 ${r.added} 个模板` : `目录已是最新（共 ${r.total} 个）`);
    } catch (e: any) {
      setMsg(e.message || '同步失败');
    } finally {
      setBusy(false);
    }
  }

  async function applyTemplateToEditor(t: CatalogItem) {
    if (!editing) return;
    if (editing.html_content && !confirm('将用该模板覆盖当前源码，是否继续？')) return;
    setEditing({
      ...editing,
      name: editing.name || t.name,
      description: editing.description || t.description,
      html_content: t.html_content,
      form_fields: t.form_fields || editing.form_fields,
      template_key: t.key,
    });
  }

  return (
    <div className="page-shell">
      <div className="flex flex-wrap items-end justify-between gap-4 animate-fade-up">
        <div className="min-w-0">
          <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-mint-400/85">
            <span className="h-1 w-1 rounded-full bg-mint-400 shadow-glow-sm animate-pulse-soft" />
            Landing Studio
          </div>
          <h1 className="page-title">落地页模板</h1>
          <p className="page-desc">
            内置 Microsoft 365、VPN/SSO、OA、薪资核对、快递催取、SharePoint、电子签等常见演练落地页，可一键套用并二次美化编辑。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-ghost" disabled={busy} onClick={syncCatalog}>
            同步内置模板到库
          </button>
          <button className="btn-primary" onClick={() => setPickerOpen(true)}>
            从模板新建
          </button>
        </div>
      </div>

      {msg && <div className="alert-ok">{msg}</div>}

      <div className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="panel-title">
            <span className="h-1.5 w-1.5 rounded-full bg-mint-400 shadow-glow-sm" />
            模板库预览
          </h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-lg px-3 py-1.5 text-xs transition ${
                  category === c
                    ? 'bg-mint-500/20 text-mint-200 ring-1 ring-mint-500/40'
                    : 'bg-white/5 text-sand-200/60 hover:bg-white/10'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredCatalog.map((t) => (
            <article
              key={t.key}
              className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent"
            >
              <div className="relative h-40 overflow-hidden bg-white">
                <iframe
                  title={t.name}
                  className="pointer-events-none h-[220%] w-[220%] origin-top-left scale-[0.45] border-0"
                  srcDoc={t.html_content}
                  sandbox=""
                  tabIndex={-1}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-ink-950/80 to-transparent" />
              </div>
              <div className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-sand-50">{t.name}</h3>
                  <span className="rounded bg-mint-500/15 px-1.5 py-0.5 text-[10px] text-mint-300">
                    {t.category}
                  </span>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-sand-200/55">{t.description}</p>
                <div className="flex flex-wrap gap-1">
                  {(t.tags || []).map((tag) => (
                    <span key={tag} className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-sand-200/45">
                      {tag}
                    </span>
                  ))}
                </div>
                <button type="button" className="btn-ghost btn-sm mt-1" onClick={() => startFromTemplate(t)}>
                  使用并关联
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div>
        <h2 className="panel-title mb-4">
          <span className="h-1.5 w-1.5 rounded-full bg-mint-400 shadow-glow-sm" />
          已发布落地页（{list.length}）
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((p) => (
            <div key={p.id} className="card-hover flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display font-semibold text-sand-50">{p.name}</h3>
                  <span className={p.status === 'published' ? 'badge-mint' : 'badge-muted'}>{p.status}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-sand-200/60">{p.description || '无描述'}</p>
                <div className="mt-3 text-xs text-sand-200/40">
                  提交后跳转：{REDIRECT_LABEL[p.redirect_type] || p.redirect_type}
                </div>
              </div>
              <button
                className="btn-ghost mt-4 self-start"
                onClick={async () => setEditing(await api(`/landing-pages/${p.id}`))}
              >
                编辑美化
              </button>
            </div>
          ))}
          {!list.length && (
            <div className="card col-span-full">
              <div className="empty-box py-10">
                <div className="text-sm text-sand-200/50">
                  暂无落地页，请点击「同步内置模板到库」或「从模板新建」。
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="card max-h-[88vh] w-full max-w-3xl overflow-y-auto p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">选择落地页模板</h2>
                <p className="text-xs text-sand-200/50">选择后可继续调整源码与跳转策略</p>
              </div>
              <button className="btn-ghost btn-sm" onClick={() => setPickerOpen(false)}>
                关闭
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {catalog.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left transition hover:border-mint-500/40 hover:bg-mint-500/5"
                  onClick={() => startFromTemplate(t)}
                >
                  <div className="text-sm font-medium text-sand-50">{t.name}</div>
                  <div className="mt-1 text-[11px] text-mint-300/80">{t.category}</div>
                  <p className="mt-2 text-xs text-sand-200/50">{t.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4">
          <div className="card flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold">落地页编辑器</h2>
                <p className="text-xs text-sand-200/50">左侧配置与源码，右侧实时预览</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ghost btn-sm" onClick={() => setEditing(null)}>
                  取消
                </button>
                <button className="btn-primary btn-sm" disabled={busy} onClick={save}>
                  {busy ? '保存中…' : '保存'}
                </button>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 gap-0 overflow-hidden lg:grid-cols-2">
              <div className="space-y-3 overflow-y-auto border-b border-white/10 p-5 lg:border-b-0 lg:border-r">
                <div>
                  <label className="label">名称</label>
                  <input
                    className="input"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">描述</label>
                  <input
                    className="input"
                    value={editing.description || ''}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">跳转策略</label>
                  <select
                    className="input"
                    value={editing.redirect_type}
                    onChange={(e) => setEditing({ ...editing, redirect_type: e.target.value })}
                  >
                    <option value="education">警示教育 + 安全测验（推荐）</option>
                    <option value="custom">自定义 URL</option>
                    <option value="official">企业官方系统</option>
                  </select>
                </div>
                {(editing.redirect_type === 'custom' || editing.redirect_type === 'official') && (
                  <div>
                    <label className="label">跳转 URL</label>
                    <input
                      className="input"
                      value={editing.redirect_url || ''}
                      onChange={(e) => setEditing({ ...editing, redirect_url: e.target.value })}
                    />
                  </div>
                )}
                <div>
                  <label className="label">套用内置模板</label>
                  <select
                    className="input"
                    defaultValue=""
                    onChange={(e) => {
                      const t = catalog.find((x) => x.key === e.target.value);
                      if (t) applyTemplateToEditor(t);
                      e.target.value = '';
                    }}
                  >
                    <option value="" disabled>
                      选择模板覆盖当前源码…
                    </option>
                    {catalog.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.category} · {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">网页源码</label>
                  <textarea
                    className="input min-h-[320px] font-mono text-[11px] leading-relaxed"
                    value={editing.html_content}
                    onChange={(e) => setEditing({ ...editing, html_content: e.target.value })}
                  />
                </div>
                <p className="text-xs text-sand-200/45">
                  表单需包含可提交字段；平台会自动注入追踪脚本。生产请使用自有子域名与 HTTPS。
                </p>
              </div>
              <div className="flex min-h-[360px] flex-col bg-[#0a1511] p-4">
                <div className="mb-2 text-xs text-sand-200/50">实时预览</div>
                <iframe
                  title="preview"
                  className="min-h-0 flex-1 w-full rounded-xl border border-white/10 bg-white"
                  srcDoc={editing.html_content}
                  sandbox="allow-forms allow-scripts allow-same-origin"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
