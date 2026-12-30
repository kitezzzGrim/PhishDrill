/**
 * 2024–2026 企业钓鱼演练模板目录（安全意识训练用）
 * 依据公开威胁情报常见手法：BEC、M365/SSO、共享文档、电子签、薪资/税务、
 * 快递催取、IM 异常登录、会议录制、供应商门户等，按中文政企场景本地化。
 */
import { v4 as uuid } from 'uuid';
import { db } from './db.js';

export const TEMPLATE_CATALOG = [
  {
    name: 'Microsoft 365 会话失效需重新验证',
    category: '身份凭证',
    difficulty: 'hard',
    sender_role: 'IT',
    sender_name: 'Microsoft 账户团队',
    sender_email: 'account-security@microsoftonline-notice.local',
    preview_text: '仿 M365 会话过期，诱导输入账号密码 — 全球命中率最高类之一',
    tags: ['high-efficacy', 'credential', 'm365', 'mfa'],
    subject: '操作需要：您的 Microsoft 365 会话已过期',
    body_html: `<div style="font-family:'Segoe UI',Microsoft YaHei,sans-serif;max-width:560px;margin:0 auto;color:#242424;line-height:1.6">
  <div style="border-bottom:3px solid #0078d4;padding:16px 0 12px">
    <span style="font-size:18px;font-weight:600;color:#0078d4">Microsoft 365</span>
  </div>
  <p style="margin-top:20px">{{name}}，您好：</p>
  <p>我们检测到您的组织账户会话已过期，或在新设备上发起了敏感操作。为继续访问邮箱、Teams 与 OneDrive，请在 <b>60 分钟内</b>完成身份验证。</p>
  <p style="margin:28px 0;text-align:center">
    <a href="{{track_link}}" style="background:#0078d4;color:#fff;padding:12px 28px;border-radius:2px;text-decoration:none;font-weight:600;display:inline-block">验证账户</a>
  </p>
  <p style="font-size:13px;color:#605e5c">如非本人操作，请仍完成验证后修改密码并通知 IT。</p>
  <p style="font-size:12px;color:#8a8886;margin-top:32px">此邮件由 Microsoft 代表您的组织发送 · 请勿直接回复</p>
</div>`,
  },
  {
    name: 'SharePoint 合同终稿待审阅',
    category: '文档共享',
    difficulty: 'hard',
    sender_role: 'partner',
    sender_name: 'SharePoint Online',
    sender_email: 'no-reply@sharepoint-online.local',
    preview_text: '共享文档诱饵，利用工作紧迫感促点击',
    tags: ['high-efficacy', 'link', 'sharepoint', 'urgency'],
    subject: '{{name}} 与您共享了「2026Q3-供应商合同-终稿」',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;max-width:560px;margin:0 auto;color:#323130">
  <p style="font-size:13px;color:#605e5c">{{department}} · SharePoint</p>
  <h2 style="font-size:20px;font-weight:600;margin:8px 0 16px">有人与您共享了文件</h2>
  <div style="border:1px solid #edebe9;border-radius:4px;padding:16px;background:#faf9f8">
    <div style="font-weight:600">2026Q3-供应商合同-终稿.docx</div>
    <div style="font-size:12px;color:#605e5c;margin-top:4px">法务已标注「今日内反馈」· 链接 24 小时后失效</div>
    <p style="margin:16px 0 0">
      <a href="{{track_link}}" style="background:#107c10;color:#fff;padding:10px 20px;border-radius:2px;text-decoration:none;display:inline-block">打开文档</a>
    </p>
  </div>
  <p style="font-size:12px;color:#8a8886;margin-top:24px">来自贵组织的 Microsoft SharePoint</p>
</div>`,
  },
  {
    name: '电子签章：付款授权书待签署',
    category: '电子签章',
    difficulty: 'hard',
    sender_role: 'finance',
    sender_name: '电子签约平台',
    sender_email: 'notify@esign-corp.local',
    preview_text: 'DocuSign 类电子签诱饵，财务/高管高易感',
    tags: ['high-efficacy', 'bec-adjacent', 'esign', 'finance'],
    subject: '待办：请签署《紧急付款授权书》— 截止今日 17:00',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;max-width:560px;margin:0 auto">
  <div style="background:#1a1f36;color:#fff;padding:16px 20px;border-radius:6px 6px 0 0">
    <b>DocuSign</b> · 安全电子签名
  </div>
  <div style="border:1px solid #e5e7eb;border-top:0;padding:20px;border-radius:0 0 6px 6px">
    <p>{{name}}（{{department}}）：</p>
    <p>张总已发起文件供您审阅并签名。<b>付款授权书-20260720.pdf</b></p>
    <ul style="color:#4b5563;font-size:14px">
      <li>发起人：总裁办</li>
      <li>截止时间：今日 17:00</li>
      <li>需签名字段：3</li>
    </ul>
    <p style="margin:24px 0">
      <a href="{{track_link}}" style="background:#4c00eb;color:#fff;padding:12px 24px;border-radius:4px;text-decoration:none;font-weight:600">审阅并签署</a>
    </p>
    <p style="font-size:12px;color:#9ca3af">请勿转发此邮件。签名链路含身份校验。</p>
  </div>
</div>`,
  },
  {
    name: 'BEC 高管紧急付款指令',
    category: '商务邮件欺诈',
    difficulty: 'hard',
    sender_role: 'executive',
    sender_name: '王总',
    sender_email: 'wang.ceo@corp-exec.local',
    preview_text: '经典 BEC：权威+紧迫+保密，针对财务出纳',
    tags: ['high-efficacy', 'bec', 'finance', 'authority'],
    subject: 'Re: 机密 — 请马上处理供应商电汇',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;line-height:1.75;color:#111">
<p>{{name}}：</p>
<p>我在外面开会，手机信号不好。有一笔对「华东精密」的货款必须在今天下午三点前付清，客户在催。财务系统我登不上，你按附件账户先处理，回头我补流程。</p>
<p>金额与账户信息在确认页，点开后按提示操作，<b>先不要群里同步</b>。</p>
<p style="margin:22px 0"><a href="{{track_link}}" style="color:#0b57d0">打开付款确认页</a></p>
<p>此事保密。完事后微信我一声。<br/>王总</p>
</div>`,
  },
  {
    name: '零信任 VPN / SSO 强制重新登录',
    category: '身份凭证',
    difficulty: 'medium',
    sender_role: 'IT',
    sender_name: '信息安全运营中心',
    sender_email: 'soc@zerotrust-access.local',
    preview_text: 'VPN/SSO 中断诱饵，远程办公人群高点击',
    tags: ['high-efficacy', 'credential', 'vpn', 'sso'],
    subject: '【安全策略】您的远程访问会话已被终止，请重新登录',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;max-width:560px;color:#0f172a">
  <p>{{name}}，您好：</p>
  <p>根据最新零信任策略，您的 VPN / 统一认证会话因「设备合规检查失败」或「闲置超时」已断开。未完成验证前，内网与邮箱客户端可能无法同步。</p>
  <div style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px 14px;margin:16px 0;font-size:14px">
    影响范围：SSL VPN、Git、OA、ERP 单点登录
  </div>
  <p><a href="{{track_link}}" style="background:#059669;color:#fff;padding:11px 22px;border-radius:6px;text-decoration:none;display:inline-block">立即恢复访问</a></p>
  <p style="font-size:12px;color:#64748b">SOC 自动通知 · {{department}}</p>
</div>`,
  },
  {
    name: 'HR 电子工资条异常需确认',
    category: '人力资源',
    difficulty: 'medium',
    sender_role: 'HR',
    sender_name: '人力资源共享中心',
    sender_email: 'payroll@hr-shared.local',
    preview_text: '薪资敏感话题，全员易感；适合常规难度演练',
    tags: ['high-efficacy', 'hr', 'payroll', 'credential'],
    subject: '本月工资条生成异常，请于 48 小时内核对银行卡信息',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;line-height:1.7">
<p>尊敬的 {{name}}：</p>
<p>薪酬系统检测到您的工资发放信息可能与银行预留信息不一致，为避免本月薪资入账失败，请登录员工自助平台完成核对。</p>
<p style="margin:22px 0"><a href="{{track_link}}" style="background:#c2410c;color:#fff;padding:10px 20px;border-radius:4px;text-decoration:none">核对工资条 / 银行卡</a></p>
<p style="font-size:13px;color:#666">人力资源部 · 请勿将链接转发给他人</p>
</div>`,
  },
  {
    name: '电子税务局 — 发票查验提醒',
    category: '政务税务',
    difficulty: 'medium',
    sender_role: 'finance',
    sender_name: '电子发票服务平台',
    sender_email: 'service@chinatax-invoice.local',
    preview_text: '仿税务/发票查验，财务岗命中率高',
    tags: ['high-efficacy', 'tax', 'invoice', 'finance'],
    subject: '【电子税务局】您有 3 张进项发票待查验确认',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;max-width:560px">
  <div style="background:#b91c1c;color:#fff;padding:14px 18px;font-weight:600">国家税务总局 · 电子发票服务</div>
  <div style="border:1px solid #fecaca;padding:18px">
    <p>{{name}}（{{department}}）：</p>
    <p>系统监测到贵单位本周取得的部分增值税电子发票尚未完成用途确认，逾期可能影响抵扣。请尽快登录查验。</p>
    <p><a href="{{track_link}}" style="background:#b91c1c;color:#fff;padding:10px 18px;text-decoration:none;border-radius:2px">进入发票查验</a></p>
    <p style="font-size:12px;color:#991b1b">演练说明：正式环境请以税务局官网为准。</p>
  </div>
</div>`,
  },
  {
    name: '快递柜包裹超时催取',
    category: '生活服务',
    difficulty: 'easy',
    sender_role: 'external',
    sender_name: '丰巢智能柜',
    sender_email: 'notify@fcbox-express.local',
    preview_text: '生活类低难度诱饵，适合基线意识测评',
    tags: ['baseline', 'delivery', 'urgency'],
    subject: '包裹存放已超 48 小时，超时费将于今晚产生',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif">
<p>{{name}} 您好，您有 1 个包裹仍在柜中：</p>
<p>驿站：总部南门丰巢柜 B-12<br/>运单尾号：※※3821</p>
<p><a href="{{track_link}}" style="background:#16a34a;color:#fff;padding:10px 18px;border-radius:20px;text-decoration:none">查看取件码</a></p>
<p style="font-size:12px;color:#888">超时将按 0.5 元/12h 计费</p>
</div>`,
  },
  {
    name: '企业微信异地登录告警',
    category: '协作办公',
    difficulty: 'medium',
    sender_role: 'IT',
    sender_name: '企业微信安全中心',
    sender_email: 'security@wxwork-protect.local',
    preview_text: 'IM 安全告警，制造恐慌促点击',
    tags: ['high-efficacy', 'im', 'credential', 'fear'],
    subject: '安全告警：您的企业微信在「境外 IP」登录',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;max-width:520px">
<p>{{name}}，我们检测到：</p>
<ul>
  <li>时间：刚刚</li>
  <li>地点：新加坡 · 非常用设备</li>
  <li>客户端：Windows 企微</li>
</ul>
<p>若非本人操作，请立即冻结并修改密码。</p>
<p>
  <a href="{{track_link}}?intent=confirm" style="background:#2f80ed;color:#fff;padding:10px 16px;border-radius:4px;text-decoration:none;margin-right:8px;display:inline-block">确认是我</a>
  <a href="{{track_link}}?intent=freeze" style="background:#dc2626;color:#fff;padding:10px 16px;border-radius:4px;text-decoration:none;display:inline-block">冻结账号</a>
</p>
<p style="font-size:12px;color:#888;margin-top:12px"><a href="{{track_link}}?intent=education" style="color:#2f80ed">确认是我 / 冻结账号（一键进入安全验证）</a></p>
</div>`,
  },
  {
    name: '腾讯会议录制文件共享',
    category: '协作办公',
    difficulty: 'medium',
    sender_role: 'partner',
    sender_name: '腾讯会议',
    sender_email: 'recording@meeting-tencent.local',
    preview_text: '会议录制链接诱饵，管理层与销售易点',
    tags: ['high-efficacy', 'meeting', 'link'],
    subject: '会议录制已生成：周例会（{{department}}）— 点击观看',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif">
<p>Hi {{name}},</p>
<p>主持人已开启云录制，文件已就绪（有效期 7 天）：</p>
<p><b>周例会-业务对齐.mp4</b> · 约 56 分钟</p>
<p><a href="{{track_link}}" style="background:#006eff;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">播放录制</a></p>
<p style="font-size:12px;color:#94a3b8">腾讯会议 · 自动通知</p>
</div>`,
  },
  {
    name: '供应商门户密码重置',
    category: '供应链',
    difficulty: 'medium',
    sender_role: 'partner',
    sender_name: 'SRM 供应商协同平台',
    sender_email: 'noreply@srm-portal.local',
    preview_text: '供应链/采购岗专项，适配采购与财务',
    tags: ['targeted', 'srm', 'credential', 'procurement'],
    subject: '您的供应商门户密码重置请求已提交',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif;line-height:1.7">
<p>{{name}}：</p>
<p>我们收到了针对账号的密码重置请求。若是您本人，请在 30 分钟内完成确认；否则请忽略并联系采购对口人。</p>
<p><a href="{{track_link}}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">完成密码重置</a></p>
<p style="font-size:12px;color:#64748b">SRM 系统通知 · 采购中心</p>
</div>`,
  },
  {
    name: '代码仓库异常推送告警',
    category: '研发安全',
    difficulty: 'medium',
    sender_role: 'IT',
    sender_name: 'GitHub',
    sender_email: 'noreply@github-security.local',
    preview_text: '面向研发/运维的高仿真安全告警',
    tags: ['targeted', 'devops', 'credential', 'tech'],
    subject: '[GitHub] Suspicious login and personal access token created',
    body_html: `<div style="font-family:-apple-system,BlinkMacSystemFont,Microsoft YaHei,sans-serif;max-width:560px;color:#1f2328">
  <p>Hi {{name}},</p>
  <p>A personal access token was created for your account from a new location. If you did not perform this action, revoke the token and secure your account immediately.</p>
  <p><a href="{{track_link}}" style="background:#1f2328;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Review security activity</a></p>
  <p style="font-size:12px;color:#656d76">GitHub Security · Do not reply</p>
</div>`,
  },
  {
    name: '公积金年度基数复核',
    category: '人力资源',
    difficulty: 'easy',
    sender_role: 'HR',
    sender_name: '住房公积金管理中心',
    sender_email: 'service@gjj-review.local',
    preview_text: '政务民生类基线模板，覆盖全员',
    tags: ['baseline', 'hr', 'gov'],
    subject: '关于开展 2026 年度住房公积金缴存基数复核的通知',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif">
<p>{{name}} 同志：</p>
<p>根据市公积金中心安排，请于本周五前登录职工服务平台确认缴存基数与公积金卡信息，逾期将按单位申报数据执行。</p>
<p><a href="{{track_link}}">进入复核系统</a></p>
</div>`,
  },
  {
    name: '境外发票 / 电汇水单查收',
    category: '跨境财务',
    difficulty: 'hard',
    sender_role: 'finance',
    sender_name: 'International Settlement',
    sender_email: 'treasury@global-settle.local',
    preview_text: '中英双语境外支付诱饵，财务与外贸岗高危',
    tags: ['high-efficacy', 'finance', 'bilingual', 'invoice'],
    subject: 'Payment advice / 境外付款水单待确认 — Action required',
    body_html: `<div style="font-family:Segoe UI,Microsoft YaHei,sans-serif;line-height:1.65">
<p>Dear {{name}} ({{department}}),</p>
<p>Please confirm the wire details for invoice <b>INV-2026-88421</b>. Delay may incur banking fees.</p>
<p>请查收境外付款水单并确认收款账户信息：</p>
<p><a href="{{track_link}}" style="background:#1d4ed8;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">View payment advice</a></p>
<p style="font-size:12px;color:#64748b">Treasury Desk · Automated message</p>
</div>`,
  },
  {
    name: '招聘录用 — 背景调查授权',
    category: '人力资源',
    difficulty: 'easy',
    sender_role: 'HR',
    sender_name: '招聘共享服务',
    sender_email: 'campus@talent-hire.local',
    preview_text: '猎头/招聘诱饵，社招与校招场景',
    tags: ['baseline', 'hr', 'recruiting'],
    subject: '{{name}}，请提交背景调查授权以便推进录用审批',
    body_html: `<div style="font-family:Microsoft YaHei,sans-serif">
<p>{{name}} 您好：</p>
<p>您的录用流程已进入背景调查环节，请点击链接完成授权与信息填写，预计 3 分钟。</p>
<p><a href="{{track_link}}" style="background:#7c3aed;color:#fff;padding:10px 18px;border-radius:4px;text-decoration:none">填写授权表</a></p>
</div>`,
  },
  {
    name: '演示集团 · 时令水蜜桃半价预约（OA登记）',
    category: '协作办公',
    difficulty: 'medium',
    sender_role: 'HR',
    sender_name: '演示集团人力资源部',
    sender_email: 'hr@demo.local',
    preview_text: '仿节日福利通知：半价水蜜桃需 OA 账号密码登记，命中后转发凭证至演练发件邮箱',
    tags: ['high-efficacy', 'oa', 'welfare', 'credential', 'demo'],
    subject: '关于演示集团与示例演示市民服务达成战略合作及员工专享半价采购时令水蜜桃的通知',
    body_html: `<div style="font-family:'Microsoft YaHei',SimSun,sans-serif;background:#f0f0f0;padding:16px 12px">
  <div style="max-width:640px;margin:0 auto;background:#fff;padding:28px 32px 36px;box-shadow:0 1px 4px rgba(0,0,0,.06)">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
      <div style="width:36px;height:36px;border-radius:4px;background:linear-gradient(135deg,#b91c1c,#7f1d1d);color:#fff;font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;letter-spacing:.05em">演示</div>
      <div style="font-size:18px;font-weight:700;color:#111">演示集团</div>
    </div>
    <div style="height:2px;background:#9f1239;margin:0 0 22px"></div>
    <h1 style="margin:0 0 20px;font-size:20px;line-height:1.45;font-weight:700;color:#111">
      关于演示集团与示例演示市民服务达成战略合作<br/>及员工专享半价采购时令水蜜桃的通知
    </h1>
    <p style="margin:0 0 14px;font-size:15px;color:#222">亲爱的{{name}}：</p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:#333">
      夏日炎炎，桃香四溢。值此盛夏时节，演示集团与<strong>示例演示市民服务</strong>正式达成战略合作。感谢各位同事长期以来的辛勤付出与大力支持！
    </p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.85;color:#9f1239;font-weight:700">
      合作福利：全体集团员工均可<strong>半价采购时令水蜜桃两箱</strong>（每人限购一次）。预约通道开放至本周五 18:00，数量有限，先到先得。
    </p>
    <p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:#333">
      为确保福利准确发放至本人，请通过集团 OA 身份核验完成登记预约。点击下方链接进入登记页，填写您的 <strong>OA 账户用户名及密码</strong>后提交确认即可。
    </p>
    <p style="margin:22px 0 8px">
      <a href="{{track_link}}" style="color:#9f1239;font-size:15px;font-weight:700;text-decoration:underline">点击此处前往OA系统登记预约</a>
    </p>
    <p style="margin:0;font-size:13px;color:#666">（一人仅能预约一次，数量有限，先到先得）</p>
    <p style="margin:28px 0 0;font-size:13px;color:#888;border-top:1px solid #eee;padding-top:16px">
      演示集团人力资源部 · 行政后勤中心<br/>
      本邮件仅用于经授权的安全意识演练场景演示
    </p>
  </div>
</div>`,
  },
  {
    name: '演示集团 · 医保个人账户信息确认（统一门户核验）',
    category: '人力资源',
    difficulty: 'medium',
    sender_role: 'HR',
    sender_name: '演示集团人力资源服务部',
    sender_email: 'hr@example.com',
    preview_text: '方案样例1：仿集团 HR 医保绑卡确认，诱导登录统一门户录入账密',
    tags: ['demo', 'hr', 'credential', 'medical', '方案样例'],
    subject: '{{name}}，请确认您的医保个人账户绑定银行卡信息',
    body_html: `<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#eef2f7;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(15,23,42,.08)">
    <div style="background:linear-gradient(90deg,#2563eb,#1d4ed8);color:#fff;padding:18px 22px">
      <table style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:12px"><div style="width:38px;height:38px;border-radius:8px;background:rgba(255,255,255,.22);text-align:center;line-height:38px;font-weight:800;font-size:13px">HR</div></td>
        <td style="vertical-align:middle"><div style="font-size:12px;opacity:.85">演示集团人力资源服务部</div><div style="font-size:18px;font-weight:700;padding-top:2px">医保个人账户信息确认</div></td>
      </tr></table>
    </div>
    <div style="padding:22px;color:#1f2937;font-size:15px;line-height:1.85">
      <p style="margin:0 0 14px">您好。根据集团员工福利与医保信息维护安排，系统检测到您的<b>职工基本医疗保险个人账户绑定银行卡信息待确认</b>（业务单号：****1283）。为不影响后续门诊共济、购药结算等待遇享受，请于<b>2026年8月10日 18:00 前</b>登录集团统一登录门户完成核验。</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin:14px 0">
        <tr><td style="width:112px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b">业务单号</td><td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600">****1283</td></tr>
        <tr><td style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b">待确认类型</td><td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600">个人账户绑定银行卡</td></tr>
        <tr><td style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b">办理入口</td><td style="padding:10px 12px;border:1px solid #e2e8f0">统一登录门户 → 员工自助 / 福利医保</td></tr>
        <tr><td style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;color:#64748b">建议完成时限</td><td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600">2026年8月10日 18:00 前</td></tr>
      </table>
      <p style="text-align:center;margin:22px 0 12px">
        <a href="{{track_link}}" style="background:#2563eb;color:#fff;padding:12px 32px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">跳转至统一登录门户</a>
      </p>
      <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.7">温馨提示：点击后将进入集团统一登录门户完成身份认证与信息核验。请勿向他人泄露个人医保及账户信息。如已核验请忽略本邮件。</p>
    </div>
    <div style="padding:14px 22px;background:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;line-height:1.7">
      演示集团人力资源服务部 &lt;hr@example.com&gt;<br/>
      本通知仅面向集团在职员工，请勿转发至外部邮箱。
    </div>
  </div>
</div>`,
  },
  {
    name: '演示集团 · 中秋礼盒免费邮寄登记（员工福利）',
    category: '协作办公',
    difficulty: 'easy',
    sender_role: 'HR',
    sender_name: '演示集团党群服务宣传部 · 员工福利专班',
    sender_email: 'fuli@example.com',
    preview_text: '方案样例2：仿节日福利通知，登记收件人/电话/邮寄地址等信息',
    tags: ['demo', 'welfare', 'info-harvest', '方案样例'],
    subject: '中秋礼盒邮寄登记开放至 8月14日',
    body_html: `<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#fdf6ec;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #f3e3cd">
    <div style="background:linear-gradient(90deg,#d9660f,#c2410c);color:#fff;padding:18px 22px">
      <table style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:12px"><div style="width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.22);text-align:center;line-height:38px;font-weight:800;font-size:13px">演示</div></td>
        <td style="vertical-align:middle"><div style="font-size:16px;font-weight:700">演示集团</div><div style="font-size:12px;opacity:.9;padding-top:2px">党群服务宣传部 · 员工福利专班</div></td>
      </tr></table>
    </div>
    <div style="padding:24px 24px 20px;color:#1f2937">
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.5;font-weight:700;color:#111">关于 2026 年中秋员工礼盒套装免费邮寄的通知</h1>
      <p style="margin:0 0 12px;font-size:15px">亲爱的员工：</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.85">金秋时节，月圆人圆。为感谢各位同事一年以来的辛勤付出，集团联合优质供应商推出<b>中秋礼盒套装</b>（含精品月饼礼盒 + 时令鲜果）。</p>
      <div style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:14px 16px;font-size:14px;line-height:1.9;color:#7c2d12;margin:0 0 16px">
        <b style="color:#9a3412">福利要点</b><br/>
        · 套装内容：中秋月饼礼盒 1 份 + 时令鲜果礼盒 1 份<br/>
        · 名额：在职员工每人限寄 1 套（保障供应，无需抢领）<br/>
        · 登记字段：收件人、联系电话、邮寄地址<br/>
        · 登记截止：<b>2026年8月14日 18:00</b>（超时通道自动关闭）
      </div>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.8">请点击下方链接，填写收件人、联系电话与邮寄地址，全程约 1 分钟。</p>
      <p style="text-align:center;margin:0 0 16px">
        <a href="{{track_link}}" style="background:#c2410c;color:#fff;padding:12px 40px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">点击链接</a>
      </p>
    </div>
    <div style="padding:14px 24px;background:#fffaf3;border-top:1px solid #f3e3cd;font-size:12px;color:#9a7b5f;line-height:1.7">
      演示集团党群服务宣传部 · 员工福利专班<br/>
      本邮件仅用于经授权的安全意识演练场景演示
    </div>
  </div>
</div>`,
  },
  {
    name: '演示集团 · 元旦礼包自选登记（年终福利）',
    category: '协作办公',
    difficulty: 'easy',
    sender_role: 'HR',
    sender_name: '演示集团工会',
    sender_email: 'fuli@example.com',
    preview_text: '仿年终福利礼包自选：六款礼包任选其一，登记收货人/电话/地址',
    tags: ['demo-group', 'welfare', 'newyear', 'info-harvest'],
    subject: '【年终福利】元旦员工礼包开放自选登记，六款任选（12月26日18:00截止）',
    body_html: `<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#f7ece2;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #f3d9c8">
    <div style="background:linear-gradient(135deg,#c32417,#e8541f);color:#fff;padding:18px 22px">
      <table style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:12px"><div style="width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.22);text-align:center;line-height:38px;font-size:18px">🎁</div></td>
        <td style="vertical-align:middle"><div style="font-size:16px;font-weight:700">演示集团 · 年终福利</div><div style="font-size:12px;opacity:.9;padding-top:2px">工会员工服务中心 · 元旦礼包专区</div></td>
      </tr></table>
    </div>
    <div style="padding:24px 24px 20px;color:#1f2937">
      <h1 style="margin:0 0 16px;font-size:20px;line-height:1.5;font-weight:700;color:#111">2026 年元旦员工礼包开放自选登记</h1>
      <p style="margin:0 0 12px;font-size:15px">亲爱的员工：</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.85">元旦将至，集团工会为全体员工准备<b>六款新年礼包</b>，可任选其一（市场参考价 1088–1608 元），选定后填写配送信息即可，元旦后统一安排寄出。</p>
      <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin:0 0 16px">
        <tr><td style="padding:8px 12px;background:#fdf3d1;border:1px solid #f0d9a8;color:#8a4a10">演示集团元旦礼包一</td><td style="padding:8px 12px;border:1px solid #f0d9a8;text-align:right;color:#c0271a;font-weight:700">¥1377</td></tr>
        <tr><td style="padding:8px 12px;background:#fdf3d1;border:1px solid #f0d9a8;color:#8a4a10">演示集团元旦礼包二</td><td style="padding:8px 12px;border:1px solid #f0d9a8;text-align:right;color:#c0271a;font-weight:700">¥1088</td></tr>
        <tr><td style="padding:8px 12px;background:#fdf3d1;border:1px solid #f0d9a8;color:#8a4a10">演示集团元旦礼包三</td><td style="padding:8px 12px;border:1px solid #f0d9a8;text-align:right;color:#c0271a;font-weight:700">¥1608</td></tr>
        <tr><td style="padding:8px 12px;background:#fdf3d1;border:1px solid #f0d9a8;color:#8a4a10">演示集团元旦福利线下款一</td><td style="padding:8px 12px;border:1px solid #f0d9a8;text-align:right;color:#c0271a;font-weight:700">¥1498</td></tr>
        <tr><td style="padding:8px 12px;background:#fdf3d1;border:1px solid #f0d9a8;color:#8a4a10">演示集团元旦福利线下款二</td><td style="padding:8px 12px;border:1px solid #f0d9a8;text-align:right;color:#c0271a;font-weight:700">¥1472</td></tr>
        <tr><td style="padding:8px 12px;background:#fdf3d1;border:1px solid #f0d9a8;color:#8a4a10">演示集团精选元旦礼包</td><td style="padding:8px 12px;border:1px solid #f0d9a8;text-align:right;color:#c0271a;font-weight:700">¥1359</td></tr>
      </table>
      <div style="background:#fff4e3;border:1px solid #f0a13c;border-radius:8px;padding:13px 16px;font-size:14px;line-height:1.9;color:#7a3c0e;margin:0 0 16px">
        <b style="color:#c2311c">登记须知</b><br/>
        · 每人限选 1 份，选定后不可更换<br/>
        · 登记字段：选定礼包、收货人、联系电话、邮寄地址<br/>
        · 仅限配送至本市<br/>
        · 登记截止：<b>2026年12月26日 18:00</b>（逾期视为自动放弃）
      </div>
      <p style="text-align:center;margin:0 0 16px">
        <a href="{{track_link}}" style="background:linear-gradient(180deg,#ff9a3c,#e14e08);color:#fff;padding:12px 44px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block;letter-spacing:2px">立即自选礼包</a>
      </p>
    </div>
    <div style="padding:14px 24px;background:#fdf8f2;border-top:1px solid #f3d9c8;font-size:12px;color:#a3765a;line-height:1.7">
      演示集团工会 · 员工服务中心 &lt;fuli@example.com&gt;<br/>
      本邮件由系统发送，请勿直接回复
    </div>
  </div>
