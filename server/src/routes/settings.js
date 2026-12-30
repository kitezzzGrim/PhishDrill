import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { db, transaction } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired, requireRoles } from '../middleware/auth.js';
import { testSmtpConnection, sendTestEmail } from '../mailer.js';

const router = Router();
router.use(authRequired);

router.get('/smtp', (_req, res) => {
  const list = db
    .prepare(
      `SELECT id, name, host, port, encryption, username, sender_name, sender_email, reply_to,
              daily_limit, rate_limit, status, last_test_at, last_test_result, created_at
       FROM smtp_configs ORDER BY created_at DESC`
    )
    .all();
  res.json(ok(list));
});

router.post('/smtp', requireRoles('admin', 'operator', 'dept_security'), (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.name || !b.host || !b.port || !b.username || !b.password || !b.sender_name || !b.sender_email) {
      throw fail(1004, 'SMTP 配置不完整');
    }
    const id = uuid();
    db.prepare(
      `INSERT INTO smtp_configs
       (id, name, host, port, encryption, username, password_encrypted, sender_name, sender_email, reply_to, daily_limit, rate_limit)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      b.name,
      b.host,
      Number(b.port),
      b.encryption || 'SSL',
      b.username,
      b.password,
      b.sender_name,
      b.sender_email,
      b.reply_to || null,
      b.daily_limit || 5000,
      b.rate_limit || 60
    );
    res.json(ok({ id }));
  } catch (e) {
    next(e);
  }
});

router.post('/smtp/:id/test', requireRoles('admin', 'dept_security', 'operator'), async (req, res, next) => {
  try {
    const smtp = db.prepare('SELECT * FROM smtp_configs WHERE id = ?').get(req.params.id);
    if (!smtp) throw fail(2001, '配置不存在', 404);
    await testSmtpConnection(smtp);
    db.prepare(
      `UPDATE smtp_configs SET last_test_at=datetime('now','localtime'), last_test_result='连接成功' WHERE id=?`
    ).run(req.params.id);
    res.json(ok(true, '连接成功'));
  } catch (e) {
    db.prepare(
      `UPDATE smtp_configs SET last_test_at=datetime('now','localtime'), last_test_result=? WHERE id=?`
    ).run(e.message, req.params.id);
    next(fail(3001, `连接失败: ${e.message}`, 400));
  }
});

router.post('/smtp/:id/send-test', requireRoles('admin', 'dept_security', 'operator'), async (req, res, next) => {
  try {
    const smtp = db.prepare('SELECT * FROM smtp_configs WHERE id = ?').get(req.params.id);
    if (!smtp) throw fail(2001, '配置不存在', 404);
    const to = req.body?.to;
    if (!to) throw fail(1004, '请填写测试收件邮箱');
    await sendTestEmail(smtp, to);
    res.json(ok(true, '测试邮件已发送'));
  } catch (e) {
    next(fail(3001, `发送失败: ${e.message}`, 400));
  }
});

function removeSmtpById(id) {
  const smtp = db.prepare('SELECT id, name FROM smtp_configs WHERE id = ?').get(id);
  if (!smtp) throw fail(2001, '配置不存在', 404);
  const blocking = db
    .prepare(
      `SELECT id, name, status FROM campaigns
       WHERE smtp_config_id=? AND status IN ('running','scheduled','paused')
       LIMIT 5`
    )
    .all(id);
  if (blocking.length) {
    const names = blocking.map((c) => `${c.name}(${c.status})`).join('、');
    throw fail(2003, `该通道仍被投放中的演练引用：${names}。请先暂停/结束后再删除`);
  }
  // 清理已结束/草稿等引用，避免残留无效 id
  db.prepare(
    `UPDATE campaigns SET smtp_config_id=NULL
     WHERE smtp_config_id=? AND status NOT IN ('running','scheduled','paused')`
  ).run(id);
  db.prepare('DELETE FROM smtp_configs WHERE id=?').run(id);
  return smtp;
}

router.delete('/smtp/:id', requireRoles('admin', 'operator', 'dept_security'), (req, res, next) => {
  try {
    const smtp = removeSmtpById(req.params.id);
    res.json(ok(true, `已删除 ${smtp.name}`));
  } catch (e) {
    next(e);
  }
});

/** 兼容部分代理对 DELETE 的限制 */
router.post('/smtp/:id/remove', requireRoles('admin', 'operator', 'dept_security'), (req, res, next) => {
  try {
    const smtp = removeSmtpById(req.params.id);
    res.json(ok(true, `已删除 ${smtp.name}`));
  } catch (e) {
    next(e);
  }
});

router.get('/system', (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  res.json(ok(map));
});

router.put('/system', requireRoles('admin'), (req, res, next) => {
  try {
    const entries = Object.entries(req.body || {});
    const upsert = db.prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`
    );
    const tx = transaction((list) => {
      for (const [k, v] of list) upsert.run(k, String(v));
    });
    tx(entries);
    res.json(ok(true));
  } catch (e) {
    next(e);
  }
});

