import { Router } from 'express';
import { db } from '../db.js';
import { ok } from '../utils.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();
router.use(authRequired);

/**
 * 中招凭证汇总：聚合所有 credential_submit 事件，明文展示提交字段（取证用）
 * 支持 campaign_id 过滤、关键字搜索（姓名/邮箱/字段内容）、分页
 */
router.get('/', (req, res, next) => {
  try {
    const campaignId = req.query.campaign_id || null;
    const q = String(req.query.q || '').trim();
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(
      Math.max(1, parseInt(String(req.query.page_size || '50'), 10) || 50),
      200
    );

    const where = ["b.event_type = 'credential_submit'"];
    const params = [];
    if (campaignId) {
      where.push('b.campaign_id = ?');
      params.push(campaignId);
    }
    if (q) {
      const kw = `%${q}%`;
      where.push('(p.name LIKE ? OR p.email LIKE ? OR b.metadata LIKE ?)');
      params.push(kw, kw, kw);
    }
    const whereSql = where.join(' AND ');

    const total = db
      .prepare(
        `SELECT COUNT(*) AS c FROM behaviors b LEFT JOIN persons p ON p.id = b.person_id WHERE ${whereSql}`
      )
      .get(...params).c;

    const rows = db
      .prepare(
        `SELECT b.id, b.event_time, b.ip_address, b.network_type, b.browser_info, b.os_info,
                b.metadata, b.campaign_id, b.person_id, b.track_token,
                p.name AS person_name, p.email, p.department, p.company, p.position,
                c.name AS campaign_name
         FROM behaviors b
         LEFT JOIN persons p ON p.id = b.person_id
         LEFT JOIN campaigns c ON c.id = b.campaign_id
         WHERE ${whereSql}
         ORDER BY b.event_time DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize);

    const list = rows.map((r) => {
      let meta = {};
      try {
        meta = typeof r.metadata === 'string' ? JSON.parse(r.metadata) : r.metadata || {};
      } catch {
        meta = {};
      }
      const fields = meta.fields && typeof meta.fields === 'object' ? meta.fields : {};
      return {
        id: r.id,
        event_time: r.event_time,
        person_name: r.person_name,
        email: r.email,
        department: r.department,
        company: r.company,
        position: r.position,
        campaign_id: r.campaign_id,
        campaign_name: r.campaign_name,
        ip_address: r.ip_address,
        network_type: r.network_type,
        browser_info: r.browser_info,
        os_info: r.os_info,
        via: meta.via || null,
        fields,
      };
    });

    res.json(ok({ list, total, page, page_size: pageSize }));
  } catch (e) {
    next(e);
  }
});

export default router;
