import { useEffect, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// 预览占位：真实发送时由 server mailer.js personalize 按收件人替换
// （{{qr_image}} 编码追踪链接、{{logo_image}} 以 cid 内嵌公司 logo）
// 预览里的公司 logo 直接读服务器当前 logo（/api/company-logo），与真实发送保持一致，换 logo 后预览自动同步
const LOGO_PLACEHOLDER_IMG = `<img src="/api/company-logo" alt="PhishDrill" width="150" style="display:block;max-width:150px;height:auto" />`;

const QR_PLACEHOLDER_IMG = `<img src="data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220"><rect width="220" height="220" fill="#fff" stroke="#e5e7eb"/><g fill="#111827"><rect x="16" y="16" width="56" height="56"/><rect x="26" y="26" width="36" height="36" fill="#fff"/><rect x="34" y="34" width="20" height="20"/><rect x="148" y="16" width="56" height="56"/><rect x="158" y="26" width="36" height="36" fill="#fff"/><rect x="166" y="34" width="20" height="20"/><rect x="16" y="148" width="56" height="56"/><rect x="26" y="158" width="36" height="36" fill="#fff"/><rect x="34" y="166" width="20" height="20"/><rect x="84" y="16" width="8" height="8"/><rect x="100" y="16" width="8" height="8"/><rect x="116" y="16" width="8" height="8"/><rect x="132" y="16" width="8" height="8"/><rect x="84" y="32" width="8" height="8"/><rect x="116" y="32" width="8" height="8"/><rect x="84" y="48" width="8" height="8"/><rect x="100" y="48" width="8" height="8"/><rect x="132" y="48" width="8" height="8"/><rect x="84" y="64" width="8" height="8"/><rect x="116" y="64" width="8" height="8"/><rect x="132" y="64" width="8" height="8"/><rect x="16" y="84" width="8" height="8"/><rect x="32" y="84" width="8" height="8"/><rect x="48" y="84" width="8" height="8"/><rect x="16" y="100" width="8" height="8"/><rect x="48" y="100" width="8" height="8"/><rect x="164" y="84" width="8" height="8"/><rect x="180" y="84" width="8" height="8"/><rect x="196" y="84" width="8" height="8"/><rect x="164" y="100" width="8" height="8"/><rect x="196" y="100" width="8" height="8"/><rect x="84" y="148" width="8" height="8"/><rect x="100" y="148" width="8" height="8"/><rect x="116" y="148" width="8" height="8"/><rect x="132" y="148" width="8" height="8"/><rect x="148" y="148" width="8" height="8"/><rect x="164" y="148" width="8" height="8"/><rect x="180" y="148" width="8" height="8"/><rect x="196" y="148" width="8" height="8"/><rect x="84" y="164" width="8" height="8"/><rect x="116" y="164" width="8" height="8"/><rect x="148" y="164" width="8" height="8"/><rect x="180" y="164" width="8" height="8"/><rect x="84" y="180" width="8" height="8"/><rect x="100" y="180" width="8" height="8"/><rect x="132" y="180" width="8" height="8"/><rect x="164" y="180" width="8" height="8"/><rect x="196" y="180" width="8" height="8"/><rect x="84" y="196" width="8" height="8"/><rect x="116" y="196" width="8" height="8"/><rect x="148" y="196" width="8" height="8"/><rect x="180" y="196" width="8" height="8"/></g><rect x="58" y="92" width="104" height="36" rx="4" fill="#fff" stroke="#e5e7eb"/><text x="110" y="115" text-anchor="middle" font-family="Microsoft YaHei,sans-serif" font-size="13" fill="#6b7280">示例二维码</text></svg>'
)}" alt="二维码占位（发送时按收件人生成）" width="220" height="220" style="max-width:100%;display:inline-block" />`;

/** 将模板变量替换为预览样例，便于直观看到最终邮件效果 */
export function personalizeTemplateHtml(html: string, sample?: Partial<Record<string, string>>) {
  const vars = {
    name: '张三',
    department: '财务部',
    company: '示例公司',
    position: '会计',
    email: 'zhangsan@example.com',
    track_link: '#preview-track-link',
    landing_link: '#preview-landing-link',
    attach_link: '#preview-attach-link',
    logo_image: LOGO_PLACEHOLDER_IMG,
    qr_image: QR_PLACEHOLDER_IMG,
    inline_attachment: '',
    ...sample,
  };
  let out = String(html || '');
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, v);
  }
  return out;
}