router.get('/audit-logs', requireRoles('admin', 'auditor'), (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const rows = db
    .prepare(
      `SELECT a.*, u.username, u.display_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ORDER BY a.created_at DESC LIMIT ?`
    )
    .all(limit);
  res.json(ok(rows));
});

function parseSettingJson(key, fallback = {}) {
  try {
    return JSON.parse(db.prepare(`SELECT value FROM settings WHERE key=?`).get(key)?.value || JSON.stringify(fallback));
  } catch {
    return { ...fallback };
  }
}

router.get('/integrations', (_req, res) => {
  const dir = parseSettingJson('directory_sync');
  const whitelist = parseSettingJson('mail_gateway_whitelist');
  const siem = parseSettingJson('siem_webhook');
  const lastLog = db
    .prepare(`SELECT * FROM directory_sync_logs ORDER BY created_at DESC LIMIT 1`)
    .get();
  const siemDeliveries = db
    .prepare(`SELECT * FROM siem_deliveries ORDER BY created_at DESC LIMIT 10`)
    .all();
  res.json(
    ok({
      identity: [
        {
          id: 'ldap',
          name: 'LDAP / AD',
          status: dir.enabled ? 'configured' : 'ready',
          note: dir.enabled
            ? `已启用（${dir.mode || 'json'}），上次同步 ${dir.last_sync_at || '尚未执行'}`
            : '配置连接器后可同步邮箱与部门',
        },
        { id: 'wecom', name: '企业微信', status: 'roadmap', note: 'OAuth + 通讯录 API（规划中）' },
        { id: 'dingtalk', name: '钉钉', status: 'roadmap', note: '开放平台通讯录同步（规划中）' },
        { id: 'feishu', name: '飞书', status: 'roadmap', note: '飞书通讯录同步（规划中）' },
      ],
      security: [
        {
          id: 'siem',
          name: 'SIEM',
          status: siem.enabled && siem.url ? 'configured' : 'ready',
          note: siem.enabled ? `Webhook ${siem.url || '未填 URL'}` : '配置后推送点击/中招/举报事件',
        },
        { id: 'soc', name: 'SOC', status: 'ready', note: '策略包可从演练复盘页导出' },
        {
          id: 'mail_gw',
          name: '邮件网关',
          status: whitelist.enabled ? 'configured' : 'ready',
          note: whitelist.enabled
            ? `演练头 ${whitelist.drill_header || 'X-Phishing-Drill'}`
            : '白名单/演练标记同步',
        },
      ],
      directory: dir,
      whitelist,
      siem,
      siem_deliveries: siemDeliveries,
      last_sync: lastLog || null,
      open_api: {
        base: '/api/v1',
        auth: 'Bearer JWT',
        docs: '见 README 开放接口说明',
      },
      report_portal: '/report',
    })
  );
});

router.get('/whitelist', requireRoles('admin', 'dept_security'), (_req, res) => {
  res.json(ok(parseSettingJson('mail_gateway_whitelist')));
});

