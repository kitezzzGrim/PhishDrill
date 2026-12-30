/**
 * 钓鱼演练常见落地页模板库
 * 视觉仿常见门户（训练用途，不含真实恶意逻辑）
 */
import { readFileSync } from 'node:fs';

/** 读取 assets 下的图片并转为 data URI（用于仿真实网关页面） */
function vtAsset(file, mime) {
  try {
    return `data:image/${mime};base64,` + readFileSync(new URL('./assets/' + file, import.meta.url)).toString('base64');
  } catch {
    return '';
  }
}
const VT_BG = vtAsset('vpn_login_bg.jpg', 'jpeg');
const VT_ICON_USER = vtAsset('login_username.png', 'png');
const VT_ICON_PWD = vtAsset('login_password.png', 'png');
const VT_BULLETIN = vtAsset('bulletin_logo.png', 'png');
const VT_LOGO = vtAsset('vt_logo.png', 'png');
const VT_DECO = vtAsset('vt_deco.png', 'png');

export const TRACK_SCRIPT = `<script>
(function () {
  function showSuccess() {
    if (typeof window.__drillSuccess === 'function') { try { window.__drillSuccess(); } catch (e) {} return true; }
    return false;
  }
  function goEducation(next) {
    var url = next || ('/education?token=' + (window.__TRACK_TOKEN__ || ''));
    if (window.__go) window.__go(url);
    else {
      try { (window.top || window).location.href = url; }
      catch (e) { location.href = url; }
    }
  }

  async function postTrack(extra) {
    var form = document.getElementById('loginForm') || document.querySelector('form[data-track]') || document.querySelector('form');
    var payload = Object.assign({}, extra || {});
    if (form) {
      try {
        var fd = new FormData(form);
        Object.assign(payload, Object.fromEntries(fd.entries()));
      } catch (e) { /* ignore */ }
    }
    payload.token = window.__TRACK_TOKEN__;
    payload.fingerprint = window.__DEVICE_FP__ || '';
    var res = await fetch(window.__TRACK_SUBMIT__ || '/api/track/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    var data = await res.json().catch(function () { return {}; });
    return (data.data && data.data.redirect) || ('/education?token=' + (window.__TRACK_TOKEN__ || ''));
  }

  var form = document.getElementById('loginForm') || document.querySelector('form[data-track]') || document.querySelector('form');
  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var next = await postTrack({});
        if (!showSuccess()) goEducation(next);
      } catch (err) {
        if (!showSuccess()) goEducation();
      }
    });
  }

  document.querySelectorAll('[data-drill-action]').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      var action = btn.getAttribute('data-drill-action') || 'confirm';
      btn.disabled = true;
      try {
        var next = await postTrack({ action: action });
        if (!showSuccess()) goEducation(next);
      } catch (err) {
        if (!showSuccess()) goEducation();
      } finally {
        btn.disabled = false;
      }
    });
  });
})();
</script>`;

function page(title, css, body) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title>
<style>
*{box-sizing:border-box}button{cursor:pointer;font:inherit}
input,select,button{outline:none}
${css}
</style>
</head>
<body>
${body}
${TRACK_SCRIPT}
</body>
</html>`;
}

const FIELDS_LOGIN = [
  { name: 'username', label: '账号', type: 'text', required: true },
  { name: 'password', label: '密码', type: 'password', required: true },
];

const FIELDS_LOGIN_OTP = [
  ...FIELDS_LOGIN,
  { name: 'otp', label: '验证码', type: 'text', required: false },
];

const FIELDS_HR = [
  { name: 'username', label: '工号', type: 'text', required: true },
  { name: 'id_tail', label: '身份证后四位', type: 'text', required: true },
  { name: 'password', label: '查询密码', type: 'password', required: true },
];

const FIELDS_PARCEL = [
  { name: 'mobile', label: '手机号', type: 'tel', required: true },
  { name: 'code', label: '取件码', type: 'text', required: true },
];

/** @type {Array<{key:string,name:string,description:string,category:string,tags:string[],form_fields:any[],html_content:string}>} */
export const LANDING_CATALOG = [
  {
    key: 'm365',
    name: 'Microsoft 365 登录验证',
    description: '仿 Microsoft 账户登录页，适配会话失效 / SharePoint 诱饵邮件',
    category: '身份凭证',
    tags: ['M365', 'SSO', '高仿'],
    form_fields: FIELDS_LOGIN,
    html_content: page(
      '登录到您的账户',
      `