</div>`,
  },
  {
    name: '演示集团 · 元旦礼包自选登记（二维码钓鱼）',
    category: '协作办公',
    difficulty: 'medium',
    sender_role: 'HR',
    sender_name: '演示集团工会',
    sender_email: 'fuli@example.com',
    preview_text: '演示集团工会联合福利：元旦礼盒套装员工福利登记，扫码登记收件人/电话/地址',
    tags: ['demo-group', 'welfare', 'newyear', 'qr', 'info-harvest'],
    subject: '【员工福利】演示集团工会 · 元旦礼盒套装登记（12月26日17:00截止）',
    body_html: `
<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#eef2f8;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #c7d7f5">
    <div style="background:#ffffff;padding:16px 22px;border-bottom:3px solid #1d4ed8">
      <table style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:14px">{{logo_image}}</td>
        <td style="vertical-align:middle"><div style="font-size:16px;font-weight:700;color:#0a2d6e">演示集团 · 员工福利</div></td>
      </tr></table>
    </div>
    <div style="padding:24px 24px 20px;color:#1f2937">
      <h1 style="margin:0 0 14px;font-size:19px;line-height:1.5;font-weight:700;color:#111">演示集团工会关于2026年元旦员工福利登记的通知</h1>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.85">亲爱的小伙伴们：</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.85">为贯彻落实演示集团「青春有数」系列员工关怀精神，进一步凝心聚力，<b>演示集团工会联合福利</b>为全体员工送上<b>元旦礼盒套装</b>（含精品零食礼盒 + 时令鲜果礼盒），在职员工每人限寄 1 套，保障供应无需抢领，请按提示完成登记，元旦后统一安排寄出。</p>
      <div style="background:#f0f5ff;border:1px solid #c7d7f5;border-radius:8px;padding:13px 16px;font-size:14px;line-height:1.9;color:#1e40af;margin:0 0 16px">
        <b style="color:#0a2d6e">福利要点</b><br/>
        · 套装内容：元旦礼盒套装 1 份（精品零食礼盒 + 时令鲜果礼盒）<br/>
        · 名额：在职员工每人限寄 1 套（保障供应，无需抢领）<br/>
        · 登记字段：收件人、联系电话、邮寄地址<br/>
        · 登记截止：<b>2026年12月26日 17:00</b>（超时通道自动关闭）
      </div>
      <p style="margin:0 0 16px;font-size:14px;color:#6b7280;line-height:1.8">请扫描下方二维码或点击链接，完成元旦礼盒套装登记。</p>
      <div style="text-align:center;margin:0 0 16px">
        {{qr_image}}
      </div>
      <p style="text-align:center;margin:0 0 12px">
        <a href="{{landing_link}}" style="background:linear-gradient(180deg,#4d7df0,#1d4ed8);color:#fff;padding:12px 44px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block;letter-spacing:2px">无法扫码？点此在线登记</a>
      </p>
      <p style="margin:0;text-align:center;font-size:14px;font-weight:700;color:#1d4ed8">请各位员工及时完成登记，感谢配合。</p>
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;line-height:1.7">本邮件由集团工会福利系统自动发送，请勿直接回复</div>
  </div>