router.put('/whitelist', requireRoles('admin'), (req, res, next) => {
  try {
    const prev = parseSettingJson('mail_gateway_whitelist');
    const body = req.body || {};
    const nextCfg = {
      ...prev,
      ...body,
      allow_sender_domains: Array.isArray(body.allow_sender_domains)
        ? body.allow_sender_domains
        : String(body.allow_sender_domains_text || prev.allow_sender_domains?.join(',') || '')
            .split(/[,，\s]+/)
            .map((s) => s.trim())
            .filter(Boolean),
      allow_sender_emails: Array.isArray(body.allow_sender_emails)
        ? body.allow_sender_emails
        : String(body.allow_sender_emails_text || prev.allow_sender_emails?.join(',') || '')
            .split(/[,，\s]+/)
            .map((s) => s.trim())
            .filter(Boolean),
      allow_landing_hosts: Array.isArray(body.allow_landing_hosts)
        ? body.allow_landing_hosts
        : String(body.allow_landing_hosts_text || prev.allow_landing_hosts?.join(',') || '')
            .split(/[,，\s]+/)
            .map((s) => s.trim())
            .filter(Boolean),
      allow_track_paths: Array.isArray(body.allow_track_paths)
        ? body.allow_track_paths
        : prev.allow_track_paths || [],
    };
    delete nextCfg.allow_sender_domains_text;
    delete nextCfg.allow_sender_emails_text;
    delete nextCfg.allow_landing_hosts_text;
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('mail_gateway_whitelist', ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`
    ).run(JSON.stringify(nextCfg));
    res.json(ok(nextCfg, '邮件网关白名单已保存'));
  } catch (e) {
    next(e);
  }
});

router.get('/whitelist/export', requireRoles('admin', 'dept_security'), (_req, res) => {
  const cfg = parseSettingJson('mail_gateway_whitelist');
  const lines = [
    '# PhishDrill Mail Gateway Whitelist',
    `# exported ${new Date().toISOString()}`,
    `enabled=${cfg.enabled ? 'true' : 'false'}`,
    `drill_header=${cfg.drill_header || 'X-Phishing-Drill'}`,
    `drill_header_value=${cfg.drill_header_value || 'true'}`,
    `allow_sender_domains=${(cfg.allow_sender_domains || []).join(',')}`,
    `allow_sender_emails=${(cfg.allow_sender_emails || []).join(',')}`,
    `allow_landing_hosts=${(cfg.allow_landing_hosts || []).join(',')}`,
    `allow_track_paths=${(cfg.allow_track_paths || []).join(',')}`,
    '',
    cfg.notes || '',
  ];
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mail-gateway-whitelist.txt"');
  res.send(lines.join('\n'));
});

router.get('/siem', requireRoles('admin', 'dept_security'), (_req, res) => {
  res.json(ok(parseSettingJson('siem_webhook')));
});

router.put('/siem', requireRoles('admin'), (req, res, next) => {
  try {
    const prev = parseSettingJson('siem_webhook');
    const body = req.body || {};
    const events = Array.isArray(body.events)
      ? body.events
      : String(body.events_text || (prev.events || []).join(','))
          .split(/[,，\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);
    const nextCfg = {
      ...prev,
      enabled: !!body.enabled,
      url: body.url ?? prev.url ?? '',
      auth_header: body.auth_header ?? prev.auth_header ?? '',
      events: events.length ? events : ['clicked', 'credential_submit', 'attachment_download', 'reported'],
    };
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('siem_webhook', ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`
    ).run(JSON.stringify(nextCfg));
    res.json(ok(nextCfg, 'SIEM Webhook 已保存'));
  } catch (e) {
    next(e);
  }
});

function getDirectoryConfig() {
  const raw = db.prepare(`SELECT value FROM settings WHERE key='directory_sync'`).get()?.value;
  try {
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

router.get('/directory', requireRoles('admin'), (_req, res) => {
  const cfg = getDirectoryConfig();
  if (cfg.bind_password) cfg.bind_password = cfg.bind_password ? '********' : '';
  res.json(ok(cfg));
});

router.put('/directory', requireRoles('admin'), (req, res, next) => {
  try {
    const prev = getDirectoryConfig();
    const body = req.body || {};
    const nextCfg = {
      ...prev,
      ...body,
      bind_password:
        body.bind_password && body.bind_password !== '********'
          ? body.bind_password
          : prev.bind_password || '',
    };
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('directory_sync', ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`
    ).run(JSON.stringify(nextCfg));
    res.json(ok(true, '目录同步配置已保存'));
  } catch (e) {
    next(e);
  }
});

/** JSON/CSV 条目同步（LDAP 真连接需后续挂载客户端库；MVP 支持标准条目导入） */
router.post('/directory/sync', requireRoles('admin'), (req, res, next) => {
  try {
    const cfg = getDirectoryConfig();
    let entries = req.body?.entries;
    if (!Array.isArray(entries) || !entries.length) {
      // 演示样本：未传 entries 时用内置样例，便于联调
      if (req.body?.use_demo) {
        entries = [
          {
            name: '同步演示-张三',
            email: 'zhangsan.sync@demo.local',
            department: '信息安全部',
            position: '安全工程师',
            rank_level: 'staff',
            employee_id: 'SYNC001',
          },
          {
            name: '同步演示-李四',
            email: 'lisi.sync@demo.local',
            department: '财务部',
            position: '会计',
            rank_level: 'staff',
            employee_id: 'SYNC002',
          },
        ];
      } else {
        throw fail(1004, '请提供 entries 数组，或传 use_demo=true 使用演示数据');
      }
    }

    let success = 0;
    let skipped = 0;
    const upsert = db.prepare(
      `INSERT INTO persons (id, name, email, department, position, rank_level, company, employee_id, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         name=excluded.name,
         department=excluded.department,
         position=excluded.position,
         rank_level=excluded.rank_level,
         employee_id=COALESCE(excluded.employee_id, persons.employee_id),
         updated_at=datetime('now','localtime')`
    );

    for (const e of entries) {
      const email = String(e.email || e.mail || '').trim().toLowerCase();
      const name = String(e.name || e.cn || e.displayName || '').trim();
      const department = String(e.department || e.dept || e.ou || '未分组').trim();
      const position = String(e.position || e.title || '员工').trim();
      if (!email || !name || !email.includes('@')) {
        skipped++;
        continue;
      }
      upsert.run(
        uuid(),
        name,
        email,
        department,
        position,
        e.rank_level || 'staff',
        e.company || '本公司',
        e.employee_id || e.employeeNumber || null,
        JSON.stringify(e.tags || ['directory-sync'])
      );
      success++;
    }

    const detail = `mode=${cfg.mode || 'json'} success=${success} skipped=${skipped}`;
    db.prepare(
      `INSERT INTO directory_sync_logs (id, source, success, skipped, detail) VALUES (?, ?, ?, ?, ?)`
    ).run(uuid(), cfg.mode || 'json', success, skipped, detail);

    const nextCfg = { ...cfg, enabled: true, last_sync_at: new Date().toISOString() };
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('directory_sync', ?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value`
    ).run(JSON.stringify(nextCfg));

    res.json(ok({ success, skipped, total: entries.length }, '目录同步完成'));
  } catch (e) {
    next(e);
  }
});

router.post('/diagnose', requireRoles('admin', 'dept_security'), async (req, res) => {
  try {
    const steps = [];
    steps.push({ step: 1, name: '后端服务', status: 'pass', detail: 'API 正常响应' });

    const settings = Object.fromEntries(
      db.prepare('SELECT key, value FROM settings').all().map((r) => [r.key, r.value])
    );
    steps.push({
      step: 2,
      name: '系统参数',
      status: settings.public_base_url ? 'pass' : 'warn',
      detail: `simulate_send=${settings.simulate_send || 'true'}; public_base_url=${settings.public_base_url || '未配置'}; api_base_url=${settings.api_base_url || '自动推断'}`,
    });

    const smtps = db.prepare(`SELECT * FROM smtp_configs WHERE status = 'active'`).all();
    if (!smtps.length) {
      steps.push({
        step: 3,
        name: 'SMTP 配置',
        status: settings.simulate_send !== 'false' ? 'warn' : 'fail',
        detail: '未配置 SMTP；当前可使用模拟发送联调',
      });
    } else {
      steps.push({
        step: 3,
        name: 'SMTP 配置完整性',
        status: 'pass',
        detail: `已配置 ${smtps.length} 个 SMTP`,
      });
      const smtp = smtps[0];
      try {
        await Promise.race([
          testSmtpConnection(smtp),
          new Promise((_, reject) => setTimeout(() => reject(new Error('连接超时(8s)')), 8000)),
        ]);
        steps.push({ step: 4, name: 'SMTP 连通性', status: 'pass', detail: `${smtp.host}:${smtp.port} 验证成功` });
        db.prepare(
          `UPDATE smtp_configs SET last_test_at=datetime('now','localtime'), last_test_result='连接成功' WHERE id=?`
        ).run(smtp.id);
      } catch (e) {
        steps.push({
          step: 4,
          name: 'SMTP 连通性',
          status: settings.simulate_send !== 'false' ? 'warn' : 'fail',
          detail: e.message,
        });
      }
    }

    const overall = steps.some((s) => s.status === 'fail')
      ? 'fail'
      : steps.some((s) => s.status === 'warn')
        ? 'warn'
        : 'pass';

    res.json(ok({ overall, steps }));
  } catch (e) {
    res.status(500).json({ code: 3000, message: e.message || '诊断失败' });
  }
});

export default router;
