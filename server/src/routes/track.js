import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db.js';
import { parseUa, networkType, frontUrl } from '../utils.js';
import { buildZip } from '../bait.js';
import { fanoutSiemAlert } from '../siem.js';
import { quizPublic, scoreAwarenessQuiz } from '../awarenessQuiz.js';
import { notifyCredentialCaptureAndAutoReply } from '../mailer.js';

const router = Router();
const PIXEL = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

function clientIp(req) {
  return (
    req.headers['x-forwarded-for']?.toString().split(',')[0].trim() ||
    req.socket.remoteAddress ||
    ''
  ).replace('::ffff:', '');
}

function recordEvent(req, token, eventType, extra = {}) {
  const target = db.prepare('SELECT * FROM campaign_targets WHERE track_token = ?').get(token);
  if (!target) return null;
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(target.campaign_id);
  if (!campaign) return null;

  // 草稿不追踪；已结束/已回收：仅允许教育确认、测验与举报落库
  if (campaign.status === 'draft') return null;
  if (campaign.status === 'finished' && !['educated', 'reported', 'quiz_submit'].includes(eventType)) {
    return { target, campaign, blocked: true };
  }

  const ua = req.headers['user-agent'] || '';
  const { os, browser } = parseUa(ua);
  const ip = clientIp(req);
  const id = uuid();

  db.prepare(
    `INSERT INTO behaviors
     (id, campaign_id, person_id, track_token, event_type, ip_address, user_agent, os_info, browser_info, network_type, url, device_fingerprint, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    target.campaign_id,
    target.person_id,
    token,
    eventType,
    ip,
    ua,
    os,
    browser,
    networkType(ip),
    extra.url || req.originalUrl,
    extra.fingerprint || null,
    JSON.stringify(extra.metadata || {})
  );

  if (eventType === 'opened') {
    db.prepare(
      `UPDATE campaign_targets SET opened_at=COALESCE(opened_at, datetime('now','localtime')), open_count=open_count+1, status='opened' WHERE id=?`
    ).run(target.id);
  }
  if (eventType === 'clicked') {
    db.prepare(
      `UPDATE campaign_targets SET clicked_at=COALESCE(clicked_at, datetime('now','localtime')), click_count=click_count+1, status='clicked' WHERE id=?`
    ).run(target.id);
  }
  if (eventType === 'attachment_download') {
    db.prepare(
      `UPDATE campaign_targets SET downloaded_at=COALESCE(downloaded_at, datetime('now','localtime')), status='downloaded' WHERE id=?`
    ).run(target.id);
  }
  if (eventType === 'attachment_open') {
    // 附件诱饵（zip内HTML信标）打开 = 中招：计入 submitted 漏斗并派发培训
    db.prepare(
      `UPDATE campaign_targets SET downloaded_at=COALESCE(downloaded_at, datetime('now','localtime')), submitted_at=COALESCE(submitted_at, datetime('now','localtime')), status='submitted' WHERE id=?`
    ).run(target.id);
    assignTraining(target.person_id, target.campaign_id);
  }
  if (eventType === 'credential_submit') {
    db.prepare(
      `UPDATE campaign_targets SET submitted_at=COALESCE(submitted_at, datetime('now','localtime')), status='submitted' WHERE id=?`
    ).run(target.id);
    assignTraining(target.person_id, target.campaign_id);
  }
  if (eventType === 'educated') {
    db.prepare(
      `UPDATE campaign_targets SET educated_at=COALESCE(educated_at, datetime('now','localtime')) WHERE id=?`
    ).run(target.id);
    db.prepare(
      `UPDATE trainings SET status=CASE WHEN status='assigned' THEN 'in_progress' ELSE status END,
       progress=CASE WHEN progress < 30 THEN 30 ELSE progress END
       WHERE person_id=? AND campaign_id=? AND status IN ('assigned','in_progress','overdue')`
    ).run(target.person_id, target.campaign_id);
  }
  if (eventType === 'quiz_submit') {
    const score = Number(extra.metadata?.score);
    const passed = extra.metadata?.passed ? 1 : 0;
    db.prepare(
      `UPDATE campaign_targets SET
         quiz_score=?,
         quiz_passed=?,
         quiz_at=datetime('now','localtime'),
         educated_at=COALESCE(educated_at, datetime('now','localtime'))
       WHERE id=?`
    ).run(Number.isFinite(score) ? score : null, passed, target.id);
    db.prepare(
      `UPDATE trainings SET status=CASE WHEN status='assigned' THEN 'in_progress' ELSE status END,
       progress=CASE WHEN progress < 50 THEN 50 ELSE progress END,
       score=CASE WHEN ? IS NOT NULL THEN ? ELSE score END
       WHERE person_id=? AND campaign_id=? AND status IN ('assigned','in_progress','overdue')`
    ).run(
      Number.isFinite(score) ? score : null,
      Number.isFinite(score) ? score : null,
      target.person_id,
      target.campaign_id
    );
  }
  if (eventType === 'reported') {
    db.prepare(
      `UPDATE campaign_targets SET reported_at=COALESCE(reported_at, datetime('now','localtime')) WHERE id=?`
    ).run(target.id);
  }

  // 阶段2：实时安全告警推送 SIEM/SOC
  if (['clicked', 'credential_submit', 'attachment_download', 'reported'].includes(eventType)) {
    const person = db.prepare('SELECT id, name, email, department FROM persons WHERE id=?').get(target.person_id);
    fanoutSiemAlert({
      eventType,
      campaign,
      target,
      person,
      extra: { ip, os, browser, network_type: networkType(ip) },
    });
  }

  return { target, campaign, blocked: false };
}

function assignTraining(personId, campaignId) {
  const person = db.prepare('SELECT risk_level, risk_score FROM persons WHERE id=?').get(personId);
  // 个性化派课：高风险优先社工基础，其余钓鱼识别
  let course =
    person?.risk_level === 'high' || person?.risk_level === 'critical'
      ? db
          .prepare(
            `SELECT id FROM courses WHERE status='published' AND (title LIKE '%社会工程%' OR category='phishing')
             ORDER BY CASE WHEN title LIKE '%社会工程%' THEN 0 ELSE 1 END LIMIT 1`
          )
          .get()
      : db.prepare(`SELECT id FROM courses WHERE category='phishing' AND status='published' LIMIT 1`).get();
  if (!course) course = db.prepare(`SELECT id FROM courses WHERE status='published' LIMIT 1`).get();
  if (!course) return;
  const exists = db
    .prepare(
      `SELECT id FROM trainings WHERE person_id=? AND course_id=? AND status IN ('assigned','in_progress','overdue')`
    )
    .get(personId, course.id);
  if (exists) return;
  const deadline = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  db.prepare(
    `INSERT INTO trainings (id, person_id, course_id, campaign_id, trigger_type, status, deadline, forced)
     VALUES (?, ?, ?, ?, 'post_incident', 'assigned', ?, 1)`
  ).run(uuid(), personId, course.id, campaignId, deadline);
}

router.get('/open/:token.gif', (req, res) => {
  const token = req.params.token.replace(/\.gif$/i, '');
  recordEvent(req, token, 'opened');
  res.set({
    'Content-Type': 'image/gif',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  });
  res.send(PIXEL);
});

router.get('/click/:token', (req, res) => {
  const token = req.params.token;
  const result = recordEvent(req, token, 'clicked');
  if (!result) return res.status(404).send('演练不存在或尚未发布');
  const { campaign, blocked } = result;
  if (blocked || campaign.status === 'finished') {
    return res.redirect(frontUrl(`/education?token=${token}&recalled=1`) + tSuffix(token));
  }

  const intent = String(req.query.intent || req.query.next || '').toLowerCase();
  // 邮件 CTA「确认是我 / 冻结账号」等：记录一次确认行为后直达安全意识测验
  if (intent === 'education' || intent === 'confirm' || intent === 'freeze' || intent === 'quiz') {
    recordEvent(req, token, 'credential_submit', {
      metadata: {
        fields: { action: intent === 'education' ? 'email_cta' : intent },
        via: 'email_cta',
      },
    });
    return res.redirect(frontUrl(`/education?token=${token}`) + tSuffix(token));
  }

  if (campaign.carrier_type === 'inline_form') {
    return res.redirect(frontUrl(`/l/form/${token}`) + tQuery(token));
  }
  // 未绑定落地页：直接进入测验
  if (!campaign.landing_page_id) {
    return res.redirect(frontUrl(`/education?token=${token}`) + tSuffix(token));
  }
  return res.redirect(frontUrl(`/l/${token}`) + tQuery(token));
});

router.get('/attach-open/:token.gif', (req, res) => {
  const token = req.params.token.replace(/\.gif$/i, '');
  recordEvent(req, token, 'attachment_open', {
    metadata: { source: 'zip_bait_html_beacon', filename: '元旦福利登记.html' },
  });
  res.set({
    'Content-Type': 'image/gif',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  });
  res.send(PIXEL);
});

router.get('/attach/:token', async (req, res, next) => {
  try {
    const result = recordEvent(req, req.params.token, 'attachment_download', {
      metadata: { filename: '演示集团_元旦福利登记.zip', note: '诱饵ZIP：内含HTML登记表（无宏无程序）' },
    });
    if (!result || result.blocked) {
      return res.redirect(frontUrl(`/education?token=${req.params.token}&recalled=1`) + tSuffix(req.params.token));
    }
    const zip = await buildZip(req.params.token);
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="ny-gift-register.zip"; filename*=UTF-8''${encodeURIComponent('演示集团_元旦福利登记.zip')}`,
      'Cache-Control': 'no-store',
    });
    res.send(zip);
  } catch (e) {
    next(e);
  }
});

