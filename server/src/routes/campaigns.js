import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import crypto from 'crypto';
import { db, transaction } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired, requireRoles } from '../middleware/auth.js';
import { queueCampaignSend } from '../mailer.js';
import { writeAudit, scopedDepartment } from '../audit.js';
import { buildPolicyPack } from '../siem.js';

const router = Router();
router.use(authRequired);

function resolveTargets(filter = {}, { cooldownDays = 0, forceCooldown = false, scopedDept = null } = {}) {
  const where = ["status = 'active'"];
  const params = [];
  if (scopedDept) {
    where.push('department = ?');
    params.push(scopedDept);
  }
  if (filter.departments?.length) {
    where.push(`department IN (${filter.departments.map(() => '?').join(',')})`);
    params.push(...filter.departments);
  }
  if (filter.positions?.length) {
    where.push(`position IN (${filter.positions.map(() => '?').join(',')})`);
    params.push(...filter.positions);
  }
  if (filter.rank_levels?.length) {
    where.push(`rank_level IN (${filter.rank_levels.map(() => '?').join(',')})`);
    params.push(...filter.rank_levels);
  }
  if (filter.person_ids?.length) {
    where.push(`id IN (${filter.person_ids.map(() => '?').join(',')})`);
    params.push(...filter.person_ids);
  }
  if (filter.emails?.length) {
    where.push(`email IN (${filter.emails.map(() => '?').join(',')})`);
    params.push(...filter.emails);
  }

  let people = db.prepare(`SELECT * FROM persons WHERE ${where.join(' AND ')}`).all(...params);

  if (cooldownDays > 0 && !forceCooldown) {
    const skipped = [];
    const cooled = [];
    for (const p of people) {
      if (!p.last_campaign_at) {
        cooled.push(p);
        continue;
      }
      const row = db
        .prepare(
          `SELECT CASE WHEN datetime(?) > datetime('now','localtime', ?) THEN 1 ELSE 0 END AS in_cooldown`
        )
        .get(p.last_campaign_at, `-${Number(cooldownDays)} days`);
      if (row.in_cooldown) skipped.push(p);
      else cooled.push(p);
    }
    return { people: cooled, skipped };
  }
  return { people, skipped: [] };
}

