import { Router } from 'express';
import { db } from '../db.js';
import { frontUrl } from '../utils.js';
import { recordEvent, empTitleRaw, tQuery, tSuffix } from './track.js';

const router = Router();

// 方案1：点击记录异步化 —— 首次点击在响应返回后异步落库，避免高并发写库阻塞
// 进程内 Set 做幂等去重（同一 token 只触发一次异步写入）
const pendingClickTokens = new Set();

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// 设备指纹内联脚本（与 client/src/lib/fingerprint.ts 一致，页面加载后异步计算）
const FP_SCRIPT = `(function(){
  function collectFingerprint(){
    var parts=[];
    try{
      parts.push(navigator.userAgent||'');
      parts.push(navigator.language||'');
      parts.push(String(screen.width)+'x'+String(screen.height));
      parts.push(String(screen.colorDepth||''));
      parts.push((Intl.DateTimeFormat().resolvedOptions().timeZone)||'');
      parts.push(String(navigator.hardwareConcurrency||''));
      parts.push(String(navigator.deviceMemory||''));
      var canvas=document.createElement('canvas');canvas.width=200;canvas.height=50;
      var ctx=canvas.getContext('2d');
      if(ctx){ctx.textBaseline='top';ctx.font='14px Arial';ctx.fillStyle='#0aa852';ctx.fillRect(0,0,200,50);ctx.fillStyle='#fff';ctx.fillText('PhishDrill-FP',10,15);parts.push(canvas.toDataURL().slice(-64));}
    }catch(e){parts.push('fp-fallback');}
    var raw=parts.join('|');
    if(window.crypto&&window.crypto.subtle){
      return crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)).then(function(buf){
        return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,'0');}).join('').slice(0,32);
      });
    }
    var h=0;for(var i=0;i<raw.length;i++)h=(Math.imul(31,h)+raw.charCodeAt(i))|0;
    return Promise.resolve('h'+Math.abs(h).toString(16));
  }
  collectFingerprint().then(function(fp){ window.__DEVICE_FP__=fp; }).catch(function(){ window.__DEVICE_FP__='fp-fallback'; });
})();`;

// 落地页 boot（与原 LandingView 注入一致，指纹改为异步计算）
function buildBoot(token, origin) {
  return `<base href="${origin}/" />
<script>
window.__TRACK_TOKEN__='${esc(token)}';
window.__TRACK_SUBMIT__='${origin}/api/track/submit';
window.__DEVICE_FP__='';
window.__go = (u) => { try { (window.top||window).location.href = u; } catch(e) { location.href = u; } };
${FP_SCRIPT}
</script>`;
}

// 表单拦截 + 提交脚本（与原 LandingView 注入一致）
function buildSubmitScript(token, origin) {
  return `<script>
async function __postDrill(extra) {
  const form = document.getElementById('loginForm') || document.querySelector('form[data-track]') || document.querySelector('form');
  const payload = Object.assign({}, extra || {});
  if (form) { try { Object.assign(payload, Object.fromEntries(new FormData(form).entries())); } catch(e){} }
  const fp = window.__DEVICE_FP__ || 'fp-fallback';
  const res = await fetch(window.__TRACK_SUBMIT__, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({...payload, token: window.__TRACK_TOKEN__, fingerprint: fp})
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
    if (typeof window.__drillValidate === 'function') {
      const vErr = window.__drillValidate();
      if (vErr) { if (typeof window.__drillError === 'function') window.__drillError(vErr); return; }
    }
    const next = await __postDrill({});
    if (window.__DRILL_STAY__ && typeof window.__drillSuccess === 'function') {
      try { window.__drillSuccess(); } catch(err2) {}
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
    } finally { btn.disabled = false; }
  });
});
</script>`;
}