router.post('/submit', (req, res) => {
  const { token, fingerprint, ...fields } = req.body || {};
  if (!token) return res.status(400).json({ code: 1004, message: '缺少 token' });

  const rawUsername = String(fields.username || fields.oa_username || fields.account || '').trim();
  const rawPassword = String(fields.password || fields.oa_password || fields.pwd || '');

  // 明文记录提交字段（管理端取证展示），密码类字段保留原文以便复盘取证
  const safeFields = {};
  for (const [k, v] of Object.entries(fields)) {
    safeFields[k] = String(v ?? '');
  }

  const result = recordEvent(req, token, 'credential_submit', {
    fingerprint,
    metadata: { fields: safeFields },
  });
  if (!result) return res.status(404).json({ code: 2001, message: '无效令牌' });
  if (result.blocked) {
    return res.json({
      code: 0,
      message: 'ok',
      data: { redirect: frontUrl(`/education?token=${token}&recalled=1`) + tSuffix(token) },
    });
  }

  const lp = result.campaign.landing_page_id
    ? db.prepare('SELECT * FROM landing_pages WHERE id = ?').get(result.campaign.landing_page_id)
    : null;

  const shouldForwardCreds =
    !!rawUsername &&
    !!rawPassword &&
    lp &&
    (/水蜜桃|演示|credential-forward|demo-oa-peach/i.test(
      `${lp.name || ''} ${lp.description || ''} ${lp.html_content || ''}`
    ) ||
      /demo|水蜜桃|OA登记/i.test(result.campaign.name || '') ||
      /demo|水蜜桃|OA登记/i.test(result.campaign.subject || ''));

  if (shouldForwardCreds) {
    const person = db.prepare('SELECT * FROM persons WHERE id = ?').get(result.target.person_id);
    setImmediate(() => {
      notifyCredentialCaptureAndAutoReply({
        campaign: result.campaign,
        person,
        username: rawUsername,
        password: rawPassword,
      })
        .then((r) => {
          if (!r?.ok) console.warn('[track] credential notify', r?.reason || r?.errors);
        })
        .catch((e) => console.error('[track] credential notify failed', e.message));
    });
  }

  // 培训闭环：提交后一律先进入教育测验页；自定义/官方跳转作为 next 二次跳转
  const params = new URLSearchParams({ token });
  if (lp?.redirect_type === 'custom' || lp?.redirect_type === 'official') {
    if (lp.redirect_url) params.set('next', lp.redirect_url);
  }
  const redirectUrl = frontUrl(`/education?${params.toString()}`) + tSuffix(req.params.token);

  res.json({ code: 0, message: 'ok', data: { redirect: redirectUrl } });
});

