import { v4 as uuid } from 'uuid';
import { db } from './db.js';

function getSiemConfig() {
  try {
    return JSON.parse(db.prepare(`SELECT value FROM settings WHERE key='siem_webhook'`).get()?.value || '{}');
  } catch {
    return {};
  }
}

/** 终端/SOC 安全告警推送（阶段2关键产出） */
export function fanoutSiemAlert({ eventType, campaign, target, person, extra = {} }) {
  const cfg = getSiemConfig();
  if (!cfg.enabled || !cfg.url) return;
  const events = cfg.events || ['clicked', 'credential_submit', 'attachment_download', 'reported'];
  if (!events.includes(eventType)) return;

  const payload = {
    source: 'PhishDrill',
    drill: true,
    marker_header: 'X-Phishing-Drill',
    event_type: eventType,
    event_time: new Date().toISOString(),
    campaign: { id: campaign.id, name: campaign.name, status: campaign.status },
    person: person
      ? { id: person.id, name: person.name, email: person.email, department: person.department }
      : { id: target.person_id },
    track_token: target.track_token,
    ...extra,
  };

  const id = uuid();
  // 异步投递，不阻塞追踪主路径
  setImmediate(async () => {
    let status = 'sent';
    let code = 0;
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (cfg.auth_header) headers.Authorization = cfg.auth_header;
      const res = await fetch(cfg.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      code = res.status;
      if (!res.ok) status = 'error';
    } catch (e) {
      status = 'error';
      code = 0;
      payload.delivery_error = e.message;
    }
    try {
      db.prepare(
        `INSERT INTO siem_deliveries (id, event_type, campaign_id, payload, status, response_code)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, eventType, campaign.id, JSON.stringify(payload), status, code);
    } catch {
      /* ignore log failures */
    }
  });
}

export function buildPolicyPack(campaignId) {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId);
  if (!campaign) return null;

  const topSubjects = db
    .prepare(
      `SELECT c.subject, COUNT(*) AS hits
       FROM campaign_targets t
       JOIN campaigns c ON c.id = t.campaign_id
       WHERE t.campaign_id=? AND (t.clicked_at IS NOT NULL OR t.submitted_at IS NOT NULL)
       GROUP BY c.subject`
    )
    .all(campaignId);

  const topDepts = db
    .prepare(
      `SELECT p.department, COUNT(*) AS hits
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.campaign_id=? AND (t.clicked_at IS NOT NULL OR t.submitted_at IS NOT NULL)
       GROUP BY p.department ORDER BY hits DESC LIMIT 5`
    )
    .all(campaignId);

  const failKeywords = [];
  const subj = campaign.subject || '';
  for (const kw of ['紧急', '验证', '密码', '账户', '发票', '中标', '社保', '点击']) {
    if (subj.includes(kw)) failKeywords.push(kw);
  }

  let whitelist = {};
  try {
    whitelist = JSON.parse(
      db.prepare(`SELECT value FROM settings WHERE key='mail_gateway_whitelist'`).get()?.value || '{}'
    );
  } catch {
    /* ignore */
  }

  const mailGatewayRules = [
    {
      type: 'header_allow',
      header: whitelist.drill_header || 'X-Phishing-Drill',
      value: whitelist.drill_header_value || 'true',
      action: 'bypass_spam_and_url_rewrite',
      note: '演练邮件标记放行',
    },
    {
      type: 'sender_domain_allow',
      domains: whitelist.allow_sender_domains || [],
      note: '演练发信域白名单',
    },
    {
      type: 'url_allow',
      paths: whitelist.allow_track_paths || [],
      hosts: whitelist.allow_landing_hosts || [],
      note: '追踪与落地页放行',
    },
  ];

  const socRules = [
    {
      id: `phishdrill-${campaignId.slice(0, 8)}-click`,
      title: '演练点击行为（勿当真告警）',
      severity: 'info',
      match: {
        header: 'X-Phishing-Drill',
        event: 'url_click',
        campaign_id: campaignId,
      },
      action: 'tag_as_security_awareness_drill',
    },
    {
      id: `phishdrill-${campaignId.slice(0, 8)}-cred`,
      title: '演练凭证提交',
      severity: 'info',
      match: { event: 'credential_submit', campaign_id: campaignId },
      action: 'suppress_incident_create_and_assign_training',
    },
    {
      id: `phishdrill-content-${campaignId.slice(0, 8)}`,
      title: '高频失误话术检测（生产加固）',
      severity: 'medium',
      match: { subject_keywords: failKeywords.length ? failKeywords : ['紧急', '验证', '点击'], external_sender: true },
      action: 'quarantine_or_banner',
      note: '将演练中高命中话术注入网关内容过滤',
    },
  ];

  return {
    campaign: { id: campaign.id, name: campaign.name, subject: campaign.subject },
    generated_at: new Date().toISOString(),
    high_frequency_failures: { subjects: topSubjects, departments: topDepts, keywords: failKeywords },
    mail_gateway_rules: mailGatewayRules,
    soc_rules: socRules,
    whitelist_snapshot: whitelist,
    training_followup: db
      .prepare(
        `SELECT COUNT(*) AS pending FROM trainings WHERE campaign_id=? AND status IN ('assigned','in_progress','overdue')`
      )
      .get(campaignId),
  };
}
