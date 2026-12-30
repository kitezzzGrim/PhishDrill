import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import HTMLtoDOCX from 'html-to-docx';
import { db } from '../db.js';
import { ok, fail } from '../utils.js';
import { authRequired } from '../middleware/auth.js';
import { writeAudit } from '../audit.js';
import { buildNativeWordBuffer } from '../reportWordDocx.js';

const router = Router();
router.use(authRequired);

function rate(num, den) {
  const n = Number(num) || 0;
  const d = Number(den) || 0;
  return d ? +((n / d) * 100).toFixed(1) : 0;
}

const CARRIER_LABEL = {
  link: '链接钓鱼',
  attachment: '附件钓鱼',
  form: '表单钓鱼',
  qrcode: '二维码钓鱼',
  sms: '短信钓鱼',
};

const RANK_LABEL = {
  staff: '员工',
  manager: '经理',
  executive: '高管',
  员工: '员工',
  经理: '经理',
  高管: '高管',
};

function labelCarrier(v) {
  const k = String(v || '').toLowerCase();
  return CARRIER_LABEL[k] || v || '—';
}

function labelRank(v) {
  const k = String(v || '').trim();
  return RANK_LABEL[k] || RANK_LABEL[k.toLowerCase()] || k || '—';
}

/** Word/HTML 安全展示：避免 name <email@x> 被解析成非法标签 */
function safeDisplayText(v) {
  return String(v ?? '')
    .replace(/<([^\s<>]+@[^\s<>]+)>/g, '（$1）')
    .replace(/[<>]/g, '');
}