type PreviewTpl = {
  id?: string;
  name?: string;
  subject?: string;
  body_html?: string;
  sender_name?: string;
  sender_email?: string;
  category?: string;
  difficulty?: string;
  preview_text?: string;
};

type Props = {
  template: PreviewTpl;
  onClose: () => void;
  /** 额外操作区，如「选用此模板」 */
  actions?: ReactNode;
  /** 绑定落地页的预览地址：填写后邮件里的跳转链接可点击体验 */
  previewLandingUrl?: string;
};

export function EmailTemplatePreviewModal({ template, onClose, actions, previewLandingUrl }: Props) {
  const html = useMemo(
    () =>
      personalizeTemplateHtml(
        template.body_html || '<p class="text-gray-500">（该模板暂无正文 HTML）</p>',
        previewLandingUrl
          ? { track_link: previewLandingUrl, landing_link: previewLandingUrl }
          : undefined
      ),
    [template.body_html, previewLandingUrl]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const srcDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>
    body{margin:0;padding:16px;font-family:Segoe UI,Microsoft YaHei,sans-serif;font-size:14px;line-height:1.55;color:#1a1a1a;background:#fff;}
    a{color:#0b57d0;} img{max-width:100%;height:auto;}
  </style></head><body>${html}</body></html>`;

  // Portal 到 body：页面容器带 transform 动画会把 fixed 定位基准改掉，导致弹窗跑出可视区
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="邮件模板预览"
    >
      <div
        className="card flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden p-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-mint-400/80">邮件预览</div>
            <h2 className="mt-0.5 truncate text-lg font-semibold text-sand-50">{template.name || '未命名模板'}</h2>
            <p className="mt-1 truncate text-sm text-sand-200/55">{template.subject}</p>
          </div>
          <button type="button" className="btn-ghost btn-sm shrink-0" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="space-y-1 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-xs text-sand-200/70">
          <div>
            <span className="text-sand-200/40">发件人</span>{' '}
            {template.sender_name || '—'} &lt;{template.sender_email || '—'}&gt;
          </div>
          <div>
            <span className="text-sand-200/40">收件人</span> 张三 &lt;zhangsan@example.com&gt;
          </div>
          <div>
            <span className="text-sand-200/40">主题</span> {template.subject || '（无主题）'}
          </div>
          {(template.category || template.difficulty) && (
            <div className="pt-1 text-sand-200/40">
              {template.category || ''}
              {template.category && template.difficulty ? ' · ' : ''}
              {template.difficulty || ''}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-hidden bg-[#e8eaed] p-3 sm:p-4">
          <iframe
            title={`preview-${template.id || template.name || 'mail'}`}
            className="h-[min(58vh,520px)] w-full rounded-lg border border-black/10 bg-white shadow-sm"
            sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
            srcDoc={srcDoc}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-3">
          <p className="text-[11px] text-sand-200/45">
            {previewLandingUrl
              ? '已关联同名落地页：点击邮件里的按钮，可直接在预览窗内体验落地页（发送后每位收件人将收到唯一追踪链接）。'
              : '预览已填充样例变量（姓名/部门/链接）。仅用于授权演练，请勿用于真实钓鱼。'}
          </p>
          <div className="flex flex-wrap gap-2">
            {actions}
            <button type="button" className="btn-primary btn-sm" onClick={onClose}>
              关闭预览
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