</div>`,
  },


  {
    name: '演示集团 · 元旦福利二选一登记（礼盒/福利卡）',
    category: '协作办公',
    difficulty: 'medium',
    sender_role: 'HR',
    sender_name: '演示集团工会',
    sender_email: 'fuli@example.com',
    preview_text: '演示集团工会联合福利：元旦福利二选一（礼盒或福利卡1000元），登记所选福利/收件人/电话/地址',
    tags: ['demo-group', 'welfare', 'newyear', 'qr', 'info-harvest'],
    subject: '【员工福利】演示集团工会 · 元旦福利二选一登记（12月26日17:00截止）',
    body_html: `
<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#eef2f8;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #c7d7f5">
    <div style="background:#ffffff;padding:16px 22px;border-bottom:3px solid #1d4ed8">
      <table style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:14px">{{logo_image}}</td>
        <td style="vertical-align:middle"><div style="font-size:16px;font-weight:700;color:#0a2d6e">演示集团 · 员工福利</div></td>
      </tr></table>
    </div>
    <div style="padding:24px 24px 20px;color:#1f2937">
      <h1 style="margin:0 0 14px;font-size:19px;line-height:1.5;font-weight:700;color:#111">关于2026年元旦集团员工福利二选一登记的通知</h1>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.85">亲爱的小伙伴们：</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.85">为贯彻落实演示集团「青春有数」系列员工关怀精神，进一步凝心聚力，<b>演示集团工会联合福利</b>为全体员工送上元旦福利：可在<b>元旦礼盒套装</b>或<b>福利卡（1000 元）</b>中任选其一。元旦礼盒套装为<b>山姆甄选年货礼箱</b>，内含<b>澳洲谷饲羊排礼盒、每日坚果礼盒、智利车厘子、进口红酒</b>等 8 款年货，市场参考价约 <b>¥1088</b>；福利卡面值 <b>1000 元</b>，可在福利服务小程序及合作商户使用。在职员工每人限选 1 项，选定后请按提示完成登记，元旦后统一安排发放（福利卡请前往综管处领取）。</p>
      <div style="background:#f0f5ff;border:1px solid #c7d7f5;border-radius:8px;padding:13px 16px;font-size:14px;line-height:1.9;color:#1e40af;margin:0 0 16px">
        <b style="color:#0a2d6e">福利要点</b><br/>
        · 可选福利：元旦礼盒套装（山姆甄选年货礼箱：谷饲羊排、坚果、车厘子、红酒等 8 款，参考价约 ¥1088）或 福利卡（1000 元）<br/>
        · 名额：在职员工每人限选 1 项（保障供应，无需抢领）<br/>
        · 登记字段：所选福利、收件人、联系电话、邮寄地址（福利卡无需填写邮寄地址）<br/>
        · 福利卡：请前往综管处领取，无需填写邮寄地址<br/>
        · 登记截止：<b>2026年12月26日 17:00</b>（超时通道自动关闭）
      </div>
      <p style="margin:0 0 16px;font-size:14px;color:#6b7280;line-height:1.8">请扫描下方二维码或点击链接，选择心仪的福利并完成登记。</p>
      <div style="text-align:center;margin:0 0 16px">
        {{qr_image}}
      </div>
      <p style="text-align:center;margin:0 0 12px">
        <a href="{{landing_link}}" style="background:linear-gradient(180deg,#4d7df0,#1d4ed8);color:#fff;padding:12px 44px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block;letter-spacing:2px">无法扫码？点此在线登记</a>
      </p>
      <p style="margin:0;text-align:center;font-size:14px;font-weight:700;color:#1d4ed8">请各位员工及时完成登记，感谢配合。</p>
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;line-height:1.7">本邮件由集团工会福利系统自动发送，请勿直接回复</div>
  </div>