function buildCampaignReport(campaignId) {
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(campaignId);
  if (!campaign) return null;

  const statsRaw = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS sent,
         COALESCE(SUM(CASE WHEN opened_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS opened,
         COALESCE(SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
         COALESCE(SUM(CASE WHEN downloaded_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS downloaded,
         COALESCE(SUM(CASE WHEN submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted,
         COALESCE(SUM(CASE WHEN educated_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS educated,
         COALESCE(SUM(CASE WHEN reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reported,
         COALESCE(SUM(CASE WHEN click_count >= 2 THEN 1 ELSE 0 END), 0) AS repeat_clickers
       FROM campaign_targets WHERE campaign_id = ?`
    )
    .get(campaignId);

  const stats = {
    ...statsRaw,
    open_rate: rate(statsRaw.opened, statsRaw.sent),
    click_rate: rate(statsRaw.clicked, statsRaw.sent),
    download_rate: rate(statsRaw.downloaded, statsRaw.sent),
    submit_rate: rate(statsRaw.submitted, statsRaw.sent),
    report_rate: rate(statsRaw.reported, statsRaw.sent),
    educate_rate: rate(statsRaw.educated, statsRaw.submitted || statsRaw.clicked),
    open_to_click: rate(statsRaw.clicked, statsRaw.opened),
    click_to_submit: rate(statsRaw.submitted, statsRaw.clicked),
  };

  const prone = db
    .prepare(
      `SELECT COUNT(*) AS c FROM campaign_targets
       WHERE campaign_id=? AND sent_at IS NOT NULL AND (clicked_at IS NOT NULL OR submitted_at IS NOT NULL)`
    )
    .get(campaignId).c;
  stats.phish_prone_rate = rate(prone, statsRaw.sent);

  // Proofpoint 风格韧性因子：举报人数 / 中招人数（无中招时用易感人数作分母）
  const resilienceDen = Math.max(Number(statsRaw.submitted) || 0, Number(prone) || 0, 1);
  stats.resilience_factor = +((Number(statsRaw.reported) || 0) / resilienceDen).toFixed(2);
  stats.resilience_label =
    stats.resilience_factor >= 2
      ? '优秀'
      : stats.resilience_factor >= 1
        ? '良好'
        : stats.resilience_factor >= 0.5
          ? '一般'
          : '偏弱';

  const funnel = [
    { stage: '送达', value: stats.sent, rate: 100 },
    { stage: '打开', value: stats.opened, rate: stats.open_rate },
    { stage: '点击', value: stats.clicked, rate: stats.click_rate },
    { stage: '下载附件', value: stats.downloaded, rate: stats.download_rate },
    { stage: '中招', value: stats.submitted, rate: stats.submit_rate },
    { stage: '举报', value: stats.reported, rate: stats.report_rate },
    { stage: '已教育', value: stats.educated, rate: stats.educate_rate },
  ];

  // 甲方四象限：是否中招 × 是否举报（腾讯云/行业复盘常用口径）
  const quadrantRaw = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN submitted_at IS NOT NULL AND reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS phished_reported,
         COALESCE(SUM(CASE WHEN submitted_at IS NOT NULL AND reported_at IS NULL THEN 1 ELSE 0 END), 0) AS phished_silent,
         COALESCE(SUM(CASE WHEN submitted_at IS NULL AND reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clean_reported,
         COALESCE(SUM(CASE WHEN sent_at IS NOT NULL AND submitted_at IS NULL AND reported_at IS NULL THEN 1 ELSE 0 END), 0) AS clean_silent
       FROM campaign_targets WHERE campaign_id = ?`
    )
    .get(campaignId);
  const quadrant = [
    {
      id: 'phished_reported',
      name: '中招且举报',
      count: quadrantRaw.phished_reported,
      rate: rate(quadrantRaw.phished_reported, statsRaw.sent),
      action: '即时教育后肯定举报行为，纳入正向激励',
      tone: 'amber',
    },
    {
      id: 'phished_silent',
      name: '中招未举报',
      count: quadrantRaw.phished_silent,
      rate: rate(quadrantRaw.phished_silent, statsRaw.sent),
      action: '重点培训对象：强制微课 + 二次小流量复测',
      tone: 'red',
    },
    {
      id: 'clean_reported',
      name: '未中招且举报',
      count: quadrantRaw.clean_reported,
      rate: rate(quadrantRaw.clean_reported, statsRaw.sent),
      action: '安全标杆：可作部门宣导案例',
      tone: 'mint',
    },
    {
      id: 'clean_silent',
      name: '未中招未举报',
      count: quadrantRaw.clean_silent,
      rate: rate(quadrantRaw.clean_silent, statsRaw.sent),
      action: '维持常规意识培训，鼓励主动举报习惯',
      tone: 'muted',
    },
  ];

  // 落地页测验成效（国内平台常见「成果评估」）
  const quizRaw = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN quiz_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS taken,
         COALESCE(SUM(CASE WHEN quiz_passed = 1 THEN 1 ELSE 0 END), 0) AS passed,
         ROUND(AVG(CASE WHEN quiz_score IS NOT NULL THEN quiz_score END), 1) AS avg_score,
         COALESCE(SUM(CASE WHEN quiz_score IS NOT NULL AND quiz_score < 60 THEN 1 ELSE 0 END), 0) AS fail_count
       FROM campaign_targets WHERE campaign_id = ?`
    )
    .get(campaignId);
  const quiz = {
    taken: quizRaw.taken || 0,
    passed: quizRaw.passed || 0,
    fail_count: quizRaw.fail_count || 0,
    avg_score: quizRaw.avg_score,
    pass_rate: rate(quizRaw.passed, quizRaw.taken),
    take_rate: rate(quizRaw.taken, Math.max(Number(statsRaw.clicked) || 0, Number(statsRaw.submitted) || 0, 1)),
  };

  const byDepartment = db
    .prepare(
      `SELECT p.department AS name,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN t.sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS sent,
              COALESCE(SUM(CASE WHEN t.opened_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS opened,
              COALESCE(SUM(CASE WHEN t.clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
              COALESCE(SUM(CASE WHEN t.submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted,
              COALESCE(SUM(CASE WHEN t.reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reported,
              COALESCE(SUM(CASE WHEN t.educated_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS educated
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.campaign_id = ? GROUP BY p.department ORDER BY submitted DESC, clicked DESC`
    )
    .all(campaignId)
    .map((r) => ({
      ...r,
      open_rate: rate(r.opened, r.sent),
      click_rate: rate(r.clicked, r.sent),
      submit_rate: rate(r.submitted, r.sent),
      report_rate: rate(r.reported, r.sent),
    }));

  const byPosition = db
    .prepare(
      `SELECT p.position AS name,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN t.sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS sent,
              COALESCE(SUM(CASE WHEN t.clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
              COALESCE(SUM(CASE WHEN t.submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.campaign_id = ? GROUP BY p.position ORDER BY submitted DESC, clicked DESC`
    )
    .all(campaignId)
    .map((r) => ({
      ...r,
      click_rate: rate(r.clicked, r.sent),
      submit_rate: rate(r.submitted, r.sent),
    }));

  const byRank = db
    .prepare(
      `SELECT COALESCE(p.rank_level, 'staff') AS name,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN t.sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS sent,
              COALESCE(SUM(CASE WHEN t.clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
              COALESCE(SUM(CASE WHEN t.submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.campaign_id = ? GROUP BY COALESCE(p.rank_level, 'staff') ORDER BY submitted DESC`
    )
    .all(campaignId)
    .map((r) => ({
      ...r,
      name: labelRank(r.name),
      click_rate: rate(r.clicked, r.sent),
      submit_rate: rate(r.submitted, r.sent),
    }));

  const byDevice = db
    .prepare(
      `SELECT COALESCE(os_info, 'Unknown') AS os,
              COALESCE(browser_info, 'Unknown') AS browser,
              COALESCE(network_type, '未知') AS network_type,
              COUNT(*) AS events,
              SUM(CASE WHEN event_type='clicked' THEN 1 ELSE 0 END) AS clicks,
              SUM(CASE WHEN event_type='credential_submit' THEN 1 ELSE 0 END) AS submits
       FROM behaviors WHERE campaign_id = ?
       GROUP BY COALESCE(os_info,'Unknown'), COALESCE(browser_info,'Unknown'), COALESCE(network_type,'未知')
       ORDER BY events DESC LIMIT 30`
    )
    .all(campaignId);

  const byNetwork = db
    .prepare(
      `SELECT COALESCE(network_type, '未知') AS name,
              COUNT(*) AS events,
              SUM(CASE WHEN event_type='clicked' THEN 1 ELSE 0 END) AS clicks,
              SUM(CASE WHEN event_type='credential_submit' THEN 1 ELSE 0 END) AS submits
       FROM behaviors WHERE campaign_id = ?
       GROUP BY COALESCE(network_type, '未知')`
    )
    .all(campaignId);

  // 访问来源：按 IPv4 前两段网段聚合（可后续接省市库）
  const ipRows = db
    .prepare(
      `SELECT ip_address, event_type FROM behaviors WHERE campaign_id = ? AND ip_address IS NOT NULL AND trim(ip_address) != ''`
    )
    .all(campaignId);
  const geoMap = new Map();
  for (const row of ipRows) {
    const ip = String(row.ip_address);
    let key = '其他来源';
    const m = ip.match(/^(\d+)\.(\d+)\./);
    if (m) key = `${m[1]}.${m[2]}.x.x`;
    else if (ip.includes(':')) key = 'IPv6';
    const cur = geoMap.get(key) || { name: key, events: 0, clicks: 0, submits: 0 };
    cur.events += 1;
    if (row.event_type === 'clicked') cur.clicks += 1;
    if (row.event_type === 'credential_submit') cur.submits += 1;
    geoMap.set(key, cur);
  }
  const byGeo = [...geoMap.values()].sort((a, b) => b.events - a.events).slice(0, 20);

  const timeline = db
    .prepare(
      `SELECT strftime('%H:00', event_time) AS hour,
              SUM(CASE WHEN event_type='opened' THEN 1 ELSE 0 END) AS opens,
              SUM(CASE WHEN event_type='clicked' THEN 1 ELSE 0 END) AS clicks,
              SUM(CASE WHEN event_type='credential_submit' THEN 1 ELSE 0 END) AS submits
       FROM behaviors WHERE campaign_id = ?
       GROUP BY strftime('%H:00', event_time)
       ORDER BY hour`
    )
    .all(campaignId);

  const riskPeople = db
    .prepare(
      `SELECT p.name, p.email, p.department, p.position, p.rank_level, p.risk_score, p.risk_level,
              t.open_count, t.click_count, t.opened_at, t.clicked_at, t.downloaded_at, t.submitted_at, t.educated_at, t.status
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.campaign_id = ?
         AND (t.clicked_at IS NOT NULL OR t.submitted_at IS NOT NULL OR t.click_count >= 2 OR t.downloaded_at IS NOT NULL)
       ORDER BY
         CASE WHEN t.submitted_at IS NOT NULL THEN 0 ELSE 1 END,
         t.click_count DESC,
         t.submitted_at DESC`
    )
    .all(campaignId);

  const trainings = db
    .prepare(
      `SELECT t.status, COUNT(*) AS count,
              ROUND(AVG(CASE WHEN t.score IS NOT NULL THEN t.score END), 1) AS avg_score
       FROM trainings t WHERE t.campaign_id = ? GROUP BY t.status`
    )
    .all(campaignId);

  const trainingSummary = {
    assigned: trainings.reduce((s, r) => s + r.count, 0),
    completed: trainings.find((r) => r.status === 'completed')?.count || 0,
    pending: trainings
      .filter((r) => ['assigned', 'in_progress', 'overdue'].includes(r.status))
      .reduce((s, r) => s + r.count, 0),
    avg_score: trainings.find((r) => r.status === 'completed')?.avg_score ?? null,
    by_status: trainings,
  };

  const topRiskDept = [...byDepartment].sort((a, b) => b.submit_rate - a.submit_rate)[0];
  const topRiskPosition = [...byPosition].sort((a, b) => b.submit_rate - a.submit_rate)[0];

  const recommendations = [];
  if (stats.submit_rate >= 20) {
    recommendations.push(`整体中招率 ${stats.submit_rate}% 偏高，建议立即对中招人员启动强制培训并缩短冷却期。`);
  } else if (stats.click_rate >= 30) {
    recommendations.push(`点击率 ${stats.click_rate}% 较高，建议加强链接识别与悬停验链培训。`);
  } else {
    recommendations.push('整体风险可控，建议保持定期演练节奏并逐步提升模板难度。');
  }
  if (topRiskDept && topRiskDept.submit_rate > 0) {
    recommendations.push(`重点关注「${topRiskDept.name}」：中招率 ${topRiskDept.submit_rate}%，建议部门专项复盘。`);
  }
  if (topRiskPosition && topRiskPosition.submit_rate > 0) {
    recommendations.push(`岗位「${topRiskPosition.name}」风险突出（中招率 ${topRiskPosition.submit_rate}%），建议差异化投放更高仿真模板。`);
  }
  if (stats.repeat_clickers > 0) {
    recommendations.push(`发现 ${stats.repeat_clickers} 名重复点击人员，建议标记为高频高危并纳入持续观察名单。`);
  }
  if (trainingSummary.pending > 0) {
    recommendations.push(`仍有 ${trainingSummary.pending} 人未完成培训考核，建议升级提醒至其直属上级。`);
  }
  if (stats.report_rate < 5 && stats.sent > 0) {
    recommendations.push('举报率偏低，建议推广一键举报入口并纳入安全文化考核（正向激励，而非惩罚）。');
  }
  if (stats.resilience_factor < 1 && stats.sent > 0) {
    recommendations.push(
      `韧性因子仅 ${stats.resilience_factor}（${stats.resilience_label}），举报相对中招偏弱，建议强化「发现即举报」文化并做部门竞赛。`
    );
  }
  const silentPhish = quadrant.find((q) => q.id === 'phished_silent');
  if (silentPhish && silentPhish.count > 0) {
    recommendations.push(
      `「中招未举报」象限 ${silentPhish.count} 人（${silentPhish.rate}%），建议作为本轮强制微培训与二次复测优先名单。`
    );
  }
  if (quiz.taken > 0 && quiz.pass_rate < 60) {
    recommendations.push(
      `落地页测验及格率 ${quiz.pass_rate}%（均分 ${quiz.avg_score ?? '—'}），建议补强钓鱼识别知识点并延长教育页停留。`
    );
  }
  if (stats.download_rate >= 10) {
    recommendations.push(`附件下载率 ${stats.download_rate}% 偏高，建议下轮加强「未知附件勿开」专项场景。`);
  }
  recommendations.push('同步演练标记至邮件网关/SIEM，减少真实告警误报。');
  recommendations.push('下轮可覆盖附件类与内嵌表单类载体，扩大场景覆盖面。');

  const settingsRows = db.prepare(`SELECT key, value FROM settings`).all();
  const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
  const orgName = settings.org_name || '本组织';

  // 意识分层（对标国联报告结论口径：未点击 / 点击未提交 / 提交）
  const sentN = Number(statsRaw.sent) || 0;
  const clickedN = Number(statsRaw.clicked) || 0;
  const submittedN = Number(statsRaw.submitted) || 0;
  const strongN = Math.max(0, sentN - clickedN);
  const mediumN = Math.max(0, clickedN - submittedN);
  const weakN = Math.max(0, submittedN);
  const awareness = {
    strong: { count: strongN, rate: rate(strongN, sentN), label: '安全意识较强（未点击链接）' },
    medium: { count: mediumN, rate: rate(mediumN, sentN), label: '安全意识一般（点击后未提交）' },
    weak: { count: weakN, rate: rate(weakN, sentN), label: '安全意识薄弱（填写并提交）' },
  };

  // KnowBe4 类行业基准（公开基准口径，用于对照解读）
  const benchmarks = {
    baseline_ppp: 34.3,
    after_training_ppp: 18.9,
    mature_click_rate: 5.0,
    source: 'KnowBe4 Phishing by Industry Benchmarking 2024（行业公开基准，供对照）',
    ppp_vs_baseline: +(stats.phish_prone_rate - 34.3).toFixed(1),
    click_vs_mature: +(stats.click_rate - 5.0).toFixed(1),
  };

  const riskLevel =
    stats.submit_rate >= 20 || stats.phish_prone_rate >= 25
      ? '高'
      : stats.submit_rate >= 10 || stats.phish_prone_rate >= 15
        ? '中'
        : '低';

  const prev = db
    .prepare(
      `SELECT id, name, finished_at FROM campaigns
       WHERE id != ? AND status = 'finished' AND finished_at IS NOT NULL
       ORDER BY finished_at DESC LIMIT 1`
    )
    .get(campaignId);
  let trend = null;
  if (prev) {
    const prevStats = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN sent_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS sent,
           COALESCE(SUM(CASE WHEN clicked_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS clicked,
           COALESCE(SUM(CASE WHEN submitted_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS submitted,
           COALESCE(SUM(CASE WHEN reported_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS reported
         FROM campaign_targets WHERE campaign_id=?`
      )
      .get(prev.id);
    const prevProne = db
      .prepare(
        `SELECT COUNT(*) AS c FROM campaign_targets
         WHERE campaign_id=? AND sent_at IS NOT NULL AND (clicked_at IS NOT NULL OR submitted_at IS NOT NULL)`
      )
      .get(prev.id).c;
    trend = {
      previous_campaign: prev.name,
      previous_finished_at: prev.finished_at,
      previous: {
        click_rate: rate(prevStats.clicked, prevStats.sent),
        submit_rate: rate(prevStats.submitted, prevStats.sent),
        report_rate: rate(prevStats.reported, prevStats.sent),
        phish_prone_rate: rate(prevProne, prevStats.sent),
      },
      delta: {
        click_rate: +(stats.click_rate - rate(prevStats.clicked, prevStats.sent)).toFixed(1),
        submit_rate: +(stats.submit_rate - rate(prevStats.submitted, prevStats.sent)).toFixed(1),
        report_rate: +(stats.report_rate - rate(prevStats.reported, prevStats.sent)).toFixed(1),
        phish_prone_rate: +(stats.phish_prone_rate - rate(prevProne, prevStats.sent)).toFixed(1),
      },
    };
  }

  const clickers = db
    .prepare(
      `SELECT p.name, p.email, p.department, p.position, t.clicked_at, t.submitted_at, t.click_count
       FROM campaign_targets t JOIN persons p ON p.id = t.person_id
       WHERE t.campaign_id = ? AND t.clicked_at IS NOT NULL
       ORDER BY t.clicked_at`
    )
    .all(campaignId);
  const submitters = clickers.filter((p) => p.submitted_at);

  const processStages = [
    { name: '准备阶段', desc: '信息收集、授权确认、白名单与投递通道就绪' },
    { name: '定制阶段', desc: '场景模板与落地页制作、发件伪装配置' },
    { name: '测试阶段', desc: '内部试发与参数校验（SMTP/追踪链接）' },
    { name: '评估阶段', desc: '正式投放并采集打开/点击/提交/举报行为' },
    { name: '分析总结', desc: '多维统计、意识分层结论与整改建议输出' },
  ];

  const preventionTips = [
    '看发件人地址：公务邮件优先使用工作域；个人邮箱或拼写异常域名需提高警惕。',
    '看正文措辞：泛化称呼、制造紧急气氛（“今日下班前必须完成”）是常见诱导手段。',
    '看正文目的：正规系统很少通过邮件直接索要登录密码或身份证等敏感信息。',
    '看链接地址：悬停预览真实 URL，注意非本单位域名、异常跳转参数。',
    '看附件内容：未知附件先向发送方或信息安全部门核实，勿直接启用宏。',
    '发现可疑立即举报：使用演练平台举报入口或邮件客户端一键举报，越早越好。',
  ];

  const narrativeBits = [];
  narrativeBits.push(
    `本次演练「${campaign.name}」共送达 ${sentN} 人。易感比例（Phish-prone）为 ${stats.phish_prone_rate}%，点击率 ${stats.click_rate}%，附件下载率 ${stats.download_rate}%，中招率 ${stats.submit_rate}%，举报率 ${stats.report_rate}%，韧性因子 ${stats.resilience_factor}（${stats.resilience_label}）。`
  );
  narrativeBits.push(
    `按安全意识分层：${awareness.strong.rate}% 人员未点击链接（意识较强），${awareness.medium.rate}% 人员点击后未提交（具备一定识别能力），${awareness.weak.rate}% 人员完成表单提交（需重点培训）。`
  );
  narrativeBits.push(
    `按「是否中招 × 是否举报」四象限统计：中招未举报 ${quadrantRaw.phished_silent} 人，未中招且举报 ${quadrantRaw.clean_reported} 人（可作为正向标杆）。建议按象限实施差异化处置，避免简单的全员同质化复训。`
  );
  if (quiz.taken > 0) {
    narrativeBits.push(
      `落地页即时测验共 ${quiz.taken} 人参与，及格率 ${quiz.pass_rate}%，平均分 ${quiz.avg_score ?? '—'}。`
    );
  }
  if (trend) {
    const d = trend.delta.phish_prone_rate;
    narrativeBits.push(
      `相较上场演练「${trend.previous_campaign}」，易感比例${d > 0 ? '上升' : d < 0 ? '下降' : '持平'} ${Math.abs(d)} 个百分点。`
    );
  }
  narrativeBits.push(
    `对照行业公开基准（基线易感约 ${benchmarks.baseline_ppp}%），本场易感比例${
      stats.phish_prone_rate <= benchmarks.baseline_ppp ? '低于' : '高于'
    }基线 ${Math.abs(benchmarks.ppp_vs_baseline)} 个百分点；综合风险等级评定为「${riskLevel}」。`
  );

  return {
    title: `${orgName}钓鱼演练报告 — ${campaign.name}`,
    document: {
      name: `${orgName}钓鱼演练报告`,
      version: 'V1.0',
      classification: '受控文件',
      org_name: orgName,
      vendor: 'PhishDrill 安全意识演练平台',
      scope: '信息技术/信息安全/管理层参阅',
      period: `${campaign.started_at || campaign.created_at || '—'} ~ ${campaign.finished_at || '进行中'}`,
    },
    confidentiality:
      '本报告包含组织安全意识测评相关信息，仅限授权人员参阅。未经书面许可，不得复制、泄露或对外散布。查阅即表示同意对内容保密。',
    framework: ['等保2.0 8.1.4.3', '关基安全检查', 'ISO 27001 A.7.2.2', 'NIST CSF PR.AT'],
    overview: {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      type: campaign.type,
      carrier_type: campaign.carrier_type,
      started_at: campaign.started_at,
      finished_at: campaign.finished_at,
      created_at: campaign.created_at,
      target_count: campaign.target_count,
      sender: `${campaign.sender_name || ''}（${campaign.sender_email || ''}）`.replace(/（）$/, '—'),
      reply_to: campaign.reply_to,
      subject: campaign.subject,
      plan_goals: campaign.plan_goals || '',
      plan_scope: campaign.plan_scope || '',
      plan_schedule: campaign.plan_schedule || '',
      auth_ref: campaign.auth_ref || '',
      auth_approver: campaign.auth_approver || '',
    },
    process_stages: processStages,
    stats,
    funnel,
    awareness,
    quadrant,
    quiz,
    benchmarks,
    risk_level: riskLevel,
    executive_narrative: narrativeBits.join(''),
    trend,
    dimensions: {
      department: byDepartment,
      position: byPosition,
      rank: byRank,
      device: byDevice,
      network: byNetwork,
      timeline,
      geo: byGeo,
    },
    risk_personnel: riskPeople,
    appendices: {
      clickers,
      submitters,
    },
    training: trainingSummary,
    insights: {
      top_risk_department: topRiskDept || null,
      top_risk_position: topRiskPosition || null,
      high_risk_count: riskPeople.filter((p) => p.submitted_at).length,
      repeat_clickers: stats.repeat_clickers,
      resilience_factor: stats.resilience_factor,
      resilience_label: stats.resilience_label,
      quadrant_priority: silentPhish?.count || 0,
      quiz_pass_rate: quiz.pass_rate,
    },
    recommendations,
    prevention_tips: preventionTips,
    roadmap: [
      '本周：完成中招/点击人员即时教育与培训考核闭环',
      '本月：针对高风险部门开展专项复盘与二次小流量复测',
      '下季度：提升模板难度，扩大载体类型，并跟踪举报率与重复点击率趋势',
    ],
    ethics_note:
      '本报告中招/点击人员名单仅用于安全意识培训改进，不得用于绩效考核或公开羞辱；个人明细请按最小必要原则传阅。',
    generated_at: new Date().toISOString(),
  };
}

function csvEscape(v) {
  return `"${String(v ?? '').replaceAll('"', '""')}"`;
}

function toCsv(headers, rows) {
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  return '\uFEFF' + lines.join('\n');
}

function escapeXml(v) {
  return String(safeDisplayText(v))
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function wordTable(headers, rows, { headerBg = '#1F4E79', zebra = true } = {}) {
  const th = headers
    .map(
      (h) =>
        `<th bgcolor="${headerBg}" align="center"><b>${escapeXml(h)}</b></th>`
    )
    .join('');
  const body = (rows || [])
    .map((r, i) => {
      const bg = zebra && i % 2 === 1 ? ' bgcolor="#F5F8FC"' : '';
      return `<tr>${r
        .map((c, j) => {
          const align = j === 0 ? 'left' : 'center';
          return `<td${bg} align="${align}">${escapeXml(c)}</td>`;
        })
        .join('')}</tr>`;
    })
    .join('');
  return `<table border="1" cellspacing="0" cellpadding="8" width="100%"><thead><tr>${th}</tr></thead><tbody>${
    body || `<tr><td colspan="${headers.length}" align="center">暂无数据</td></tr>`
  }</tbody></table>`;
}

function wordKvTable(pairs) {
  return `<table border="1" cellspacing="0" cellpadding="8" width="100%">${pairs
    .map(
      ([k, v], i) =>
        `<tr><td bgcolor="${i % 2 ? '#F5F8FC' : '#E8EEF6'}"><b>${escapeXml(k)}</b></td><td>${escapeXml(v)}</td></tr>`
    )
    .join('')}</table>`;
}

function formatCnDate(d = new Date()) {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const year = String(y)
    .split('')
    .map((c) => CN[Number(c)] || c)
    .join('');
  return `${year}年${m}月`;
}

function pageBreak() {
  return '<div class="page-break" style="page-break-after: always;"></div>';
}

function pctLine(label, rateVal, count) {
  return `<li><b>${escapeXml(String(rateVal))}%</b> 的人员${escapeXml(label)}（${escapeXml(String(count))} 人）</li>`;
}

/** Word 专用排版：对标国联期货正式报告结构与版式 */
function buildWordHtml(report, { board = false, modules } = {}) {
  const ALL = [
    'overview',
    'department',
    'risk_people',
    'timeline',
    'carrier',
    'device',
    'funnel',
    'geo',
    'recommendations',
    'history',
  ];
  const selected = new Set(Array.isArray(modules) && modules.length ? modules : ALL);
  selected.add('overview');
  const has = (m) => selected.has(m);
  const doc = report.document || {};
  const st = report.stats || {};
  const aw = report.awareness || {};
  const bm = report.benchmarks || {};
  const hidePii = !!board;
  const carrier = labelCarrier(report.overview?.carrier_type);
  const org = doc.org_name || '本组织';
  const vendor = doc.vendor || 'PhishDrill 安全意识演练平台';
  const reportName = `${org}钓鱼演练报告`;
  const sent = Number(st.sent) || 0;
  const opened = Number(st.opened) || 0;
  const clicked = Number(st.clicked) || 0;
  const submitted = Number(st.submitted) || 0;
  const reported = Number(st.reported) || 0;
  const clickOfSent = st.click_rate ?? 0;
  const submitOfClick = clicked ? rate(submitted, clicked) : 0;

  const deptRows = (report.dimensions?.department || []).map((r) => [
    r.name,
    r.sent,
    r.opened,
    r.clicked,
    r.submitted,
    r.reported ?? 0,
    `${r.click_rate}%`,
    `${r.submit_rate}%`,
    `${r.report_rate ?? 0}%`,
  ]);
  const posRows = (report.dimensions?.position || []).map((r) => [
    r.name,
    r.sent,
    r.clicked,
    r.submitted,
    `${r.click_rate}%`,
    `${r.submit_rate}%`,
  ]);
  const rankRows = (report.dimensions?.rank || []).map((r) => [
    labelRank(r.name),
    r.sent,
    r.clicked,
    r.submitted,
    `${r.submit_rate}%`,
  ]);

  let body = '';

  // —— 封面 ——
  body += `<br/><br/><br/>`;
  body += `<p align="center"><b>文档属性：受控文件</b></p>`;
  body += `<br/><br/>`;
  body += `<h1 align="center">${escapeXml(org)}</h1>`;
  body += `<h1 align="center">钓鱼演练报告</h1>`;
  body += `<br/><br/><br/>`;
  body += `<p align="center">${escapeXml(vendor)}</p>`;
  body += `<p align="center">${escapeXml(formatCnDate())}</p>`;
  body += pageBreak();

  // —— 保密声明 ——
  body += `<h2>保密声明</h2>`;
  body += `<p>${escapeXml(
    report.confidentiality ||
      `本报告由${vendor}与${org}钓鱼演练服务项目组共同制作完成，内容包含组织安全意识测评及相关商业秘密信息。查阅本报告即表示阅读者同意对其内容保密；未经书面许可，不得复制、泄露或散布。`
  )}</p>`;
  body += `<br/>`;

  // —— 文档信息 ——
  body += `<h2>文档信息</h2>`;
  body += wordKvTable([
    ['文档名称', reportName],
    ['版本编号', doc.version || 'V1.0'],
    ['保密级别', doc.classification || '受控文件'],
    ['演练名称', report.overview?.name || '—'],
    ['综合风险等级', report.risk_level || '低'],
    ['报告版本类型', hidePii ? '董事会简版（已隐藏个人明细）' : '运营完整版'],
    ['适用范围', doc.scope || '信息技术 / 信息安全 / 管理层参阅'],
    ['测评工具', vendor],
    ['演练周期', doc.period || '—'],
    ['生成时间', report.generated_at || '—'],
    ['授权编号 / 审批人', `${report.overview?.auth_ref || '—'} / ${report.overview?.auth_approver || '—'}`],
    ['合规映射', (report.framework || []).join(' / ') || '—'],
  ]);
  body += pageBreak();

  // —— 目录 ——
  body += `<h2>目录</h2>`;
  body += `<p>1. 服务概述</p>`;
  body += `<p>　　1.1 项目概述</p>`;
  body += `<p>　　1.2 演练基本信息</p>`;
  body += `<p>　　1.3 服务流程</p>`;
  body += `<p>　　1.4 测试环境与目标</p>`;
  body += `<p>　　1.5 测评工具</p>`;
  body += `<p>2. 测试过程详述</p>`;
  body += `<p>　　2.1 场景与载体</p>`;
  body += `<p>　　2.2 结果收集</p>`;
  body += `<p>3. 统计及分析</p>`;
  body += `<p>　　3.1 数据统计</p>`;
  if (has('department')) body += `<p>　　3.2 部门 / 岗位 / 职级分析</p>`;
  if (has('history')) body += `<p>　　3.2.2 历史对比</p>`;
  body += `<p>　　3.3 测试结论</p>`;
  if (has('recommendations')) body += `<p>4. 总结与建议</p>`;
  if (!hidePii && has('risk_people')) body += `<p>5. 附件</p>`;
  body += pageBreak();

  // —— 1 服务概述 ——
  body += `<h2>1. 服务概述</h2>`;
  body += `<h3>1.1 项目概述</h3>`;
  body += `<p>本次模拟钓鱼攻击测试工作经${escapeXml(org)}授权开展。演练目标：${escapeXml(
    report.overview?.plan_goals || '提升员工对仿冒邮件的识别与举报能力，检验组织人力防火墙有效性'
  )}。覆盖范围：${escapeXml(
    report.overview?.plan_scope || `${report.overview?.target_count || 0} 人`
  )}。计划时间窗：${escapeXml(report.overview?.plan_schedule || '—')}。</p>`;
  body += `<p>本次测试发送的邮件正文、落地页链接均不包含真实恶意载荷，不涉及对生产系统的攻击行为；员工提交的凭证类信息仅用于授权安全意识测评取证，不得用于绩效考核或公开羞辱，并应在报告出具后按策略及时清理。</p>`;

  body += `<h3>1.2 演练基本信息</h3>`;
  body += wordKvTable([
    ['演练名称', report.overview?.name],
    ['显示发件人', report.overview?.sender],
    ['邮件主题', report.overview?.subject],
    ['载体类型', carrier],
    ['目标人数 / 实际送达', `${report.overview?.target_count ?? 0} / ${sent}`],
  ]);

  body += `<h3>1.3 服务流程</h3>`;
  body += `<p>邮件钓鱼演练流程定义为如下阶段：</p>`;
  body += wordTable(
    ['阶段', '说明'],
    (report.process_stages || []).map((s) => [s.name, s.desc])
  );

  body += `<h3>1.4 测试环境与目标</h3>`;
  body += wordTable(
    ['测评目标', '测评人数'],
    [[`${org}约定范围内人员`, report.overview?.target_count ?? sent]]
  );

  body += `<h3>1.5 测评工具</h3>`;
  body += wordKvTable([
    ['工具名称', vendor],
    ['工具用途', '邮件批量发送、钓鱼页面构建、行为采集、数据分析与报告输出'],
  ]);

  // —— 2 测试过程 ——
  body += `<h2>2. 测试过程详述</h2>`;
  body += `<h3>2.1 场景与载体</h3>`;
  body += `<p>根据组织沟通场景与热点事件，定制钓鱼邮件主题并完成落地页关联。本场场景主题为「${escapeXml(
    report.overview?.subject || '—'
  )}」，载体类型为「${escapeXml(carrier)}」，发件伪装为「${escapeXml(report.overview?.sender || '—')}」。</p>`;
  body += wordTable(
    ['载体类型', '送达', '打开率', '点击率', '中招率', '举报率'],
    [
      [
        carrier,
        sent,
        `${st.open_rate ?? 0}%`,
        `${st.click_rate ?? 0}%`,
        `${st.submit_rate ?? 0}%`,
        `${st.report_rate ?? 0}%`,
      ],
    ]
  );

  body += `<h3>2.2 结果收集</h3>`;
  body += `<p>本场共发送 <b>${sent}</b> 封演练邮件。截止 ${escapeXml(
    report.overview?.finished_at || report.generated_at || '报告生成时'
  )}，打开邮件 <b>${opened}</b> 人，点击仿冒链接 <b>${clicked}</b> 人（占送达 ${clickOfSent}%），提交数据（中招） <b>${submitted}</b> 人${
    clicked ? `（占点击 ${submitOfClick}%）` : ''
  }，主动举报 <b>${reported}</b> 人，完成即时教育 <b>${st.educated ?? 0}</b> 人，附件下载 <b>${st.downloaded ?? 0}</b> 人。</p>`;

  // —— 3 统计及分析 ——
  body += `<h2>3. 统计及分析</h2>`;
  body += `<h3>3.1 数据统计</h3>`;
  body += `<p>核心漏斗与转化如下：</p>`;
  if (has('funnel')) {
    body += wordTable(
      ['阶段', '人数', '占送达'],
      (report.funnel || []).map((r) => [r.stage, r.value, `${r.rate}%`])
    );
  } else {
    body += wordTable(
      ['指标', '数值'],
      [
        ['送达', sent],
        ['打开', opened],
        ['点击', clicked],
        ['中招', submitted],
        ['举报', reported],
      ]
    );
  }
  body += `<p>易感比例（Phish-prone）为 <b>${st.phish_prone_rate ?? 0}%</b>；韧性因子（举报相对中招）为 <b>${st.resilience_factor ?? '—'}</b>（${escapeXml(
    st.resilience_label || '—'
  )}）。对照行业公开基准（基线易感约 ${bm.baseline_ppp ?? 34.3}%），本场易感比例${
    (bm.ppp_vs_baseline ?? 0) <= 0 ? '优于或接近' : '高于'
  }基线。</p>`;

  if ((report.quadrant || []).length && has('funnel')) {
    body += `<p><b>行为四象限（是否中招 × 是否举报）</b>用于差异化处置，避免全员同质化复训：</p>`;
    body += wordTable(
      ['象限', '人数', '占送达', '处置建议'],
      (report.quadrant || []).map((q) => [q.name, q.count, `${q.rate}%`, q.action])
    );
  }

  if (has('department')) {
    body += `<h3>3.2 部门 / 岗位 / 职级分析</h3>`;
    body += `<p>部门风险对比（含举报维度）：</p>`;
    body += wordTable(
      ['部门', '送达', '打开', '点击', '中招', '举报', '点击率', '中招率', '举报率'],
      deptRows
    );
    body += `<p>岗位维度：</p>`;
    body += wordTable(['岗位', '送达', '点击', '中招', '点击率', '中招率'], posRows);
    body += `<p>职级维度：</p>`;
    body += wordTable(['职级', '送达', '点击', '中招', '中招率'], rankRows);
  }

  if (has('device') || has('timeline') || has('geo')) {
    body += `<h3>3.2.1 补充维度</h3>`;
    if (has('device')) {
      body += `<p>设备与网络：</p>`;
      body += wordTable(
        ['操作系统', '浏览器', '网络', '事件数', '点击', '中招'],
        (report.dimensions?.device || []).map((r) => [
          r.os,
          r.browser,
          r.network_type,
          r.events,
          r.clicks,
          r.submits,
        ])
      );
    }
    if (has('timeline')) {
      body += `<p>时间分布（按小时）：</p>`;
      body += wordTable(
        ['时段', '打开', '点击', '中招'],
        (report.dimensions?.timeline || []).map((r) => [r.hour, r.opens, r.clicks, r.submits])
      );
    }
    if (has('geo')) {
      const geo = report.dimensions?.geo?.length
        ? report.dimensions.geo
        : [{ name: '暂无地理扩展数据', events: 0, clicks: 0, submits: 0 }];
      body += `<p>访问来源（IP 网段）：</p>`;
      body += wordTable(
        ['来源/网段', '事件数', '点击', '中招'],
        geo.map((r) => [r.name, r.events, r.clicks, r.submits])
      );
    }
  }

  if (has('history')) {
    body += `<h3>3.2.2 历史对比分析</h3>`;
    if (report.trend) {
      const t = report.trend;
      body += wordTable(
        ['指标', `上场（${t.previous_campaign}）`, '本场', '变化（百分点）'],
        [
          ['易感比例', `${t.previous.phish_prone_rate}%`, `${st.phish_prone_rate}%`, t.delta.phish_prone_rate],
          ['点击率', `${t.previous.click_rate}%`, `${st.click_rate}%`, t.delta.click_rate],
          ['中招率', `${t.previous.submit_rate}%`, `${st.submit_rate}%`, t.delta.submit_rate],
          ['举报率', `${t.previous.report_rate}%`, `${st.report_rate}%`, t.delta.report_rate],
        ]
      );
    } else {
      body += `<p>暂无已结束的历史演练可供对比，建议建立季度基线后持续跟踪趋势。</p>`;
    }
  }

  body += `<h3>3.3 测试结论</h3>`;
  body += `<p>根据本次钓鱼邮件测试结果进行分析，被测人员中：</p>`;
  body += `<ul>`;
  body += pctLine(aw.strong?.label || '安全意识较强（未点击链接）', aw.strong?.rate ?? 0, aw.strong?.count ?? 0);
  body += pctLine(aw.medium?.label || '安全意识一般（点击后未提交）', aw.medium?.rate ?? 0, aw.medium?.count ?? 0);
  body += pctLine(aw.weak?.label || '安全意识薄弱（填写并提交）', aw.weak?.rate ?? 0, aw.weak?.count ?? 0);
  body += `</ul>`;
  body += `<p>最高风险部门为「${escapeXml(
    report.insights?.top_risk_department?.name || '—'
  )}」，最高风险岗位为「${escapeXml(
    report.insights?.top_risk_position?.name || '—'
  )}」。重复点击 ${st.repeat_clickers ?? 0} 人。综合风险等级评定为「${escapeXml(report.risk_level || '低')}」。</p>`;
  body += `<p>总体来看，建议针对薄弱人群实施差异化培训与复测，并对全体人员保持常态化安全意识教育。</p>`;

  // —— 4 总结与建议 ——
  if (has('recommendations')) {
    body += `<h2>4. 总结与建议</h2>`;
    body += `<h3>4.1 整改行动（优先）</h3>`;
    body += `<ol>${(report.recommendations || []).map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>`;
    body += `<h3>4.2 钓鱼邮件攻击防范建议</h3>`;
    body += `<ol>${(report.prevention_tips || []).map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>`;
    body += `<h3>4.3 下阶段路线图</h3>`;
    body += `<ol>${(report.roadmap || []).map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>`;
    body += `<h3>4.4 培训闭环</h3>`;
    body += `<p>已分配培训 ${report.training?.assigned ?? 0} 人，已完成 ${report.training?.completed ?? 0} 人，待完成 ${report.training?.pending ?? 0} 人，平均分 ${report.training?.avg_score ?? '—'}。</p>`;
    if (report.quiz?.taken) {
      body += `<p>落地页即时测验：参与 ${report.quiz.taken} 人，及格率 ${report.quiz.pass_rate}%，均分 ${report.quiz.avg_score ?? '—'}。</p>`;
    }
  }

  // —— 5 附件 ——
  if (!hidePii && has('risk_people')) {
    body += `<h2>5. 附件</h2>`;
    body += `<h3>附件1：点击钓鱼链接人员清单</h3>`;
    body += wordTable(
      ['序号', '姓名', '邮箱', '部门', '岗位', '点击时间'],
      (report.appendices?.clickers || []).map((p, i) => [
        i + 1,
        p.name,
        p.email,
        p.department,
        p.position,
        p.clicked_at || '',
      ])
    );
    body += `<h3>附件2：提交数据（中招）人员清单</h3>`;
    body += wordTable(
      ['序号', '姓名', '邮箱', '部门', '岗位', '提交时间'],
      (report.appendices?.submitters || []).map((p, i) => [
        i + 1,
        p.name,
        p.email,
        p.department,
        p.position,
        p.submitted_at || '',
      ])
    );
  }

  body += `<br/>`;
  body += `<p><b>伦理与使用说明：</b>${escapeXml(
    report.ethics_note ||
      '本报告仅用于安全意识提升与风险治理，不得用于绩效考核或公开羞辱；附件名单请按最小必要原则查阅。'
  )}</p>`;
  body += `<p align="center"><b>— ${escapeXml(doc.classification || '受控文件')} · ${escapeXml(
    doc.version || 'V1.0'
  )} · ${escapeXml(vendor)} —</b></p>`;

  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/><title>${escapeXml(
    reportName
  )}</title></head><body>${body}</body></html>`;
}


function sanitizeExportHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<div class="toolbar[^"]*"[\s\S]*?<\/div>/gi, '');
}

function prepareHtmlForDocx(html) {
  let s = sanitizeExportHtml(html);
  // 发件人常见写法 name <a@b.com> 会被当成标签，先改成全角括号
  s = s.replace(/<([^\s<>]+@[^\s<>]+)>/g, '（$1）');
  // 保护分页符，避免后续 </div> 清理误伤
  s = s.replace(
    /<div class="page-break"[^>]*>\s*<\/div>/gi,
    '<!--PHISHDRILL_PAGEBREAK-->'
  );
  // html-to-docx 对内联 style（尤其 width:xx%）会抛 Invalid XML name: @w；保留分页样式
  s = s.replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, (m, q) =>
    /page-break/i.test(q) ? m : ''
  );
  s = s
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<div class="toolbar[\s\S]*?<\/div>/gi, '')
    .replace(/<div class="page"[^>]*>/gi, '<div>')
    .replace(/<div class="cover"[^>]*>/gi, '<div>')
    .replace(/<div class="exec"[^>]*>/gi, '<div>')
    .replace(/<div class="conf"[^>]*>/gi, '<p>')
    .replace(/<\/div>\s*(?=<h[1-6]|<p|<table|<ol|<ul)/gi, '')
    .replace(/<span class="badge[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<strong>$1</strong>')
    .replace(/<div class="kpi"[^>]*>\s*<span>([\s\S]*?)<\/span>\s*<b>([\s\S]*?)<\/b>\s*<\/div>/gi, '<p><strong>$1：</strong>$2</p>')
    .replace(/<div class="kpis"[^>]*>/gi, '<div>')
    .replace(/<div class="meta-grid"[^>]*>/gi, '<table>')
    .replace(/<div class="meta-block"[^>]*>/gi, '<div>')
    .replace(/<div class="note"[^>]*>/gi, '<p>')
    .replace(/<div class="footer"[^>]*>/gi, '<p>');
  // 还原分页；去掉 font 标签（html-to-docx 对其支持差，封面文字会丢失）
  s = s
    .replace(/<!--PHISHDRILL_PAGEBREAK-->/g, '<div class="page-break" style="page-break-after: always;"></div>')
    .replace(/<\/?font\b[^>]*>/gi, '');
  if (!/<html[\s>]/i.test(s)) {
    s = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"/></head><body>${s}</body></html>`;
  }
  return s;
}

async function htmlToDocxBuffer(html, meta = {}) {
  try {
    const doc = prepareHtmlForDocx(html);
    const headerHtml = `<p>${escapeXml(meta.header || '钓鱼演练报告 · 受控文件')}</p>`;
    const footerHtml = `<p>${escapeXml(meta.footer || 'PhishDrill')} · 受控文件</p>`;
    const out = await HTMLtoDOCX(doc, headerHtml, {
      orientation: 'portrait',
      margins: {
        top: 1134,
        right: 1134,
        bottom: 1134,
        left: 1134,
        header: 567,
        footer: 567,
      },
      title: safeDisplayText(meta.title || '钓鱼演练报告').slice(0, 120),
      subject: '钓鱼邮件演练分析报告',
      creator: 'PhishDrill',
      keywords: ['phishing', 'report'],
      description: safeDisplayText(meta.description || '钓鱼邮件演练正式报告').slice(0, 200),
      font: 'Microsoft YaHei',
      fontSize: 21,
      complexScriptFontSize: 21,
      lang: 'zh-CN',
      table: { row: { cantSplit: true } },
      header: true,
      footer: true,
      pageNumber: true,
      decodeUnicode: false,
    }, footerHtml);
    return Buffer.isBuffer(out) ? out : Buffer.from(await out.arrayBuffer?.() ?? out);
  } catch (e) {
    try {
      const { writeFileSync } = await import('fs');
      writeFileSync('tmp-fail-docx.html', String(html || '').slice(0, 200000));
    } catch {
      /* ignore */
    }
    const err = new Error(`Word 文档生成失败：${e.message || e}`);
    err.status = 500;
    err.code = 5001;
    throw err;
  }
}

function buildHtmlReport(report, { board = false, modules, toolbar = true } = {}) {
  const ALL_MODULES = [
    'overview',
    'department',
    'risk_people',
    'timeline',
    'carrier',
    'device',
    'funnel',
    'geo',
    'recommendations',
    'history',
  ];
  const selectedMods = new Set(
    Array.isArray(modules) && modules.length ? modules : ALL_MODULES
  );
  // 执行概况始终包含
  selectedMods.add('overview');
  const has = (m) => selectedMods.has(m);

  const dimTable = (title, rows, cols) => {
    if (!rows?.length) return `<h2>${title}</h2><p class="muted">暂无数据</p>`;
    return `<h2>${title}</h2><table><thead><tr>${cols
      .map((c) => `<th>${escapeXml(c.label)}</th>`)
      .join('')}</tr></thead><tbody>${rows
      .map(
        (r) =>
          `<tr>${cols.map((c) => `<td>${escapeXml(r[c.key] ?? '')}</td>`).join('')}</tr>`
      )
      .join('')}</tbody></table>`;
  };

  const doc = report.document || {};
  const level = report.risk_level || '低';
  const levelClass = level === '高' ? 'hi' : level === '中' ? 'mid' : '';
  const aw = report.awareness || {};
  const bm = report.benchmarks || {};
  const trend = report.trend;
  const hidePii = !!board;

  const appendixClickers = hidePii
    ? `<p class="muted">董事会简版已隐藏个人明细，完整名单见运营版报告附件。</p>`
    : dimTable(
        '附件：点击钓鱼链接人员清单',
        (report.appendices?.clickers || []).map((p, i) => ({
          seq: i + 1,
          name: p.name,
          email: p.email,
          department: p.department,
          position: p.position,
          clicked_at: p.clicked_at || '',
        })),
        [
          { key: 'seq', label: '序号' },
          { key: 'name', label: '姓名' },
          { key: 'email', label: '邮箱' },
          { key: 'department', label: '部门' },
          { key: 'position', label: '岗位' },
          { key: 'clicked_at', label: '点击时间' },
        ]
      );

  const appendixSubmitters = hidePii
    ? ''
    : dimTable(
        '附件：提交数据（中招）人员清单',
        (report.appendices?.submitters || []).map((p, i) => ({
          seq: i + 1,
          name: p.name,
          email: p.email,
          department: p.department,
          position: p.position,
          submitted_at: p.submitted_at || '',
        })),
        [
          { key: 'seq', label: '序号' },
          { key: 'name', label: '姓名' },
          { key: 'email', label: '邮箱' },
          { key: 'department', label: '部门' },
          { key: 'position', label: '岗位' },
          { key: 'submitted_at', label: '提交时间' },
        ]
      );

  const trendHtml = trend
    ? `<table>
        <tr><th>指标</th><th>上场（${trend.previous_campaign}）</th><th>本场</th><th>变化（百分点）</th></tr>
        <tr><td>易感比例 Phish-prone%</td><td>${trend.previous.phish_prone_rate}%</td><td>${report.stats.phish_prone_rate}%</td><td>${trend.delta.phish_prone_rate}</td></tr>
        <tr><td>点击率</td><td>${trend.previous.click_rate}%</td><td>${report.stats.click_rate}%</td><td>${trend.delta.click_rate}</td></tr>
        <tr><td>中招率</td><td>${trend.previous.submit_rate}%</td><td>${report.stats.submit_rate}%</td><td>${trend.delta.submit_rate}</td></tr>
        <tr><td>举报率</td><td>${trend.previous.report_rate}%</td><td>${report.stats.report_rate}%</td><td>${trend.delta.report_rate}</td></tr>
      </table>`
    : `<p class="muted">暂无历史已结束演练可供对比，建议建立季度基线后持续跟踪趋势。</p>`;

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"/>
<title>${escapeXml(report.title)}</title>
<style>
  :root{--brand:#1F4E79;--brand2:#2E75B6;--ink:#1a2332;--muted:#5a6a7a;--line:#c5d4e0;--bg:#f4f7fb;--warn:#9a6700;--danger:#b42318;--th:#1F4E79}
  *{box-sizing:border-box}
  body{font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;color:var(--ink);margin:0;background:#e8eef4;line-height:1.75}
  .page{max-width:900px;margin:0 auto;background:#fff;padding:48px 52px 64px;box-shadow:0 8px 32px rgba(31,78,121,.08)}
  .toolbar{max-width:900px;margin:16px auto 0;display:flex;gap:8px;flex-wrap:wrap}
  .toolbar button,.toolbar a{appearance:none;border:1px solid #b8c9d9;background:#fff;border-radius:6px;padding:8px 14px;font-size:13px;cursor:pointer;text-decoration:none;color:var(--ink)}
  .toolbar button:hover,.toolbar a:hover{border-color:var(--brand);color:var(--brand)}
  .cover{text-align:center;padding:72px 24px 56px;margin:0 0 36px;border-bottom:3px solid var(--brand);background:linear-gradient(180deg,#f0f5fa 0%,#fff 55%)}
  .cover .doc-attr{color:var(--brand);font-size:13px;letter-spacing:.2em;font-weight:700;margin-bottom:48px}
  .cover .org{color:var(--brand);font-size:28px;font-weight:700;letter-spacing:.06em;margin:0 0 12px;line-height:1.4}
  .cover h1{font-size:32px;margin:0 0 48px;color:var(--brand);font-weight:700;letter-spacing:.08em}
  .cover .vendor{font-size:15px;color:var(--muted);margin:8px 0 4px}
  .cover .date{font-size:15px;color:var(--ink);margin:0}
  .cover .badge-row{margin-top:28px}
  .badge{display:inline-block;padding:4px 12px;border-radius:4px;font-size:12px;font-weight:700;background:#e8f0f8;color:var(--brand)}
  .badge.mid{background:#fff4e0;color:var(--warn)} .badge.hi{background:#fde8e8;color:var(--danger)}
  .conf{margin:20px 0 0;padding:14px 16px;background:#fffbf0;border-left:4px solid #d4a017;font-size:13px;color:#5c4a1a;text-align:left}
  .meta-block{margin-top:28px;text-align:left}
  .meta-block table{margin:0}
  .meta-block td:first-child{width:28%;background:#E8EEF6;font-weight:600;color:var(--brand)}
  h2{font-size:18px;margin:36px 0 14px;padding:8px 0 8px 12px;border-left:5px solid var(--brand);color:var(--brand);background:linear-gradient(90deg,#eef3f9,transparent)}
  h3{font-size:14px;margin:20px 0 10px;color:#2a3f55;font-weight:700}
  .exec{background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:16px 18px}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0 6px}
  .kpi{border:1px solid var(--line);border-radius:4px;padding:12px 14px;background:#fff;border-top:3px solid var(--brand2)}
  .kpi span{display:block;font-size:12px;color:var(--muted)} .kpi b{display:block;margin-top:4px;font-size:22px;color:var(--brand);font-variant-numeric:tabular-nums}
  table{border-collapse:collapse;width:100%;margin:8px 0 12px;font-size:13px}
  th,td{border:1px solid var(--line);padding:9px 12px;text-align:left;vertical-align:top}
  th{background:var(--th);color:#fff;font-weight:600} tbody tr:nth-child(even){background:#F5F8FC}
  .muted{color:var(--muted);font-size:13px}
  ol,ul{padding-left:1.4em} li{margin:6px 0}
  .toc{list-style:none;padding-left:0} .toc li{margin:4px 0;padding-left:0}
  .toc a{color:var(--brand);text-decoration:none} .toc a:hover{text-decoration:underline}
  .note{margin-top:32px;padding:14px 16px;background:#fffbf0;border-left:4px solid #d4a017;font-size:12px}
  .footer{margin-top:28px;padding-top:14px;border-top:2px solid var(--brand);font-size:12px;color:var(--muted);text-align:center}
  .section-lead{color:var(--muted);font-size:13px;margin:-4px 0 12px}
  @media print{.toolbar{display:none!important} body{background:#fff}.page{box-shadow:none;padding:12px 0;max-width:none} .cover{break-inside:avoid} h2{break-after:avoid}}
  @media (max-width:800px){.page{padding:20px}.kpis{grid-template-columns:repeat(2,1fr)}.cover{padding:40px 12px}.cover .org,.cover h1{font-size:22px}}
</style></head><body>
  ${
    toolbar
      ? `<div class="toolbar no-print">
    <button onclick="window.print()">打印 / 另存为 PDF</button>
    ${board ? '<span class="muted" style="align-self:center">董事会简版（已隐藏个人明细）</span>' : `<a href="?">运营完整版</a> <a href="?board=1">董事会简版</a>`}
  </div>`
      : ''
  }
  <div class="page">
    <div class="cover">
      <div class="doc-attr">文档属性：受控文件</div>
      <div class="org">${escapeXml(doc.org_name || '组织')}</div>
      <h1>钓鱼演练报告</h1>
      <div class="vendor">${escapeXml(doc.vendor || 'PhishDrill 安全意识演练平台')}</div>
      <div class="date">${escapeXml(doc.period || report.generated_at || '')}</div>
      <div class="badge-row">综合风险等级 <span class="badge ${levelClass}">${level}</span>
        ${board ? ' · 董事会简版' : ' · 运营完整版'}</div>
    </div>

    <h2>保密声明</h2>
    <div class="conf">${escapeXml(report.confidentiality || '')}</div>

    <h2>文档信息</h2>
    <div class="meta-block">
      <table>
        <tr><td>文档名称</td><td>${escapeXml(doc.name || report.title || '')}</td></tr>
        <tr><td>版本编号</td><td>${escapeXml(doc.version || 'V1.0')}</td></tr>
        <tr><td>保密级别</td><td>${escapeXml(doc.classification || '受控文件')}</td></tr>
        <tr><td>适用范围</td><td>${escapeXml(doc.scope || '')}</td></tr>
        <tr><td>演练名称</td><td>${escapeXml(report.overview.name)}</td></tr>
        <tr><td>生成时间</td><td>${escapeXml(report.generated_at)}</td></tr>
        <tr><td>合规映射</td><td>${escapeXml((report.framework || []).join(' / '))}</td></tr>
        <tr><td>授权信息</td><td>${escapeXml(report.overview.auth_ref || '—')} / ${escapeXml(report.overview.auth_approver || '—')}</td></tr>
      </table>
    </div>

    <h2>目录</h2>
    <ol class="toc">
      <li><a href="#s1">1. 服务概述</a></li>
      <li><a href="#s2">2. 管理层摘要</a></li>
      ${has('carrier') || has('overview') ? '<li><a href="#s3">3. 测试过程与场景</a></li>' : ''}
      ${has('funnel') || has('department') || has('device') || has('timeline') || has('geo') ? '<li><a href="#s4">4. 统计与分析</a></li>' : ''}
      <li><a href="#s5">5. 测试结论</a></li>
      ${has('recommendations') ? '<li><a href="#s6">6. 总结与建议</a></li>' : ''}
      ${!hidePii && has('risk_people') ? '<li><a href="#s7">7. 附件清单</a></li>' : ''}
    </ol>
    <p class="muted section-lead">本报告按模板勾选生成，包含维度：${escapeXml([...selectedMods].join('、'))}</p>

    <h2 id="s1">1. 服务概述</h2>
    <h3>1.1 项目概述</h3>
    <p>本次模拟钓鱼攻击测试工作经授权开展。演练目标：${escapeXml(report.overview.plan_goals || '提升员工对仿冒邮件的识别与举报能力')}。覆盖范围：${escapeXml(report.overview.plan_scope || report.overview.target_count + ' 人')}。计划时间窗：${escapeXml(report.overview.plan_schedule || '—')}。</p>
    <p>本次发送的邮件正文与落地页用于安全意识测评，不包含真实恶意载荷；凭证类提交仅用于授权演练取证，不以绩效考核为目的。</p>
    <h3>1.2 演练基本信息</h3>
    <table>
      <tr><th width="28%">项目</th><th>内容</th></tr>
      <tr><td>演练名称</td><td>${escapeXml(report.overview.name)}</td></tr>
      <tr><td>载体类型</td><td>${escapeXml(labelCarrier(report.overview.carrier_type))}</td></tr>
      <tr><td>显示发件人</td><td>${escapeXml(report.overview.sender)}</td></tr>
      <tr><td>邮件主题</td><td>${escapeXml(report.overview.subject)}</td></tr>
      <tr><td>测评工具</td><td>${escapeXml(doc.vendor || 'PhishDrill')}</td></tr>
      <tr><td>目标人数 / 送达</td><td>${report.overview.target_count} / ${report.stats.sent}</td></tr>
    </table>
    <h3>1.3 服务流程</h3>
    <table>
      <tr><th>阶段</th><th>说明</th></tr>
      ${(report.process_stages || []).map((s) => `<tr><td>${escapeXml(s.name)}</td><td>${escapeXml(s.desc)}</td></tr>`).join('')}
    </table>

    <h2 id="s2">2. 管理层摘要</h2>
    <div class="exec">
      <p>${escapeXml(report.executive_narrative || '')}</p>
      <p class="muted" style="margin-bottom:0">建议结合风险等级「${level}」与下文整改事项，评估是否需要立即启动专项治理。</p>
    </div>
    <div class="kpis">
      <div class="kpi"><span>易感比例 Phish-prone%</span><b>${report.stats.phish_prone_rate}%</b></div>
      <div class="kpi"><span>点击率</span><b>${report.stats.click_rate}%</b></div>
      <div class="kpi"><span>中招率</span><b>${report.stats.submit_rate}%</b></div>
      <div class="kpi"><span>举报率 Report%</span><b>${report.stats.report_rate}%</b></div>
      <div class="kpi"><span>韧性因子 Resilience</span><b>${report.stats.resilience_factor ?? '—'} <small style="font-size:12px;color:var(--muted)">${escapeXml(report.stats.resilience_label || '')}</small></b></div>
      <div class="kpi"><span>附件下载率</span><b>${report.stats.download_rate}%</b></div>
      <div class="kpi"><span>培训完成</span><b>${report.training.completed}/${report.training.assigned}</b></div>
      <div class="kpi"><span>风险等级</span><b>${level}</b></div>
    </div>
    <h3>2.1 行业基准对照</h3>
    <table>
      <tr><th>对照项</th><th>本场</th><th>公开基准</th><th>解读</th></tr>
      <tr><td>易感比例</td><td>${report.stats.phish_prone_rate}%</td><td>基线约 ${bm.baseline_ppp ?? 34.3}%；培训后约 ${bm.after_training_ppp ?? 18.9}%</td><td>${(bm.ppp_vs_baseline ?? 0) <= 0 ? '优于/接近基线' : '高于基线，需加强'}</td></tr>
      <tr><td>点击率</td><td>${report.stats.click_rate}%</td><td>成熟项目通常 &lt; ${bm.mature_click_rate ?? 5}%</td><td>${(bm.click_vs_mature ?? 0) <= 0 ? '已达成熟区间' : '距成熟区间仍有差距'}</td></tr>
      <tr><td>韧性因子</td><td>${report.stats.resilience_factor ?? '—'}（${escapeXml(report.stats.resilience_label || '')}）</td><td>成熟组织通常 ≥ 1.5～2.0</td><td>${(report.stats.resilience_factor ?? 0) >= 1.5 ? '举报文化较强' : '需强化主动举报'}</td></tr>
    </table>
    <p class="muted">${escapeXml(bm.source || '')}</p>
    ${
      has('history')
        ? `<h3>2.2 历史对比分析（上场 vs 本场）</h3>${trendHtml}`
        : ''
    }

    ${
      has('carrier') || has('overview')
        ? `<h2 id="s3">3. 测试过程与场景 / 载体效果</h2>
    <p>场景主题：${escapeXml(report.overview.subject)}；载体：${escapeXml(labelCarrier(report.overview.carrier_type))}；发件伪装：${escapeXml(report.overview.sender)}。</p>
    <table>
      <tr><th>载体类型</th><th>送达</th><th>点击率%</th><th>中招率%</th><th>举报率%</th></tr>
      <tr><td>${escapeXml(labelCarrier(report.overview.carrier_type))}</td><td>${report.stats.sent}</td><td>${report.stats.click_rate}</td><td>${report.stats.submit_rate}</td><td>${report.stats.report_rate}</td></tr>
    </table>
    <p class="muted">结果收集截止：${escapeXml(report.overview.finished_at || report.generated_at)}。共送达 ${report.stats.sent} 封，打开 ${report.stats.opened} 人，点击 ${report.stats.clicked} 人，中招 ${report.stats.submitted} 人，举报 ${report.stats.reported} 人，完成教育 ${report.stats.educated} 人。</p>`
        : ''
    }

    ${
      has('funnel') || has('department') || has('device') || has('timeline') || has('geo')
        ? `<h2 id="s4">4. 统计与分析</h2>`
        : ''
    }
    ${
      has('funnel')
        ? dimTable('4.1 行为链路漏斗', report.funnel, [
            { key: 'stage', label: '阶段' },
            { key: 'value', label: '人数' },
            { key: 'rate', label: '占送达%' },
          ]) +
          dimTable('4.1.1 行为四象限（中招 × 举报）', report.quadrant || [], [
            { key: 'name', label: '象限' },
            { key: 'count', label: '人数' },
            { key: 'rate', label: '占送达%' },
            { key: 'action', label: '差异化处置建议' },
          ]) +
          (report.quiz?.taken
            ? dimTable('4.1.2 落地页测验成效', [
                {
                  name: '参与测验',
                  count: report.quiz.taken,
                  rate: report.quiz.take_rate,
                  extra: `均分 ${report.quiz.avg_score ?? '—'}`,
                },
                {
                  name: '及格',
                  count: report.quiz.passed,
                  rate: report.quiz.pass_rate,
                  extra: `不及格 ${report.quiz.fail_count}`,
                },
              ], [
                { key: 'name', label: '指标' },
                { key: 'count', label: '人数' },
                { key: 'rate', label: '比率%' },
                { key: 'extra', label: '备注' },
              ])
            : '')
        : ''
    }
    ${
      has('department')
        ? dimTable('4.2 部门风险分析', report.dimensions.department, [
            { key: 'name', label: '部门' },
            { key: 'sent', label: '送达' },
            { key: 'opened', label: '打开' },
            { key: 'clicked', label: '点击' },
            { key: 'submitted', label: '中招' },
            { key: 'reported', label: '举报' },
            { key: 'click_rate', label: '点击率%' },
            { key: 'submit_rate', label: '中招率%' },
            { key: 'report_rate', label: '举报率%' },
          ]) +
          dimTable('4.2.1 岗位维度', report.dimensions.position, [
            { key: 'name', label: '岗位' },
            { key: 'sent', label: '送达' },
            { key: 'clicked', label: '点击' },
            { key: 'submitted', label: '中招' },
            { key: 'click_rate', label: '点击率%' },
            { key: 'submit_rate', label: '中招率%' },
          ]) +
          dimTable('4.2.2 职级维度', report.dimensions.rank, [
            { key: 'name', label: '职级' },
            { key: 'sent', label: '送达' },
            { key: 'clicked', label: '点击' },
            { key: 'submitted', label: '中招' },
            { key: 'submit_rate', label: '中招率%' },
          ])
        : ''
    }
    ${
      has('device')
        ? dimTable('4.3 设备指纹分析', report.dimensions.device, [
            { key: 'os', label: '操作系统' },
            { key: 'browser', label: '浏览器' },
            { key: 'network_type', label: '网络' },
            { key: 'events', label: '事件数' },
            { key: 'clicks', label: '点击' },
            { key: 'submits', label: '中招' },
          ]) +
          dimTable('4.3.1 网络维度', report.dimensions.network, [
            { key: 'name', label: '网络' },
            { key: 'events', label: '事件数' },
            { key: 'clicks', label: '点击' },
            { key: 'submits', label: '中招' },
          ])
        : ''
    }
    ${
      has('timeline')
        ? dimTable('4.4 时间分布（按小时）', report.dimensions.timeline, [
            { key: 'hour', label: '时段' },
            { key: 'opens', label: '打开' },
            { key: 'clicks', label: '点击' },
            { key: 'submits', label: '中招' },
          ])
        : ''
    }
    ${
      has('geo')
        ? dimTable(
            '4.5 访问来源分布（按 IP 网段，可扩展省市库）',
            (report.dimensions.geo || []).length
              ? report.dimensions.geo
              : [{ name: '暂无地理扩展数据', events: 0, clicks: 0, submits: 0 }],
            [
              { key: 'name', label: '来源/网段' },
              { key: 'events', label: '事件数' },
              { key: 'clicks', label: '点击' },
              { key: 'submits', label: '中招' },
            ]
          )
        : ''
    }

    <h2 id="s5">5. 测试结论</h2>
    <p>根据本次钓鱼邮件测试结果：</p>
    <ul>
      <li><b>${aw.strong?.rate ?? 0}%</b> 的人员${escapeXml(aw.strong?.label || '安全意识较强')}（${aw.strong?.count ?? 0} 人）；</li>
      <li><b>${aw.medium?.rate ?? 0}%</b> 的人员${escapeXml(aw.medium?.label || '安全意识一般')}（${aw.medium?.count ?? 0} 人）；</li>
      <li><b>${aw.weak?.rate ?? 0}%</b> 的人员${escapeXml(aw.weak?.label || '安全意识薄弱')}（${aw.weak?.count ?? 0} 人）。</li>
    </ul>
    <p>最高风险部门「${escapeXml(report.insights?.top_risk_department?.name || '—')}」，最高风险岗位「${escapeXml(report.insights?.top_risk_position?.name || '—')}」。重复点击 ${report.stats.repeat_clickers} 人，韧性因子 ${report.stats.resilience_factor ?? '—'}（${escapeXml(report.stats.resilience_label || '')}），为残余风险与安全文化评估的关键观测点。</p>
    ${
      (report.quadrant || []).length
        ? `<h3>5.1 差异化处置优先级（四象限）</h3>
    <table>
      <tr><th>象限</th><th>人数</th><th>占比</th><th>建议动作</th></tr>
      ${(report.quadrant || [])
        .map(
          (q) =>
            `<tr><td>${escapeXml(q.name)}</td><td>${q.count}</td><td>${q.rate}%</td><td>${escapeXml(q.action)}</td></tr>`
        )
        .join('')}
    </table>`
        : ''
    }

    ${
      has('recommendations')
        ? `<h2 id="s6">6. 整改建议与培训方案</h2>
    <h3>6.1 整改行动（优先）</h3>
    <ol>${(report.recommendations || []).map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>
    <h3>6.2 钓鱼邮件攻击防范建议</h3>
    <ol>${(report.prevention_tips || []).map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>
    <h3>6.3 下阶段路线图</h3>
    <ol>${(report.roadmap || []).map((r) => `<li>${escapeXml(r)}</li>`).join('')}</ol>
    <h3>6.4 培训闭环</h3>
    <p>已分配培训 ${report.training.assigned}，已完成 ${report.training.completed}，待完成 ${report.training.pending}，平均分 ${report.training.avg_score ?? '—'}。</p>`
        : ''
    }

    ${!hidePii && has('risk_people') ? `<h2 id="s7">7. 高危人员画像与附件</h2>${appendixClickers}${appendixSubmitters}` : ''}

    <div class="note">${escapeXml(report.ethics_note || '')}</div>
    <div class="footer">文档属性：${escapeXml(doc.classification || '受控文件')} · ${escapeXml(doc.version || 'V1.0')} · 由 ${escapeXml(doc.vendor || 'PhishDrill')} 自动生成</div>
  </div>
</body></html>`;
}

/** Excel 可直接打开的 SpreadsheetML */
function buildExcelXml(report) {
  const sheet = (name, headers, rows) => {
    const headerRow = `<Row>${headers.map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>`;
    const dataRows = rows
      .map(
        (r) =>
          `<Row>${r
            .map((c) => {
              const n = typeof c === 'number' && !Number.isNaN(c);
              return `<Cell><Data ss:Type="${n ? 'Number' : 'String'}">${escapeXml(c)}</Data></Cell>`;
            })
            .join('')}</Row>`
      )
      .join('');
    return `<Worksheet ss:Name="${escapeXml(name)}"><Table>${headerRow}${dataRows}</Table></Worksheet>`;
  };

  const overviewRows = [
    ['演练名称', report.overview.name],
    ['状态', report.overview.status],
    ['载体', report.overview.carrier_type],
    ['发件人', report.overview.sender],
    ['目标人数', report.overview.target_count],
    ['送达', report.stats.sent],
    ['易感比例 Phish-prone%', report.stats.phish_prone_rate],
    ['打开率%', report.stats.open_rate],
    ['点击率%', report.stats.click_rate],
    ['附件下载率%', report.stats.download_rate],
    ['中招率%', report.stats.submit_rate],
    ['举报率 Report%', report.stats.report_rate],
    ['韧性因子', report.stats.resilience_factor],
    ['韧性评级', report.stats.resilience_label],
    ['测验参与', report.quiz?.taken ?? 0],
    ['测验及格率%', report.quiz?.pass_rate ?? 0],
    ['测验均分', report.quiz?.avg_score ?? '—'],
    ['教育完成率%', report.stats.educate_rate],
    ['重复点击人数', report.stats.repeat_clickers],
    ['培训完成', `${report.training.completed}/${report.training.assigned}`],
    ['生成时间', report.generated_at],
  ];

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${sheet('总览', ['指标', '值'], overviewRows)}
${sheet(
  '转化漏斗',
  ['阶段', '人数', '占送达%'],
  report.funnel.map((r) => [r.stage, r.value, r.rate])
)}
${sheet(
  '行为四象限',
  ['象限', '人数', '占送达%', '处置建议'],
  (report.quadrant || []).map((r) => [r.name, r.count, r.rate, r.action])
)}
${sheet(
  '部门分析',
  ['部门', '送达', '打开', '点击', '中招', '举报', '点击率%', '中招率%', '举报率%'],
  report.dimensions.department.map((r) => [
    r.name,
    r.sent,
    r.opened,
    r.clicked,
    r.submitted,
    r.reported ?? 0,
    r.click_rate,
    r.submit_rate,
    r.report_rate ?? 0,
  ])
)}
${sheet(
  '岗位分析',
  ['岗位', '送达', '点击', '中招', '点击率%', '中招率%'],
  report.dimensions.position.map((r) => [r.name, r.sent, r.clicked, r.submitted, r.click_rate, r.submit_rate])
)}
${sheet(
  '职级分析',
  ['职级', '送达', '点击', '中招', '中招率%'],
  report.dimensions.rank.map((r) => [r.name, r.sent, r.clicked, r.submitted, r.submit_rate])
)}
${sheet(
  '网络分析',
  ['网络', '事件数', '点击', '中招'],
  report.dimensions.network.map((r) => [r.name, r.events, r.clicks, r.submits])
)}
${sheet(
  '风险人员',
  ['姓名', '邮箱', '部门', '岗位', '职级', '打开次数', '点击次数', '中招时间', '已教育'],
  report.risk_personnel.map((r) => [
    r.name,
    r.email,
    r.department,
    r.position,
    r.rank_level,
    r.open_count,
    r.click_count,
    r.submitted_at || '',
    r.educated_at || '',
  ])
)}
${sheet(
  '整改建议',
  ['序号', '建议'],
  report.recommendations.map((r, i) => [i + 1, r])
)}
</Workbook>`;
  return xml;
}

router.get('/campaign/:id', (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);

    const archiveId = uuid();
    db.prepare(
      `INSERT INTO reports_archive (id, campaign_id, title, summary_json) VALUES (?, ?, ?, ?)`
    ).run(archiveId, report.overview.id, report.title, JSON.stringify(report));

    writeAudit(req, {
      action_type: 'export',
      resource_type: 'report',
      resource_id: archiveId,
      detail: `生成分析报告 ${report.title}`,
    });

    res.json(ok({ id: archiveId, report }));
  } catch (e) {
    next(e);
  }
});

router.get('/campaign/:id/analysis', (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);
    res.json(ok(report));
  } catch (e) {
    next(e);
  }
});

router.get('/campaign/:id/export.html', (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);
    const board = ['1', 'true', 'yes'].includes(String(req.query.board || '').toLowerCase());
    const modules = String(req.query.modules || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const toolbar = !['0', 'false', 'no'].includes(String(req.query.toolbar || '1').toLowerCase());
    const html = buildHtmlReport(report, { board, modules, toolbar });
    res.set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `inline; filename="campaign-report-${req.params.id}.html"`,
    });
    writeAudit(req, {
      action_type: 'export',
      resource_type: 'report',
      resource_id: req.params.id,
      detail: `导出 HTML 报告 board=${board} modules=${modules.join('|') || 'all'}`,
    });
    res.send(html);
  } catch (e) {
    next(e);
  }
});

/** 导出可编辑 Word（.docx）；优先使用原生 Word 排版引擎 */
router.post('/campaign/:id/export.docx', async (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);
    const modules = Array.isArray(req.body?.modules) ? req.body.modules.filter(Boolean) : [];
    const board = !!req.body?.board;
    const html = typeof req.body?.html === 'string' ? req.body.html.trim() : '';
    let buffer;
    // 未传 HTML → 原生 OOXML 排版；传了 HTML（预览中已编辑）→ 按编辑内容转换
    if (html) {
      buffer = await htmlToDocxBuffer(html, {
        title: report.title,
        header: `${report.document?.org_name || '组织'} · 钓鱼演练报告（受控）`,
        footer: report.document?.vendor || 'PhishDrill',
        description: report.overview?.name || '',
      });
    } else {
      buffer = await buildNativeWordBuffer(report, { board, modules });
    }
    writeAudit(req, {
      action_type: 'export',
      resource_type: 'report',
      resource_id: req.params.id,
      detail: html ? '导出 Word（编辑稿）' : '导出 Word（原生排版）',
    });
    const asciiName = `campaign-report-${String(req.params.id).slice(0, 8)}.docx`;
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${asciiName}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store',
    });
    res.end(buffer);
  } catch (e) {
    next(e);
  }
});

/** 接收预览中编辑后的 HTML，导出 Word（不依赖演练重建） */
router.post('/export.docx', async (req, res, next) => {
  try {
    const html = typeof req.body?.html === 'string' ? req.body.html.trim() : '';
    const modules = Array.isArray(req.body?.modules) ? req.body.modules : [];
    const board = !!req.body?.board;
    let buffer;

    if (req.body?.campaign_id && (!html || /class="(page|cover|kpis|meta-grid|meta-block)"/i.test(html))) {
      const report = buildCampaignReport(String(req.body.campaign_id));
      if (!report) throw fail(2001, '演练不存在', 404);
      // 正式预览壳子 → 原生排版；若用户改动较大且去掉了壳 class，则走下方 html 分支
      if (!html || /class="(page|cover|meta-block)"/i.test(html)) {
        buffer = await buildNativeWordBuffer(report, { board, modules });
      } else {
        buffer = await htmlToDocxBuffer(html, {
          title: req.body?.filename || '钓鱼演练报告',
          header: '钓鱼演练报告 · 受控文件',
          footer: 'PhishDrill',
        });
      }
    } else {
      if (!html) throw fail(1001, '缺少报告 HTML 内容', 400);
      buffer = await htmlToDocxBuffer(html, {
        title: req.body?.filename || '钓鱼演练报告',
        header: '钓鱼演练报告 · 受控文件',
        footer: 'PhishDrill',
      });
    }
    const name = String(req.body?.filename || 'phishdrill-report').replace(/[^\w\u4e00-\u9fa5\-]+/g, '_');
    const asciiName = `${encodeURIComponent(name).replace(/%/g, '') || 'phishdrill-report'}`.slice(0, 60);
    writeAudit(req, {
      action_type: 'export',
      resource_type: 'report',
      resource_id: req.body?.campaign_id || '',
      detail: '导出 Word 报告 .docx',
    });
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': `attachment; filename="${asciiName || 'report'}.docx"; filename*=UTF-8''${encodeURIComponent(name)}.docx`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store',
    });
    res.end(buffer);
  } catch (e) {
    next(e);
  }
});

/** 模板化生成：按所选分析维度归档并返回报告 */
router.post('/campaign/:id/compose', (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);
    const modules = Array.isArray(req.body?.modules) ? req.body.modules.filter(Boolean) : [];
    const board = !!req.body?.board;
    report.compose = { modules: modules.length ? modules : null, board };
    const archiveId = uuid();
    db.prepare(
      `INSERT INTO reports_archive (id, campaign_id, title, summary_json) VALUES (?, ?, ?, ?)`
    ).run(archiveId, report.overview.id, report.title, JSON.stringify(report));
    writeAudit(req, {
      action_type: 'export',
      resource_type: 'report',
      resource_id: archiveId,
      detail: `模板化生成报告 modules=${(modules.length ? modules : ['all']).join(',')}`,
    });
    res.json(ok({ id: archiveId, report, modules, board }));
  } catch (e) {
    next(e);
  }
});

router.get('/campaign/:id/export.xls', (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);
    const xml = buildExcelXml(report);
    res.set({
      'Content-Type': 'application/vnd.ms-excel; charset=utf-8',
      'Content-Disposition': `attachment; filename="campaign-analysis-${req.params.id}.xls"`,
    });
    writeAudit(req, {
      action_type: 'export',
      resource_type: 'report',
      resource_id: req.params.id,
      detail: '导出 Excel 多维分析报告',
    });
    res.send('\uFEFF' + xml);
  } catch (e) {
    next(e);
  }
});

router.get('/campaign/:id/export.summary.csv', (req, res, next) => {
  try {
    const report = buildCampaignReport(req.params.id);
    if (!report) throw fail(2001, '演练不存在', 404);
    const rows = report.dimensions.department.map((r) => ({
      维度: '部门',
      名称: r.name,
      送达: r.sent,
      打开: r.opened,
      点击: r.clicked,
      中招: r.submitted,
      点击率: r.click_rate,
      中招率: r.submit_rate,
    }));
    for (const r of report.dimensions.position) {
      rows.push({
        维度: '岗位',
        名称: r.name,
        送达: r.sent,
        打开: '',
        点击: r.clicked,
        中招: r.submitted,
        点击率: r.click_rate,
        中招率: r.submit_rate,
      });
    }
    for (const r of report.dimensions.rank) {
      rows.push({
        维度: '职级',
        名称: r.name,
        送达: r.sent,
        打开: '',
        点击: r.clicked,
        中招: r.submitted,
        点击率: r.click_rate,
        中招率: r.submit_rate,
      });
    }
    const csv = toCsv(['维度', '名称', '送达', '打开', '点击', '中招', '点击率', '中招率'], rows);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="campaign-summary-${req.params.id}.csv"`,
    });
    res.send(csv);
  } catch (e) {
    next(e);
  }
});

router.get('/archive', (_req, res) => {
  const list = db
    .prepare(`SELECT id, campaign_id, title, created_at FROM reports_archive ORDER BY created_at DESC`)
    .all();
  res.json(ok(list));
});

router.get('/archive/:id', (req, res, next) => {
  try {
    const row = db.prepare('SELECT * FROM reports_archive WHERE id = ?').get(req.params.id);
    if (!row) throw fail(2001, '报告不存在', 404);
    res.json(ok({ ...row, summary: JSON.parse(row.summary_json) }));
  } catch (e) {
    next(e);
  }
});

router.get('/export/behaviors.csv', (req, res) => {
  const campaignId = req.query.campaign_id;
  const rows = campaignId
    ? db
        .prepare(
          `SELECT b.event_time, b.event_type, p.name, p.email, p.department, b.ip_address,
                  b.os_info, b.browser_info, b.network_type, c.name AS campaign_name
           FROM behaviors b
           LEFT JOIN persons p ON p.id = b.person_id
           LEFT JOIN campaigns c ON c.id = b.campaign_id
           WHERE b.campaign_id = ?
           ORDER BY b.event_time DESC`
        )
        .all(campaignId)
    : db
        .prepare(
          `SELECT b.event_time, b.event_type, p.name, p.email, p.department, b.ip_address,
                  b.os_info, b.browser_info, b.network_type, c.name AS campaign_name
           FROM behaviors b
           LEFT JOIN persons p ON p.id = b.person_id
           LEFT JOIN campaigns c ON c.id = b.campaign_id
           ORDER BY b.event_time DESC LIMIT 5000`
        )
        .all();

  const mapped = rows.map((r) => ({
    时间: r.event_time,
    事件: r.event_type,
    姓名: r.name,
    邮箱: r.email,
    部门: r.department,
    IP: r.ip_address,
    系统: r.os_info,
    浏览器: r.browser_info,
    网络: r.network_type,
    演练: r.campaign_name,
  }));
  const csv = toCsv(['时间', '事件', '姓名', '邮箱', '部门', 'IP', '系统', '浏览器', '网络', '演练'], mapped);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="behaviors.csv"',
  });
  res.send(csv);
});

export default router;
