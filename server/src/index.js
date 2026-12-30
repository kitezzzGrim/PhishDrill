import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config, assertProductionSecrets } from './config.js';
import { db, initSchema, applyRuntimeSettings } from './db.js';
import { startSendScheduler } from './mailer.js';
import authRoutes from './routes/auth.js';
import personRoutes from './routes/persons.js';
import templateRoutes from './routes/templates.js';
import landingRoutes, { ensureLandingCatalogSeed } from './routes/landingPages.js';
import { ensureTemplateCatalogSeed } from './templateCatalog.js';
import campaignRoutes from './routes/campaigns.js';
import trackRoutes from './routes/track.js';
import landingServeRoutes from './routes/landingServe.js';
import dashboardRoutes from './routes/dashboard.js';
import trainingRoutes from './routes/trainings.js';
import settingsRoutes from './routes/settings.js';
import reportRoutes from './routes/reports.js';
import credentialsRoutes from './routes/credentials.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
assertProductionSecrets();
initSchema();
applyRuntimeSettings();

try {
  const synced = ensureLandingCatalogSeed(null, { refreshHtml: true });
  console.log(
    `[boot] 落地页模板同步：新增 ${synced.added} / 刷新 ${synced.updated} / 保留自定义 ${synced.skipped} / 目录 ${synced.total}`
  );
} catch (e) {
  console.warn('[boot] 落地页模板同步失败', e.message);
}

try {
  const tpl = ensureTemplateCatalogSeed();
  if (tpl.added > 0) {
    console.log(`[boot] 邮件模板同步：新增 ${tpl.added} / 目录 ${tpl.total}`);
  }
} catch (e) {
  console.warn('[boot] 邮件模板同步失败', e.message);
}

/** 将「确认是我 / 冻结账号」类邮件 CTA 升级为直达安全测验 */
try {
  const { TEMPLATE_CATALOG } = await import('./templateCatalog.js');
  const wecom = TEMPLATE_CATALOG.find((t) => t.name.includes('企业微信异地登录'));
  if (wecom) {
    db.prepare(`UPDATE templates SET body_html=? WHERE name=?`).run(wecom.body_html, wecom.name);
  }
  const rows = db
    .prepare(
      `SELECT id, body_html FROM campaigns WHERE body_html LIKE '%确认是我%' OR body_html LIKE '%冻结账号%'`
    )
    .all();
  let upgraded = 0;
  const rewrite = db.prepare(`UPDATE campaigns SET body_html=?, updated_at=datetime('now','localtime') WHERE id=?`);
  for (const row of rows) {
    let html = row.body_html || '';
    const next = html.replace(
      /href="([^"]*\/api\/track\/click\/[a-f0-9]+)(\?[^"]*)?"(\s[^>]*>)([^<]*(?:确认是我|冻结账号)[^<]*)</gi,
      (full, url, qs, mid, text) => {
        if (qs && /(?:\?|&)(?:intent|next)=/i.test(qs)) return full;
        return `href="${url}?intent=education"${mid}${text}<`;
      }
    );
    if (next !== html) {
      rewrite.run(next, row.id);
      upgraded += 1;
    }
  }
  if (upgraded > 0) console.log(`[boot] 已升级 ${upgraded} 场演练邮件 CTA → 安全测验`);
} catch (e) {
  console.warn('[boot] 邮件 CTA 升级跳过', e.message);
}

if (config.seedOnBoot) {
  await import('./seed.js');
}

const app = express();

if (config.trustProxy) {
  app.set('trust proxy', 1);
}

const corsOpts =
  config.corsOrigin === '*'
    ? {}
    : {
        origin: config.corsOrigin.split(',').map((s) => s.trim()).filter(Boolean),
        credentials: true,
      };
app.use(cors(corsOpts));
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '5mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (_req, res) =>
  res.json({
    ok: true,
    service: 'phishing-drill-api',
    env: config.nodeEnv,
    time: new Date().toISOString(),
  })
);
app.get('/healthz', (_req, res) => res.status(200).send('ok'));
app.get('/readyz', (_req, res) => {
  try {
    db.prepare('SELECT 1 AS ok').get();
    res.status(200).json({ ready: true });
  } catch (e) {
    res.status(503).json({ ready: false, message: e.message });
  }
});

// 公司 logo：供模板预览使用，与真实发送 mailer.js getCompanyLogo 同源（优先 png，jpg 兜底）
app.get('/api/company-logo', (req, res) => {
  for (const [name, mime] of [['company_logo.png', 'image/png'], ['company_logo.jpg', 'image/jpeg']]) {
    try {
      const buf = fs.readFileSync(path.join(__dirname, 'assets', name));
      res.set('Content-Type', mime);
      res.set('Cache-Control', 'no-cache');
      return res.send(buf);
    } catch {
      /* 尝试下一个文件名 */
    }
  }
  res.status(404).json({ error: 'company logo not found' });
});
app.use('/api/auth', authRoutes);
app.use('/api/persons', personRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/landing-pages', landingRoutes);
app.use('/api/campaigns', campaignRoutes);
app.use('/api/track', trackRoutes);
app.use('/l', landingServeRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/trainings', trainingRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/credentials', credentialsRoutes);

const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
const serverPublic = path.join(__dirname, '..', 'public');
if (fs.existsSync(serverPublic)) {
  app.use(express.static(serverPublic, { maxAge: config.isProd ? '1h' : 0 }));
}
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { maxAge: config.isProd ? '1h' : 0, index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/health')) return next();
    res.sendFile(path.join(clientDist, 'index.html'), (err) => {
      if (err) next();
    });
  });
} else if (config.isProd) {
  console.warn('[boot] client/dist 不存在：请先执行 npm run build');
}

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[api-error]', err);
  res.status(status).json({
    code: err.code || 3000,
    message: err.message || '服务器错误',
  });
});

const server = app.listen(config.port, config.host, () => {
  console.log(`钓鱼演练平台已启动: http://${config.host}:${config.port} (${config.nodeEnv})`);
  if (config.publicBaseUrl) console.log(`PUBLIC_BASE_URL=${config.publicBaseUrl}`);
  if (config.apiBaseUrl) console.log(`API_BASE_URL=${config.apiBaseUrl}`);
  // PM2 cluster 多进程：仅实例 0 运行定时调度器，避免多进程重复发信
  const pm2Inst = process.env.NODE_APP_INSTANCE;
  const isSchedulerWorker = pm2Inst === undefined || pm2Inst === '0';
  if (isSchedulerWorker) {
    startSendScheduler(config.schedulerMs);
    console.log(`定时投放调度器已启动（每 ${config.schedulerMs} ms）[实例 ${pm2Inst ?? 'standalone'}]`);
  } else {
    console.log(`[boot] 实例 ${pm2Inst} 仅提供 HTTP 服务，不运行定时调度器`);
  }
});

function shutdown(signal) {
  console.log(`[boot] 收到 ${signal}，正在优雅退出…`);
  server.close(() => {
    console.log('[boot] HTTP 服务已关闭');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
});
process.on('unhandledRejection', (err) => {
  console.error('[unhandledRejection]', err);
});