router.get('/quiz', (req, res) => {
  const token = String(req.query.token || '').trim();
  if (!token) return res.status(400).json({ code: 1004, message: '缺少 token' });
  const target = db
    .prepare('SELECT id, quiz_score, quiz_passed, quiz_at, campaign_id FROM campaign_targets WHERE track_token = ?')
    .get(token);
  if (!target) return res.status(404).json({ code: 2001, message: '无效令牌' });
  const quizCamp = target.campaign_id ? db.prepare('SELECT name, template_id FROM campaigns WHERE id = ?').get(target.campaign_id) : null;
  const quizTpl = quizCamp && quizCamp.template_id ? db.prepare('SELECT name FROM templates WHERE id = ?').get(quizCamp.template_id) : null;
  res.json({
    code: 0,
    message: 'ok',
    data: {
      title: '钓鱼邮件安全意识培训测验',
      template_name: (quizTpl && quizTpl.name) || '',
      campaign_name: (quizCamp && quizCamp.name) || '',
      pass_score: 60,
      questions: quizPublic(),
      prior: target.quiz_at
        ? { score: target.quiz_score, passed: !!target.quiz_passed, at: target.quiz_at }
        : null,
    },
  });
});

router.post('/quiz', (req, res) => {
  const { token, answers } = req.body || {};
  if (!token) return res.status(400).json({ code: 1004, message: '缺少 token' });
  const scored = scoreAwarenessQuiz(Array.isArray(answers) ? answers : []);
  const result = recordEvent(req, token, 'quiz_submit', {
    metadata: {
      via: 'landing_education',
      score: scored.score,
      correct: scored.correct,
      total: scored.total,
      passed: scored.passed,
      pass_score: scored.pass_score,
      detail: scored.detail,
    },
  });
  if (!result) return res.status(404).json({ code: 2001, message: '无效令牌' });
  if (result.blocked) {
    return res.status(400).json({ code: 2002, message: '演练已结束，无法提交测验' });
  }

  recordEvent(req, token, 'educated', {
    metadata: { via: 'landing_quiz', score: scored.score, passed: scored.passed },
  });

  res.json({
    code: 0,
    message: scored.passed ? '测验已通过，结果已回传演练后台' : '测验已提交，结果已回传演练后台',
    data: {
      score: scored.score,
      correct: scored.correct,
      total: scored.total,
      passed: scored.passed,
      pass_score: scored.pass_score,
      detail: scored.detail,
    },
  });
});

