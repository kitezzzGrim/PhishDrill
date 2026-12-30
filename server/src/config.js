/**
 * 运行时配置（本地 / 云端统一入口）
 * 优先读取环境变量，便于容器与 PaaS 注入。
 */
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function bool(v, fallback = false) {
  if (v === undefined || v === null || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase());
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const PORT = Number(process.env.PORT || 4000);
const HOST = process.env.HOST || '0.0.0.0';

const publicBaseUrl = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
const apiBaseUrl = (process.env.API_BASE_URL || publicBaseUrl || '').replace(/\/$/, '');

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');

const corsOrigin = process.env.CORS_ORIGIN || '*';

export const config = {
  nodeEnv,
  isProd,
  port: PORT,
  host: HOST,
  /** 员工可访问的前端/落地页基址（追踪落地、举报页） */
  publicBaseUrl: publicBaseUrl || (isProd ? '' : 'http://localhost:5173'),
  /** 打开像素 / 点击追踪 API 基址；同域部署时可与 public 相同 */
  apiBaseUrl: apiBaseUrl || (isProd ? '' : 'http://localhost:4000'),
  dataDir,
  dbFile: process.env.DB_FILE || path.join(dataDir, 'platform.db'),
  jwtSecret: process.env.JWT_SECRET || 'phishing-drill-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  corsOrigin,
  trustProxy: bool(process.env.TRUST_PROXY, isProd),
  simulateSend: process.env.SIMULATE_SEND !== undefined ? String(bool(process.env.SIMULATE_SEND, true)) : undefined,
  orgName: process.env.ORG_NAME || '',
  seedOnBoot: bool(process.env.SEED_ON_BOOT, false),
  schedulerMs: Number(process.env.SEND_SCHEDULER_MS || 15000),
};

export function assertProductionSecrets() {
  if (!config.isProd) return;
  if (!process.env.JWT_SECRET || config.jwtSecret.includes('dev-secret')) {
    console.warn(
      '[config] 警告：生产环境请设置强随机 JWT_SECRET，当前仍在使用不安全默认值'
    );
  }
  if (!config.publicBaseUrl) {
    console.warn(
      '[config] 警告：未设置 PUBLIC_BASE_URL，邮件内追踪链接可能无法被员工访问'
    );
  }
}

export default config;