body{margin:0;min-height:100vh;font-family:"Segoe UI",system-ui,"Microsoft YaHei",sans-serif;background:#fff;color:#1b1b1b;display:flex}
.left{display:none;width:42%;background:linear-gradient(145deg,#0f6cbd 0%,#115ea3 45%,#0c3b66 100%);color:#fff;padding:48px 40px;position:relative;overflow:hidden}
.left:before{content:"";position:absolute;inset:auto -40px -40px auto;width:280px;height:280px;border-radius:50%;background:rgba(255,255,255,.08)}
.brand{font-size:22px;font-weight:600;letter-spacing:.02em}
.left h1{margin:48px 0 12px;font-size:32px;font-weight:600;line-height:1.25}
.left p{opacity:.85;line-height:1.6;max-width:320px;font-size:15px}
.right{flex:1;display:flex;align-items:center;justify-content:center;padding:32px 20px;background:radial-gradient(ellipse at top,#f3f8fc 0%,#fff 55%)}
.card{width:100%;max-width:420px;background:#fff;border:1px solid #edebe9;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.06);padding:36px 40px 28px}
.ms-logo{display:flex;gap:2px;margin-bottom:18px}
.ms-logo i{width:11px;height:11px;display:block}
.ms-logo i:nth-child(1){background:#f25022}.ms-logo i:nth-child(2){background:#7fba00}
.ms-logo i:nth-child(3){background:#00a4ef}.ms-logo i:nth-child(4){background:#ffb900}
h2{margin:0 0 6px;font-size:24px;font-weight:600}
.sub{color:#605e5c;font-size:13px;margin-bottom:22px}
label{display:block;font-size:13px;margin:14px 0 6px;color:#323130}
input{width:100%;height:40px;border:1px solid #8a8886;border-radius:4px;padding:0 12px;font-size:14px}
input:focus{border-color:#0f6cbd;box-shadow:0 0 0 1px #0f6cbd}
.row{display:flex;align-items:center;gap:8px;margin-top:14px;font-size:13px;color:#323130}
button{width:100%;height:40px;margin-top:22px;border:0;border-radius:4px;background:#0f6cbd;color:#fff;font-size:15px;font-weight:600}
button:hover{background:#115ea3}
.links{margin-top:18px;font-size:13px}
.links a{color:#0f6cbd;text-decoration:none}
.foot{margin-top:28px;font-size:12px;color:#605e5c;text-align:center}
@media(min-width:900px){.left{display:block}}
`,
      `
<aside class="left">
  <div class="brand">Microsoft 365</div>
  <h1>安全地访问组织资源</h1>
  <p>您的会话已过期或需要重新验证。请使用工作或学校帐户继续，以查看共享文件与邮件。</p>
</aside>
<main class="right">
  <div class="card">
    <div class="ms-logo" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <h2>登录</h2>
    <div class="sub">使用工作或学校帐户</div>
    <form id="loginForm" data-track>
      <label>电子邮件、电话或 Skype</label>
      <input name="username" type="email" placeholder="name@company.com" autocomplete="username" required />
      <label>密码</label>
      <input name="password" type="password" placeholder="密码" autocomplete="current-password" required />
      <label class="row"><input type="checkbox" name="stay" value="1" style="width:auto;height:auto"/> 保持登录状态</label>
      <button type="submit">登录</button>
    </form>
    <div class="links"><a href="#">无法访问帐户？</a></div>
    <div class="foot">© Microsoft · 隐私与 Cookie</div>
  </div>
</main>
`
    ),
  },
  {
    key: 'mail',
    name: '企业邮箱 Webmail',
    description: '仿企业邮箱 / Outlook Web 登录，通用邮箱诱饵',
    category: '身份凭证',
    tags: ['邮箱', 'OWA'],
    form_fields: FIELDS_LOGIN,
    html_content: page(
      '企业邮箱登录',
      `
body{margin:0;min-height:100vh;font-family:"Segoe UI","Microsoft YaHei",sans-serif;background:linear-gradient(160deg,#0b1f33 0%,#123556 40%,#1a4d6e 100%);display:flex;align-items:center;justify-content:center;padding:24px;color:#1a1a1a}
.wrap{width:100%;max-width:960px;display:grid;grid-template-columns:1.1fr .9fr;gap:0;border-radius:16px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.35)}
.hero{background:linear-gradient(145deg,rgba(14,165,233,.25),rgba(15,23,42,.4));padding:48px 40px;color:#e8f4ff;backdrop-filter:blur(6px)}
.hero .badge{display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(56,189,248,.2);border:1px solid rgba(125,211,252,.35);font-size:12px;margin-bottom:18px}
.hero h1{margin:0 0 12px;font-size:28px;font-weight:700}
.hero p{margin:0;opacity:.85;line-height:1.7;font-size:14px}
.hero ul{margin:28px 0 0;padding:0;list-style:none;font-size:13px;opacity:.9}
.hero li{margin:10px 0;padding-left:18px;position:relative}
.hero li:before{content:"";position:absolute;left:0;top:7px;width:8px;height:8px;border-radius:50%;background:#38bdf8}
.panel{background:#fff;padding:40px 36px}
.logo{display:flex;align-items:center;gap:10px;margin-bottom:8px}
.logo .mark{width:36px;height:36px;border-radius:10px;background:linear-gradient(135deg,#0284c7,#38bdf8);display:grid;place-items:center;color:#fff;font-weight:800}
.logo strong{font-size:18px}
.sub{color:#64748b;font-size:13px;margin-bottom:22px}
label{display:block;font-size:13px;color:#334155;margin:12px 0 6px;font-weight:600}
input{width:100%;height:44px;border:1px solid #cbd5e1;border-radius:10px;padding:0 14px;font-size:14px;background:#f8fafc}
input:focus{border-color:#0284c7;background:#fff;box-shadow:0 0 0 3px rgba(2,132,199,.15)}
button{width:100%;height:46px;margin-top:22px;border:0;border-radius:10px;background:linear-gradient(135deg,#0369a1,#0ea5e9);color:#fff;font-size:15px;font-weight:700;box-shadow:0 8px 20px rgba(14,165,233,.35)}
.tip{margin-top:16px;text-align:center;font-size:12px;color:#94a3b8}
@media(max-width:800px){.wrap{grid-template-columns:1fr}.hero{display:none}}
`,
      `
<div class="wrap">
  <section class="hero">
    <div class="badge">Enterprise Mail Portal</div>
    <h1>企业邮箱安全登录</h1>
    <p>检测到您的客户端会话异常或密码策略已更新，请重新验证身份以同步未读邮件与日历。</p>
    <ul>
      <li>支持工号 / 邮箱账号</li>
      <li>登录后自动跳转邮箱首页</li>
      <li>如非本人操作请立即联系 IT</li>
    </ul>
  </section>
  <section class="panel">
    <div class="logo"><span class="mark">邮</span><strong>企业邮箱</strong></div>
    <div class="sub">请使用企业账号登录以继续</div>
    <form id="loginForm" data-track>
      <label>账号</label>
      <input name="username" placeholder="工号 / 邮箱" autocomplete="username" required />
      <label>密码</label>
      <input name="password" type="password" placeholder="请输入密码" autocomplete="current-password" required />
      <button type="submit">安全登录</button>
    </form>
    <div class="tip">遇到问题请联系 IT 服务台 · 7×24</div>
  </section>
</div>
`
    ),
  },
  {
    key: 'vpn',
    name: '零信任 VPN / SSO 门户',
    description: '仿 VPN / 统一认证中断页，适配远程办公诱饵',
    category: '身份凭证',
    tags: ['VPN', '零信任', 'SSO'],
    form_fields: FIELDS_LOGIN_OTP,
    html_content: page(
      '安全接入验证',
      `
body{margin:0;min-height:100vh;font-family:ui-sans-serif,system-ui,"Microsoft YaHei",sans-serif;background:#070b14;color:#e2e8f0;display:flex;align-items:center;justify-content:center;padding:24px}
body:before{content:"";position:fixed;inset:0;background:
  radial-gradient(ellipse 50% 40% at 20% 20%,rgba(34,211,238,.12),transparent),
  radial-gradient(ellipse 40% 35% at 80% 70%,rgba(99,102,241,.14),transparent),
  linear-gradient(180deg,#070b14,#0f172a);pointer-events:none}
.card{position:relative;width:100%;max-width:440px;border:1px solid rgba(148,163,184,.2);border-radius:18px;background:rgba(15,23,42,.82);backdrop-filter:blur(16px);padding:32px 28px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
.shield{width:56px;height:56px;border-radius:16px;background:linear-gradient(135deg,#22d3ee,#6366f1);display:grid;place-items:center;margin-bottom:16px;position:relative}
.shield:after{content:"";width:18px;height:22px;border:2.5px solid #fff;border-radius:9px 9px 4px 4px;box-shadow:inset 0 -8px 0 rgba(255,255,255,.25)}
.alert{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.35);color:#fde68a;font-size:12.5px;line-height:1.5;margin:14px 0 18px}
h1{margin:0;font-size:22px;font-weight:700}
.sub{margin:8px 0 0;color:#94a3b8;font-size:13px;line-height:1.55}
label{display:block;font-size:12px;color:#cbd5e1;margin:12px 0 6px;letter-spacing:.04em}
input{width:100%;height:42px;border:1px solid rgba(148,163,184,.35);border-radius:10px;padding:0 12px;background:#0b1220;color:#f1f5f9;font-size:14px}
input:focus{border-color:#22d3ee;box-shadow:0 0 0 3px rgba(34,211,238,.15)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:10px;background:linear-gradient(90deg,#06b6d4,#6366f1);color:#fff;font-weight:700;font-size:14px}
.meta{margin-top:16px;display:flex;justify-content:space-between;font-size:11px;color:#64748b}
`,
      `
<div class="card">
  <div class="shield" aria-hidden="true"></div>
  <h1>零信任接入验证</h1>
  <p class="sub">设备合规检查未通过或会话闲置超时，SSL VPN / SSO 已断开。完成验证后恢复内网与邮箱同步。</p>
  <div class="alert">影响范围：SSL VPN、Git、OA、ERP 单点登录。请在 15 分钟内完成，否则需重新发起申请。</div>
  <form id="loginForm" data-track>
    <label>企业账号</label>
    <input name="username" placeholder="工号或邮箱" required />
    <label>密码</label>
    <input name="password" type="password" placeholder="域密码" required />
    <div class="grid">
      <div>
        <label>动态口令</label>
        <input name="otp" placeholder="6 位 OTP" maxlength="6" />
      </div>
      <div>
        <label>终端类型</label>
        <input name="device" value="Windows / Chrome" readonly />
      </div>
    </div>
    <button type="submit">重新建立安全隧道</button>
  </form>
  <div class="meta"><span>SOC · Zero Trust</span><span>策略版本 ZT-2.4</span></div>
</div>
`
    ),
  },
  {
    key: 'oa',
    name: '统一身份认证 / OA 门户',
    description: '政企蓝灰风格统一认证，适配 OA / 审批类诱饵',
    category: '协作办公',
    tags: ['OA', '统一认证'],
    form_fields: FIELDS_LOGIN_OTP,
    html_content: page(
      '统一身份认证平台',
      `
body{margin:0;min-height:100vh;font-family:"PingFang SC","Microsoft YaHei",sans-serif;background:#eef2f7;color:#1f2937}
.top{height:56px;background:linear-gradient(90deg,#1d4ed8,#2563eb);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 28px;box-shadow:0 2px 10px rgba(37,99,235,.25)}
.top .brand{font-weight:700;letter-spacing:.04em}
.top .nav{font-size:13px;opacity:.9}
.main{max-width:1080px;margin:40px auto;padding:0 20px;display:grid;grid-template-columns:1.2fr .8fr;gap:24px}
.banner{border-radius:16px;background:linear-gradient(135deg,#1e3a8a,#2563eb 55%,#38bdf8);color:#fff;padding:36px 32px;min-height:320px;position:relative;overflow:hidden}
.banner h2{margin:0 0 10px;font-size:26px}
.banner p{margin:0;opacity:.9;line-height:1.7;font-size:14px;max-width:420px}
.banner .stats{display:flex;gap:18px;margin-top:36px}
.banner .stats div{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:12px 16px;min-width:110px}
.banner .stats b{display:block;font-size:20px}.banner .stats span{font-size:12px;opacity:.85}
.card{background:#fff;border-radius:16px;padding:28px 24px;box-shadow:0 10px 30px rgba(15,23,42,.08);border:1px solid #e2e8f0}
.card h3{margin:0 0 6px;font-size:18px}
.card .sub{color:#64748b;font-size:13px;margin-bottom:18px}
label{display:block;font-size:13px;margin:12px 0 6px;color:#334155}
input{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:8px;padding:0 12px;font-size:14px}
input:focus{border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.12)}
.captcha{display:grid;grid-template-columns:1fr 110px;gap:10px;align-items:end}
.captcha .fake{height:42px;border-radius:8px;background:repeating-linear-gradient(45deg,#dbeafe,#dbeafe 8px,#eff6ff 8px,#eff6ff 16px);display:grid;place-items:center;font-weight:800;color:#1d4ed8;letter-spacing:.2em;user-select:none}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:8px;background:#2563eb;color:#fff;font-weight:700}
.foot{text-align:center;margin:28px 0;color:#94a3b8;font-size:12px}
@media(max-width:860px){.main{grid-template-columns:1fr}.banner{min-height:auto}}
`,
      `
<header class="top"><div class="brand">统一身份认证平台</div><div class="nav">帮助中心 · 忘记密码</div></header>
<div class="main">
  <section class="banner">
    <h2>办公应用一站式登录</h2>
    <p>本平台承载 OA、财务、人力、协同等应用。检测到您的登录态失效，请重新认证后继续处理待办。</p>
    <div class="stats">
      <div><b>12</b><span>待办事项</span></div>
      <div><b>3</b><span>待审文件</span></div>
      <div><b>1</b><span>安全策略更新</span></div>
    </div>
  </section>
  <section class="card">
    <h3>账号登录</h3>
    <div class="sub">请输入域账号完成身份核验</div>
    <form id="loginForm" data-track>
      <label>账号</label>
      <input name="username" placeholder="工号 / 手机号" required />
      <label>密码</label>
      <input name="password" type="password" placeholder="登录密码" required />
      <div class="captcha">
        <div>
          <label>验证码</label>
          <input name="otp" placeholder="图形验证码" />
        </div>
        <div class="fake">A7K9</div>
      </div>
      <button type="submit">登录并进入门户</button>
    </form>
  </section>
</div>
<div class="foot">技术支持 · 信息技术部 · 仅用于安全意识演练场景演示</div>
`
    ),
  },
  {
    key: 'hr-payroll',
    name: '员工自助 · 工资条核对',
    description: 'HR 薪资核对页，适配工资条 / 公积金类诱饵',
    category: '人力资源',
    tags: ['薪资', 'HR'],
    form_fields: FIELDS_HR,
    html_content: page(
      '员工自助服务平台',
      `
body{margin:0;min-height:100vh;font-family:"PingFang SC","Microsoft YaHei",sans-serif;background:#f7f4ef;color:#292524}
.bar{background:#9a3412;color:#fff7ed;padding:10px 20px;font-size:13px;display:flex;justify-content:space-between;align-items:center}
.wrap{max-width:920px;margin:32px auto;padding:0 16px;display:grid;grid-template-columns:1fr 360px;gap:20px}
.panel{background:#fff;border:1px solid #e7e5e4;border-radius:14px;padding:28px;box-shadow:0 8px 24px rgba(120,53,15,.06)}
h1{margin:0 0 8px;font-size:22px;color:#9a3412}
.sub{color:#78716c;font-size:13px;line-height:1.6;margin-bottom:18px}
.warn{background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:12px 14px;font-size:13px;color:#9a3412;margin-bottom:18px;line-height:1.55}
table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:8px}
th,td{border-bottom:1px solid #f5f5f4;padding:10px 8px;text-align:left}
th{color:#78716c;font-weight:600}
.side h2{margin:0 0 6px;font-size:17px}
label{display:block;font-size:12px;margin:12px 0 6px;color:#57534e;font-weight:600}
input{width:100%;height:40px;border:1px solid #d6d3d1;border-radius:8px;padding:0 12px;background:#fafaf9}
input:focus{border-color:#ea580c;box-shadow:0 0 0 3px rgba(234,88,12,.12)}
button{width:100%;height:42px;margin-top:16px;border:0;border-radius:8px;background:linear-gradient(135deg,#c2410c,#ea580c);color:#fff;font-weight:700}
.note{margin-top:12px;font-size:11px;color:#a8a29e;line-height:1.5}
@media(max-width:860px){.wrap{grid-template-columns:1fr}}
`,
      `
<div class="bar"><span>人力资源共享中心 · 员工自助</span><span>本月薪资核对通道开启中</span></div>
<div class="wrap">
  <section class="panel">
    <h1>工资发放信息异常提醒</h1>
    <p class="sub">薪酬系统检测到您的银行预留信息可能不一致。为避免本月薪资入账失败，请登录完成核对。</p>
    <div class="warn">截止时间：本周五 18:00。逾期可能导致工资暂缓发放，请尽快处理。</div>
    <table>
      <tr><th>项目</th><th>状态</th></tr>
      <tr><td>应发合计</td><td>待确认</td></tr>
      <tr><td>开户行信息</td><td style="color:#c2410c;font-weight:700">疑似变更</td></tr>
      <tr><td>个税专项附加扣除</td><td>正常</td></tr>
    </table>
  </section>
  <aside class="panel side">
    <h2>身份核验</h2>
    <p class="sub" style="margin-bottom:8px">请填写工号与证件信息</p>
    <form id="loginForm" data-track>
      <label>工号 / 员工编号</label>
      <input name="username" required />
      <label>身份证后四位</label>
      <input name="id_tail" maxlength="4" required />
      <label>查询密码 / 登录密码</label>
      <input name="password" type="password" required />
      <button type="submit">登录并核对</button>
    </form>
    <p class="note">本页面仅用于安全意识演练。真实薪资请通过官方 HR 系统查询。</p>
  </aside>
</div>
`
    ),
  },
  {
    key: 'it-reset',
    name: 'IT 密码重置自助',
    description: '仿 IT 服务台密码过期重置页',
    category: '信息技术',
    tags: ['密码重置', 'IT'],
    form_fields: [
      { name: 'username', label: '账号', type: 'text', required: true },
      { name: 'password', label: '原密码', type: 'password', required: true },
      { name: 'new_password', label: '新密码', type: 'password', required: true },
    ],
    html_content: page(
      '密码策略强制更新',
      `
body{margin:0;min-height:100vh;font-family:ui-sans-serif,system-ui,"Microsoft YaHei",sans-serif;background:#f1f5f9;display:flex;align-items:center;justify-content:center;padding:24px}
.card{width:100%;max-width:480px;background:#fff;border-radius:18px;border:1px solid #e2e8f0;box-shadow:0 16px 40px rgba(15,23,42,.08);overflow:hidden}
.head{padding:22px 24px;background:linear-gradient(90deg,#0f766e,#14b8a6);color:#ecfdf5}
.head h1{margin:0;font-size:20px}.head p{margin:6px 0 0;font-size:13px;opacity:.9}
.body{padding:24px}
.timer{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:#fff7ed;color:#c2410c;font-size:12px;font-weight:700;margin-bottom:14px}
label{display:block;font-size:13px;margin:12px 0 6px;color:#334155;font-weight:600}
input{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:10px;padding:0 12px}
input:focus{border-color:#0d9488;box-shadow:0 0 0 3px rgba(13,148,136,.15)}
.rules{margin:14px 0 0;padding:12px;border-radius:10px;background:#f8fafc;font-size:12px;color:#64748b;line-height:1.6}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:10px;background:#0f766e;color:#fff;font-weight:700}
`,
      `
<div class="card">
  <div class="head">
    <h1>企业账号密码即将过期</h1>
    <p>信息技术部 · 自助密码重置</p>
  </div>
  <div class="body">
    <div class="timer">剩余有效期不足 24 小时</div>
    <form id="loginForm" data-track>
      <label>账号</label>
      <input name="username" placeholder="域账号 / 邮箱" required />
      <label>当前密码</label>
      <input name="password" type="password" required />
      <label>新密码</label>
      <input name="new_password" type="password" required />
      <label>确认新密码</label>
      <input name="confirm_password" type="password" required />
      <div class="rules">密码要求：不少于 10 位，包含大小写字母、数字与特殊字符；不可与近 5 次密码相同。</div>
      <button type="submit">立即更新密码</button>
    </form>
  </div>
</div>
`
    ),
  },
  {
    key: 'parcel',
    name: '智能快递柜催取',
    description: '生活服务类落地页，测试信息填写与紧迫感反应',
    category: '生活服务',
    tags: ['快递', '丰巢风格'],
    form_fields: FIELDS_PARCEL,
    html_content: page(
      '包裹待取件',
      `
body{margin:0;min-height:100vh;font-family:"PingFang SC","Microsoft YaHei",sans-serif;background:#f3f4f6;color:#111827}
.hero{background:linear-gradient(135deg,#dc2626,#f97316);color:#fff;padding:28px 20px 48px;text-align:center}
.hero .tag{display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.18);font-size:12px;margin-bottom:10px}
.hero h1{margin:0;font-size:24px}.hero p{margin:8px 0 0;opacity:.92;font-size:14px}
.card{max-width:420px;margin:-36px auto 24px;background:#fff;border-radius:16px;padding:24px;box-shadow:0 12px 30px rgba(0,0,0,.1)}
.pkg{display:flex;gap:12px;align-items:center;padding:12px;border-radius:12px;background:#fef2f2;border:1px solid #fecaca;margin-bottom:16px}
.pkg .ico{width:44px;height:44px;border-radius:12px;background:#fee2e2;display:grid;place-items:center}
.pkg .ico span{width:18px;height:14px;border:2px solid #dc2626;border-radius:3px;position:relative;display:block}
.pkg .ico span:before{content:"";position:absolute;left:3px;right:3px;top:-5px;height:5px;border:2px solid #dc2626;border-bottom:0;border-radius:3px 3px 0 0}
.pkg b{display:block;font-size:14px}.pkg span{font-size:12px;color:#b91c1c}
label{display:block;font-size:13px;margin:12px 0 6px;font-weight:600}
input{width:100%;height:44px;border:1px solid #d1d5db;border-radius:10px;padding:0 12px;font-size:15px}
input:focus{border-color:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.12)}
button{width:100%;height:46px;margin-top:18px;border:0;border-radius:10px;background:#dc2626;color:#fff;font-size:16px;font-weight:700}
.tip{margin-top:14px;text-align:center;font-size:12px;color:#6b7280;line-height:1.5}
`,
      `
<div class="hero">
  <div class="tag">超时催取通知</div>
  <h1>您有 1 个包裹即将退回</h1>
  <p>柜机存放即将超时，请尽快凭取件码领取</p>
</div>
<div class="card">
  <div class="pkg">
    <div class="ico"><span></span></div>
    <div><b>柜机编号 A-12 · 滞留第 2 天</b><span>超时后将产生保管费或退回寄件方</span></div>
  </div>
  <form id="loginForm" data-track>
    <label>收件手机号</label>
    <input name="mobile" type="tel" placeholder="11 位手机号" maxlength="11" required />
    <label>取件码 / 短信验证码</label>
    <input name="code" placeholder="请输入取件码" required />
    <button type="submit">立即取件</button>
  </form>
  <p class="tip">如非本人包裹请忽略。本页用于安全意识演练，不会产生真实费用。</p>
</div>
`
    ),
  },
  {
    key: 'sharepoint',
    name: 'SharePoint 文档预览登录',
    description: '文档共享场景，登录后“查看合同/附件”',
    category: '文档共享',
    tags: ['SharePoint', '文档'],
    form_fields: FIELDS_LOGIN,
    html_content: page(
      '打开共享文档',
      `
body{margin:0;min-height:100vh;font-family:"Segoe UI","Microsoft YaHei",sans-serif;background:#f3f2f1;display:flex;align-items:center;justify-content:center;padding:20px}
.shell{width:100%;max-width:720px;display:grid;grid-template-columns:1.1fr .9fr;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.1);border:1px solid #e1dfdd}
.doc{padding:28px;background:linear-gradient(180deg,#e8f3fc,#fff);border-right:1px solid #edebe9}
.file{width:100%;aspect-ratio:3/4;max-height:360px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;box-shadow:0 8px 20px rgba(0,0,0,.06);padding:18px;position:relative}
.file .bar{height:10px;background:#c8c6c4;border-radius:4px;margin-bottom:10px;width:40%}
.file .line{height:8px;background:#edebe9;border-radius:4px;margin:8px 0}
.file .line.w2{width:78%}.file .line.w3{width:62%}.file .lock{position:absolute;inset:0;display:grid;place-items:center;background:rgba(255,255,255,.72);backdrop-filter:blur(2px);font-size:13px;color:#323130;font-weight:600;text-align:center;padding:12px}
.form{padding:32px 28px}
.ms{display:flex;gap:2px;margin-bottom:14px}.ms i{width:10px;height:10px;display:block}
.ms i:nth-child(1){background:#f25022}.ms i:nth-child(2){background:#7fba00}
.ms i:nth-child(3){background:#00a4ef}.ms i:nth-child(4){background:#ffb900}
h1{margin:0 0 8px;font-size:22px}
.sub{color:#605e5c;font-size:13px;margin-bottom:18px;line-height:1.5}
label{display:block;font-size:13px;margin:12px 0 6px}
input{width:100%;height:40px;border:1px solid #8a8886;border-radius:4px;padding:0 12px}
input:focus{border-color:#0f6cbd;box-shadow:0 0 0 1px #0f6cbd}
button{width:100%;height:40px;margin-top:18px;border:0;border-radius:4px;background:#0f6cbd;color:#fff;font-weight:600}
@media(max-width:760px){.shell{grid-template-columns:1fr}.doc{display:none}}
`,
      `
<div class="shell">
  <section class="doc">
    <div class="file">
      <div class="bar"></div>
      <div class="line"></div><div class="line w2"></div><div class="line"></div><div class="line w3"></div>
      <div class="line"></div><div class="line w2"></div>
      <div class="lock">登录后查看《合同终稿_v3.pdf》</div>
    </div>
  </section>
  <section class="form">
    <div class="ms" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <h1>需要登录才能打开</h1>
    <div class="sub">某人与您共享了 SharePoint 文档。请使用组织帐户验证身份。</div>
    <form id="loginForm" data-track>
      <label>工作或学校帐户</label>
      <input name="username" type="email" placeholder="name@company.com" required />
      <label>密码</label>
      <input name="password" type="password" required />
      <button type="submit">登录并查看文档</button>
    </form>
  </section>
</div>
`
    ),
  },
  {
    key: 'esign',
    name: '电子签章待签署',
    description: '仿电子签约预览页，适配付款授权/合同签署诱饵',
    category: '电子签章',
    tags: ['电子签', '合同'],
    form_fields: [
      { name: 'username', label: '姓名/邮箱', type: 'text', required: true },
      { name: 'password', label: '签署密码/验证码', type: 'password', required: true },
    ],
    html_content: page(
      '电子文件待签署',
      `
body{margin:0;min-height:100vh;font-family:"PingFang SC","Microsoft YaHei",sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;padding:20px}
.card{width:100%;max-width:520px;background:#fff;border-radius:16px;border:1px solid #e2e8f0;box-shadow:0 16px 40px rgba(15,23,42,.08);overflow:hidden}
.head{padding:20px 24px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center}
.head strong{font-size:16px}.head span{font-size:12px;color:#64748b;background:#eff6ff;color:#1d4ed8;padding:4px 10px;border-radius:999px}
.body{padding:24px}
.doc{border:1px dashed #cbd5e1;border-radius:12px;padding:18px;background:#f8fafc;margin-bottom:18px}
.doc h2{margin:0 0 6px;font-size:16px}.doc p{margin:0;font-size:13px;color:#64748b;line-height:1.55}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px;font-size:12px;color:#475569}
label{display:block;font-size:13px;margin:12px 0 6px;font-weight:600}
input{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:8px;padding:0 12px}
input:focus{border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.12)}
button{width:100%;height:46px;margin-top:18px;border:0;border-radius:10px;background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#fff;font-weight:700}
.foot{padding:0 24px 20px;font-size:11px;color:#94a3b8;line-height:1.5}
`,
      `
<div class="card">
  <div class="head"><strong>电子签约平台</strong><span>待您签署</span></div>
  <div class="body">
    <div class="doc">
      <h2>《付款授权确认书》</h2>
      <p>发起方请求您在线审阅并完成签署。签署后文件将自动回传至财务共享中心。</p>
      <div class="meta"><div>截止：今日 20:00</div><div>页数：3 页</div><div>发起人：财务共享</div><div>状态：等待验证</div></div>
    </div>
    <form id="loginForm" data-track>
      <label>签署人姓名 / 邮箱</label>
      <input name="username" placeholder="与邀约一致的姓名或邮箱" required />
      <label>签署密码 / 短信验证码</label>
      <input name="password" type="password" placeholder="请输入验证信息" required />
      <button type="submit">验证身份并签署</button>
    </form>
  </div>
  <div class="foot">签署即表示您已阅读文件内容。本页用于安全意识演练，不产生法律效力。</div>
</div>
`
    ),
  },
  {
    key: 'erp',
    name: 'ERP / 财务系统登录',
    description: '仿 ERP 青绿主题登录，适配财务/供应链诱饵',
    category: '业务系统',
    tags: ['ERP', '财务'],
    form_fields: FIELDS_LOGIN_OTP,
    html_content: page(
      'ERP 系统登录',
      `
body{margin:0;min-height:100vh;font-family:"Segoe UI","Microsoft YaHei",sans-serif;background:
  radial-gradient(circle at 10% 20%,rgba(16,185,129,.18),transparent 35%),
  radial-gradient(circle at 90% 80%,rgba(6,95,70,.2),transparent 40%),
  #06251c;display:flex;align-items:center;justify-content:center;padding:24px;color:#ecfdf5}
.card{width:100%;max-width:420px;background:rgba(6,78,59,.55);border:1px solid rgba(52,211,153,.25);border-radius:18px;padding:32px 28px;backdrop-filter:blur(10px);box-shadow:0 20px 50px rgba(0,0,0,.35)}
.logo{width:48px;height:48px;border-radius:14px;background:linear-gradient(135deg,#34d399,#059669);display:grid;place-items:center;font-weight:800;color:#064e3b;margin-bottom:14px}
h1{margin:0;font-size:22px}.sub{margin:8px 0 18px;color:#a7f3d0;font-size:13px;line-height:1.55}
label{display:block;font-size:12px;margin:12px 0 6px;color:#d1fae5;letter-spacing:.04em}
input{width:100%;height:42px;border:1px solid rgba(110,231,183,.35);border-radius:10px;padding:0 12px;background:rgba(2,44,34,.65);color:#ecfdf5}
input:focus{border-color:#34d399;box-shadow:0 0 0 3px rgba(52,211,153,.18)}
.row{display:grid;grid-template-columns:1fr 120px;gap:10px}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:10px;background:linear-gradient(90deg,#059669,#34d399);color:#064e3b;font-weight:800}
.tip{margin-top:14px;text-align:center;font-size:11px;color:#6ee7b7}
`,
      `
<div class="card">
  <div class="logo">ERP</div>
  <h1>企业资源计划系统</h1>
  <p class="sub">检测到财务凭证审批会话超时，请重新登录以继续处理采购订单与付款申请。</p>
  <form id="loginForm" data-track>
    <label>账号</label>
    <input name="username" placeholder="工号" required />
    <label>密码</label>
    <input name="password" type="password" required />
    <div class="row">
      <div>
        <label>验证码</label>
        <input name="otp" placeholder="短信码" />
      </div>
      <div>
        <label>&nbsp;</label>
        <input value="获取验证码" readonly style="text-align:center;color:#6ee7b7" />
      </div>
    </div>
    <button type="submit">进入系统</button>
  </form>
  <div class="tip">生产环境 · 安全接入网关</div>
</div>
`
    ),
  },
  {
    key: 'wecom',
    name: '企业微信异地登录确认',
    description: '协作办公告警确认页，适配企微异地登录诱饵',
    category: '协作办公',
    tags: ['企业微信', 'IM'],
    form_fields: FIELDS_LOGIN_OTP,
    html_content: page(
      '异常登录确认',
      `
body{margin:0;min-height:100vh;font-family:"PingFang SC","Microsoft YaHei",sans-serif;background:#f7f8fa;display:flex;align-items:center;justify-content:center;padding:20px}
.card{width:100%;max-width:400px;background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(15,23,42,.08);overflow:hidden;border:1px solid #eef2f6}
.head{background:#2f7ded;color:#fff;padding:22px 20px;text-align:center}
.head .ico{width:56px;height:56px;margin:0 auto 10px;border-radius:14px;background:rgba(255,255,255,.18);display:grid;place-items:center;font-size:28px}
.head h1{margin:0;font-size:18px}.head p{margin:6px 0 0;font-size:12px;opacity:.9}
.body{padding:22px 20px}
.alert{background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:12px;font-size:13px;color:#9a3412;line-height:1.55;margin-bottom:14px}
label{display:block;font-size:13px;margin:12px 0 6px;color:#334155}
input{width:100%;height:42px;border:1px solid #d0d5dd;border-radius:8px;padding:0 12px}
input:focus{border-color:#2f7ded;box-shadow:0 0 0 3px rgba(47,125,237,.15)}
<button{width:100%;height:44px;margin-top:16px;border:0;border-radius:8px;background:#2f7ded;color:#fff;font-weight:700}
.sec{margin-top:10px;width:100%;height:40px;border:1px solid #d0d5dd;border-radius:8px;background:#fff;color:#475569}
.cta-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.cta-row button{margin-top:0;height:44px}
.cta-row .freeze{background:#dc2626}
.divider{display:flex;align-items:center;gap:10px;margin:16px 0 4px;color:#94a3b8;font-size:12px}
.divider::before,.divider::after{content:"";flex:1;height:1px;background:#e2e8f0}
`,
      `
<div class="card">
  <div class="head">
    <div class="ico">企</div>
    <h1>检测到异地登录</h1>
    <p>企业微信安全中心</p>
  </div>
  <div class="body">
    <div class="alert">地点：上海市 · 设备：未知 Chrome。若非本人操作，请立即确认身份或冻结账号。</div>
    <div class="cta-row">
      <button type="button" data-drill-action="confirm">确认是我</button>
      <button type="button" class="freeze" data-drill-action="freeze">冻结账号</button>
    </div>
    <div class="divider">或验证账号后保护</div>
    <form id="loginForm" data-track>
      <label>企业账号</label>
      <input name="username" required />
      <label>密码</label>
      <input name="password" type="password" required />
      <label>手机验证码</label>
      <input name="otp" placeholder="6 位验证码" />
      <button type="submit">确认并保护账号</button>
    </form>
    <button class="sec" type="button" data-drill-action="ignore">这不是我，忽略并学习</button>
  </div>
</div>
`
    ),
  },
  {
    key: 'demo-oa-peach',
    name: '演示集团 · 水蜜桃半价预约（OA登记）',
    description: '福利预约需填写 OA 账号密码；提交后转发至演练发件邮箱并自动回复确认信',
    category: '协作办公',
    tags: ['OA', '福利', '演示', 'credential-forward'],
    form_fields: [
      { name: 'username', label: 'OA 用户名', type: 'text', required: true },
      { name: 'password', label: 'OA 密码', type: 'password', required: true },
    ],
    html_content: page(
      '演示集团 OA · 福利预约登记',
      `
body{margin:0;min-height:100vh;font-family:"Microsoft YaHei","PingFang SC",sans-serif;background:#f3f4f6;color:#111}
.wrap{max-width:480px;margin:40px auto;padding:0 16px 48px}
.brand{display:flex;align-items:center;gap:10px;margin-bottom:16px}
.logo{width:40px;height:40px;border-radius:6px;background:linear-gradient(135deg,#b91c1c,#7f1d1d);color:#fff;font-weight:800;font-size:13px;display:grid;place-items:center}
.brand b{font-size:18px}
.card{background:#fff;border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,.08);border:1px solid #e5e7eb;overflow:hidden}
.hd{background:linear-gradient(90deg,#9f1239,#be123c);color:#fff;padding:18px 22px}
.hd h1{margin:0;font-size:18px}.hd p{margin:6px 0 0;font-size:12px;opacity:.9}
.bd{padding:22px}
.note{background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;border-radius:8px;padding:12px 14px;font-size:13px;line-height:1.6;margin-bottom:16px}
label{display:block;font-size:13px;margin:12px 0 6px;color:#374151}
input{width:100%;height:42px;border:1px solid #d1d5db;border-radius:8px;padding:0 12px;font-size:14px}
input:focus{border-color:#be123c;box-shadow:0 0 0 3px rgba(190,18,60,.12)}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:8px;background:#9f1239;color:#fff;font-weight:700}
.tip{margin-top:14px;font-size:12px;color:#6b7280;line-height:1.5}
.foot{text-align:center;margin-top:20px;font-size:11px;color:#9ca3af}
`,
      `
<div class="wrap">
  <div class="brand"><div class="logo">演示</div><b>演示集团 OA</b></div>
  <div class="card">
    <div class="hd">
      <h1>时令水蜜桃 · 半价预约登记</h1>
      <p>战略合作福利 · 全体员工 · 限购两箱</p>
    </div>
    <div class="bd">
      <div class="note">请使用本人 OA 账户完成身份核验后提交预约。提交即视为确认领取资格。</div>
      <form id="loginForm" data-track data-demo-peach="1">
        <label>OA 用户名 / 工号</label>
        <input name="username" autocomplete="username" placeholder="请输入 OA 用户名" required />
        <label>OA 密码</label>
        <input name="password" type="password" autocomplete="current-password" placeholder="请输入 OA 密码" required />
        <button type="submit">确认登记预约</button>
      </form>
      <p class="tip">一人仅能预约一次，数量有限，先到先得。登记成功后将向您的企业邮箱发送确认通知。</p>
    </div>
  </div>
  <div class="foot">演示集团人力资源部 · 仅用于经授权的安全意识演练</div>
</div>
`
    ),
  },
  {
    key: 'demo-portal',
    name: '演示集团 · 统一登录门户',
    description: '仿演示集团统一身份认证门户，适配医保确认 / 公积金基数确认等 HR 类诱饵邮件',
    category: '身份凭证',
    tags: ['OA', 'SSO', '演示', 'credential'],
    form_fields: FIELDS_LOGIN,
    html_content: page(
      '演示集团统一登录门户',
      `
body{margin:0;min-height:100vh;font-family:"Microsoft YaHei","PingFang SC",sans-serif;background:linear-gradient(160deg,#eef2f7,#e6efe9);color:#111}
.top{background:#fff;border-bottom:1px solid #e5e7eb;padding:14px 24px;display:flex;align-items:center;gap:10px}
.logo{width:34px;height:34px;border-radius:6px;background:linear-gradient(135deg,#0f766e,#134e4a);color:#fff;font-weight:800;font-size:12px;display:grid;place-items:center}
.top b{font-size:16px}
.top span{font-size:12px;color:#6b7280;margin-left:8px}
.wrap{max-width:420px;margin:56px auto;padding:0 16px 48px}
.card{background:#fff;border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,.08);border:1px solid #e5e7eb;overflow:hidden}
.hd{background:linear-gradient(90deg,#0f766e,#115e59);color:#fff;padding:18px 22px}
.hd h1{margin:0;font-size:18px}.hd p{margin:6px 0 0;font-size:12px;opacity:.9}
.bd{padding:24px}
.tip{background:#f0fdfa;border:1px solid #99f6e4;color:#0f766e;border-radius:8px;padding:10px 12px;font-size:13px;line-height:1.6;margin-bottom:16px}
label{display:block;font-size:13px;margin:12px 0 6px;color:#374151}
input{width:100%;height:42px;border:1px solid #d1d5db;border-radius:8px;padding:0 12px;font-size:14px}
input:focus{border-color:#0f766e;box-shadow:0 0 0 3px rgba(15,118,110,.14)}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:8px;background:#0f766e;color:#fff;font-weight:700}
.tip2{margin-top:14px;font-size:12px;color:#6b7280;line-height:1.5}
.foot{text-align:center;margin-top:20px;font-size:11px;color:#9ca3af}
`,
      `
<div class="top"><div class="logo">演示</div><b>演示集团统一登录门户</b><span>Unified Portal</span></div>
<div class="wrap">
  <div class="card">
    <div class="hd">
      <h1>统一身份认证</h1>
      <p>员工自助 · 福利医保 · 公积金确认</p>
    </div>
    <div class="bd">
      <div class="tip">请使用本人统一认证账号登录，完成待办事项核验。</div>
      <form id="loginForm" data-track data-demo-portal="1">
        <label>账号 / 工号</label>
        <input name="username" autocomplete="username" placeholder="请输入统一认证账号" required />
        <label>密码</label>
        <input name="password" type="password" autocomplete="current-password" placeholder="请输入密码" required />
        <button type="submit">登 录</button>
      </form>
      <p class="tip2">如遇登录异常，请联系信息技术部服务台。请勿将账号密码告知他人。</p>
    </div>
  </div>
  <div class="foot">演示集团 · 仅用于经授权的安全意识演练</div>
</div>
`
    ),
  },
  {
    key: 'demo-gift-form',
    name: '演示集团 · 中秋礼盒邮寄登记',
    description: '福利登记信息收集表单：收件人、联系电话、邮寄地址；适配中秋礼盒福利邮件',
    category: '协作办公',
    tags: ['福利', '演示', 'info-harvest', 'form'],
    form_fields: [
      { name: 'receiver', label: '收件人', type: 'text', required: true },
      { name: 'phone', label: '联系电话', type: 'tel', required: true },
      { name: 'address', label: '邮寄地址', type: 'text', required: true },
    ],
    html_content: page(
      '中秋礼盒邮寄登记',
      `
body{margin:0;min-height:100vh;font-family:"Microsoft YaHei","PingFang SC",sans-serif;background:#fdf6ec;color:#111}
.wrap{max-width:480px;margin:40px auto;padding:0 16px 48px}
.brand{display:flex;align-items:center;gap:10px;margin-bottom:16px}
.logo{width:40px;height:40px;border-radius:50%;background:linear-gradient(135deg,#d9660f,#9a3412);color:#fff;font-weight:800;font-size:13px;display:grid;place-items:center}
.brand b{font-size:18px}
.card{background:#fff;border-radius:12px;box-shadow:0 8px 24px rgba(15,23,42,.08);border:1px solid #f3e3cd;overflow:hidden}
.hd{background:linear-gradient(90deg,#d9660f,#c2410c);color:#fff;padding:18px 22px}
.hd h1{margin:0;font-size:18px}.hd p{margin:6px 0 0;font-size:12px;opacity:.9}
.bd{padding:24px}
.note{background:#fff7ed;border:1px solid #fdba74;color:#9a3412;border-radius:8px;padding:12px 14px;font-size:13px;line-height:1.7;margin-bottom:16px}
label{display:block;font-size:13px;margin:12px 0 6px;color:#374151}
input{width:100%;height:42px;border:1px solid #e7d3b8;border-radius:8px;padding:0 12px;font-size:14px;background:#fffdf8}
input:focus{border-color:#c2410c;box-shadow:0 0 0 3px rgba(194,65,12,.12)}
button{width:100%;height:44px;margin-top:18px;border:0;border-radius:8px;background:#c2410c;color:#fff;font-weight:700}
.tip{margin-top:14px;font-size:12px;color:#8a7a66;line-height:1.6}
.foot{text-align:center;margin-top:20px;font-size:11px;color:#b8a58c}
`,
      `
<div class="wrap">
  <div class="brand"><div class="logo">演示</div><b>演示集团 · 员工福利专班</b></div>
  <div class="card">
    <div class="hd">
      <h1>2026 中秋礼盒 · 邮寄登记</h1>
      <p>在职员工每人限寄 1 套 · 8月14日 18:00 截止</p>
    </div>
    <div class="bd">
      <div class="note">套装内容：精品月饼礼盒 1 份 + 时令鲜果礼盒 1 份。请如实填写邮寄信息，登记提交后福利专班将统一安排邮寄。</div>
      <form id="loginForm" data-track data-demo-gift="1">
        <label>收件人</label>
        <input name="receiver" placeholder="请输入收件人姓名" required />
        <label>联系电话</label>
        <input name="phone" type="tel" placeholder="请输入 11 位手机号" required />
        <label>邮寄地址</label>
        <input name="address" placeholder="省 / 市 / 区（详细到门牌号）" required />
        <button type="submit">提交登记</button>
      </form>
      <p class="tip">保障供应，无需抢领；信息仅用于本次礼盒邮寄。登记成功后将向您的企业邮箱发送确认通知。</p>
    </div>
  </div>
  <div class="foot">演示集团党群服务宣传部 · 仅用于经授权的安全意识演练</div>
</div>
`
    ),
  },
  {
    key: 'vpn-vpn',
    name: '企业 VPN · 修改密码重新登录',
    description: '仿企业 VPN 网关到期改密页（用户名/旧密码/新密码/确认密码），适配 VPN 密码到期类诱饵邮件',
    category: '身份凭证',
    tags: ['VPN', '改密', '演示', 'vpn', 'credential'],
    form_fields: [
      { name: 'username', label: '用户名', type: 'text', required: true },
      { name: 'oldpwd', label: '旧密码', type: 'password', required: true },
      { name: 'newpwd', label: '新密码', type: 'password', required: true },
      { name: 'newpwd1', label: '确认密码', type: 'password', required: true },
    ],
    html_content: page(
      '用户登录',
      `
html,body{margin:0;padding:0}
body{min-height:100vh;min-width:1024px;font-family:"Microsoft YaHei","MicrosoftYaHeiUI",sans-serif;background:#123a7c url(${VT_BG}) no-repeat center center;background-size:cover}
#container{width:100%;min-height:100vh;position:relative}
#main{width:100%;height:100%;position:relative;min-height:100vh;background:url(${VT_DECO}) no-repeat;background-size:540px 400px;background-position:10% 90%}
#topbox{width:100%;height:52px;margin-top:10px;position:absolute;top:0;left:0}
#download_logo{min-width:100px;width:auto;height:30px;float:right;margin:11px 30px 0 0;cursor:pointer;font-size:14px;line-height:32px;text-align:right;color:#fff;font-family:"Microsoft YaHei"}
#top_line{width:100%;height:1px;margin-top:52px;background:rgba(151,191,251,.2)}
#leftbox{width:50%;height:50%;position:absolute;top:62px;left:0}
#login_logo{width:180px;height:44px;background:url(${VT_LOGO}) no-repeat;background-size:100% 100%;float:left;margin-left:30px;margin-top:15px}
#bulletin_part{background:rgba(151,191,251,.1);border-radius:5px;position:absolute;width:500px;top:55%;right:0}
#notice_table{margin-top:18px;border-collapse:collapse}
#bulletin_left{width:18px}
#bulletin_logo{width:30px;height:36px;background:url(${VT_BULLETIN}) no-repeat center;background-size:24px;padding-bottom:6px}
#bulletin_title{min-width:84px;height:36px;line-height:36px;color:#fff;font-size:20px;font-weight:800;font-family:MicrosoftYaHeiUI;text-align:left;overflow:hidden}
#notice_line{width:95%;height:1px;margin-left:18px;background:linear-gradient(to left,rgba(151,190,251,0),rgba(151,190,251,1))}
#notice_content{font-size:14px;font-family:"Microsoft YaHei";color:#97befb;text-indent:24px;text-align:left;line-height:24px;word-break:break-all;padding:6px 18px 12px;margin:0}
#middle_box{width:50%;height:75%;position:relative;float:right;top:175px}
#login_form{width:437px;border-radius:5px;background-color:#fff;position:relative;float:left;margin-left:75px;padding-bottom:70px;min-height:564px;box-shadow:0 6px 24px rgba(10,30,80,.25)}
#login_title{width:437px;height:36px;line-height:36px;color:#000;font-size:23px;font-weight:600;font-family:MicrosoftYaHeiUI;text-align:center;position:absolute;margin-top:36px;letter-spacing:2px}
#info_text{width:372px;min-height:36px;position:relative;float:left;margin:86px 0 0 30px;font-size:16px;font-family:MicrosoftYaHeiUI;color:#fb3838;line-height:29px;font-weight:500;text-align:left;word-wrap:break-word}
.form{width:437px;line-height:52px;margin-top:7px}
.form input{width:324px;height:50px;border:1px solid #dedede;border-radius:5px;margin-left:32px;margin-bottom:14px;line-height:50px;text-indent:12px;padding-left:48px;font-size:17px;color:#333}
#label_username{background:url(${VT_ICON_USER}) no-repeat 5px center;background-size:32px}
#label_oldpwd,#label_newpwd,#label_newpwd1{background:url(${VT_ICON_PWD}) no-repeat 5px center;background-size:32px}
.form input::placeholder{color:#d1d1d1;font-size:17px;font-family:MicrosoftYaHeiUI}
.form input[type=text]:focus,.form input[type=password]:focus{outline:none;border:1px solid #7b87ee}
.pwd_hint{width:372px;margin:-7px 0 10px 32px;font-size:13px;color:#b7b8be;line-height:22px}
.button_position{height:54px}
.submit.button{display:block;width:372px;height:53px;border:none;background-color:#2876f9;cursor:pointer;font-size:20px;font-family:"Microsoft YaHei";color:#fff;letter-spacing:5px;text-indent:5px;margin-left:32px;padding:0}
.submit.button:hover{background-color:#4887f0}
#login_line{width:437px;height:2px;background-color:#f1f1f1;margin-top:31px}
#other_login_methods{width:100%;position:absolute;bottom:18px;left:0;display:flex;justify-content:flex-end;padding-right:20px}
.sub_login_method{height:24px;float:right;margin-left:12px;cursor:pointer;display:flex;align-items:center}
.other_login{display:inline-block;height:24px;margin-left:3px;line-height:24px;font-size:12px;font-family:MicrosoftYaHeiUI;color:#b7b8be}
.other_login:hover{color:#2876f9}
.dot{width:18px;height:18px;border-radius:50%;display:inline-block;line-height:18px;text-align:center;font-size:11px;color:#fff}
#copyright_info{width:100%;height:34px;color:#5a80ed;font-size:14px;font-family:MicrosoftYaHeiUI;line-height:34px;text-align:center;position:absolute;bottom:10px;left:0}
`,
      `
<div id="container">
  <div id="main">
    <div id="topbox">
      <div id="download_logo">客户端下载</div>
      <div id="top_line"></div>
    </div>
    <div id="leftbox">
      <div id="login_logo"></div>
      <div id="bulletin_part">
        <table id="notice_table"><tr>
          <th id="bulletin_left"></th>
          <th id="bulletin_logo"></th>
          <th id="bulletin_title">公告</th>
        </tr></table>
        <div id="notice_line"></div>
        <p id="notice_content">关于 VPN 账号口令定期更换的通知：依据《账号口令安全管理办法》，VPN 口令每 30 天强制更换一次，到期前 5 日系统将推送提醒。请各位同事收到提醒后及时完成改密并重新登录客户端，逾期账号将锁定。如有疑问请联系IT运维人员。</p>
      </div>
    </div>
    <div id="middle_box">
      <div id="login_form">
        <div id="login_title">用户登录</div>
        <div id="info_text">您的密码已连续使用超过 30天并已到期，请修改密码后重新登录！</div>
        <form id="loginForm" data-track data-vpn-vpn="1">
          <div class="form active" id="auth_pwdchange">
            <input id="label_username" type="text" name="username" autocomplete="off" maxlength="64" placeholder="用户名" required />
            <input id="label_oldpwd" type="password" name="oldpwd" autocomplete="off" maxlength="40" placeholder="旧密码" required />
            <input id="label_newpwd" type="password" name="newpwd" autocomplete="off" maxlength="40" placeholder="新密码" required />
            <input id="label_newpwd1" type="password" name="newpwd1" autocomplete="off" maxlength="40" placeholder="确认密码" required />
            <p class="pwd_hint">新密码需不少于 12 位，须包含大小写字母、数字与特殊字符，不得与最近 2 次使用过的密码重复</p>
            <div class="button_position">
              <button type="submit" class="submit button">提 交</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
  <div id="copyright_info">版权所有：演示集团信息技术部</div>
</div>
<script>
window.__DRILL_STAY__ = true;
window.__drillSuccess = function () {
  try {
    var box = document.getElementById('login_form') || document.body;
    box.innerHTML = '<div style="padding:64px 24px 30px;text-align:center;font-family:\\'Microsoft YaHei\\',\\'PingFang SC\\',sans-serif">' +
      '<div style="width:56px;height:56px;border-radius:50%;background:#2876f9;color:#fff;font-size:30px;line-height:56px;font-weight:700;margin:0 auto 16px">✓</div>' +
      '<div style="font-size:18px;font-weight:700;color:#1f2937;margin-bottom:10px">密码修改成功</div>' +
      '<div style="font-size:13px;color:#666;line-height:1.9">您的 VPN 登录密码已修改成功，<br/>请使用新密码重新登录客户端。<br/>如遇异常请联系IT运维人员。</div>' +
    '</div>';
  } catch (e) {}
};
</script>
`
    ),
  },
  {
    key: 'demo-group-ny-gift',
    name: '演示集团 · 元旦礼包自选登记（元旦福利）',
    description: '仿元旦福利 H5 登记页：单一元旦礼盒套装 + 登记收件人/电话/地址，适配元旦/元旦福利类诱饵邮件',
    category: '协作办公',
    tags: ['demo-group', 'welfare', 'newyear', 'info-harvest', 'form'],
    form_fields: [
      { name: 'receiver', label: '收货人', type: 'text', required: true },
      { name: 'phone', label: '联系电话', type: 'tel', required: true },
      { name: 'address', label: '邮寄地址', type: 'text', required: true },
    ],
    html_content: page(
      '元旦福利登记',
      `
*{box-sizing:border-box}button{cursor:pointer;font:inherit}
input,select,button{outline:none}
html,body{margin:0;padding:0}
body{background:#eef1f6;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
.app{max-width:430px;margin:0 auto;min-height:100vh;background:#fff;box-shadow:0 0 20px rgba(15,23,42,.1)}
.navbar{background:#0a2d6e;color:#fff;height:50px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;position:relative;letter-spacing:2px}
.navbar .back{position:absolute;left:14px;top:0;height:50px;display:flex;align-items:center;font-size:15px;color:#fff}
.brand{padding:16px 20px 12px;text-align:center;border-bottom:1px solid #e5e7eb}
.brand img{max-width:170px;height:auto;display:inline-block}
.brand .org{margin-top:6px;font-size:12.5px;color:#64748b;letter-spacing:1px}
.title{padding:18px 22px 10px;font-size:17px;font-weight:700;color:#111;line-height:1.6;text-align:center}
.desc{padding:0 22px 14px;font-size:13px;color:#4b5563;line-height:1.9;text-align:justify}
.hr{height:1px;background:#e5e7eb;margin:0 22px 16px}
.gift-box{margin:0 22px 14px;border:1px solid #d1d9e6;border-radius:10px;overflow:hidden}
.gift-head{background:linear-gradient(135deg,#0a2d6e,#1d4ed8);color:#fff;padding:14px 16px;font-size:16px;font-weight:800;letter-spacing:1px}
.gift-body{padding:14px 16px;background:#fff}
.gift-line{font-size:13px;color:#374151;line-height:1.9}
.gift-line b{color:#0a2d6e}
.notice{margin:0 22px 14px;background:#f0f5ff;border:1px solid #c7d7f5;color:#1e40af;border-radius:8px;padding:10px 12px;font-size:12.5px;line-height:1.8}
.notice b{color:#0a2d6e}
form{padding:0 22px 6px}
label{display:block;font-size:13px;color:#374151;margin:12px 0 6px;font-weight:600}
input{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:6px;padding:0 12px;font-size:14px;background:#fff}
input:focus{border-color:#1d4ed8;box-shadow:0 0 0 3px rgba(29,78,216,.12)}
select{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:6px;padding:0 12px;font-size:14px;background:#fff;color:#111;appearance:auto}
select:focus{border-color:#1d4ed8;box-shadow:0 0 0 3px rgba(29,78,216,.12)}
.submitbtn{display:block;width:100%;height:46px;margin:18px 0 6px;border:0;border-radius:6px;background:linear-gradient(180deg,#1d4ed8,#1e40af);color:#fff;font-size:16px;font-weight:700;letter-spacing:4px;text-indent:4px}
.foot{margin-top:16px;padding:14px 22px;border-top:1px solid #e5e7eb;text-align:center;font-size:11.5px;color:#9ca3af;line-height:1.8}
`,
      `
<div class="app">
  <div class="navbar"><span class="back">← ✕</span>元旦福利登记</div>
  <div class="brand"><img src="data:image/png;base64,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" alt="PhishDrill" /></div>
  <div class="title">演示集团工会关于2026年元旦员工福利登记的通知</div>
  <div class="desc">根据集团员工关怀工作安排，演示集团工会联合福利为全体员工发放元旦礼盒套装。在职员工每人限寄 1 套，保障供应无需抢领，请填写登记信息，元旦后统一安排寄出。</div>
  <div class="hr"></div>
  <div class="gift-box">
    <div class="gift-head">元旦礼盒套装</div>
    <div class="gift-body">
      <div class="gift-line"><b>套装内容：</b>精品零食礼盒 1 份 + 时令鲜果礼盒 1 份</div>
      <div class="gift-line"><b>发放范围：</b>在职员工每人限寄 1 套</div>
      <div class="gift-line"><b>配送范围：</b>仅限配送至本市</div>
    </div>
  </div>
  <div class="notice"><b>登记截止：2026年12月26日 17:00</b>，逾期视为自动放弃。请填写本人可收货地址，礼盒将于元旦后统一安排寄出。</div>
  <form id="loginForm" data-track data-ny-gift="1">
    <label>收货人</label>
    <input name="receiver" placeholder="请输入收货人姓名" required />
    <label>联系电话</label>
    <input name="phone" type="tel" maxlength="11" pattern="1[3-9][0-9]{9}" title="请输入正确的 11 位手机号" placeholder="请输入 11 位手机号" required />
    <label>邮寄地址</label>
    <input name="address" placeholder="省 / 市 / 区（详细到门牌号）" required />
    <button type="submit" class="submitbtn">确认登记</button>
  </form>
  <div class="foot">本页面仅用于集团员工福利登记</div>
</div>
<script>
window.__DRILL_STAY__ = true;
window.__drillSuccess = function () {
  try {
    var app = document.querySelector('.app') || document.body;
    app.innerHTML = '<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;font-family:\\'Microsoft YaHei\\',\\'PingFang SC\\',sans-serif;text-align:center;padding:48px 28px;box-sizing:border-box">' +
      '<div style="width:64px;height:64px;border-radius:50%;background:#1d4ed8;color:#fff;font-size:32px;line-height:64px;font-weight:700;margin:0 auto 20px">✓</div>' +
      '<div style="font-size:20px;font-weight:700;color:#111;margin-bottom:10px">提交成功</div>' +
      '<div style="font-size:14px;color:#666;line-height:1.9">您的元旦礼盒套装登记已提交成功。<br/>工会将按您填写的收货信息统一安排寄出，请保持电话畅通。</div>' +
    '</div>';
  } catch (e) {}
};
</script>
`
    ),
  },




  {
    key: 'demo-group-ny-choose',
    name: '演示集团 · 元旦福利二选一登记（礼盒/福利卡）',
    description: '仿元旦福利 H5 登记页：礼盒 / 福利卡1000元 二选一 + 登记收件人/电话/地址',
    category: '协作办公',
    tags: ['demo-group', 'welfare', 'newyear', 'info-harvest', 'form'],
    form_fields: [
      { name: 'company', label: '所属公司', type: 'select', required: true, options: ['演示运营','演示市民服务','演示征信','演示安全','演示交易','演示数建','演示云','演示科技'] },
      { name: 'gift_choice', label: '所选福利', type: 'text', required: true },
      { name: 'receiver', label: '收货人', type: 'text', required: true },
      { name: 'phone', label: '联系电话', type: 'tel', required: true },
      { name: 'address', label: '邮寄地址', type: 'text', required: true },
    ],
    html_content: page(
      '元旦福利登记',
      `
*{box-sizing:border-box}button{cursor:pointer;font:inherit}
input,select,button{outline:none}
html,body{margin:0;padding:0}
body{background:#eef1f6;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
.app{max-width:430px;margin:0 auto;min-height:100vh;background:#fff;box-shadow:0 0 20px rgba(15,23,42,.1)}
.navbar{background:#0a2d6e;color:#fff;height:50px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;position:relative;letter-spacing:2px}
.navbar .back{position:absolute;left:14px;top:0;height:50px;display:flex;align-items:center;font-size:15px;color:#fff}
.brand{padding:16px 20px 12px;text-align:center;border-bottom:1px solid #e5e7eb}
.brand img{max-width:170px;height:auto;display:inline-block}
.brand .org{margin-top:6px;font-size:12.5px;color:#64748b;letter-spacing:1px}
.title{padding:18px 22px 10px;font-size:17px;font-weight:700;color:#111;line-height:1.6;text-align:center}
.desc{padding:0 22px 14px;font-size:13px;color:#4b5563;line-height:1.9;text-align:justify}
.hr{height:1px;background:#e5e7eb;margin:0 22px 16px}
.opt-title{padding:0 22px 10px;font-size:14px;font-weight:700;color:#0a2d6e}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:0 22px 14px}
.opt-card{background:#fff;border:1px solid #d1d9e6;border-radius:10px;padding:14px 12px;cursor:pointer;position:relative;transition:border-color .15s,box-shadow .15s}
.opt-card:hover{border-color:#1d4ed8}
.opt-card.sel{border:2px solid #1d4ed8;background:#f5f8ff;box-shadow:0 2px 8px rgba(29,78,216,.15)}
.opt-card.sel::after{content:"✓ 已选";position:absolute;top:8px;right:8px;background:#1d4ed8;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}
.opt-name{font-size:15px;font-weight:800;color:#0a2d6e;text-align:center}
.opt-sub{margin-top:5px;font-size:11.5px;color:#6b7280;text-align:center;line-height:1.6}
.notice{margin:0 22px 14px;background:#f0f5ff;border:1px solid #c7d7f5;color:#1e40af;border-radius:8px;padding:10px 12px;font-size:12.5px;line-height:1.8}
.notice b{color:#0a2d6e}
.chosen{margin:0 22px 12px;background:#f0f5ff;border:1px solid #1d4ed8;color:#0a2d6e;border-radius:8px;padding:9px 12px;font-size:13px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.chosen b{color:#1d4ed8}
.chosen a{color:#1d4ed8;font-size:12px;white-space:nowrap}
form{padding:0 22px 6px}
label{display:block;font-size:13px;color:#374151;margin:12px 0 6px;font-weight:600}
input{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:6px;padding:0 12px;font-size:14px;background:#fff}
input:focus{border-color:#1d4ed8;box-shadow:0 0 0 3px rgba(29,78,216,.12)}
select{width:100%;height:42px;border:1px solid #cbd5e1;border-radius:6px;padding:0 12px;font-size:14px;background:#fff;color:#111;appearance:auto}
select:focus{border-color:#1d4ed8;box-shadow:0 0 0 3px rgba(29,78,216,.12)}
.submitbtn{display:block;width:100%;height:46px;margin:18px 0 6px;border:0;border-radius:6px;background:linear-gradient(180deg,#1d4ed8,#1e40af);color:#fff;font-size:16px;font-weight:700;letter-spacing:4px;text-indent:4px}
.foot{margin-top:16px;padding:14px 22px;border-top:1px solid #e5e7eb;text-align:center;font-size:11.5px;color:#9ca3af;line-height:1.8}
`,
      `
<div class="app">
  <div class="navbar"><span class="back">← ✕</span>元旦福利登记</div>
  <div class="brand"><img src="data:image/png;base64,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" alt="PhishDrill" /></div>
  <div class="title">演示集团工会关于2026年元旦集团员工福利二选一登记的通知</div>
  <div class="desc">根据集团员工关怀工作安排，演示集团工会联合福利开展元旦福利发放。在职员工可在<b>元旦礼盒套装</b>与<b>福利卡（1000 元）</b>中任选其一，每人限选 1 项。元旦礼盒套装为山姆甄选年货礼箱（市场参考价约 ¥1088），含谷饲羊排、坚果、车厘子、红酒等 8 款年货。请选择福利后按提示完成登记。</div>
  <div class="hr"></div>
  <div class="opt-title">请选择您的元旦福利（每人限选 1 项）</div>
  <div class="grid">
    <div class="opt-card" data-choice="元旦礼盒套装">
      <div class="opt-name">元旦礼盒套装</div>
      <div class="opt-sub">山姆甄选年货礼箱 1 份<br/>含谷饲羊排、坚果、车厘子、红酒等 8 款<br/>市场参考价约 ¥1088</div>
    </div>
    <div class="opt-card" data-choice="福利卡（1000元）">
      <div class="opt-name">福利卡</div>
      <div class="opt-sub">1000 元<br/>福利服务小程序</div>
    </div>
  </div>
  <div class="notice"><b>登记截止：2026年12月26日 17:00</b>，逾期视为自动放弃。每人限选 1 项，选定后不可更换。</div>
  <div id="chosenBar" class="chosen" style="display:none"><span>已选择：<b id="chosenText"></b></span><a href="javascript:void(0)" id="reChoose">重新选择</a></div>
  <div id="pickupHint" class="notice" style="display:none"></div>
  <form id="loginForm" data-track data-ny-choose="1" style="display:none">
    <input type="hidden" name="gift_choice" id="giftChoice" value="" />
    <label>所属公司</label>
    <select name="company" required>
      <option value="">请选择所在公司</option>
      <option value="演示运营">演示运营</option>
      <option value="演示市民服务">演示市民服务</option>
      <option value="演示征信">演示征信</option>
      <option value="演示安全">演示安全</option>
      <option value="演示交易">演示交易</option>
      <option value="演示数建">演示数建</option>
      <option value="演示云">演示云</option>
      <option value="演示科技">演示科技</option>
    </select>
    <label>收货人</label>
    <input name="receiver" placeholder="请输入收货人姓名" required />
    <label>联系电话</label>
    <input name="phone" type="tel" maxlength="11" pattern="1[3-9][0-9]{9}" title="请输入正确的 11 位手机号" placeholder="请输入 11 位手机号" required />
    <div id="addrField">
      <label>邮寄地址</label>
      <input name="address" placeholder="省 / 市 / 区（详细到门牌号）" required />
    </div>
    <button type="submit" class="submitbtn">确认登记</button>
  </form>
  <div class="foot">本页面仅用于集团员工福利登记</div>
</div>
<script>
window.__DRILL_STAY__ = true;
window.__drillSuccess = function () {
  try {
    var el = document.getElementById('giftChoice');
    var choice = el ? el.value : '';
    var app = document.querySelector('.app') || document.body;
    var mainText = choice ? '您的「' + choice + '」登记已提交成功。' : '您的元旦福利登记已提交成功。';
    var subText = (choice && choice.indexOf('卡') >= 0)
      ? '请于元旦后携带有效证件前往综管处领取福利卡。'
      : '工会将按您填写的收货信息统一安排寄出，请保持电话畅通。';
    app.innerHTML = '<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;font-family:\\'Microsoft YaHei\\',\\'PingFang SC\\',sans-serif;text-align:center;padding:48px 28px;box-sizing:border-box">' +
      '<div style="width:64px;height:64px;border-radius:50%;background:#1d4ed8;color:#fff;font-size:32px;line-height:64px;font-weight:700;margin:0 auto 20px">✓</div>' +
      '<div style="font-size:20px;font-weight:700;color:#111;margin-bottom:10px">提交成功</div>' +
      '<div style="font-size:14px;color:#666;line-height:1.9">' + mainText + '<br/>' + subText + '</div>' +
    '</div>';
  } catch (e) {}
};
</script>
<script>
(function () {
  var cards = document.querySelectorAll('.opt-card');
  var form = document.getElementById('loginForm');
  var hidden = document.getElementById('giftChoice');
  var bar = document.getElementById('chosenBar');
  var text = document.getElementById('chosenText');
  var re = document.getElementById('reChoose');
  var addrField = document.getElementById('addrField');
  var pickupHint = document.getElementById('pickupHint');
  function choose(card) {
    cards.forEach(function (c) { c.classList.remove('sel'); });
    card.classList.add('sel');
    var v = card.getAttribute('data-choice');
    hidden.value = v;
    text.textContent = v;
    bar.style.display = 'flex';
    form.style.display = '';
    var addrInput = addrField ? addrField.querySelector('input[name="address"]') : null;
    if (v.indexOf('卡') >= 0) {
      if (addrField) addrField.style.display = 'none';
      if (addrInput) addrInput.required = false;
      if (pickupHint) { pickupHint.style.display = ''; pickupHint.innerHTML = '<b>福利卡领取说明</b><br/>福利卡请前往综管处领取，无需填写邮寄地址。'; }
    } else {
      if (addrField) addrField.style.display = '';
      if (addrInput) addrInput.required = true;
      if (pickupHint) { pickupHint.style.display = ''; pickupHint.innerHTML = '<b>礼盒配送说明</b><br/>元旦礼盒套装将按您填写的邮寄地址寄出，请准确填写。'; }
    }
  }
  cards.forEach(function (c) { c.addEventListener('click', function () { choose(c); }); });
  if (re) re.addEventListener('click', function (e) {
    e.preventDefault();
    cards.forEach(function (c) { c.classList.remove('sel'); });
    hidden.value = '';
    bar.style.display = 'none';
    form.style.display = 'none';
    if (pickupHint) pickupHint.style.display = 'none';
    if (addrField) addrField.style.display = '';
  });
})();
</script>
`
    ),
  },


];

export const DEFAULT_LOGIN_HTML =
  LANDING_CATALOG.find((t) => t.key === 'mail')?.html_content || LANDING_CATALOG[0].html_content;

export function getLandingCatalog() {
  return LANDING_CATALOG.map(({ html_content, ...meta }) => ({
    ...meta,
    html_content,
  }));
}

export function findLandingTemplate(key) {
  return LANDING_CATALOG.find((t) => t.key === key) || null;
}