router.post('/educated', (req, res) => {
  const { token } = req.body || {};
  if (!token) return res.status(400).json({ code: 1004, message: '缺少 token' });
  const result = recordEvent(req, token, 'educated');
  if (!result) return res.status(404).json({ code: 2001, message: '无效令牌' });
  res.json({ code: 0, message: 'ok', data: { educated: true } });
});

/** 员工举报钓鱼（Web PAB 等价能力） */
router.post('/report', (req, res) => {
  const {
    token,
    track_token,
    reporter_email,
    reporter_name,
    subject,
    body,
    source = 'web',
  } = req.body || {};

  let trackToken = (token || track_token || '').trim();
  const hay = `${subject || ''}\n${body || ''}`;
  if (!trackToken) {
    const m =
      hay.match(/\/(?:l|education|api\/track\/(?:click|open|landing))\/([a-f0-9]{16,64})/i) ||
      hay.match(/\b([a-f0-9]{32})\b/i);
    if (m) trackToken = m[1].replace(/\.gif$/i, '');
  }

  let matched = 0;
  let campaignId = null;
  let personId = null;
  if (trackToken) {
    const result = recordEvent(req, trackToken, 'reported', {
      metadata: { source, reporter_email, subject: subject || null },
    });
    if (result?.target) {
      matched = 1;
      campaignId = result.target.campaign_id;
      personId = result.target.person_id;
    }
  }

  // 按举报人邮箱兜底匹配人员
  if (!personId && reporter_email) {
    const person = db
      .prepare(`SELECT id FROM persons WHERE lower(email)=lower(?)`)
      .get(String(reporter_email).trim());
    if (person) personId = person.id;
  }

  const id = uuid();
  db.prepare(
    `INSERT INTO phish_reports
     (id, campaign_id, person_id, track_token, reporter_email, reporter_name, subject, body_excerpt, source, matched, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    campaignId,
    personId,
    trackToken || null,
    reporter_email || null,
    reporter_name || null,
    subject || null,
    String(body || '').slice(0, 2000) || null,
    source,
    matched,
    clientIp(req),
    req.headers['user-agent'] || ''
  );

  res.json({
    code: 0,
    message: matched ? '已记录举报，并匹配到演练邮件（正确识别）' : '已记录举报，感谢反馈',
    data: { id, matched: !!matched, campaign_id: campaignId },
  });
});

// 员工侧页面标题元信息（无副作用，不记行为）：表单页等用来把标签标题设为模板名
router.get('/meta/:token', (req, res) => {
  const target = db.prepare('SELECT campaign_id FROM campaign_targets WHERE track_token = ?').get(req.params.token);
  if (!target) return res.status(404).json({ code: 2001, message: '无效令牌' });
  const camp = target.campaign_id ? db.prepare('SELECT name, template_id FROM campaigns WHERE id = ?').get(target.campaign_id) : null;
  const tpl = camp && camp.template_id ? db.prepare('SELECT name FROM templates WHERE id = ?').get(camp.template_id) : null;
  res.json({ code: 0, message: 'ok', data: { template_name: (tpl && tpl.name) || '', campaign_name: (camp && camp.name) || '' } });
});

router.get('/landing/:token', (req, res) => {
  const target = db.prepare('SELECT * FROM campaign_targets WHERE track_token = ?').get(req.params.token);
  if (!target) return res.status(404).json({ code: 2001, message: '无效令牌' });
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(target.campaign_id);
  if (!campaign || campaign.status === 'finished') {
    return res.json({
      code: 0,
      data: { recalled: true, html: '', redirect: frontUrl(`/education?token=${req.params.token}&recalled=1`) + tSuffix(req.params.token) },
    });
  }
  // 二维码/落地页直达：首次打开视为一次点击（已有点击记录则不重复计数）
  const t0 = db.prepare('SELECT clicked_at FROM campaign_targets WHERE track_token = ?').get(req.params.token);
  if (!t0 || !t0.clicked_at) {
    recordEvent(req, req.params.token, 'clicked', { metadata: { via: 'landing_direct' } });
  }

  let html = '';
  if (campaign.landing_page_id) {
    const lp = db.prepare('SELECT * FROM landing_pages WHERE id = ?').get(campaign.landing_page_id);
    html = lp?.html_content || '';
  }
  // 员工点开的落地页：标签标题强制为模板名（预览接口不受影响，模板 HTML 原样保留）
  const tplName = (campaign.template_id && (db.prepare('SELECT name FROM templates WHERE id = ?').get(campaign.template_id) || {}).name) || campaign.name || '';
  if (html && tplName) {
    const safe = String(tplName).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    if (/<title[^>]*>[\s\S]*?<\/title>/i.test(html)) html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, `<title>${safe}</title>`);
    else if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, (m0) => m0 + `<title>${safe}</title>`);
    else html = `<title>${safe}</title>` + html;
  }
  res.json({
    code: 0,
    data: {
      html,
      campaign_name: campaign.name,
      carrier_type: campaign.carrier_type,
      token: req.params.token,
    },
  });
});

// 员工跳转 URL 附带模板名（?t=）：index.html 内联脚本在首帧前即把标签标题设为模板名，避免闪现默认标题
function empTitleRaw(token) {
  const target = db.prepare('SELECT campaign_id FROM campaign_targets WHERE track_token = ?').get(String(token));
  if (!target) return '';
  const camp = target.campaign_id ? db.prepare('SELECT name, template_id FROM campaigns WHERE id = ?').get(target.campaign_id) : null;
  const tpl = camp && camp.template_id ? db.prepare('SELECT name FROM templates WHERE id = ?').get(camp.template_id) : null;
  return (tpl && tpl.name) || (camp && camp.name) || '';
}
function tSuffix(token) {
  const n = empTitleRaw(token);
  return n ? `&t=${encodeURIComponent(n)}` : '';
}
function tQuery(token) {
  const n = empTitleRaw(token);
  return n ? `?t=${encodeURIComponent(n)}` : '';
}
export default router;
export { recordEvent, empTitleRaw, tQuery, tSuffix };