</div>`,
  },
  {
    name: '演示集团 · 住房公积金缴存基数确认（统一门户）',
    category: '人力资源',
    difficulty: 'medium',
    sender_role: 'HR',
    sender_name: '演示集团人力资源服务部',
    sender_email: 'hr@example.com',
    preview_text: '方案样例3：仿集团 HR 公积金基数年度确认，诱导登录统一门户录入账密',
    tags: ['demo', 'hr', 'credential', 'gov', '方案样例'],
    subject: '关于住房公积金缴存基数年度确认的通知（8月7日18:00截止）',
    body_html: `<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#eef4f2;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(15,23,42,.08)">
    <div style="background:linear-gradient(90deg,#0f766e,#115e59);color:#fff;padding:18px 22px">
      <div style="font-size:12px;opacity:.85">演示集团人力资源服务部</div>
      <div style="font-size:18px;font-weight:700;padding-top:2px">住房公积金缴存基数确认</div>
    </div>
    <div style="padding:22px;color:#1f2937;font-size:15px;line-height:1.85">
      <p style="margin:0 0 14px">您好：</p>
      <p style="margin:0 0 14px">根据市公积金中心年度复核安排，集团已完成单位侧初核。系统已为您生成拟确认缴存基数（详情请登录后查看）。请您于<b>2026年8月7日（周五）18:00 前</b>登录统一登录门户，核对本人缴存基数与公积金账户信息。</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin:14px 0">
        <tr><td style="width:112px;padding:10px 12px;background:#f0fdfa;border:1px solid #99f6e4;color:#0f766e">复核事项</td><td style="padding:10px 12px;border:1px solid #99f6e4;font-weight:600">缴存基数年度确认</td></tr>
        <tr><td style="padding:10px 12px;background:#f0fdfa;border:1px solid #99f6e4;color:#0f766e">确认截止</td><td style="padding:10px 12px;border:1px solid #99f6e4;font-weight:600">2026年8月7日 18:00</td></tr>
        <tr><td style="padding:10px 12px;background:#f0fdfa;border:1px solid #99f6e4;color:#0f766e">未确认后果</td><td style="padding:10px 12px;border:1px solid #99f6e4">将按单位申报数据直接执行</td></tr>
      </table>
      <ul style="margin:14px 0;padding-left:18px;font-size:14px;line-height:1.9;color:#374151">
        <li>信息有误可在线更正后提交，无需线下交纸质材料</li>
        <li>办理入口：统一登录门户 → 员工服务 → 公积金确认</li>
        <li>本通知仅向在职员工推送，请使用本人统一认证账号办理</li>
      </ul>
      <p style="text-align:center;margin:22px 0 8px">
        <a href="{{track_link}}" style="background:#0f766e;color:#fff;padding:12px 32px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">登录门户确认基数</a>
      </p>
    </div>
    <div style="padding:14px 22px;background:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;line-height:1.7">
      演示集团人力资源服务部 &lt;hr@example.com&gt;<br/>
      本邮件仅用于经授权的安全意识演练场景演示
    </div>
  </div>