function getCampaignStats(campaignId) {
  const targets = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS sent,
         COALESCE(SUM(CASE WHEN opened_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS opened,
         COALESCE(SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
         COALESCE(SUM(CASE WHEN downloaded_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS downloaded,
         COALESCE(SUM(CASE WHEN submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted,
         COALESCE(SUM(CASE WHEN educated_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS educated,
         COALESCE(SUM(CASE WHEN reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reported,
         COALESCE(SUM(CASE WHEN click_count >= 2 THEN 1 ELSE 0 END), 0) AS repeat_clickers
       FROM campaign_targets WHERE campaign_id = ?`
    )
    .get(campaignId);
  return targets;
}

router.post('/preview-targets', (req, res, next) => {
  try {
    const filter = req.body?.target_filter || {};
    const cooldownDays = Number(req.body?.cooldown_days ?? 30);
    const forceCooldown = !!req.body?.force_cooldown;
    const scopedDept = scopedDepartment(req.user);
    const { people, skipped } = resolveTargets(filter, { cooldownDays, forceCooldown, scopedDept });
    res.json(
      ok({
        target_count: people.length,
        cooldown_skipped: skipped.length,
        sample: people.slice(0, 8).map((p) => ({
          name: p.name,
          email: p.email,
          department: p.department,
          position: p.position,
        })),
        skipped_sample: skipped.slice(0, 5).map((p) => ({
          name: p.name,
          email: p.email,
          last_campaign_at: p.last_campaign_at,
        })),
      })
    );
  } catch (e) {
    next(e);
  }
});

router.get('/', (req, res) => {
  const { status, q, page = 1, page_size = 20 } = req.query;
  const where = [];
  const params = [];
  if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(name LIKE ? OR subject LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM campaigns ${clause}`).get(...params).c;
  const offset = (Number(page) - 1) * Number(page_size);
  const list = db
    .prepare(`SELECT * FROM campaigns ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, Number(page_size), offset)
    .map((c) => ({
      ...c,
      target_filter: JSON.parse(c.target_filter || '{}'),
      stats: getCampaignStats(c.id),
    }));
  res.json(ok({ list, total, page: Number(page), page_size: Number(page_size) }));
});

router.get('/:id', (req, res, next) => {
  try {
    const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!campaign) throw fail(2001, '演练不存在', 404);
    const targets = db
      .prepare(
        `SELECT t.*, p.name, p.email, p.department, p.position, p.risk_score, p.risk_level
         FROM campaign_targets t JOIN persons p ON p.id = t.person_id
         WHERE t.campaign_id = ? ORDER BY t.click_count DESC, t.submitted_at DESC`
      )
      .all(req.params.id);
    const behaviors = db
      .prepare(
        `SELECT * FROM behaviors WHERE campaign_id = ? ORDER BY event_time DESC LIMIT 200`
      )
      .all(req.params.id);
    res.json(
      ok({
        ...campaign,
        target_filter: JSON.parse(campaign.target_filter || '{}'),
        stats: getCampaignStats(campaign.id),
        targets,
        behaviors,
      })
    );
  } catch (e) {
    next(e);
  }
});

router.post('/', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const body = req.body || {};
    const asDraft = !!body.as_draft;
    const name = String(body.name || '').trim() || (asDraft ? `未命名演练 ${new Date().toLocaleString('zh-CN')}` : '');
    if (!name) throw fail(1004, '演练名称必填');
    const id = uuid();
    let subject = body.subject;
    let body_html = body.body_html;
    let sender_name = body.sender_name;
    let sender_email = body.sender_email;

    if (body.template_id) {
      const tpl = db.prepare('SELECT * FROM templates WHERE id = ?').get(body.template_id);
      if (tpl) {
        subject = subject || tpl.subject;
        body_html = body_html || tpl.body_html;
        sender_name = sender_name || tpl.sender_name;
        sender_email = sender_email || tpl.sender_email;
        db.prepare('UPDATE templates SET usage_count = usage_count + 1 WHERE id = ?').run(tpl.id);
      }
    }

    // 绑定真实 SMTP 时：发件邮箱必须合法；163 等强制与账号一致
    const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (body.smtp_config_id) {
      const smtp = db.prepare('SELECT * FROM smtp_configs WHERE id = ?').get(body.smtp_config_id);
      if (!smtp) throw fail(2001, '所选 SMTP 通道不存在');
      const account = String(smtp.sender_email || smtp.username || '').trim();
      const host = String(smtp.host || '').toLowerCase();
      const strict = /163\.com|126\.com|qq\.com|exmail\.qq\.com|qiye\.aliyun/.test(host);
      if (!EMAIL_OK.test(String(sender_email || ''))) {
        if (EMAIL_OK.test(account)) sender_email = account;
        else if (!asDraft) throw fail(1004, '显示发件人邮箱格式不正确，请填写真实邮箱地址');
        else sender_email = account || 'it-support@company.local';
      }
      if (strict && EMAIL_OK.test(account) && String(sender_email).toLowerCase() !== account.toLowerCase()) {
        sender_email = account;
      }
    } else if (sender_email && !EMAIL_OK.test(String(sender_email))) {
      if (!asDraft) throw fail(1004, '显示发件人邮箱格式不正确');
      sender_email = 'it-support@company.local';
    }

    const filter = body.target_filter || {};
    const scopedDept = scopedDepartment(req.user);
    if (scopedDept) {
      filter.departments = filter.departments?.length
        ? filter.departments.filter((d) => d === scopedDept)
        : [scopedDept];
    }
    const emptyAudience =
      !filter.emails?.length &&
      !filter.departments?.length &&
      !filter.person_ids?.length &&
      !filter.positions?.length &&
      !filter.rank_levels?.length;
    let people = [];
    let skipped = [];
    if (asDraft && emptyAudience) {
      people = [];
      skipped = [];
    } else {
      ({ people, skipped } = resolveTargets(filter, {
        cooldownDays: body.cooldown_days ?? 30,
        forceCooldown: !!body.force_cooldown,
        scopedDept,
      }));
    }
    if (!asDraft && !people.length) {
      throw fail(
        2004,
        skipped.length
          ? `受众为空：有 ${skipped.length} 人仍在冷却期内，请调整筛选或勾选强制刷新冷却期`
          : '受众为空，请调整部门/职级筛选'
      );
    }

    db.prepare(
      `INSERT INTO campaigns
       (id, name, type, status, description, template_id, landing_page_id, smtp_config_id,
        sender_name, sender_email, reply_to, subject, body_html, carrier_type, send_type, send_time,
        batch_size, batch_interval, rate_limit, cooldown_days, target_filter, target_count,
        loop_enabled, loop_cron, creator_id,
        plan_goals, plan_scope, plan_schedule, auth_ref, auth_approver, auth_date, legal_confirmed)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
               ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      body.type || 'phishing_email',
      body.description || body.plan_goals || '',
      body.template_id || null,
      body.landing_page_id || null,
      body.smtp_config_id || null,
      sender_name || 'IT技术支持',
      sender_email || 'it-support@company.local',
      body.reply_to || null,
      subject || '系统通知',
      body_html || '<p>请点击链接完成验证</p>',
      body.carrier_type || 'link',
      body.send_type || 'immediate',
      body.send_time || null,
      body.batch_size || 50,
      body.batch_interval || 5,
      body.rate_limit || 30,
      body.cooldown_days || 30,
      JSON.stringify(filter),
      people.length,
      body.loop_enabled ? 1 : 0,
      body.loop_cron || null,
      req.user.id,
      body.plan_goals || null,
      body.plan_scope || null,
      body.plan_schedule || null,
      body.auth_ref || null,
      body.auth_approver || null,
      body.auth_date || null,
      body.legal_confirmed ? 1 : 0
    );

    if (people.length) {
      const insertTarget = db.prepare(
        `INSERT INTO campaign_targets (id, campaign_id, person_id, track_token) VALUES (?, ?, ?, ?)`
      );
      const tx = transaction((list) => {
        for (const p of list) {
          insertTarget.run(uuid(), id, p.id, crypto.randomBytes(16).toString('hex'));
        }
      });
      tx(people);
    }

    writeAudit(req, {
      action_type: 'create',
      resource_type: 'campaign',
      resource_id: id,
      detail: asDraft
        ? `保存草稿 ${name}，受众 ${people.length}`
        : `创建演练 ${name}，受众 ${people.length}，冷却跳过 ${skipped.length}`,
    });
    res.json(
      ok(
        {
          id,
          as_draft: asDraft,
          target_count: people.length,
          status: 'draft',
          cooldown_skipped: skipped.length,
        },
        asDraft ? '草稿已保存' : 'success'
      )
    );
  } catch (e) {
    next(e);
  }
});

router.put('/:id', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const old = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!old) throw fail(2001, '演练不存在', 404);
    if (!['draft', 'pending', 'paused'].includes(old.status)) {
      throw fail(2003, '当前状态不允许完整编辑');
    }
    const d = { ...old, ...req.body };
    if (req.body.target_filter) {
      const filter = req.body.target_filter;
      const emptyAudience =
        !filter.emails?.length &&
        !filter.departments?.length &&
        !filter.person_ids?.length &&
        !filter.positions?.length &&
        !filter.rank_levels?.length;
      if (req.body.as_draft && emptyAudience) {
        db.prepare('DELETE FROM campaign_targets WHERE campaign_id = ?').run(req.params.id);
        d.target_count = 0;
        d.target_filter = JSON.stringify(filter);
      } else {
        const peopleResult = resolveTargets(filter, {
          cooldownDays: d.cooldown_days || 30,
          forceCooldown: !!req.body.force_cooldown,
          scopedDept: scopedDepartment(req.user),
        });
        const people = peopleResult.people;
        db.prepare('DELETE FROM campaign_targets WHERE campaign_id = ?').run(req.params.id);
        const insertTarget = db.prepare(
          `INSERT INTO campaign_targets (id, campaign_id, person_id, track_token) VALUES (?, ?, ?, ?)`
        );
        const tx = transaction((list) => {
          for (const p of list) {
            insertTarget.run(uuid(), req.params.id, p.id, crypto.randomBytes(16).toString('hex'));
          }
        });
        tx(people);
        d.target_count = people.length;
        d.target_filter = JSON.stringify(filter);
      }
    } else {
      d.target_filter = old.target_filter;
    }

    db.prepare(
      `UPDATE campaigns SET name=?, description=?, template_id=?, landing_page_id=?, smtp_config_id=?,
       sender_name=?, sender_email=?, reply_to=?, subject=?, body_html=?, carrier_type=?, send_type=?,
       send_time=?, batch_size=?, batch_interval=?, rate_limit=?, cooldown_days=?, target_filter=?,
       target_count=?, loop_enabled=?, loop_cron=?,
       plan_goals=?, plan_scope=?, plan_schedule=?, auth_ref=?, auth_approver=?, auth_date=?, legal_confirmed=?,
       updated_at=datetime('now','localtime') WHERE id=?`
    ).run(
      d.name,
      d.description,
      d.template_id,
      d.landing_page_id,
      d.smtp_config_id,
      d.sender_name,
      d.sender_email,
      d.reply_to,
      d.subject,
      d.body_html,
      d.carrier_type,
      d.send_type,
      d.send_time,
      d.batch_size,
      d.batch_interval,
      d.rate_limit,
      d.cooldown_days,
      typeof d.target_filter === 'string' ? d.target_filter : JSON.stringify(d.target_filter || {}),
      d.target_count,
      d.loop_enabled ? 1 : 0,
      d.loop_cron,
      d.plan_goals || null,
      d.plan_scope || null,
      d.plan_schedule || null,
      d.auth_ref || null,
      d.auth_approver || null,
      d.auth_date || null,
      d.legal_confirmed ? 1 : 0,
      req.params.id
    );
    res.json(ok({ id: req.params.id }));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/publish', requireRoles('admin'), (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    if (!['draft', 'paused', 'pending'].includes(c.status)) throw fail(2003, '状态不允许发布');
    db.prepare(
      `UPDATE campaigns SET status='published', published_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    writeAudit(req, {
      action_type: 'publish',
      resource_type: 'campaign',
      resource_id: req.params.id,
      detail: `发布演练 ${c.name}`,
    });
    res.json(ok(true, '已发布，可启动投放'));
  } catch (e) {
    next(e);
  }
});

/** 提交审批：draft → pending */
router.post('/:id/submit-approval', (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    if (!['draft', 'paused'].includes(c.status)) throw fail(2003, '仅草稿/暂停可提交审批');
    if (!c.target_count) throw fail(2003, '请先配置投放受众');
    if (!c.subject || !c.body_html) throw fail(2003, '邮件主题与正文不能为空');
    db.prepare(
      `UPDATE campaigns SET status='pending', updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    writeAudit(req, {
      action_type: 'submit_approval',
      resource_type: 'campaign',
      resource_id: req.params.id,
      detail: `提交审批 ${c.name}${req.body?.note ? '：' + req.body.note : ''}`,
    });
    res.json(ok(true, '已提交审批'));
  } catch (e) {
    next(e);
  }
});

/** 审批通过：pending → published */
router.post('/:id/approve', requireRoles('admin', 'auditor'), (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    if (c.status !== 'pending') throw fail(2003, '仅待审批状态可通过');
    db.prepare(
      `UPDATE campaigns SET status='published', published_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    writeAudit(req, {
      action_type: 'approve',
      resource_type: 'campaign',
      resource_id: req.params.id,
      detail: `审批通过 ${c.name}${req.body?.note ? '：' + req.body.note : ''}`,
    });
    res.json(ok(true, '审批已通过'));
  } catch (e) {
    next(e);
  }
});

/** 审批驳回：pending → draft */
router.post('/:id/reject', requireRoles('admin', 'auditor'), (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    if (c.status !== 'pending') throw fail(2003, '仅待审批状态可驳回');
    const reason = (req.body?.reason || '').trim() || '未填写原因';
    db.prepare(`UPDATE campaigns SET status='draft', updated_at=datetime('now','localtime') WHERE id=?`).run(req.params.id);
    writeAudit(req, {
      action_type: 'reject',
      resource_type: 'campaign',
      resource_id: req.params.id,
      detail: `审批驳回 ${c.name}：${reason}`,
    });
    res.json(ok(true, '已驳回'));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/start', requireRoles('admin', 'dept_security', 'operator'), async (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    if (['draft', 'pending'].includes(c.status)) {
      // 已取消审批流：启动时自动发布
      db.prepare(
        `UPDATE campaigns SET status='published', published_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`
      ).run(req.params.id);
      c.status = 'published';
    } else if (!['published', 'paused', 'scheduled'].includes(c.status)) {
      throw fail(2003, '当前状态不允许启动（需为草稿/待发布/已发布/暂停/定时中）');
    }

    const isScheduled =
      c.send_type === 'scheduled' &&
      c.send_time &&
      new Date(c.send_time.replace(' ', 'T')).getTime() > Date.now();

    if (isScheduled) {
      db.prepare(
        `UPDATE campaigns SET status='scheduled', paused_at=NULL, updated_at=datetime('now','localtime') WHERE id=?`
      ).run(req.params.id);
      writeAudit(req, {
        action_type: 'schedule',
        resource_type: 'campaign',
        resource_id: req.params.id,
        detail: `定时投放 ${c.name} @ ${c.send_time}`,
      });
      res.json(ok(true, `已预约定时投放：${c.send_time}`));
      return;
    }

    db.prepare(
      `UPDATE campaigns SET status='running', started_at=COALESCE(started_at, datetime('now','localtime')),
       paused_at=NULL, updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    writeAudit(req, {
      action_type: 'start',
      resource_type: 'campaign',
      resource_id: req.params.id,
      detail: `启动演练 ${c.name}`,
    });
    queueCampaignSend(req.params.id);
    const real = !!c.smtp_config_id;
    res.json(
      ok({
        delivery_mode: real ? 'real_smtp' : 'simulate',
        smtp_bound: real,
        message: real
          ? '演练已启动，正在通过 SMTP 真实投递（请查收件箱/垃圾箱）'
          : '演练已启动，但未绑定邮箱通道：当前为模拟发送，收件箱不会收到邮件',
      })
    );
  } catch (e) {
    next(e);
  }
});

router.post('/:id/copy', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const old = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!old) throw fail(2001, '演练不存在', 404);
    const id = uuid();
    const filter = JSON.parse(old.target_filter || '{}');
    const { people } = resolveTargets(filter, {
      cooldownDays: 0,
      forceCooldown: true,
      scopedDept: scopedDepartment(req.user),
    });
    db.prepare(
      `INSERT INTO campaigns
       (id, name, type, status, description, template_id, landing_page_id, smtp_config_id,
        sender_name, sender_email, reply_to, subject, body_html, carrier_type, send_type, send_time,
        batch_size, batch_interval, rate_limit, cooldown_days, target_filter, target_count,
        loop_enabled, loop_cron, creator_id)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      `${old.name}（副本）`,
      old.type,
      old.description,
      old.template_id,
      old.landing_page_id,
      old.smtp_config_id,
      old.sender_name,
      old.sender_email,
      old.reply_to,
      old.subject,
      old.body_html,
      old.carrier_type,
      old.send_type,
      null,
      old.batch_size,
      old.batch_interval,
      old.rate_limit,
      old.cooldown_days,
      old.target_filter,
      people.length,
      old.loop_enabled,
      old.loop_cron,
      req.user.id
    );
    const insertTarget = db.prepare(
      `INSERT INTO campaign_targets (id, campaign_id, person_id, track_token) VALUES (?, ?, ?, ?)`
    );
    transaction((list) => {
      for (const p of list) insertTarget.run(uuid(), id, p.id, crypto.randomBytes(16).toString('hex'));
    })(people);
    writeAudit(req, {
      action_type: 'copy',
      resource_type: 'campaign',
      resource_id: id,
      detail: `复制演练自 ${old.id}`,
    });
    res.json(ok({ id, target_count: people.length }));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/pause', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    db.prepare(
      `UPDATE campaigns SET status='paused', paused_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    res.json(ok(true, '已暂停投放'));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/finish', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    db.prepare(
      `UPDATE campaigns SET status='finished', finished_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/emergency-recall', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    db.prepare(
      `UPDATE campaigns SET status='finished', finished_at=datetime('now','localtime'), updated_at=datetime('now','localtime') WHERE id=?`
    ).run(req.params.id);
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action_type, resource_type, resource_id, detail)
       VALUES (?, ?, 'emergency_recall', 'campaign', ?, '紧急回收演练页面')`
    ).run(uuid(), req.user.id, req.params.id);
    res.json(ok(true, '已紧急终止并回收'));
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    if (!['draft', 'finished', 'paused'].includes(c.status)) {
      throw fail(2003, '仅草稿/已结束/已暂停可删除');
    }
    db.prepare('DELETE FROM campaign_targets WHERE campaign_id = ?').run(req.params.id);
    db.prepare('DELETE FROM behaviors WHERE campaign_id = ?').run(req.params.id);
    db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

router.get('/:id/realtime', (req, res, next) => {
  try {
    const stats = getCampaignStats(req.params.id);
    const recent = db
      .prepare(
        `SELECT b.event_type, b.event_time, b.ip_address, b.network_type, b.browser_info, b.os_info,
                b.metadata, p.name, p.department
         FROM behaviors b LEFT JOIN persons p ON p.id = b.person_id
         WHERE b.campaign_id = ? ORDER BY b.event_time DESC LIMIT 30`
      )
      .all(req.params.id);
    const dept = db
      .prepare(
        `SELECT p.department,
                COUNT(DISTINCT t.person_id) AS total,
                SUM(CASE WHEN t.clicked_at IS NOT NULL THEN 1 ELSE 0 END) AS clicked,
                SUM(CASE WHEN t.submitted_at IS NOT NULL THEN 1 ELSE 0 END) AS submitted
         FROM campaign_targets t JOIN persons p ON p.id = t.person_id
         WHERE t.campaign_id = ? GROUP BY p.department`
      )
      .all(req.params.id);
    const highRisk = db
      .prepare(
        `SELECT p.name, p.email, p.department, t.click_count, t.open_count, t.submitted_at
         FROM campaign_targets t JOIN persons p ON p.id = t.person_id
         WHERE t.campaign_id = ? AND (t.click_count >= 2 OR t.submitted_at IS NOT NULL)
         ORDER BY t.click_count DESC, t.submitted_at DESC LIMIT 20`
      )
      .all(req.params.id);

    const alerts = [];
    if ((stats.submitted || 0) > 0 && stats.sent > 0) {
      const rate = (stats.submitted / stats.sent) * 100;
      if (rate >= 20) {
        alerts.push({
          level: 'high',
          message: `中招率已达 ${rate.toFixed(1)}%，建议暂停投放并启动定向培训`,
        });
      }
    }
    if ((stats.repeat_clickers || 0) > 0) {
      alerts.push({
        level: 'medium',
        message: `发现 ${stats.repeat_clickers} 名重复点击人员，已标记高频高危`,
      });
    }

    res.json(ok({ stats, recent, dept, highRisk, alerts }));
  } catch (e) {
    next(e);
  }
});

/** 完整演练生命周期：事前 / 事中 / 事后 */
router.get('/:id/lifecycle', (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    const stats = getCampaignStats(req.params.id);
    const wl = (() => {
      try {
        return JSON.parse(
          db.prepare(`SELECT value FROM settings WHERE key='mail_gateway_whitelist'`).get()?.value || '{}'
        );
      } catch {
        return {};
      }
    })();
    const smtpOk =
      !!c.smtp_config_id ||
      db.prepare(`SELECT value FROM settings WHERE key='simulate_send'`).get()?.value !== 'false';
    const hasReport = !!db
      .prepare(`SELECT id FROM reports_archive WHERE campaign_id=? ORDER BY created_at DESC LIMIT 1`)
      .get(req.params.id);
    const hasReview = !!db.prepare(`SELECT id FROM drill_reviews WHERE campaign_id=? LIMIT 1`).get(req.params.id);
    const trainCount = db
      .prepare(`SELECT COUNT(*) AS c FROM trainings WHERE campaign_id=?`)
      .get(req.params.id).c;
    const trainDone = db
      .prepare(`SELECT COUNT(*) AS c FROM trainings WHERE campaign_id=? AND status='completed'`)
      .get(req.params.id).c;

    const pre = [
      {
        id: 'plan',
        label: '演练方案（名称/时间窗）',
        done: !!(c.plan_schedule || c.send_time),
        hint: '创建向导第 1 步填写',
      },
      {
        id: 'whitelist',
        label: '邮件网关白名单',
        done: !!wl.enabled,
        hint: '系统集成页配置并导出',
      },
      {
        id: 'audience',
        label: '受众已锁定',
        done: (c.target_count || 0) > 0,
        hint: `当前 ${c.target_count || 0} 人`,
      },
      {
        id: 'smtp',
        label: '投递通道就绪（建议绑定真实 SMTP）',
        done: smtpOk,
        hint: c.smtp_config_id
          ? '已绑定 SMTP（将真实发信）'
          : '未绑定 SMTP → 仅模拟送达，收件箱无信',
      },
      {
        id: 'publish',
        label: '发布',
        done: ['published', 'scheduled', 'running', 'paused', 'finished'].includes(c.status),
        hint: c.status === 'draft' ? '未发布（启动时自动发布）' : c.status === 'pending' ? '待发布（启动时自动发布）' : c.status,
      },
    ];

    const failRow = db
      .prepare(
        `SELECT metadata FROM behaviors WHERE campaign_id=? AND event_type='send_failed'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(c.id);
    let failHint = '';
    if (failRow?.metadata) {
      try {
        failHint = JSON.parse(failRow.metadata)?.error || '';
      } catch {
        failHint = '';
      }
    }
    const failedCnt = db
      .prepare(
        `SELECT COUNT(*) AS c FROM campaign_targets WHERE campaign_id=? AND status='failed'`
      )
      .get(c.id)?.c || 0;

    const mid = [
      {
        id: 'start',
        label: '已启动投放',
        done: ['running', 'paused', 'finished'].includes(c.status) || !!c.started_at,
        hint: c.started_at || '待启动',
      },
      {
        id: 'deliver',
        label: '邮件送达',
        done: (stats.sent || 0) > 0,
        hint:
          failedCnt > 0 && !(stats.sent > 0)
            ? `失败 ${failedCnt}/${stats.total || 0}${failHint ? ` · ${failHint}` : ''}`
            : `${stats.sent || 0}/${stats.total || 0}${failHint && failedCnt ? ` · 部分失败: ${failHint}` : ''}`,
      },
      {
        id: 'engage',
        label: '产生行为（打开/点击/中招）',
        done: (stats.opened || 0) + (stats.clicked || 0) + (stats.submitted || 0) > 0,
        hint: `开${stats.opened || 0} 点${stats.clicked || 0} 中${stats.submitted || 0}`,
      },
      {
        id: 'educate',
        label: '即时教育/举报',
        done: (stats.educated || 0) + (stats.reported || 0) > 0,
        hint: `教育${stats.educated || 0} 举报${stats.reported || 0}`,
      },
      {
        id: 'monitor',
        label: '实时监控中或已结束',
        done: ['running', 'paused', 'finished'].includes(c.status),
        hint: c.status,
      },
    ];

    const post = [
      {
        id: 'finish',
        label: '演练已结束',
        done: c.status === 'finished' || !!c.finished_at,
        hint: c.finished_at || '进行中可手动结束',
      },
      {
        id: 'report',
        label: '分析报告已生成',
        done: hasReport,
        hint: hasReport ? '可导出 HTML/Excel' : '前往报表中心生成',
      },
      {
        id: 'training',
        label: '培训任务闭环',
        done: trainCount > 0,
        hint: trainCount ? `完成 ${trainDone}/${trainCount}` : '中招后自动派课',
      },
      {
        id: 'review',
        label: '复盘与策略导出',
        done: hasReview,
        hint: hasReview ? '已保存复盘' : '导出策略或规划下一轮',
      },
    ];

    const preDone = pre.every((x) => x.done);
    const midDone = mid.filter((x) => x.done).length;
    const postDone = post.filter((x) => x.done).length;

    let phase = '事前';
    let next_action = { action: 'complete_plan', label: '完善方案后启动投放' };
    if (!preDone) {
      phase = '事前';
      const miss = pre.find((x) => !x.done);
      next_action = { action: miss?.id || 'plan', label: `待完成：${miss?.label || '事前准备'}` };
      if (c.status === 'pending' || c.status === 'draft') {
        next_action = { action: 'start', label: '启动投放' };
      }
    } else if (c.status === 'published' || c.status === 'scheduled') {
      phase = '事中';
      next_action = { action: 'start', label: '启动投放' };
    } else if (c.status === 'running' || c.status === 'paused') {
      phase = '事中';
      next_action = { action: 'monitor', label: '持续监控；达标后结束演练并生成报告' };
    } else if (c.status === 'finished') {
      phase = '事后';
      if (!hasReport) next_action = { action: 'report', label: '生成多维分析报告' };
      else if (!hasReview) next_action = { action: 'review', label: '完成复盘并导出策略 / 规划下一轮' };
      else next_action = { action: 'done', label: '本轮闭环已完成' };
    }

    const readiness =
      Math.round(
        ((pre.filter((x) => x.done).length + midDone + postDone) / (pre.length + mid.length + post.length)) * 100
      ) || 0;

    res.json(
      ok({
        campaign_id: c.id,
        status: c.status,
        phase,
        readiness,
        next_action,
        phases: {
          事前: { items: pre, done: pre.filter((x) => x.done).length, total: pre.length },
          事中: { items: mid, done: midDone, total: mid.length },
          事后: { items: post, done: postDone, total: post.length },
        },
        stats,
      })
    );
  } catch (e) {
    next(e);
  }
});

/** 阶段1产出：授权函 HTML */
router.get('/:id/authorization-letter', (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    const org = db.prepare(`SELECT value FROM settings WHERE key='org_name'`).get()?.value || '本组织';
    const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"/><title>钓鱼演练授权函</title>
<style>body{font-family:sans-serif;max-width:720px;margin:40px auto;line-height:1.7;color:#111}
h1{font-size:22px;text-align:center}.meta{color:#555;font-size:14px}table{width:100%;border-collapse:collapse;margin:16px 0}
td,th{border:1px solid #ddd;padding:8px;text-align:left}.sign{margin-top:48px;display:flex;justify-content:space-between}</style></head><body>
<h1>${org}<br/>钓鱼邮件安全意识演练授权函</h1>
<p class="meta">编号：${c.auth_ref || '（待填写）'} · 日期：${c.auth_date || new Date().toISOString().slice(0, 10)}</p>
<p>为提升员工网络安全意识，经法务/人力资源与信息安全部门评估，批准开展如下演练：</p>
<table>
<tr><th>演练名称</th><td>${c.name}</td></tr>
<tr><th>演练目标</th><td>${c.plan_goals || c.description || '—'}</td></tr>
<tr><th>覆盖范围</th><td>${c.plan_scope || c.target_filter || '—'}</td></tr>
<tr><th>计划时间</th><td>${c.plan_schedule || c.send_time || '按发布后投放'}</td></tr>
<tr><th>发件伪装</th><td>${c.sender_name} &lt;${c.sender_email}&gt;</td></tr>
<tr><th>审批人</th><td>${c.auth_approver || '—'}</td></tr>
</table>
<p>授权范围内允许：向指定员工发送仿真钓鱼邮件、记录打开/点击/提交等行为、展示教育页并下发培训任务。演练数据仅用于安全意识提升，不得用于绩效考核以外的惩戒。</p>
<p>邮件将携带演练标记头 <code>X-Phishing-Drill: true</code>，请网关按白名单放行。</p>
<div class="sign"><div>申请人：____________</div><div>审批人：${c.auth_approver || '____________'}</div><div>日期：____________</div></div>
</body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (e) {
    next(e);
  }
});

/** 阶段5：复盘包（策略建议 + 高危名单 + 培训） */
router.get('/:id/review', (req, res, next) => {
  try {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!c) throw fail(2001, '演练不存在', 404);
    const policy = buildPolicyPack(req.params.id);
    const highRisk = db
      .prepare(
        `SELECT p.id, p.name, p.email, p.department, p.risk_level, t.click_count, t.submitted_at, t.educated_at, t.reported_at
         FROM campaign_targets t JOIN persons p ON p.id = t.person_id
         WHERE t.campaign_id=? AND (t.submitted_at IS NOT NULL OR t.click_count >= 2)
         ORDER BY t.submitted_at DESC, t.click_count DESC LIMIT 50`
      )
      .all(req.params.id);
    const trainings = db
      .prepare(
        `SELECT t.status, COUNT(*) AS c FROM trainings t WHERE t.campaign_id=? GROUP BY t.status`
      )
      .all(req.params.id);
    const reviews = db
      .prepare(`SELECT * FROM drill_reviews WHERE campaign_id=? ORDER BY created_at DESC LIMIT 5`)
      .all(req.params.id);
    res.json(ok({ campaign: c, policy, highRisk, trainings, reviews }));
  } catch (e) {
    next(e);
  }
});

/** 阶段5：导出 SOC/网关策略 */
router.get('/:id/policy-export', (req, res, next) => {
  try {
    const pack = buildPolicyPack(req.params.id);
    if (!pack) throw fail(2001, '演练不存在', 404);
    const format = String(req.query.format || 'json');
    if (format === 'txt') {
      const lines = [
        `# PhishDrill Policy Pack — ${pack.campaign.name}`,
        `# generated ${pack.generated_at}`,
        '',
        '## Mail Gateway',
        ...pack.mail_gateway_rules.map((r) => `- ${r.type}: ${JSON.stringify(r)}`),
        '',
        '## SOC Rules',
        ...pack.soc_rules.map((r) => `- ${r.id}: ${r.title} => ${r.action}`),
        '',
        '## High-frequency keywords',
        (pack.high_frequency_failures.keywords || []).join(', '),
      ];
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="policy-${req.params.id.slice(0, 8)}.txt"`);
      return res.send(lines.join('\n'));
    }
    res.json(ok(pack));
  } catch (e) {
    next(e);
  }
});

/** 阶段5：保存复盘并规划下一轮演练 */
router.post('/:id/plan-next', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const old = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id);
    if (!old) throw fail(2001, '演练不存在', 404);

    const highRiskPeople = db
      .prepare(
        `SELECT p.* FROM campaign_targets t JOIN persons p ON p.id = t.person_id
         WHERE t.campaign_id=? AND (t.submitted_at IS NOT NULL OR t.click_count >= 2)`
      )
      .all(req.params.id);

    // 选更高难度模板
    const harder =
      db
        .prepare(
          `SELECT * FROM templates WHERE status='approved' AND difficulty='hard' ORDER BY usage_count DESC LIMIT 1`
        )
        .get() ||
      db.prepare(`SELECT * FROM templates WHERE status='approved' ORDER BY usage_count DESC LIMIT 1`).get();

    const depts = [...new Set(highRiskPeople.map((p) => p.department))];
    const filter = highRiskPeople.length
      ? { person_ids: highRiskPeople.map((p) => p.id), departments: [], rank_levels: [] }
      : depts.length
        ? { departments: depts, rank_levels: [] }
        : JSON.parse(old.target_filter || '{}');

    const { people } = resolveTargets(filter, {
      cooldownDays: 0,
      forceCooldown: true,
      scopedDept: scopedDepartment(req.user),
    });

    const id = uuid();
    const name = req.body?.name || `${old.name}（复盘强化轮）`;
    db.prepare(
      `INSERT INTO campaigns
       (id, name, type, status, description, template_id, landing_page_id, smtp_config_id,
        sender_name, sender_email, reply_to, subject, body_html, carrier_type, send_type,
        batch_size, batch_interval, rate_limit, cooldown_days, target_filter, target_count,
        creator_id, plan_goals, plan_scope, plan_schedule, legal_confirmed)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'immediate', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(
      id,
      name,
      old.type,
      `基于上一轮复盘自动生成，聚焦高风险部门：${depts.join('、') || '全员'}`,
      harder?.id || old.template_id,
      old.landing_page_id,
      old.smtp_config_id,
      harder?.sender_name || old.sender_name,
      harder?.sender_email || old.sender_email,
      old.reply_to,
      harder?.subject || old.subject,
      harder?.body_html || old.body_html,
      old.carrier_type,
      old.batch_size,
      old.batch_interval,
      old.rate_limit,
      old.cooldown_days,
      JSON.stringify(filter),
      people.length,
      req.user.id,
      '针对上一轮高中招群体提升模板难度并复测',
      depts.join('、') || '高风险受众',
      '建议完成培训后再投放'
    );

    const insertTarget = db.prepare(
      `INSERT INTO campaign_targets (id, campaign_id, person_id, track_token) VALUES (?, ?, ?, ?)`
    );
    transaction((list) => {
      for (const p of list) insertTarget.run(uuid(), id, p.id, crypto.randomBytes(16).toString('hex'));
    })(people);

    const policy = buildPolicyPack(req.params.id);
    const reviewId = uuid();
    db.prepare(
      `INSERT INTO drill_reviews (id, campaign_id, summary, workshop_notes, next_campaign_id, policy_json, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      reviewId,
      req.params.id,
      req.body?.summary || `复盘完成，生成下一轮草稿 ${name}`,
      req.body?.workshop_notes || '',
      id,
      JSON.stringify(policy || {}),
      req.user.id
    );

    writeAudit(req, {
      action_type: 'plan_next',
      resource_type: 'campaign',
      resource_id: id,
      detail: `由 ${old.id} 复盘生成下一轮演练`,
    });

    res.json(ok({ review_id: reviewId, next_campaign_id: id, target_count: people.length, policy }));
  } catch (e) {
    next(e);
  }
});

export default router;
