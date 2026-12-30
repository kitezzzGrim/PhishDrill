import { db } from './db.js';
import { config } from './config.js';

export function ok(data, message = 'success') {
  return {
    code: 0,
    message,
    data,
    timestamp: Math.floor(Date.now() / 1000),
  };
}

export function fail(code, message, status = 400) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

export function parseUa(ua = '') {
  let os = 'Unknown';
  let browser = 'Unknown';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  return { os, browser };
}

export function networkType(ip = '') {
  if (!ip || ip === '::1' || ip.startsWith('127.') || ip === 'localhost') return '内网';
  if (
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  ) {
    return '内网';
  }
  return '外网';
}

/** 前台入口（落地页 / 教育测验） */
export function getPublicBaseUrl() {
  try {
    const row = db.prepare(`SELECT value FROM settings WHERE key='public_base_url'`).get();
    if (row?.value) return String(row.value).replace(/\/$/, '');
  } catch {
    /* ignore */
  }
  return (config.publicBaseUrl || process.env.PUBLIC_BASE_URL || 'http://localhost:5173').replace(
    /\/$/,
    ''
  );
}

export function frontUrl(pathAndQuery = '/') {
  const base = getPublicBaseUrl();
  const p = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  return `${base}${p}`;
}

export function calcRiskScore({ openRate = 0, clickRate = 0, submitRate = 0, trainIncomplete = 0 }) {
  const score = Math.min(
    100,
    Math.round(25 * openRate + 30 * clickRate + 35 * submitRate + 10 * trainIncomplete)
  );
  let level = 'low';
  if (score >= 76) level = 'critical';
  else if (score >= 51) level = 'high';
  else if (score >= 26) level = 'medium';
  return { score, level };
}
