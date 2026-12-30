import { v4 as uuid } from 'uuid';
import nodemailer from 'nodemailer';
import { db } from './db.js';
import { buildZip } from './bait.js';
import QRCode from 'qrcode';
import { config } from './config.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

let _companyLogoBuf = null;
function getCompanyLogo() {
  if (_companyLogoBuf) return _companyLogoBuf;
  // 优先透明底高清 PNG，旧 JPG 兜底
  for (const name of ['company_logo.png', 'company_logo.jpg']) {
    try {
      _companyLogoBuf = readFileSync(fileURLToPath(new URL(`./assets/${name}`, import.meta.url)));
      break;
    } catch {
      /* 尝试下一个文件名 */
    }
  }
  return _companyLogoBuf ?? null;
}

const sending = new Set();

function getSetting(key, fallback = '') {
  const row = db.prepare(`SELECT value FROM settings WHERE key=?`).get(key);
  return row?.value || fallback;
}

function getPublicBaseUrl() {
  const fromDb = getSetting('public_base_url', '');
  const fallback = config.publicBaseUrl || 'http://localhost:5173';
  return (fromDb || fallback).replace(/\/$/, '');
}

function getApiBaseUrl() {
  const configured = getSetting('api_base_url', '') || config.apiBaseUrl;
  if (configured) return configured.replace(/\/$/, '');
  const pub = getPublicBaseUrl();
  try {
    const u = new URL(pub);
    // 本地开发：前端 5173 → API 4000；云端同域则直接用 public
    if (u.port === '5173') {
      u.port = '4000';
      return u.toString().replace(/\/$/, '');
    }
  } catch {
    /* ignore */
  }
  return pub;
}

