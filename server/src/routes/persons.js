import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db, transaction } from '../db.js';
import { ok, fail, calcRiskScore } from '../utils.js';
import { authRequired, requireRoles } from '../middleware/auth.js';
import { writeAudit, scopedDepartment } from '../audit.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const router = Router();
router.use(authRequired);

router.get('/', (req, res) => {
  const { department, company, q, risk_level, page = 1, page_size = 20 } = req.query;
  const where = [];
  const params = [];
  const scoped = scopedDepartment(req.user);
  if (scoped) {
    where.push('department = ?');
    params.push(scoped);
  } else if (department) {
    where.push('department = ?');
    params.push(department);
  }
  if (company) {
    where.push('company = ?');
    params.push(company);
  }
  if (risk_level) {
    where.push('risk_level = ?');
    params.push(risk_level);
  }
  if (q) {
    where.push('(name LIKE ? OR email LIKE ? OR position LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS c FROM persons ${clause}`).get(...params).c;
  const offset = (Number(page) - 1) * Number(page_size);
  const list = db
    .prepare(
      `SELECT * FROM persons ${clause} ORDER BY risk_score DESC, created_at DESC LIMIT ? OFFSET ?`
    )
    .all(...params, Number(page_size), offset)
    .map((p) => ({ ...p, tags: JSON.parse(p.tags || '[]') }));
  res.json(ok({ list, total, page: Number(page), page_size: Number(page_size) }));
});

router.get('/departments', (req, res) => {
  const scoped = scopedDepartment(req.user);
  if (scoped) return res.json(ok([scoped]));
  const rows = db.prepare('SELECT DISTINCT department FROM persons ORDER BY department').all();
  res.json(ok(rows.map((r) => r.department)));
});

router.get('/companies', (req, res) => {
  const rows = db.prepare("SELECT company, COUNT(*) AS c FROM persons WHERE company IS NOT NULL AND company != '' GROUP BY company ORDER BY c DESC").all();
  res.json(ok(rows.map((r) => ({ company: r.company, count: r.c }))));
});

router.get('/:id', (req, res, next) => {
  try {
    const person = db.prepare('SELECT * FROM persons WHERE id = ?').get(req.params.id);
    if (!person) throw fail(2001, '人员不存在', 404);
    const behaviors = db
      .prepare(
        `SELECT b.*, c.name AS campaign_name FROM behaviors b
         LEFT JOIN campaigns c ON c.id = b.campaign_id
         WHERE b.person_id = ? ORDER BY b.event_time DESC LIMIT 100`
      )
      .all(person.id);
    const trainings = db
      .prepare(
        `SELECT t.*, co.title AS course_title FROM trainings t
         JOIN courses co ON co.id = t.course_id
         WHERE t.person_id = ? ORDER BY t.assign_time DESC`
      )
      .all(person.id);
    res.json(ok({ ...person, tags: JSON.parse(person.tags || '[]'), behaviors, trainings }));
  } catch (e) {
    next(e);
  }
});

router.post('/', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const { name, email, department, position, rank_level, company, office, employee_id, tags } =
      req.body || {};
    if (!name || !email || !department) throw fail(1004, '姓名/邮箱/部门必填');
    if (!EMAIL_RE.test(email)) throw fail(1004, '邮箱格式不正确');
    const scoped = scopedDepartment(req.user);
    if (scoped && department !== scoped) throw fail(1003, '只能添加本部门人员', 403);
    const id = uuid();
    db.prepare(
      `INSERT INTO persons (id, name, email, department, position, rank_level, company, office, employee_id, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      email,
      department,
      String(position || '').trim() || '—',
      rank_level || 'staff',
      company || '本公司',
      office || null,
      employee_id || null,
      JSON.stringify(tags || [])
    );
    res.json(ok({ id }));
  } catch (e) {
    if (String(e.message || '').includes('UNIQUE')) e = fail(2002, '邮箱已存在');
    next(e);
  }
});

router.post('/import', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const rows = req.body?.rows;
    if (!Array.isArray(rows) || !rows.length) throw fail(1004, '导入数据为空');
    const scoped = scopedDepartment(req.user);
    const insert = db.prepare(
      `INSERT OR IGNORE INTO persons (id, name, email, department, position, rank_level, company, office, employee_id, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    let success = 0;
    let skipped = 0;
    const importedEmails = [];
    const tx = transaction((list) => {
      for (const raw of list) {
        const email = String(raw.email || raw.邮箱 || raw.mail || '').trim().toLowerCase();
        const local = email.includes('@') ? email.split('@')[0] : '';
        const rankRaw = String(raw.rank_level || raw.职级 || '').trim().toLowerCase();
        const rankMap = {
          staff: 'staff',
          manager: 'manager',
          executive: 'executive',
          员工: 'staff',
          专员: 'staff',
          经理: 'manager',
          主管: 'manager',
          高管: 'executive',
          总监: 'executive',
        };
        const hasRank = Boolean(String(raw.rank_level || raw.职级 || '').trim());
        const r = {
          name: String(raw.name || raw.姓名 || raw['姓名'] || '').trim(),
          email,
          department: raw.department || raw.部门 || raw.dept || '未分组',
          // 岗位/职级/公司/办公地点/工号均为可选
          position: String(raw.position || raw.岗位 || raw.title || '').trim() || '—',
          rank_level: hasRank
            ? rankMap[rankRaw] || rankMap[String(raw.职级 || '').trim()] || 'staff'
            : 'staff',
          company: String(raw.company || raw.公司 || raw.单位 || '').trim() || '本公司',
          office: String(raw.office || raw.办公地点 || '').trim() || null,
          employee_id: String(raw.employee_id || raw.工号 || '').trim() || null,
          tags: raw.tags || raw.标签 || [],
        };
        if (!r.email || !EMAIL_RE.test(r.email)) {
          skipped++;
          continue;
        }
        if (!r.name) {
          skipped++;
          continue;
        }
        if (!r.department) r.department = '未分组';
        if (scoped && r.department !== scoped) {
          skipped++;
          continue;
        }
        const info = insert.run(
          uuid(),
          r.name,
          r.email,
          r.department,
          r.position,
          r.rank_level,
          r.company,
          r.office,
          r.employee_id,
          JSON.stringify(Array.isArray(r.tags) ? r.tags : String(r.tags || '').split(/[,，]/).filter(Boolean))
        );
        if (info.changes) {
          success++;
          importedEmails.push(r.email);
        } else {
          skipped++;
          // 已存在也视为可投放受众
          importedEmails.push(r.email);
        }
      }
    });
    tx(rows);
    writeAudit(req, {
      action_type: 'import',
      resource_type: 'person',
      detail: `批量导入 success=${success} skipped=${skipped}`,
    });
    res.json(ok({ success, skipped, total: rows.length, emails: [...new Set(importedEmails)] }));
  } catch (e) {
    next(e);
  }
});

router.put('/:id', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const person = db.prepare('SELECT * FROM persons WHERE id = ?').get(req.params.id);
    if (!person) throw fail(2001, '人员不存在', 404);
    const data = { ...person, ...req.body };
    db.prepare(
      `UPDATE persons SET name=?, email=?, department=?, position=?, rank_level=?, company=?, office=?,
       employee_id=?, tags=?, status=?, updated_at=datetime('now','localtime') WHERE id=?`
    ).run(
      data.name,
      data.email,
      data.department,
      data.position,
      data.rank_level,
      data.company,
      data.office,
      data.employee_id,
      JSON.stringify(data.tags || []),
      data.status || 'active',
      req.params.id
    );
    res.json(ok({ id: req.params.id }));
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    db.prepare('DELETE FROM persons WHERE id = ?').run(req.params.id);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

router.post('/recalc-risk', requireRoles('admin', 'dept_security'), (_req, res) => {
  const persons = db.prepare('SELECT id FROM persons').all();
  for (const p of persons) {
    const stats = db
      .prepare(
        `SELECT
           COUNT(DISTINCT CASE WHEN event_type='opened' THEN campaign_id END) AS opens,
           COUNT(DISTINCT CASE WHEN event_type='clicked' THEN campaign_id END) AS clicks,
           COUNT(DISTINCT CASE WHEN event_type='credential_submit' THEN campaign_id END) AS submits,
           COUNT(DISTINCT campaign_id) AS campaigns
         FROM behaviors WHERE person_id = ?`
      )
      .get(p.id);
    const incomplete = db
      .prepare(
        `SELECT COUNT(*) AS c FROM trainings WHERE person_id=? AND status != 'completed'`
      )
      .get(p.id).c;
    const denom = Math.max(stats.campaigns || 1, 1);
    const { score, level } = calcRiskScore({
      openRate: (stats.opens || 0) / denom,
      clickRate: (stats.clicks || 0) / denom,
      submitRate: (stats.submits || 0) / denom,
      trainIncomplete: incomplete > 0 ? 1 : 0,
    });
    db.prepare('UPDATE persons SET risk_score=?, risk_level=? WHERE id=?').run(score, level, p.id);
  }
  res.json(ok(true, '风险评分已刷新'));
});

export default router;
