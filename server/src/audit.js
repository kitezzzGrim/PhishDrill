import { v4 as uuid } from 'uuid';
import { db } from './db.js';

export function writeAudit(req, { action_type, resource_type, resource_id, detail }) {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action_type, resource_type, resource_id, detail, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uuid(),
      req.user?.id || null,
      action_type,
      resource_type || null,
      resource_id || null,
      detail || null,
      req.ip || null
    );
  } catch {
    /* ignore audit failures */
  }
}

/** 部门安全员仅可访问本部门数据 */
export function scopedDepartment(user) {
  if (user?.role === 'dept_security' && user.department) return user.department;
  return null;
}
