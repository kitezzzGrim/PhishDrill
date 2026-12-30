import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired, requireRoles, JWT_SECRET } from '../middleware/auth.js';
import {
  DEFAULT_LOGIN_HTML,
  LANDING_CATALOG,
  findLandingTemplate,
  getLandingCatalog,
} from '../landingCatalog.js';

const router = Router();

// 预览渲染：iframe 顶层导航带不了 Authorization 头，改用 ?t=<JWT> 鉴权（放在全局 authRequired 之前）
router.get('/:id/preview', (req, res) => {
  try {
    jwt.verify(String(req.query.t || ''), JWT_SECRET);
  } catch {
    return res.status(401).send('预览需登录');
  }
  const row = db.prepare('SELECT html_content FROM landing_pages WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).send('落地页不存在');
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.send(row.html_content);
});

router.use(authRequired);

const md5 = (s) => createHash('md5').update(String(s ?? '')).digest('hex');

/**
 * 确保目录模板已写入库；refreshHtml=true 时按名称刷新目录 HTML。
 * 带 catalog_sync_hash 保护：用户自定义过的页面（内容与上次目录同步时不一致）跳过刷新，避免重启覆盖定制。
 */
function ensureLandingCatalogSeed(creatorId = null, { refreshHtml = false } = {}) {
  const existingRows = db
    .prepare('SELECT id, name, html_content, catalog_sync_hash FROM landing_pages')
    .all();
  const byName = new Map(existingRows.map((r) => [r.name, r]));
  const insert = db.prepare(
    `INSERT INTO landing_pages (id, name, description, html_content, form_fields, redirect_type, status, creator_id, catalog_sync_hash)
     VALUES (?, ?, ?, ?, ?, 'education', 'published', ?, ?)`
  );
  const updateHtml = db.prepare(
    `UPDATE landing_pages SET description=?, html_content=?, form_fields=?, catalog_sync_hash=?, updated_at=datetime('now','localtime') WHERE id=?`
  );
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const t of LANDING_CATALOG) {
    const row = byName.get(t.name);
    if (row) {
      if (refreshHtml) {
        const rowHash = md5(row.html_content);
        // 未被用户改过：哈希与上次同步一致，或旧数据无哈希但内容仍与目录相同
        const unmodified =
          (row.catalog_sync_hash != null && row.catalog_sync_hash === rowHash) ||
          (row.catalog_sync_hash == null && row.html_content === t.html_content);
        if (unmodified) {
          updateHtml.run(
            t.description,
            t.html_content,
            JSON.stringify(t.form_fields || []),
            md5(t.html_content),
            row.id
          );
          updated += 1;
        } else {
          skipped += 1; // 用户已自定义：保留定制内容
        }
      }
      continue;
    }
    insert.run(
      uuid(),
      t.name,
      t.description,
      t.html_content,
      JSON.stringify(t.form_fields || []),
      creatorId,
      md5(t.html_content)
    );
    byName.set(t.name, true);
    added += 1;
  }
  return { added, updated, skipped, total: LANDING_CATALOG.length };
}

const FIELDS_FALLBACK = [
  { name: 'username', label: '账号', type: 'text', required: true },
  { name: 'password', label: '密码', type: 'password', required: true },
];

router.get('/catalog', (_req, res) => {
  res.json(
    ok(
      getLandingCatalog().map((t) => ({
        key: t.key,
        name: t.name,
        description: t.description,
        category: t.category,
        tags: t.tags,
        form_fields: t.form_fields,
        html_content: t.html_content,
      }))
    )
  );
});

router.post('/catalog/sync', requireRoles('admin', 'operator'), (req, res, next) => {
  try {
    const result = ensureLandingCatalogSeed(req.user?.id || null, { refreshHtml: true });
    res.json(ok(result));
  } catch (e) {
    next(e);
  }
});

router.get('/', (_req, res) => {
  const list = db
    .prepare(
      `SELECT id, name, description, redirect_type, redirect_url, status, created_at, updated_at
       FROM landing_pages ORDER BY updated_at DESC`
    )
    .all();
  res.json(ok(list));
});

router.get('/:id', (req, res, next) => {
  try {
    const row = db.prepare('SELECT * FROM landing_pages WHERE id = ?').get(req.params.id);
    if (!row) throw fail(2001, '落地页不存在', 404);
    res.json(ok({ ...row, form_fields: JSON.parse(row.form_fields || '[]') }));
  } catch (e) {
    next(e);
  }
});

router.post('/', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const { name, description, html_content, form_fields, redirect_type, redirect_url, status, template_key } =
      req.body || {};
    const preset = template_key ? findLandingTemplate(template_key) : null;
    if (!name && !preset) throw fail(1004, '名称必填');
    const id = uuid();
    db.prepare(
      `INSERT INTO landing_pages (id, name, description, html_content, form_fields, redirect_type, redirect_url, status, creator_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name || preset.name,
      description ?? preset?.description ?? '',
      html_content || preset?.html_content || DEFAULT_LOGIN_HTML,
      JSON.stringify(form_fields || preset?.form_fields || FIELDS_FALLBACK),
      redirect_type || 'education',
      redirect_url || '',
      status || 'published',
      req.user.id
    );
    res.json(ok({ id }));
  } catch (e) {
    next(e);
  }
});

router.put('/:id', requireRoles('admin', 'dept_security', 'operator'), (req, res, next) => {
  try {
    const old = db.prepare('SELECT * FROM landing_pages WHERE id = ?').get(req.params.id);
    if (!old) throw fail(2001, '落地页不存在', 404);
    const d = { ...old, ...req.body };
    db.prepare(
      `UPDATE landing_pages SET name=?, description=?, html_content=?, form_fields=?, redirect_type=?,
       redirect_url=?, status=?, updated_at=datetime('now','localtime') WHERE id=?`
    ).run(
      d.name,
      d.description,
      d.html_content,
      JSON.stringify(d.form_fields || JSON.parse(old.form_fields || '[]')),
      d.redirect_type,
      d.redirect_url,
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
    db.prepare('DELETE FROM landing_pages WHERE id = ?').run(req.params.id);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

export { DEFAULT_LOGIN_HTML, ensureLandingCatalogSeed };
export default router;