// 强制页面标题为模板名，避免平台默认标题暴露
function forceTitle(html, title) {
  const safe = esc(title);
  if (/<title[^>]*>[\s\S]*?<\/title>/i.test(html)) {
    return html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${safe}</title>`);
  }
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m0) => m0 + `<title>${safe}</title>`);
  }
  return `<title>${safe}</title>` + html;
}

// 无平台痕迹的兜底页（token 无效）
function notFoundPage() {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>页面不存在</title></head>
<body style="margin:0;background:#f3f5f8;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh">
<div style="background:#fff;border-radius:12px;padding:32px 40px;box-shadow:0 4px 20px rgba(0,0,0,.08);text-align:center;color:#333">
<p style="font-size:16px;margin:0">链接无效或已失效，请联系管理员获取最新链接</p>
</div></body></html>`;
}

function buildOrigin() {
  return frontUrl('/').replace(/\/$/, '');
}

// /l/:token 钓鱼落地页直出（不走平台 SPA）
router.get('/:token', (req, res) => {
  const token = String(req.params.token || '');
  const target = db.prepare('SELECT * FROM campaign_targets WHERE track_token = ?').get(token);
  if (!target) return res.status(404).type('html').send(notFoundPage());
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(target.campaign_id);
  if (!campaign || campaign.status === 'finished') {
    return res.redirect(frontUrl(`/education?token=${token}&recalled=1`) + tSuffix(token));
  }
  // 二维码/落地页直达：首次打开视为一次点击（已有点击记录则不重复计数）
  // 方案1：改为响应后异步写入 clicked，浏览器先拿到页面，写库在后台排队，避免并发首点互相阻塞
  const t0 = db.prepare('SELECT clicked_at FROM campaign_targets WHERE track_token = ?').get(token);
  if ((!t0 || !t0.clicked_at) && !pendingClickTokens.has(token)) {
    pendingClickTokens.add(token);
    const _req = {
      headers: req.headers,
      socket: req.socket,
      originalUrl: req.originalUrl,
    };
    setImmediate(() => {
      try {
        recordEvent(_req, token, 'clicked', { metadata: { via: 'landing_direct' } });
      } catch (err) {
        console.error('[landingServe] 异步记录 clicked 失败:', err?.message);
      } finally {
        // 保留在 Set 中：首次点击只记一次（与原逻辑一致：clicked_at 非空后不再重复记）
      }
    });
  }
  let html = '';
  if (campaign.landing_page_id) {
    const lp = db.prepare('SELECT * FROM landing_pages WHERE id = ?').get(campaign.landing_page_id);
    html = lp?.html_content || '';
  }
  // 未绑定落地页：直接进入测验
  if (!html) {
    return res.redirect(frontUrl(`/education?token=${token}`) + tSuffix(token));
  }
  const origin = buildOrigin();
  const boot = buildBoot(token, origin);
  const submitScript = buildSubmitScript(token, origin);
  if (html.includes('<head>')) html = html.replace('<head>', `<head>${boot}`);
  else if (html.includes('<body>')) html = html.replace('<body>', `<body>${boot}`);
  else html = boot + html;
  if (html.includes('</body>')) html = html.replace('</body>', submitScript + '</body>');
  else html = html + submitScript;
  html = forceTitle(html, empTitleRaw(token) || '安全验证');
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.type('html').send(html);
});

// /l/form/:token 内嵌表单直出（carrier_type=inline_form）
router.get('/form/:token', (req, res) => {
  const token = String(req.params.token || '');
  const target = db.prepare('SELECT * FROM campaign_targets WHERE track_token = ?').get(token);
  if (!target) return res.status(404).type('html').send(notFoundPage());
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(target.campaign_id);
  if (!campaign || campaign.status === 'finished') {
    return res.redirect(frontUrl(`/education?token=${token}&recalled=1`) + tSuffix(token));
  }
  const origin = buildOrigin();
  const title = esc(empTitleRaw(token) || '账号安全验证');
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${title}</title>
${buildBoot(token, origin)}
</head><body style="margin:0;background:#f3f5f8;font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh">
<form id="loginForm" data-track style="width:100%;max-width:380px;background:#fff;border-radius:12px;padding:28px 24px;box-shadow:0 4px 20px rgba(0,0,0,.08);box-sizing:border-box">
<h1 style="font-size:19px;font-weight:600;color:#1f2937;margin:0 0 6px">${title}</h1>
<p style="font-size:14px;color:#6b7280;margin:0 0 18px">请输入账号密码以继续访问系统资源</p>
<label style="display:block;font-size:14px;color:#374151;margin-bottom:4px">账号</label>
<input name="username" required style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:14px;font-size:14px" />
<label style="display:block;font-size:14px;color:#374151;margin-bottom:4px">密码</label>
<input name="password" type="password" required style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;margin-bottom:20px;font-size:14px" />
<button type="submit" style="width:100%;box-sizing:border-box;padding:11px 0;background:#2563eb;color:#fff;border:0;border-radius:8px;font-size:15px;cursor:pointer">确认</button>
</form>
${buildSubmitScript(token, origin)}
</body></html>`;
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.type('html').send(html);
});

export default router;