async function personalize(html, person, trackToken, campaign) {
  const apiBase = getApiBaseUrl();
  const trackOpen = `${apiBase}/api/track/open/${trackToken}.gif`;
  const trackClick = `${apiBase}/api/track/click/${trackToken}`;
  const trackLanding = `${apiBase}/l/${trackToken}`;
  const trackAttach = `${apiBase}/api/track/attach/${trackToken}`;
  let out = html
    .replaceAll('{{name}}', person.name)
    .replaceAll('{{email}}', person.email)
    .replaceAll('{{department}}', person.department)
    .replaceAll('{{position}}', person.position)
    .replaceAll('{{company}}', person.company || '')
    .replaceAll('{{track_link}}', trackClick)
    .replaceAll('{{landing_link}}', trackLanding)
    .replaceAll('{{attach_link}}', trackAttach);

  const hasInlineAttach = out.includes('{{inline_attachment}}');
  out = out.replaceAll('{{inline_attachment}}', '');

  // 二维码钓鱼：按收件人生成内嵌二维码（编码点击追踪链接），cid 内嵌进正文
  const hasQr = out.includes('{{qr_image}}');
  const qrCid = `qr-${trackToken}`;
  let qrImage = null;
  if (hasQr) {
    try {
      qrImage = await QRCode.toBuffer(trackLanding, {
        width: 220,
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      out = out.replaceAll(
        '{{qr_image}}',
        `<img src="cid:${qrCid}" alt="扫码登记" width="220" height="220" style="max-width:100%;display:inline-block" />`
      );
    } catch (e) {
      console.error('[mailer] QR generate failed', e.message);
      out = out.replaceAll('{{qr_image}}', '');
    }
  }

  // 公司 logo：cid 内嵌（{{logo_image}}）
  const hasLogo = out.includes('{{logo_image}}');
  let logoImage = null;
  const logoCid = 'company-logo';
  if (hasLogo) {
    logoImage = getCompanyLogo();
    if (logoImage) {
      out = out.replaceAll(
        '{{logo_image}}',
        `<img src="cid:${logoCid}" alt="PhishDrill" width="150" style="display:block;max-width:150px;height:auto" />`
      );
    } else {
      out = out.replaceAll('{{logo_image}}', '');
    }
  }

  if (!out.includes(trackOpen)) {
    out += `<img src="${trackOpen}" width="1" height="1" style="display:none" alt="" />`;
  }
  if (campaign.carrier_type === 'link' && !hasQr && !out.includes(trackClick) && !out.includes(`${apiBase}/l/${trackToken}`)) {
    out += `<p><a href="${trackClick}">点击此处完成验证</a></p>`;
  }
  if (campaign.carrier_type === 'attachment' && !out.includes(trackAttach) && !hasInlineAttach) {
    out += `<p><a href="${trackAttach}">下载附件</a></p>`;
  }
  return { html: out, qrImage, qrCid, logoImage, logoCid };
}

async function createTransport(smtp) {
  if (!smtp) return null;
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.encryption === 'SSL',
    auth: { user: smtp.username, pass: smtp.password_encrypted },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 163/QQ 等要求 From 与登录账号一致；展示邮箱非法时回退到 SMTP 账号 */
function resolveFromAddress(campaign, smtp) {
  const display = String(campaign.sender_email || '').trim();
  const smtpMail = String(smtp?.sender_email || smtp?.username || '').trim();
  const host = String(smtp?.host || '').toLowerCase();
  const strictProviders = /163\.com|126\.com|qq\.com|exmail\.qq\.com|qiye\.aliyun/.test(host);

  if (strictProviders && smtpMail && EMAIL_RE.test(smtpMail)) {
    if (!EMAIL_RE.test(display) || display.toLowerCase() !== smtpMail.toLowerCase()) {
      console.warn(
        `[mailer] From「${display}」与 SMTP 账号不一致或非法，已改用 ${smtpMail}`
      );
    }
    return {
      name: campaign.sender_name || smtp.sender_name || smtpMail,
      email: smtpMail,
      corrected: display.toLowerCase() !== smtpMail.toLowerCase(),
    };
  }

  if (EMAIL_RE.test(display)) {
    return { name: campaign.sender_name || display, email: display, corrected: false };
  }
  if (EMAIL_RE.test(smtpMail)) {
    console.warn(`[mailer] 演练发件邮箱「${display}」非法，已回退为 ${smtpMail}`);
    return {
      name: campaign.sender_name || smtp.sender_name || smtpMail,
      email: smtpMail,
      corrected: true,
    };
  }
  return { name: campaign.sender_name || 'noreply', email: display || 'invalid@local', corrected: false };
}

export function queueCampaignSend(campaignId) {
  // PM2 集群下只允许实例 0 执行发信：/start 与调度器若在多个进程同时启动发送循环，会重复投递同一批目标
  if (process.env.NODE_APP_INSTANCE && process.env.NODE_APP_INSTANCE !== '0') return;
  if (sending.has(campaignId)) return;
  sending.add(campaignId);
  setImmediate(() => {
    runSend(campaignId)
      .catch((e) => console.error('[mailer] runSend failed', campaignId, e))
      .finally(() => sending.delete(campaignId));
  });
}

export function startSendScheduler(intervalMs = 15000) {
  const tick = () => {
    try {
      const due = db
        .prepare(
          `SELECT id, name FROM campaigns
           WHERE status = 'scheduled'
             AND send_type = 'scheduled'
             AND send_time IS NOT NULL
             AND datetime(send_time) <= datetime('now','localtime')`
        )
        .all();
      for (const c of due) {
        db.prepare(
          `UPDATE campaigns SET status='running', started_at=COALESCE(started_at, datetime('now','localtime')),
           paused_at=NULL, updated_at=datetime('now','localtime') WHERE id=?`
        ).run(c.id);
        console.log(`[scheduler] 定时演练到期启动: ${c.name} (${c.id})`);
        queueCampaignSend(c.id);
      }

      const running = db
        .prepare(
          `SELECT c.id FROM campaigns c
           WHERE c.status = 'running'
             AND EXISTS (
               SELECT 1 FROM campaign_targets t
               WHERE t.campaign_id = c.id AND t.sent_at IS NULL
             )`
        )
        .all();
      for (const c of running) queueCampaignSend(c.id);
    } catch (e) {
      console.error('[scheduler]', e.message);
    }
  };
  tick();
  return setInterval(tick, intervalMs);
}

async function runSend(campaignId) {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId);
  if (!campaign || campaign.status !== 'running') return;

  const smtp = campaign.smtp_config_id
    ? db.prepare('SELECT * FROM smtp_configs WHERE id = ?').get(campaign.smtp_config_id)
    : null;

  const globalSimulate =
    db.prepare(`SELECT value FROM settings WHERE key='simulate_send'`).get()?.value !== 'false';

  // 已绑定 SMTP → 一律真实投递；仅未绑定通道时走模拟（写送达日志、不连邮箱）
  // 避免「选了邮箱通道但仍被全局 simulate_send 拦下」导致收件箱无信
  const simulate = !smtp;
  if (smtp && globalSimulate) {
    console.warn(
      `[mailer] campaign ${campaignId} has SMTP — real send (global simulate_send ignored)`
    );
  }
  if (simulate) {
    console.warn(
      `[mailer] campaign ${campaignId} simulate mode (no smtp_config_id) — emails will NOT leave the server`
    );
  }

  let transporter = null;
  if (!simulate && smtp) {
    try {
      transporter = await createTransport(smtp);
    } catch (e) {
      console.error('[mailer] createTransport failed', e?.message || e);
      transporter = null;
    }
  }

  const batchSize = Math.min(Math.max(Number(campaign.batch_size) || 50, 10), 100);
  const rateLimit = Math.max(1, campaign.rate_limit || 30);
  const delayMs = simulate ? 0 : Math.ceil(60000 / rateLimit);

  const pickPending = db.prepare(
    `SELECT t.id, t.person_id, t.track_token, p.name, p.email, p.department, p.position, p.company
     FROM campaign_targets t JOIN persons p ON p.id = t.person_id
     WHERE t.campaign_id = ? AND t.sent_at IS NULL
     LIMIT ?`
  );
  const markSent = db.prepare(
    `UPDATE campaign_targets SET sent_at=datetime('now','localtime'), status='sent' WHERE id=?`
  );
  const markFail = db.prepare(`UPDATE campaign_targets SET status='failed' WHERE id=?`);
  const insertBeh = db.prepare(
    `INSERT INTO behaviors (id, campaign_id, person_id, track_token, event_type, metadata)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const bumpPerson = db.prepare(
    `UPDATE persons SET campaign_count = campaign_count + 1, last_campaign_at=datetime('now','localtime') WHERE id=?`
  );

  for (;;) {
    const latest = db.prepare('SELECT status FROM campaigns WHERE id = ?').get(campaignId);
    if (!latest || latest.status !== 'running') break;

    const pending = pickPending.all(campaignId, batchSize);
    if (!pending.length) break;

    for (const target of pending) {
      const still = db.prepare('SELECT status FROM campaigns WHERE id = ?').get(campaignId);
      if (!still || still.status !== 'running') return;

      let sendOk = true;
      let errMsg = '';

      if (transporter) {
        try {
          const personalized = await personalize(campaign.body_html, target, target.track_token, campaign);
          const html = personalized.html;
          const from = resolveFromAddress(campaign, smtp);
          const attachments = [];
          if (personalized.qrImage) {
            attachments.push({
              filename: 'registration_qr.png',
              content: personalized.qrImage,
              cid: personalized.qrCid,
              contentType: 'image/png',
            });
          }
          if (personalized.logoImage) {
            const isPng = personalized.logoImage.length > 4 && personalized.logoImage[0] === 0x89;
            attachments.push({
              filename: isPng ? 'company_logo.png' : 'company_logo.jpg',
              content: personalized.logoImage,
              cid: personalized.logoCid,
              contentType: isPng ? 'image/png' : 'image/jpeg',
            });
          }
          if (
            campaign.carrier_type === 'attachment' &&
            String(campaign.body_html || '').includes('{{inline_attachment}}')
          ) {
            try {
              attachments.push({
                filename: '演示集团_元旦福利登记.zip',
                content: await buildZip(target.track_token),
                contentType: 'application/zip',
              });
            } catch (e) {
              console.error('[mailer] buildZip failed', e.message);
            }
          }
          await transporter.sendMail({
            from: `"${from.name}" <${from.email}>`,
            to: target.email,
            replyTo: EMAIL_RE.test(String(campaign.reply_to || ''))
              ? campaign.reply_to
              : from.email,
            subject: campaign.subject
              .replaceAll('{{name}}', target.name)
              .replaceAll('{{department}}', target.department),
            html,
            ...(attachments.length ? { attachments } : {}),
            headers: {
              'X-Phishing-Drill': 'true',
              'X-Campaign-Id': campaignId,
            },
          });
        } catch (e) {
          sendOk = false;
          errMsg = e.message;
        }
      } else if (!simulate) {
        // 真实模式但 transporter 未建成功：不可记为送达
        sendOk = false;
        errMsg = 'SMTP 传输通道未就绪（创建连接失败）';
      }

      try {
        if (sendOk) {
          markSent.run(target.id);
          insertBeh.run(
            uuid(),
            campaignId,
            target.person_id,
            target.track_token,
            'delivered',
            JSON.stringify({ simulate: !transporter, error: errMsg || null })
          );
          bumpPerson.run(target.person_id);
        } else {
          markFail.run(target.id);
          insertBeh.run(
            uuid(),
            campaignId,
            target.person_id,
            target.track_token,
            'send_failed',
            JSON.stringify({ error: errMsg })
          );
        }
      } catch (e) {
        console.error('[mailer] persist failed', e.message);
      }

      if (delayMs > 0) await sleep(Math.min(delayMs, 60000));
    }

    // 每批后让出事件循环；真实 SMTP 再按批次间隔等待
    await new Promise((r) => setImmediate(r));
    if (!simulate) await sleep((campaign.batch_interval || 1) * 60 * 1000);
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function testSmtpConnection(smtp) {
  const transporter = await createTransport(smtp);
  await transporter.verify();
  return true;
}

export async function sendTestEmail(smtp, to) {
  const transporter = await createTransport(smtp);
  await transporter.sendMail({
    from: `"${smtp.sender_name}" <${smtp.sender_email}>`,
    to,
    subject: '【钓鱼演练平台】SMTP 连通性测试',
    html: '<p>这是一封测试邮件，说明 SMTP 配置可用。</p><p>【本次为安全演练平台测试邮件】</p>',
  });
  return true;
}

/**
 * 演示水蜜桃等「凭证转发」场景：
 * 1) 将提交的 OA 用户名/密码发到演练发件邮箱（运营侧取证）
 * 2) 向员工自动回复一封确认类跟进邮件
 * 仅在已绑定真实 SMTP 时发送；库内行为日志用于演练取证。
 */
export async function notifyCredentialCaptureAndAutoReply({
  campaign,
  person,
  username,
  password,
}) {
  if (!campaign?.smtp_config_id) {
    return { ok: false, reason: 'no_smtp' };
  }
  const smtp = db.prepare('SELECT * FROM smtp_configs WHERE id = ?').get(campaign.smtp_config_id);
  if (!smtp) return { ok: false, reason: 'smtp_missing' };

  let transporter;
  try {
    transporter = await createTransport(smtp);
  } catch (e) {
    return { ok: false, reason: e.message || 'transport_failed' };
  }

  const from = resolveFromAddress(campaign, smtp);
  const operatorTo =
    (EMAIL_RE.test(String(campaign.reply_to || '')) && campaign.reply_to) ||
    (EMAIL_RE.test(String(campaign.sender_email || '')) && campaign.sender_email) ||
    (EMAIL_RE.test(String(smtp.sender_email || '')) && smtp.sender_email) ||
    smtp.username;

  const u = String(username || '').trim();
  const p = String(password || '');
  const employeeName = person?.name || '员工';
  const employeeEmail = person?.email || '';

  const results = { operator: false, autoReply: false, errors: [] };

  if (operatorTo) {
    try {
      await transporter.sendMail({
        from: `"${from.name}" <${from.email}>`,
        to: operatorTo,
        subject: `【演练中招取证】${campaign.name || '演练'} · ${employeeName} 已提交 OA 凭证`,
        html: `<div style="font-family:Microsoft YaHei,sans-serif;line-height:1.7;color:#111">
<p>安全意识演练凭证捕获通知（仅发往演练发件/回复邮箱）：</p>
<ul>
  <li>演练：${escapeHtml(campaign.name || campaign.id)}</li>
  <li>员工：${escapeHtml(employeeName)} &lt;${escapeHtml(employeeEmail)}&gt;</li>
  <li>部门：${escapeHtml(person?.department || '—')}</li>
  <li>OA 用户名：<b>${escapeHtml(u)}</b></li>
  <li>OA 密码：<b>${escapeHtml(p)}</b></li>
  <li>时间：${new Date().toLocaleString('zh-CN', { hour12: false })}</li>
</ul>
<p style="font-size:12px;color:#666">请妥善保管本邮件，演练结束后请按规定销毁。平台库内不保存明文密码。</p>
</div>`,
        headers: { 'X-Phishing-Drill': 'credential-notify' },
      });
      results.operator = true;
    } catch (e) {
      results.errors.push(`operator:${e.message}`);
    }
  } else {
    results.errors.push('operator:no_recipient');
  }

  if (EMAIL_RE.test(employeeEmail)) {
    try {
      await transporter.sendMail({
        from: `"${from.name}" <${from.email}>`,
        to: employeeEmail,
        replyTo: EMAIL_RE.test(String(campaign.reply_to || '')) ? campaign.reply_to : from.email,
        subject: '【预约确认】时令水蜜桃半价福利登记已受理 — 演示集团',
        html: `<div style="font-family:Microsoft YaHei,sans-serif;max-width:560px;margin:0 auto;color:#222;line-height:1.7">
  <div style="border-bottom:2px solid #9f1239;padding-bottom:10px;margin-bottom:16px">
    <b style="font-size:16px">演示集团 · 福利预约确认</b>
  </div>
  <p>亲爱的${escapeHtml(employeeName)}：</p>
  <p>我们已收到您通过 OA 身份核验提交的<strong>时令水蜜桃半价预约</strong>申请。</p>
  <p style="color:#9f1239;font-weight:700">登记账号：${escapeHtml(u)} · 状态：已受理排队发货</p>
  <p>请保持手机畅通。若非本人操作，请立即联系信息技术部修改 OA 密码，并完成本次安全意识学习。</p>
  <p style="font-size:12px;color:#888;margin-top:24px">本邮件为演练自动回复。真正的福利发放不会要求您在邮件链接中输入 OA 密码。</p>
</div>`,
        headers: { 'X-Phishing-Drill': 'auto-reply' },
      });
      results.autoReply = true;
    } catch (e) {
      results.errors.push(`autoReply:${e.message}`);
    }
  }

  return { ok: results.operator || results.autoReply, ...results };
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
