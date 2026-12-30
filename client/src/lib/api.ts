import { useAuth } from '../store/auth';

/** 同域部署留空；前后端分离时设置 VITE_API_BASE=https://api.example.com */
const API_ORIGIN = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
const BASE = `${API_ORIGIN}/api`;

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = useAuth.getState().token;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data.code !== undefined && data.code !== 0)) {
    if (res.status === 401) {
      useAuth.getState().logout();
    }
    throw new Error(data.message || `请求失败 (${res.status})`);
  }
  return data.data as T;
}

/** 相对路径 API（落地页等直接 fetch 时可用） */
export function apiUrl(path: string) {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_ORIGIN}${p}`;
}
