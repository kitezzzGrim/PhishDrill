import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db, transaction } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();

router.get('/courses', authRequired, (_req, res) => {
  res.json(ok(db.prepare(`SELECT * FROM courses WHERE status='published' ORDER BY created_at`).all()));
});

router.get('/mine', authRequired, (_req, res) => {
  // 逾期催办：截止日已过且未完成 → overdue
  db.prepare(
    `UPDATE trainings SET status='overdue'
     WHERE status IN ('assigned','in_progress')
       AND deadline IS NOT NULL
       AND datetime(deadline) < datetime('now','localtime')`
  ).run();

  const list = db
    .prepare(
      `SELECT t.*, c.title, c.content_type, c.duration_minutes, p.name AS person_name, p.email, p.department
       FROM trainings t
       JOIN courses c ON c.id = t.course_id
       JOIN persons p ON p.id = t.person_id
       ORDER BY
         CASE t.status WHEN 'overdue' THEN 0 WHEN 'assigned' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END,
         t.assign_time DESC`
    )
    .all();
  res.json(ok(list));
});

router.get('/reminders', authRequired, (_req, res) => {
  db.prepare(
    `UPDATE trainings SET status='overdue'
     WHERE status IN ('assigned','in_progress')
       AND deadline IS NOT NULL
       AND datetime(deadline) < datetime('now','localtime')`
  ).run();
  const overdue = db
    .prepare(
      `SELECT t.id, t.deadline, t.status, p.name, p.email, p.department, c.title
       FROM trainings t
       JOIN persons p ON p.id = t.person_id
       JOIN courses c ON c.id = t.course_id
       WHERE t.status='overdue'
       ORDER BY t.deadline ASC LIMIT 50`
    )
    .all();
  res.json(ok({ overdue, count: overdue.length }));
});

router.get('/:id', authRequired, (req, res, next) => {
  try {
    const t = db
      .prepare(
        `SELECT t.*, c.title, c.content, c.content_type, c.quiz_json, c.pass_score, c.duration_minutes
         FROM trainings t JOIN courses c ON c.id = t.course_id WHERE t.id = ?`
      )
      .get(req.params.id);
    if (!t) throw fail(2001, '培训任务不存在', 404);
    res.json(ok({ ...t, quiz_json: JSON.parse(t.quiz_json || '[]') }));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/progress', authRequired, (req, res, next) => {
  try {
    const progress = Number(req.body?.progress) || 0;
    db.prepare(
      `UPDATE trainings SET progress=?, status=CASE WHEN ?>=100 THEN status ELSE 'in_progress' END WHERE id=?`
    ).run(progress, progress, req.params.id);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

router.post('/:id/submit-quiz', authRequired, (req, res, next) => {
  try {
    const t = db
      .prepare(
        `SELECT t.*, c.quiz_json, c.pass_score FROM trainings t JOIN courses c ON c.id=t.course_id WHERE t.id=?`
      )
      .get(req.params.id);
    if (!t) throw fail(2001, '培训任务不存在', 404);
    const quiz = JSON.parse(t.quiz_json || '[]');
    const answers = req.body?.answers || [];
    let correct = 0;
    quiz.forEach((q, i) => {
      if (answers[i] === q.answer) correct++;
    });
    const score = quiz.length ? Math.round((correct / quiz.length) * 100) : 100;
    const passed = score >= (t.pass_score || 80);
    db.prepare(
      `UPDATE trainings SET score=?, progress=100, status=?, complete_time=CASE WHEN ? THEN datetime('now','localtime') ELSE complete_time END WHERE id=?`
    ).run(score, passed ? 'completed' : 'in_progress', passed ? 1 : 0, req.params.id);

    // 考核通过 → 回写演练 educated_at（培训闭环闭环）
    if (passed && t.campaign_id) {
      db.prepare(
        `UPDATE campaign_targets SET educated_at=COALESCE(educated_at, datetime('now','localtime'))
         WHERE campaign_id=? AND person_id=?`
      ).run(t.campaign_id, t.person_id);
      db.prepare(
        `INSERT INTO behaviors (id, campaign_id, person_id, track_token, event_type, metadata)
         VALUES (?, ?, ?, ?, 'educated', ?)`
      ).run(
        uuid(),
        t.campaign_id,
        t.person_id,
        null,
        JSON.stringify({ via: 'training_quiz', training_id: t.id, score })
      );
    }

    res.json(ok({ score, passed, pass_score: t.pass_score || 80 }));
  } catch (e) {
    next(e);
  }
});

router.post('/assign', authRequired, (req, res, next) => {
  try {
    const { person_ids, course_id, campaign_id } = req.body || {};
    if (!person_ids?.length || !course_id) throw fail(1004, '参数不完整');
    const deadline = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    const insert = db.prepare(
      `INSERT INTO trainings (id, person_id, course_id, campaign_id, trigger_type, status, deadline, forced)
       VALUES (?, ?, ?, ?, 'manual', 'assigned', ?, 1)`
    );
    const tx = transaction((ids) => {
      for (const pid of ids) insert.run(uuid(), pid, course_id, campaign_id || null, deadline);
    });
    tx(person_ids);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

export default router;
