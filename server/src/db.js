import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { config } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = config.dataDir;
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbPath = config.dbFile;
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 8000');  // 多进程/多连接并发写时等待而非立即报 SQLITE_BUSY

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','auditor','dept_security','operator')),
      department TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS persons (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      department TEXT NOT NULL,
      position TEXT NOT NULL,
      rank_level TEXT DEFAULT 'staff',
      company TEXT DEFAULT '本公司',
      office TEXT,
      employee_id TEXT,
      tags TEXT DEFAULT '[]',
      risk_score REAL DEFAULT 0,
      risk_level TEXT DEFAULT 'low',
      campaign_count INTEGER DEFAULT 0,
      last_campaign_at TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      subject TEXT NOT NULL,
      body_html TEXT NOT NULL,
      sender_role TEXT DEFAULT 'IT',
      sender_name TEXT,
      sender_email TEXT,
      preview_text TEXT,
      tags TEXT DEFAULT '[]',
      status TEXT DEFAULT 'approved',
      usage_count INTEGER DEFAULT 0,
      creator_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS landing_pages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      html_content TEXT NOT NULL,
      form_fields TEXT DEFAULT '[]',
      redirect_type TEXT DEFAULT 'education',
      redirect_url TEXT,
      status TEXT DEFAULT 'published',
      creator_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS smtp_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      encryption TEXT NOT NULL DEFAULT 'SSL',
      username TEXT NOT NULL,
      password_encrypted TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      reply_to TEXT,
      daily_limit INTEGER DEFAULT 5000,
      rate_limit INTEGER DEFAULT 60,
      status TEXT DEFAULT 'active',
      last_test_at TEXT,
      last_test_result TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'phishing_email',
      status TEXT NOT NULL DEFAULT 'draft',
      description TEXT,
      template_id TEXT,
      landing_page_id TEXT,
      smtp_config_id TEXT,
      sender_name TEXT,
      sender_email TEXT,
      reply_to TEXT,
      subject TEXT,
      body_html TEXT,
      carrier_type TEXT DEFAULT 'link',
      send_type TEXT DEFAULT 'immediate',
      send_time TEXT,
      batch_size INTEGER DEFAULT 50,
      batch_interval INTEGER DEFAULT 5,
      rate_limit INTEGER DEFAULT 30,
      cooldown_days INTEGER DEFAULT 30,
      target_filter TEXT DEFAULT '{}',
      target_count INTEGER DEFAULT 0,
      loop_enabled INTEGER DEFAULT 0,
      loop_cron TEXT,
      creator_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      published_at TEXT,
      started_at TEXT,
      finished_at TEXT,
      paused_at TEXT
    );

    CREATE TABLE IF NOT EXISTS campaign_targets (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      person_id TEXT NOT NULL,
      track_token TEXT UNIQUE NOT NULL,
      status TEXT DEFAULT 'pending',
      sent_at TEXT,
      opened_at TEXT,
      clicked_at TEXT,
      downloaded_at TEXT,
      submitted_at TEXT,
      educated_at TEXT,
      open_count INTEGER DEFAULT 0,
      click_count INTEGER DEFAULT 0,
      UNIQUE(campaign_id, person_id)
    );

    CREATE TABLE IF NOT EXISTS behaviors (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      person_id TEXT,
      track_token TEXT,
      event_type TEXT NOT NULL,
      event_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      ip_address TEXT,
      user_agent TEXT,
      device_fingerprint TEXT,
      os_info TEXT,
      browser_info TEXT,
      network_type TEXT,
      url TEXT,
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      content_type TEXT DEFAULT 'article',
      content TEXT NOT NULL,
      duration_minutes INTEGER DEFAULT 10,
      quiz_json TEXT DEFAULT '[]',
      pass_score INTEGER DEFAULT 80,
      status TEXT DEFAULT 'published',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS trainings (
      id TEXT PRIMARY KEY,
      person_id TEXT NOT NULL,
      course_id TEXT NOT NULL,
      campaign_id TEXT,
      trigger_type TEXT DEFAULT 'post_incident',
      status TEXT DEFAULT 'assigned',
      progress INTEGER DEFAULT 0,
      score INTEGER,
      deadline TEXT,
      assign_time TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      complete_time TEXT,
      forced INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS reports_archive (
      id TEXT PRIMARY KEY,
      campaign_id TEXT,
      title TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action_type TEXT NOT NULL,
      resource_type TEXT,
      resource_id TEXT,
      detail TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS phish_reports (
      id TEXT PRIMARY KEY,
      campaign_id TEXT,
      person_id TEXT,
      track_token TEXT,
      reporter_email TEXT,
      reporter_name TEXT,
      subject TEXT,
      body_excerpt TEXT,
      source TEXT DEFAULT 'web',
      matched INTEGER DEFAULT 0,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS directory_sync_logs (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      success INTEGER DEFAULT 0,
      skipped INTEGER DEFAULT 0,
      detail TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS siem_deliveries (
      id TEXT PRIMARY KEY,
      event_type TEXT,
      campaign_id TEXT,
      payload TEXT,
      status TEXT,
      response_code INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS drill_reviews (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL,
      summary TEXT,
      workshop_notes TEXT,
      next_campaign_id TEXT,
      policy_json TEXT DEFAULT '{}',
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_behaviors_campaign ON behaviors(campaign_id);
    CREATE INDEX IF NOT EXISTS idx_behaviors_person ON behaviors(person_id);
    CREATE INDEX IF NOT EXISTS idx_targets_token ON campaign_targets(track_token);
    CREATE INDEX IF NOT EXISTS idx_persons_dept ON persons(department);
    CREATE INDEX IF NOT EXISTS idx_phish_reports_campaign ON phish_reports(campaign_id);
  `);

  // 轻量迁移：已有库补列
  const targetCols = db.prepare(`PRAGMA table_info(campaign_targets)`).all().map((c) => c.name);
  if (!targetCols.includes('reported_at')) {
    db.exec(`ALTER TABLE campaign_targets ADD COLUMN reported_at TEXT`);
  }
  if (!targetCols.includes('quiz_score')) {
    db.exec(`ALTER TABLE campaign_targets ADD COLUMN quiz_score INTEGER`);
  }
  if (!targetCols.includes('quiz_passed')) {
    db.exec(`ALTER TABLE campaign_targets ADD COLUMN quiz_passed INTEGER DEFAULT 0`);
  }
  if (!targetCols.includes('quiz_at')) {
    db.exec(`ALTER TABLE campaign_targets ADD COLUMN quiz_at TEXT`);
  }

  const campCols = db.prepare(`PRAGMA table_info(campaigns)`).all().map((c) => c.name);
  const campExtras = [
    ['plan_goals', 'TEXT'],
    ['plan_scope', 'TEXT'],
    ['plan_schedule', 'TEXT'],
    ['auth_ref', 'TEXT'],
    ['auth_approver', 'TEXT'],
    ['auth_date', 'TEXT'],
    ['legal_confirmed', 'INTEGER DEFAULT 0'],
  ];
  for (const [col, typ] of campExtras) {
    if (!campCols.includes(col)) db.exec(`ALTER TABLE campaigns ADD COLUMN ${col} ${typ}`);
  }

  const lpCols = db.prepare(`PRAGMA table_info(landing_pages)`).all().map((c) => c.name);
  if (!lpCols.includes('catalog_sync_hash')) {
    db.exec(`ALTER TABLE landing_pages ADD COLUMN catalog_sync_hash TEXT`);
  }

  const upsert = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`
  );
  upsert.run('simulate_send', 'true');
  upsert.run('public_base_url', 'http://localhost:5173');
  upsert.run('api_base_url', 'http://localhost:4000');
  upsert.run('org_name', '演示集团');
  upsert.run('report_mailbox', 'security-report@demo.local');
  upsert.run(
    'directory_sync',
    JSON.stringify({
      enabled: false,
      mode: 'json',
      ldap_url: '',
      base_dn: '',
      bind_dn: '',
      bind_password: '',
      email_attr: 'mail',
      name_attr: 'cn',
      dept_attr: 'department',
      last_sync_at: null,
    })
  );
  upsert.run(
    'mail_gateway_whitelist',
    JSON.stringify({
      enabled: true,
      drill_header: 'X-Phishing-Drill',
      drill_header_value: 'true',
      allow_sender_domains: ['corp-mail.local', 'demo.local'],
      allow_sender_emails: [],
      allow_landing_hosts: ['localhost', '127.0.0.1'],
      allow_track_paths: ['/api/track/', '/l/', '/education', '/report'],
      notes: '请将本配置同步至邮件网关/安全邮件网关白名单，避免演练邮件被拦截。',
    })
  );
  upsert.run(
    'siem_webhook',
    JSON.stringify({
      enabled: false,
      url: '',
      events: ['clicked', 'credential_submit', 'attachment_download', 'reported'],
      auth_header: '',
    })
  );
}

/** 云端/环境变量覆盖关键 settings（每次启动生效） */
export function applyRuntimeSettings() {
  const force = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value=excluded.value`
  );
  if (process.env.PUBLIC_BASE_URL) {
    force.run('public_base_url', config.publicBaseUrl);
  }
  if (process.env.API_BASE_URL || process.env.PUBLIC_BASE_URL) {
    force.run('api_base_url', config.apiBaseUrl || config.publicBaseUrl);
  }
  if (process.env.SIMULATE_SEND !== undefined) {
    const v = ['1', 'true', 'yes', 'on'].includes(String(process.env.SIMULATE_SEND).toLowerCase())
      ? 'true'
      : 'false';
    force.run('simulate_send', v);
  }
  if (process.env.ORG_NAME) {
    force.run('org_name', config.orgName);
  }

  // 将公网域名并入网关白名单落地主机，便于运维导出
  if (config.publicBaseUrl) {
    try {
      const host = new URL(config.publicBaseUrl).hostname;
      const raw = db.prepare(`SELECT value FROM settings WHERE key='mail_gateway_whitelist'`).get()?.value;
      const wl = JSON.parse(raw || '{}');
      const hosts = new Set([...(wl.allow_landing_hosts || []), host]);
      wl.allow_landing_hosts = [...hosts];
      force.run('mail_gateway_whitelist', JSON.stringify(wl));
    } catch {
      /* ignore bad URL */
    }
  }
}

/** @template T @param {(args: any) => T} fn */
export function transaction(fn) {
  return (args) => {
    db.exec('BEGIN');
    try {
      const result = fn(args);
      db.exec('COMMIT');
      return result;
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
      throw e;
    }
  };
}
