import { useEffect, useMemo, useRef, useState } from 'react';
import html2pdf from 'html2pdf.js';
import { apiUrl } from '../lib/api';
import { useAuth } from '../store/auth';
import { fetchBlobDownload, safeDownloadFilename, triggerBlobDownload } from '../lib/download';

function authHeader(): Record<string, string> {
  const token = useAuth.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function extractBody(html: string) {
  const m = html.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  return m ? m[1] : html;
}

function extractHead(html: string) {
  const m = html.match(/<head[^>]*>([\s\S]*)<\/head>/i);
  return m ? m[1] : '';
}

function assembleHtml(head: string, bodyInner: string) {
  return `<!DOCTYPE html><html lang="zh-CN"><head>${head}</head><body>${bodyInner}</body></html>`;
}

function stripToolbar(bodyInner: string) {
  return bodyInner.replace(/<div class="toolbar[^"]*"[\s\S]*?<\/div>/gi, '');
}

type Props = {
  open: boolean;
  html: string;
  title?: string;
  campaignId?: string;
  onClose: () => void;
  onMessage?: (msg: string) => void;
};

export default function ReportDocPreview({
  open,
  html,
  title = '演练分析报告',
  campaignId,
  onClose,
  onMessage,
}: Props) {
  const head = useMemo(() => extractHead(html), [html]);
  const [bodyHtml, setBodyHtml] = useState(() => stripToolbar(extractBody(html)));
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<'docx' | 'pdf' | null>(null);
  const [localMsg, setLocalMsg] = useState('');
  const editRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setBodyHtml(stripToolbar(extractBody(html)));
    setEditing(false);
    setLocalMsg('');
    setBusy(null);
  }, [open, html]);

  useEffect(() => {
    if (!editing || !editRef.current) return;
    editRef.current.innerHTML = bodyHtml;
    editRef.current.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const notify = (msg: string) => {
    setLocalMsg(msg);
    onMessage?.(msg);
  };

  const getBodyInner = () => {
    if (editing && editRef.current) return editRef.current.innerHTML;
    return bodyHtml;
  };

  const currentHtml = () =>
    assembleHtml(head || '<meta charset="utf-8" />', stripToolbar(getBodyInner()));

  function startEdit() {
    setLocalMsg('');
    setEditing(true);
  }

  function finishEdit() {
    if (editRef.current) {
      const next = editRef.current.innerHTML;
      setBodyHtml(next);
    }
    setEditing(false);
    notify('已保存编辑内容，可继续下载 Word / PDF');
  }

  async function downloadDocx() {
    if (busy) return;
    setBusy('docx');
    setLocalMsg('正在生成 Word…');
    try {
      if (editing && editRef.current) {
        setBodyHtml(editRef.current.innerHTML);
        setEditing(false);
      }
      const filename = safeDownloadFilename(title || '演练分析报告', '.docx');
      const htmlNow = assembleHtml(
        head || '<meta charset="utf-8" />',
        stripToolbar(editing && editRef.current ? editRef.current.innerHTML : bodyHtml)
      );
      // 未编辑：走服务端专用排版；已编辑：提交当前 HTML（服务端会去掉 style）
      const edited = bodyHtml !== stripToolbar(extractBody(html)) || editing;
      const url = campaignId
        ? apiUrl(`/api/reports/campaign/${campaignId}/export.docx`)
        : apiUrl('/api/reports/export.docx');
      await fetchBlobDownload(url, filename, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader() },
        body: JSON.stringify(
          campaignId && !edited
            ? {}
            : campaignId
              ? { html: htmlNow }
              : { html: htmlNow, filename: title, campaign_id: '' }
        ),
      });
      notify('Word 文档已开始下载');
    } catch (e: any) {
      notify(e.message || 'Word 导出失败');
    } finally {
      setBusy(null);
    }
  }

  async function downloadPdf() {
    if (busy) return;
    setBusy('pdf');
    setLocalMsg('正在生成 PDF…');
    let host: HTMLDivElement | null = null;
    try {
      let bodyInner = stripToolbar(getBodyInner());
      if (editing && editRef.current) {
        bodyInner = stripToolbar(editRef.current.innerHTML);
        setBodyHtml(bodyInner);
        setEditing(false);
      }
      host = document.createElement('div');
      host.setAttribute('data-report-pdf-root', '1');
      host.style.cssText =
        'position:fixed;left:0;top:0;width:794px;background:#fff;color:#111;z-index:2147483646;opacity:0;pointer-events:none;';
      const styles = (head.match(/<style[\s\S]*?<\/style>/gi) || []).join('\n');
      host.innerHTML = `${styles}<div class="page" style="padding:24px;font-family:Microsoft YaHei,sans-serif;font-size:12px;line-height:1.6;color:#15231c;">${bodyInner}</div>`;
      document.body.appendChild(host);
      // 等待布局
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      const target = (host.querySelector('.page') as HTMLElement) || host;
      const filename = safeDownloadFilename(title || '演练分析报告', '.pdf');
      const pdfBlob: Blob = await html2pdf()
        .set({
          margin: [10, 10, 10, 10],
          filename,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: 794,
          },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['css', 'legacy'] },
        })
        .from(target)
        .outputPdf('blob');
      if (!pdfBlob || pdfBlob.size < 100) throw new Error('PDF 生成结果为空');
      triggerBlobDownload(pdfBlob, filename);
      notify('PDF 文档已开始下载');
    } catch (e: any) {
      notify(e.message || 'PDF 导出失败');
    } finally {
      if (host?.parentNode) host.parentNode.removeChild(host);
      setBusy(null);
    }
  }

  const srcDoc = assembleHtml(
    `${head}<base target="_blank" /><style>body{margin:0;background:#f4f7f5}</style>`,
    bodyHtml
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="flex h-[min(92vh,920px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-sand-100">正式报告预览</div>
            <div className="text-xs text-sand-200/50">{title}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!editing ? (
              <button type="button" className="btn-ghost btn-sm" disabled={!!busy} onClick={startEdit}>
                编辑文档
              </button>
            ) : (
              <button type="button" className="btn-primary btn-sm" disabled={!!busy} onClick={finishEdit}>
                完成编辑
              </button>
            )}
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={!!busy}
              onClick={() => void downloadDocx()}
            >
              {busy === 'docx' ? '导出中…' : '下载 Word'}
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={!!busy}
              onClick={() => void downloadPdf()}
            >
              {busy === 'pdf' ? '导出中…' : '下载 PDF'}
            </button>
            <button type="button" className="btn-ghost btn-sm" disabled={!!busy} onClick={onClose}>
              关闭
            </button>
          </div>
        </div>

        {localMsg && (
          <div className="border-b border-white/10 bg-mint-500/10 px-4 py-2 text-xs text-mint-100">
            {localMsg}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto bg-[#e8eee9] p-3 sm:p-4">
          {editing ? (
            <div className="mx-auto max-w-[860px] rounded-xl bg-white p-4 text-ink-900 shadow-sm">
              <p className="mb-3 text-xs text-ink-700/70">
                可直接点击正文修改标题、段落与表格；完成后点「完成编辑」，再下载 Word 或 PDF。
              </p>
              <div
                ref={editRef}
                className="report-editor min-h-[60vh] rounded-lg border border-black/10 bg-white p-4 text-[13px] leading-relaxed text-[#15231c] outline-none"
                contentEditable
                suppressContentEditableWarning
              />
            </div>
          ) : (
            <iframe
              title="报告预览"
              className="h-full min-h-[60vh] w-full rounded-xl bg-white"
              srcDoc={srcDoc}
            />
          )}
        </div>
      </div>
    </div>
  );
}
