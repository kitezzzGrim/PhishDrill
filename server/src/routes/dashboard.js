import { Router } from 'express';
import { db } from '../db.js';
import { ok } from '../utils.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

function traffic(rate) {
  if (rate == null || Number.isNaN(rate)) return 'unknown';
  if (rate >= 20) return 'red';
  if (rate >= 10) return 'yellow';
  return 'green';
}

router.get('/overview', (_req, res) => {
  const campaignCount = db.prepare(`SELECT COUNT(*) AS c FROM campaigns`).get().c;
  const running = db.prepare(`SELECT COUNT(*) AS c FROM campaigns WHERE status='running'`).get().c;
  const personCount = db.prepare(`SELECT COUNT(*) AS c FROM persons WHERE status='active'`).get().c;
  const highRisk = db
    .prepare(`SELECT COUNT(*) AS c FROM persons WHERE risk_level IN ('high','critical')`)
    .get().c;

  const funnelRaw = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS delivered,
         COALESCE(SUM(CASE WHEN opened_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS opened,
         COALESCE(SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
         COALESCE(SUM(CASE WHEN submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted,
         COALESCE(SUM(CASE WHEN educated_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS educated,
         COALESCE(SUM(CASE WHEN reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reported
       FROM campaign_targets`
    )
    .get();
  const funnel = {
    delivered: Number(funnelRaw.delivered) || 0,
    opened: Number(funnelRaw.opened) || 0,
    clicked: Number(funnelRaw.clicked) || 0,
    submitted: Number(funnelRaw.submitted) || 0,
    educated: Number(funnelRaw.educated) || 0,
    reported: Number(funnelRaw.reported) || 0,
  };

  const clickRate = funnel.delivered ? +((funnel.clicked / funnel.delivered) * 100).toFixed(1) : 0;
  const submitRate = funnel.delivered ? +((funnel.submitted / funnel.delivered) * 100).toFixed(1) : 0;
  // Phish-prone%：业界常用「点击或中招」占比（更贴近人因风险）
  const phishProneRaw = db
    .prepare(
      `SELECT COUNT(*) AS c FROM campaign_targets
       WHERE sent_at IS NOT NULL AND (clicked_at IS NOT NULL OR submitted_at IS NOT NULL)`
    )
    .get().c;
  const phishPronePercentage = funnel.delivered
    ? +((phishProneRaw / funnel.delivered) * 100).toFixed(1)
    : 0;
  const reportRate = funnel.delivered ? +((funnel.reported / funnel.delivered) * 100).toFixed(1) : 0;
  const educateRate =
    funnel.submitted || funnel.clicked
      ? +((funnel.educated / (funnel.submitted || funnel.clicked)) * 100).toFixed(1)
      : 0;

  const deptRank = db
    .prepare(
      `SELECT p.department,
              COUNT(DISTINCT t.person_id) AS participants,
              ROUND(100.0 * SUM(CASE WHEN t.clicked_at IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1) AS click_rate,
              ROUND(100.0 * SUM(CASE WHEN t.submitted_at IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1) AS submit_rate,
              ROUND(100.0 * SUM(CASE WHEN t.reported_at IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1) AS report_rate,
              ROUND(100.0 * SUM(CASE WHEN t.clicked_at IS NOT NULL OR t.submitted_at IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(*),0), 1) AS phish_prone
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.sent_at IS NOT NULL
       GROUP BY p.department
       ORDER BY phish_prone DESC, submit_rate DESC`
    )
    .all()
    .map((d) => ({
      ...d,
      traffic: traffic(Number(d.phish_prone)),
    }));

  const templateEffect = db
    .prepare(
      `SELECT tpl.name, tpl.category, tpl.difficulty,
              COUNT(DISTINCT ct.id) AS targets,
              ROUND(100.0 * SUM(CASE WHEN ct.clicked_at IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(ct.id),0), 1) AS click_rate,
              ROUND(100.0 * SUM(CASE WHEN ct.submitted_at IS NOT NULL THEN 1 ELSE 0 END) / NULLIF(COUNT(ct.id),0), 1) AS submit_rate
       FROM campaigns c
       JOIN templates tpl ON tpl.id = c.template_id
       JOIN campaign_targets ct ON ct.campaign_id = c.id
       GROUP BY tpl.id
       ORDER BY submit_rate DESC`
    )
    .all();

  const trend = db
    .prepare(
      `SELECT date(event_time) AS day,
              SUM(CASE WHEN event_type='clicked' THEN 1 ELSE 0 END) AS clicks,
              SUM(CASE WHEN event_type='credential_submit' THEN 1 ELSE 0 END) AS submits,
              SUM(CASE WHEN event_type='opened' THEN 1 ELSE 0 END) AS opens,
              SUM(CASE WHEN event_type='reported' THEN 1 ELSE 0 END) AS reports
       FROM behaviors
       WHERE event_time >= datetime('now','localtime', '-30 days')
       GROUP BY date(event_time)
       ORDER BY day`
    )
    .all();

  const recentAlerts = db
    .prepare(
      `SELECT b.event_time, b.event_type, b.ip_address, b.network_type, p.name, p.department, c.name AS campaign_name
       FROM behaviors b
       LEFT JOIN persons p ON p.id = b.person_id
       LEFT JOIN campaigns c ON c.id = b.campaign_id
       WHERE b.event_type IN ('clicked','credential_submit','attachment_download','reported')
       ORDER BY b.event_time DESC LIMIT 15`
    )
    .all();

  const trainStats = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
         SUM(CASE WHEN status IN ('assigned','in_progress','overdue') THEN 1 ELSE 0 END) AS pending,
         SUM(CASE WHEN status='overdue' THEN 1 ELSE 0 END) AS overdue
       FROM trainings`
    )
    .get();

  const recentReports = db
    .prepare(
      `SELECT r.created_at, r.matched, r.reporter_email, r.subject, c.name AS campaign_name, p.name AS person_name
       FROM phish_reports r
       LEFT JOIN campaigns c ON c.id = r.campaign_id
       LEFT JOIN persons p ON p.id = r.person_id
       ORDER BY r.created_at DESC LIMIT 10`
    )
    .all();

  // 阶段4：部门 × 事件类型 风险热力图
  const heatmapRows = db
    .prepare(
      `SELECT COALESCE(p.department, '未知') AS department,
              b.event_type,
              COUNT(*) AS c
       FROM behaviors b
       LEFT JOIN persons p ON p.id = b.person_id
       WHERE b.event_type IN ('opened','clicked','credential_submit','attachment_download','reported','educated','quiz_submit')
         AND b.event_time >= datetime('now','localtime', '-90 days')
       GROUP BY COALESCE(p.department, '未知'), b.event_type`
    )
    .all();
  const eventTypes = ['opened', 'clicked', 'credential_submit', 'attachment_download', 'reported', 'educated', 'quiz_submit'];
  const deptSet = [...new Set(heatmapRows.map((r) => r.department))];
  const heatMatrix = deptSet.map((department) => {
    const row = { department };
    let max = 0;
    for (const et of eventTypes) {
      const hit = heatmapRows.find((r) => r.department === department && r.event_type === et);
      const v = hit ? Number(hit.c) : 0;
      row[et] = v;
      if (v > max) max = v;
    }
    row._max = max;
    return row;
  });

  // 小时 × 事件强度（辅助时间维）
  const hourHeat = db
    .prepare(
      `SELECT CAST(strftime('%H', event_time) AS INTEGER) AS hour,
              SUM(CASE WHEN event_type IN ('clicked','credential_submit') THEN 1 ELSE 0 END) AS risk_events,
              SUM(CASE WHEN event_type='reported' THEN 1 ELSE 0 END) AS reports
       FROM behaviors
       WHERE event_time >= datetime('now','localtime', '-30 days')
       GROUP BY hour
       ORDER BY hour`
    )
    .all();

  res.json(
    ok({
      kpi: {
        campaignCount,
        running,
        personCount,
        highRisk,
        clickRate,
        submitRate,
        phishPronePercentage,
        reportRate,
        educateRate,
        trainCompleteRate: trainStats.total
          ? +((trainStats.completed / trainStats.total) * 100).toFixed(1)
          : 0,
        overdueTrainings: Number(trainStats.overdue) || 0,
      },
      funnel,
      deptRank,
      templateEffect,
      trend,
      recentAlerts,
      trainStats,
      recentReports,
      heatmap: { eventTypes, matrix: heatMatrix },
      hourHeat,
    })
  );
});

// 指标下钻明细：type=delivered/opened/clicked/submitted/reported/educated/phishprone/persons，可按 department 过滤
router.get('/detail', (req, res) => {
  const type = String(req.query.type || '');
  const department = String(req.query.department || '').trim();
  const fieldMap = {
    delivered: 'sent_at',
    opened: 'opened_at',
    clicked: 'clicked_at',
    submitted: 'submitted_at',
    reported: 'reported_at',
    educated: 'educated_at',
  };
  const args = department ? [department] : [];
  if (type === 'persons') {
    const rows = db
      .prepare(
        `SELECT name, department, email, risk_level FROM persons
         WHERE status='active' ${department ? 'AND department=?' : ''} ORDER BY department, name LIMIT 500`
      )
      .all(...args);
    return res.json(ok({ rows: rows.map((r) => ({ ...r, campaign: '', time: '', status: 'active' })) }));
  }
  const field = fieldMap[type];
  if (!field && type !== 'phishprone') return res.status(400).json({ error: 'bad type' });
  const timeExpr = type === 'phishprone' ? 'COALESCE(t.clicked_at, t.submitted_at)' : `t.${field}`;
  const cond = type === 'phishprone' ? '(t.clicked_at IS NOT NULL OR t.submitted_at IS NOT NULL)' : `t.${field} IS NOT NULL`;
  const rows = db
    .prepare(
      `SELECT p.name, p.department, p.email, c.name AS campaign, ${timeExpr} AS time, t.status
       FROM campaign_targets t
       JOIN persons p ON p.id = t.person_id
       JOIN campaigns c ON c.id = t.campaign_id
       WHERE ${cond} ${department ? 'AND p.department=?' : ''}
       ORDER BY time DESC LIMIT 500`
    )
    .all(...args);
  res.json(ok({ rows }));
});
export default router;