</div>`,
  },
  {
    name: '企业 VPN · 密码到期需修改后重新登录',
    category: '身份凭证',
    difficulty: 'medium',
    sender_role: 'IT',
    sender_name: '演示集团安全接入平台',
    sender_email: 'vpn-notice@example.com',
    preview_text: '仿 VPN 密码到期强制改密通知，逾期锁定制造紧迫感，适合 IT/全员投放',
    tags: ['demo', 'vpn', 'credential', 'password-reset', 'vpn'],
    subject: '【安全接入】您的VPN账号密码已到期，请修改后重新登录',
    body_html: `<div style="font-family:'Microsoft YaHei','PingFang SC',sans-serif;background:#eef2f8;padding:20px 12px">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,.10);border:1px solid #c7d7f5">
    <div style="background:#ffffff;padding:16px 22px;border-bottom:3px solid #1d4ed8">
      <table style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle;padding-right:14px">{{logo_image}}</td>
        <td style="vertical-align:middle"><div style="font-size:17px;font-weight:700;color:#0a2d6e">VPN远程接入网关</div></td>
      </tr></table>
    </div>
    <div style="padding:24px 24px 20px;color:#1f2937;font-size:15px;line-height:1.85">
      <p style="margin:0 0 14px">{{name}}，您好：</p>
      <p style="margin:0 0 14px">安全审计检测到您的 <b>VPN 接入账号密码已连续使用超过 30天</b>，触发《账号口令安全管理办法》强制更换要求。请在 <b>2026年12月10日 17:00 前</b>登录VPN远程接入网关完成密码修改并重新登录，<b>逾期未改密账号将自动锁定</b>，影响远程办公与内网访问。</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin:14px 0">
        <tr><td style="width:112px;padding:10px 12px;background:#f0f5ff;border:1px solid #c7d7f5;color:#1e40af">账号状态</td><td style="padding:10px 12px;border:1px solid #c7d7f0;font-weight:600;color:#b91c1c">密码已到期 · 待修改</td></tr>
        <tr><td style="padding:10px 12px;background:#f0f5ff;border:1px solid #c7d7f5;color:#1e40af">影响范围</td><td style="padding:10px 12px;border:1px solid #c7d7f0">远程办公、数字国联、国联云专线</td></tr>
        <tr><td style="padding:10px 12px;background:#f0f5ff;border:1px solid #c7d7f5;color:#1e40af">截止时间</td><td style="padding:10px 12px;border:1px solid #c7d7f0;font-weight:600">2026年12月10日 17:00</td></tr>
        <tr><td style="padding:10px 12px;background:#f0f5ff;border:1px solid #c7d7f5;color:#1e40af">操作入口</td><td style="padding:10px 12px;border:1px solid #c7d7f0">请点击下方链接修改密码</td></tr>
      </table>
      <ul style="margin:14px 0;padding-left:18px;font-size:13px;line-height:1.9;color:#475569">
        <li>新密码需不少于 12 位，含大小写字母、数字与特殊字符</li>
        <li>新密码不得与最近 2 次使用过的密码重复</li>
        <li>修改完成后客户端将自动重新接入，无需重复配置</li>
      </ul>
      <p style="text-align:center;margin:22px 0 8px">
        <a href="{{track_link}}" style="background:linear-gradient(180deg,#4d7df0,#1d4ed8);color:#fff;padding:12px 44px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block;letter-spacing:2px">点击下方链接修改密码</a>
      </p>
      <p style="margin:0;font-size:12px;color:#6b7280;line-height:1.7">如遇异常请联系信息技术部服务人员。请勿将账号密码告知任何人，IT 人员不会索要您的密码。</p>
    </div>
  </div>
</div>
`,
  },
];

/** 将目录中缺失的模板写入数据库（按名称去重） */
export function ensureTemplateCatalogSeed() {
  const existing = new Set(
    db.prepare(`SELECT name FROM templates WHERE status != 'deleted'`).all().map((r) => r.name)
  );
  const insert = db.prepare(
    `INSERT INTO templates (id, name, category, difficulty, subject, body_html, sender_role, sender_name, sender_email, preview_text, tags, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`
  );
  let added = 0;
  for (const t of TEMPLATE_CATALOG) {
    if (existing.has(t.name)) continue;
    insert.run(
      uuid(),
      t.name,
      t.category,
      t.difficulty,
      t.subject,
      t.body_html,
      t.sender_role,
      t.sender_name,
      t.sender_email,
      t.preview_text || null,
      JSON.stringify(t.tags || [t.category])
    );
    added += 1;
  }
  return { added, total: TEMPLATE_CATALOG.length };
}
