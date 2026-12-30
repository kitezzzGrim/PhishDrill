import { v4 as uuid } from 'uuid';
import { db, initSchema } from './db.js';
import { hashPassword } from './middleware/auth.js';
import { ensureLandingCatalogSeed } from './routes/landingPages.js';
import { TEMPLATE_CATALOG } from './templateCatalog.js';

initSchema();

const templates = TEMPLATE_CATALOG;

const persons = [
  ['王芳', 'wangfang@demo.local', '财务部', '会计', 'staff'],
  ['李强', 'liqiang@demo.local', '财务部', '财务经理', 'manager'],
  ['赵敏', 'zhaomin@demo.local', '信息技术部', '运维工程师', 'staff'],
  ['陈浩', 'chenhao@demo.local', '信息技术部', '系统管理员', 'staff'],
  ['刘洋', 'liuyang@demo.local', '人力资源部', 'HR专员', 'staff'],
  ['周明远', 'zhoumingyuan@demo.local', '市场部', '市场经理', 'manager'],
  ['吴婷', 'wuting@demo.local', '总裁办', '总裁助理', 'executive'],
  ['郑伟', 'zhengwei@demo.local', '采购部', '采购专员', 'staff'],
  ['孙丽', 'sunli@demo.local', '法务部', '法务专员', 'staff'],
  ['马超', 'machao@demo.local', '销售部', '销售代表', 'staff'],
  ['黄蕾', 'huanglei@demo.local', '财务部', '出纳', 'staff'],
  ['徐鹏', 'xupeng@demo.local', '信息技术部', '安全工程师', 'staff'],
];

async function seed() {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const pwd = await hashPassword('Admin@123');
    db.prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role, department)
       VALUES (?, 'admin', ?, '系统管理员', 'admin', '信息技术部')`
    ).run(uuid(), pwd);
    db.prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role, department)
       VALUES (?, 'auditor', ?, '报告阅读者', 'auditor', '审计部')`
    ).run(uuid(), await hashPassword('Audit@123'));
    db.prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role, department)
       VALUES (?, 'operator', ?, '业务操作员', 'operator', '信息安全部')`
    ).run(uuid(), await hashPassword('Oper@123'));
    db.prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role, department)
       VALUES (?, 'sec', ?, '部门安全员', 'dept_security', '财务部')`
    ).run(uuid(), await hashPassword('Sec@123'));
    console.log('✓ 用户已初始化 (admin/Admin@123, operator/Oper@123, auditor/Audit@123)');
  } else {
    // 增量补齐业务操作员账号
    const hasOp = db.prepare(`SELECT id FROM users WHERE username='operator'`).get();
    if (!hasOp) {
      db.prepare(
        `INSERT INTO users (id, username, password_hash, display_name, role, department)
         VALUES (?, 'operator', ?, '业务操作员', 'operator', '信息安全部')`
      ).run(uuid(), await hashPassword('Oper@123'));
      console.log('✓ 已补齐业务操作员 operator/Oper@123');
    }
    db.prepare(`UPDATE users SET display_name='报告阅读者' WHERE username='auditor' AND display_name='审计员'`).run();
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM persons').get().c === 0) {
    const insert = db.prepare(
      `INSERT INTO persons (id, name, email, department, position, rank_level, company, office, employee_id, tags)
       VALUES (?, ?, ?, ?, ?, ?, '演示集团', '总部', ?, ?)`
    );
    persons.forEach((p, i) => {
      insert.run(uuid(), p[0], p[1], p[2], p[3], p[4], `E${1000 + i}`, JSON.stringify([p[2], p[4]]));
    });
    console.log(`✓ 已导入 ${persons.length} 名演示人员`);
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM templates').get().c === 0) {
    const insert = db.prepare(
      `INSERT INTO templates (id, name, category, difficulty, subject, body_html, sender_role, sender_name, sender_email, preview_text, tags, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`
    );
    for (const t of templates) {
      insert.run(
        uuid(),
        t.name,
        t.category,
        t.difficulty,
        t.subject,
        t.body_html,
        t.sender_role,
        t.sender_name,
        t.sender_email,
        t.preview_text || null,
        JSON.stringify(t.tags || [t.category])
      );
    }
    console.log(`✓ 已写入 ${templates.length} 个邮件模板`);
  } else {
    const { ensureTemplateCatalogSeed } = await import('./templateCatalog.js');
    const { added, total } = ensureTemplateCatalogSeed();
    if (added > 0) console.log(`✓ 邮件模板增量同步：新增 ${added} / 目录 ${total}`);
    else console.log(`✓ 邮件模板已齐全（${total}）`);
  }

  {
    const { added, total } = ensureLandingCatalogSeed();
    if (added > 0) console.log(`✓ 落地页模板已同步：新增 ${added} / 目录 ${total}`);
    else console.log(`✓ 落地页模板已齐全（${total}）`);
  }

  if (db.prepare('SELECT COUNT(*) AS c FROM courses').get().c === 0) {
    db.prepare(
      `INSERT INTO courses (id, title, category, content_type, content, duration_minutes, quiz_json, pass_score)
       VALUES (?, '钓鱼邮件识别七要点', 'phishing', 'article', ?, 8, ?, 80)`
    ).run(
      uuid(),
      `# 钓鱼邮件识别七要点\n\n1. 检查发件人域名是否与官方一致\n2. 警惕紧迫感与威胁性措辞\n3. 悬停查看真实链接地址\n4. 不在邮件内直接填写账号密码\n5. 陌生附件先在隔离环境打开或不打开\n6. 涉及转账务必电话二次确认\n7. 发现可疑邮件立即举报\n\n记住：安全意识演练是为了保护你，不是惩罚。`,
      JSON.stringify([
        {
          q: '以下哪项是钓鱼邮件常见手法？',
          options: ['制造紧迫感要求立即操作', '官方域名发件', '不带任何链接', '明文告知这是演练'],
          answer: 0,
        },
        {
          q: '收到疑似高管要求转账的邮件应如何处理？',
          options: ['立刻按邮件转账', '电话向本人二次确认', '转发到群里', '忽略即可'],
          answer: 1,
        },
        {
          q: '悬停链接的目的是？',
          options: ['好看', '查看真实跳转地址', '加快打开速度', '自动举报'],
          answer: 1,
        },
      ])
    );
    db.prepare(
      `INSERT INTO courses (id, title, category, content_type, content, duration_minutes, quiz_json, pass_score)
       VALUES (?, '社会工程学防范基础', 'social_engineering', 'article', ?, 10, ?, 80)`
    ).run(
      uuid(),
      `# 社会工程学防范\n\n攻击者常利用权威、稀缺、互惠、恐惧等心理弱点。遇到异常请求，先停一停、核一核、报一报。`,
      JSON.stringify([
        {
          q: '社会工程攻击主要利用什么？',
          options: ['系统漏洞', '人的心理弱点', '弱密码字典', '零日漏洞'],
          answer: 1,
        },
      ])
    );
    console.log('✓ 课程库已初始化');
  }

  const upsert = db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`
  );
  upsert.run('simulate_send', 'true');
  upsert.run('public_base_url', 'http://localhost:5173');
  upsert.run('api_base_url', 'http://localhost:4000');
  upsert.run('org_name', '演示集团');
  upsert.run('theme', 'tech-green');
  upsert.run('report_mailbox', 'security-report@demo.local');
  console.log('✓ 系统设置已写入');
  console.log('种子数据完成。');
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
