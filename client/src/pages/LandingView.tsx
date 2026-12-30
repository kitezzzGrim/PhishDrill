import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { collectFingerprint } from '../lib/fingerprint';
import { apiUrl } from '../lib/api';

function absUrl(path: string) {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${window.location.origin}${path.startsWith('/') ? path : `/${path}`}`;
}

export default function LandingView() {
  const { token } = useParams();
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const fp = await collectFingerprint();
        const res = await fetch(apiUrl(`/api/track/landing/${token}`));
        const d = await res.json();
        if (cancelled) return;
        if (d.code !== 0) {
          const reason = typeof d.message === 'string' && d.message.length > 6 ? d.message : '';
          throw new Error(reason || '链接无效或已失效，请联系安全管理员获取最新的演练链接');
        }
        if (d.data?.recalled) {
          location.href = absUrl(d.data.redirect);
          return;
        }
        const trackOrigin = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '') || window.location.origin;
        let content = d.data?.html || '';
        const boot = `<base href="${window.location.origin}/" />
<script>
window.__TRACK_TOKEN__='${token}';
window.__TRACK_SUBMIT__='${trackOrigin}/api/track/submit';
window.__DEVICE_FP__='${fp}';
window.__go = (u) => { try { (window.top||window).location.href = u; } catch(e) { location.href = u; } };
</script>`;
        if (content.includes('<head>')) content = content.replace('<head>', `<head>${boot}`);
        else if (content.includes('<body>')) content = content.replace('<body>', `<body>${boot}`);
        else content = boot + content;

        // Ensure submit includes fingerprint and top-level redirect; support data-drill-action CTAs
        if (content.includes('</body>')) {
          content = content.replace(
            '</body>',
            `<script>
async function __postDrill(extra) {
  const form = document.getElementById('loginForm') || document.querySelector('form[data-track]') || document.querySelector('form');
  const payload = Object.assign({}, extra || {});
  if (form) {
    try { Object.assign(payload, Object.fromEntries(new FormData(form).entries())); } catch (e) {}
  }
  const res = await fetch(window.__TRACK_SUBMIT__, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({...payload, token: window.__TRACK_TOKEN__, fingerprint: window.__DEVICE_FP__})
  });
  const data = await res.json().catch(() => ({}));
  return (data.data && data.data.redirect) || (window.location.origin + '/education?token=${token}');
}
document.addEventListener('submit', async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement)) return;
  e.preventDefault();
  e.stopPropagation();
  try {
    // 页面自定义校验（如两次新密码一致）：返回错误文案则拦截提交
    if (typeof window.__drillValidate === 'function') {
      const vErr = window.__drillValidate();
      if (vErr) {
        if (typeof window.__drillError === 'function') window.__drillError(vErr);
        return;
      }
    }
    const next = await __postDrill({});
    // 页面声明 __DRILL_STAY__：提交后留在本页，由 __drillSuccess 展示成功态（不跳测验页）
    if (window.__DRILL_STAY__ && typeof window.__drillSuccess === 'function') {
      try { window.__drillSuccess(); } catch (err2) {}
      return;
    }
    window.__go(next.startsWith('http') ? next : (window.location.origin + (next.startsWith('/') ? next : '/' + next)));
  } catch (err) {
    window.__go(window.location.origin + '/education?token=${token}');
  }
}, true);
document.querySelectorAll('[data-drill-action]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const action = btn.getAttribute('data-drill-action') || 'confirm';
    btn.disabled = true;
    try {
      const next = await __postDrill({ action });
      window.__go(next.startsWith('http') ? next : (window.location.origin + (next.startsWith('/') ? next : '/' + next)));
    } catch (err) {
      window.__go(window.location.origin + '/education?token=${token}');
    } finally {
      btn.disabled = false;
    }
  });
});
</script></body>`
          );
        }
        const tplTitle = content.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (tplTitle && tplTitle[1] && tplTitle[1].trim()) {
          document.title = tplTitle[1].trim();
        }
        setHtml(content);
      } catch (e: any) {
        if (!cancelled) setError(e?.message || '落地页加载失败，请稍后重试或联系安全管理员');
      }
    })();
    return () => {
      cancelled = true;
      document.title = '员工福利中心';
    };
  }, [token]);

  if (error)
    return (
      <div className="flex min-h-screen items-center justify-center p-8">
        <div className="alert-err max-w-md text-center">{error}</div>
      </div>
    );
  if (!html) return <div className="p-8 text-center text-sand-200/60">加载中...</div>;

  return (
    <iframe
      title="landing"
      className="min-h-screen w-full border-0 bg-white"
      srcDoc={html}
      sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-top-navigation allow-top-navigation-by-user-activation"
      referrerPolicy="no-referrer"
    />
  );
}
