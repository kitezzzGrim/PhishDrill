import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired, requireRoles } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

router.get('/', (req, res) => {
  const { category, difficulty, q } = req.query;
  const where = ["status != 'deleted'"];
  const params = [];
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  if (difficulty) {
    where.push('difficulty = ?');
    params.push(difficulty);
  }
  if (q) {
    where.push('(name LIKE ? OR subject LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  const list = db
    .prepare(`SELECT * FROM templates WHERE ${where.join(' AND ')} ORDER BY usage_count DESC, created_at DESC`)
    .all(...params)
    .map((t) => ({ ...t, tags: JSON.parse(t.tags || '[]') }));
  res.json(ok(list));
});

router.get('/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT category, COUNT(*) AS count FROM templates WHERE status != 'deleted' GROUP BY category ORDER BY count DESC`
    )
    .all();
  res.json(ok(rows));
});

/**
 * 按受众风险智能推荐模板难度
 * query: departments=a,b 或 avg_risk=65
 */
router.get('/recommend', (req, res) => {
  const departments = String(req.query.departments || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let avgRisk = Number(req.query.avg_risk);
  if (!Number.isFinite(avgRisk)) {
    if (departments.length) {
      const placeholders = departments.map(() => '?').join(',');
      const row = db
        .prepare(
          `SELECT AVG(risk_score) AS avg_risk FROM persons WHERE status='active' AND department IN (${placeholders})`
        )
        .get(...departments);
      avgRisk = Number(row?.avg_risk) || 0;
    } else {
      avgRisk = Number(db.prepare(`SELECT AVG(risk_score) AS avg_risk FROM persons WHERE status='active'`).get()?.avg_risk) || 0;
    }
  }

  let difficulty = 'easy';
  if (avgRisk >= 60) difficulty = 'hard';
  else if (avgRisk >= 30) difficulty = 'medium';

  const list = db
    .prepare(
      `SELECT * FROM templates WHERE status='approved' AND difficulty=? ORDER BY usage_count DESC, created_at DESC`
    )
    .all(difficulty)
    .map((t) => ({ ...t, tags: JSON.parse(t.tags || '[]') }));

  // 若该难度无模板，回退全部
  const fallback =
    list.length > 0
      ? list
      : db
          .prepare(`SELECT * FROM templates WHERE status='approved' ORDER BY usage_count DESC`)
          .all()
          .map((t) => ({ ...t, tags: JSON.parse(t.tags || '[]') }));

  res.json(
    ok({
      avg_risk: +avgRisk.toFixed(1),
      recommended_difficulty: difficulty,
      reason:
        difficulty === 'hard'
          ? '受众平均风险较高，推荐高仿真/高强度模板'
          : difficulty === 'medium'
            ? '受众风险中等，推荐常规业务仿冒模板'
            : '受众风险较低，推荐入门识别类模板',
      templates: fallback,
      primary: fallback[0] || null,
    })
  );
});

router.get('/:id', (req, res, next) => {
  try {
    const row = db.prepare('SELECT * FROM templates WHERE id = ?').get(req.params.id);
    if (!row) throw fail(2001, '模板不存在', 404);
    res.json(ok({ ...row, tags: JSON.parse(row.tags || '[]') }));
  } catch (e) {
    next(e);
  }
});

router.post('/', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const {
      name,
      category,
      difficulty,
      subject,
      body_html,
      sender_role,
      sender_name,
      sender_email,
      preview_text,
      tags,
      status,
    } = req.body || {};
    if (!name || !category || !subject || !body_html) throw fail(1004, '模板必填项缺失');
    const id = uuid();
    db.prepare(
      `INSERT INTO templates
       (id, name, category, difficulty, subject, body_html, sender_role, sender_name, sender_email, preview_text, tags, status, creator_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      category,
      difficulty || 'medium',
      subject,
      body_html,
      sender_role || 'IT',
      sender_name || null,
      sender_email || null,
      preview_text || null,
      JSON.stringify(tags || []),
      status || 'approved',
      req.user.id
    );
    res.json(ok({ id }));
  } catch (e) {
    next(e);
  }
});

router.put('/:id', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const old = db.prepare('SELECT * FROM templates WHERE id = ?').get(req.params.id);
    if (!old) throw fail(2001, '模板不存在', 404);
    const d = { ...old, ...req.body };
    db.prepare(
      `UPDATE templates SET name=?, category=?, difficulty=?, subject=?, body_html=?, sender_role=?,
       sender_name=?, sender_email=?, preview_text=?, tags=?, status=?, updated_at=datetime('now','localtime') WHERE id=?`
    ).run(
      d.name,
      d.category,
      d.difficulty,
      d.subject,
      d.body_html,
      d.sender_role,
      d.sender_name,
      d.sender_email,
      d.preview_text,
      JSON.stringify(d.tags || []),
      d.status,
      req.params.id
    );
    res.json(ok({ id: req.params.id }));
  } catch (e) {
    next(e);
  }
});

router.delete('/:id', requireRoles('admin'), (req, res, next) => {
  try {
    db.prepare(`UPDATE templates SET status='deleted', updated_at=datetime('now','localtime') WHERE id=?`).run(
      req.params.id
    );
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

export default router;
