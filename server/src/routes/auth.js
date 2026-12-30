import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired, requireRoles, signToken, verifyPassword, hashPassword } from '../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) throw fail(1004, '请输入用户名和密码');
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw fail(1005, '用户名或密码错误', 401);
    }
    const token = signToken(user);
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action_type, resource_type, detail, ip_address)
       VALUES (?, ?, 'login', 'user', ?, ?)`
    ).run(uuid(), user.id, `用户 ${username} 登录`, req.ip);
    res.json(
      ok({
        token,
        user: {
          id: user.id,
          username: user.username,
          display_name: user.display_name,
          role: user.role,
          department: user.department,
        },
      })
    );
  } catch (e) {
    next(e);
  }
});

router.get('/me', authRequired, (req, res) => {
  const user = db.prepare('SELECT id, username, display_name, role, department FROM users WHERE id = ?').get(req.user.id);
  res.json(ok(user));
});

router.get('/users', authRequired, requireRoles('admin'), (req, res) => {
  const rows = db
    .prepare('SELECT id, username, display_name, role, department, created_at FROM users ORDER BY created_at DESC')
    .all();
  res.json(ok(rows));
});

router.post('/users', authRequired, requireRoles('admin'), async (req, res, next) => {
  try {
    const { username, password, display_name, role, department } = req.body || {};
    if (!username || !password || !display_name || !role) throw fail(1004, '参数不完整');
    const id = uuid();
    const password_hash = await hashPassword(password);
    db.prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role, department)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, username, password_hash, display_name, role, department || null);
    res.json(ok({ id }));
  } catch (e) {
    next(e);
  }
});

export default router;
