/**
 * 拾光云端账号 API 客户端。
 *
 * 服务器地址解析优先级：
 *   1. 用户在登录弹窗 / 设置里填写的地址（localStorage: shiguang-api-base）
 *   2. 构建时环境变量 VITE_API_BASE
 *   3. 留空：网页版走同源 /api（由 Nginx 反向代理到 Node 服务）；桌面端与安卓端必须填写地址
 *
 * 认证方式为 Bearer 令牌（不使用 Cookie），因此跨域访问不需要携带凭证。
 */
import type { AppData, CloudSnapshot, CloudUser } from '../types';
import { isDesktopApp, isNativeMobile } from './storage';

const AUTH_KEY = 'shiguang-auth-v1';
const API_BASE_KEY = 'shiguang-api-base';
const ENV_BASE = (import.meta.env.VITE_API_BASE as string | undefined) || '';

export class CloudError extends Error {
  status: number;
  code: string;
  payload: Record<string, unknown> | null;

  constructor(status: number, code: string, message: string, payload: Record<string, unknown> | null = null) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export function normalizeApiBase(raw: string): string {
  let value = String(raw || '').trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;
  return value.replace(/\/+$/, '');
}

export function getApiBase(): string {
  try {
    const saved = localStorage.getItem(API_BASE_KEY);
    if (saved !== null) return normalizeApiBase(saved);
  } catch {
    /* ignore */
  }
  return normalizeApiBase(ENV_BASE);
}

export function setApiBase(raw: string): string {
  const value = normalizeApiBase(raw);
  try {
    localStorage.setItem(API_BASE_KEY, value);
  } catch {
    /* ignore */
  }
  return value;
}

/** 桌面端（file://）与安卓端（https://localhost）没有同源后端，必须显式配置服务器地址 */
export function requiresApiBase(): boolean {
  return isDesktopApp() || isNativeMobile();
}

export function hasUsableApiBase(): boolean {
  return !!getApiBase() || !requiresApiBase();
}

export function apiBaseHint(): string {
  if (getApiBase()) return getApiBase();
  return requiresApiBase() ? '未配置服务器地址' : '当前网站同源 /api';
}

function buildUrl(path: string): string {
  const base = getApiBase();
  if (!base && requiresApiBase()) {
    throw new CloudError(0, 'no_server', '请先填写服务器地址（拾光服务部署的域名，例如 https://shiguang.example.com）');
  }
  return `${base}${path}`;
}

export function generatePlan(token:string, kind:'steps'|'review', text:string) {
  return request<{answer:string}>('/api/assistant',{token,method:'POST',body:{kind,text},timeoutMs:45000});
}

interface RequestOptions {
  method?: string;
  token?: string | null;
  body?: unknown;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = buildUrl(path);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);
  let res: Response;
  try {
    res = await fetch(url, {
      cache: 'no-store',
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    window.clearTimeout(timeout);
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    throw new CloudError(
      0,
      aborted ? 'timeout' : 'network',
      aborted ? '连接服务器超时，请检查网络后重试' : '无法连接服务器，请检查网络或服务器地址是否正确',
    );
  }
  window.clearTimeout(timeout);

  let payload: Record<string, unknown> | null = null;
  const text = await res.text().catch(() => '');
  if (text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') payload = parsed as Record<string, unknown>;
    } catch {
      payload = null;
    }
  }

  if (!res.ok) {
    const errorInfo = (payload?.error as { code?: string; message?: string } | undefined) || undefined;
    const message =
      errorInfo?.message ||
      (res.status === 404
        ? '服务器上没有找到拾光接口（请确认地址正确，且已部署并代理 /api/）'
        : res.status >= 500
          ? '服务器暂时不可用，请稍后重试'
          : `请求失败（${res.status}）`);
    throw new CloudError(res.status, errorInfo?.code || `http_${res.status}`, message, payload);
  }

  return (payload || {}) as T;
}

// ---------------- 认证接口 ----------------
export interface AuthResult {
  token: string;
  user: CloudUser;
}

export async function apiRegister(input: { email: string; password: string; nickname?: string }): Promise<AuthResult> {
  return request<AuthResult>('/api/auth/register', { method: 'POST', body: input });
}

export async function apiLogin(email: string, password: string): Promise<AuthResult> {
  return request<AuthResult>('/api/auth/login', { method: 'POST', body: { email, password } });
}

export async function apiLogout(token: string): Promise<void> {
  await request('/api/auth/logout', { method: 'POST', token, timeoutMs: 6000 });
}

export async function apiMe(token: string): Promise<CloudUser> {
  const res = await request<{ user: CloudUser }>('/api/auth/me', { token });
  return res.user;
}

export async function apiUpdateProfile(
  token: string,
  patch: { nickname?: string; currentPassword?: string; newPassword?: string },
): Promise<CloudUser> {
  const res = await request<{ user: CloudUser }>('/api/auth/profile', { method: 'PATCH', token, body: patch });
  return res.user;
}

// ---------------- 数据同步接口 ----------------
export async function apiFetchData(token: string): Promise<CloudSnapshot> {
  const res = await request<CloudSnapshot>('/api/data', { token });
  return { version: Number(res.version) || 0, updatedAt: res.updatedAt || null, data: res.data || null };
}

export async function apiPushData(
  token: string,
  data: AppData,
  baseVersion: number,
): Promise<{ version: number; updatedAt: string }> {
  return request<{ version: number; updatedAt: string }>('/api/data', {
    method: 'PUT',
    token,
    body: { baseVersion, data },
    timeoutMs: 25000,
  });
}

/** 从 409 冲突响应里取出云端快照 */
export function snapshotFromConflict(err: CloudError): CloudSnapshot | null {
  const server = err.payload?.server as CloudSnapshot | undefined;
  if (!server || typeof server.version !== 'number') return null;
  return { version: server.version, updatedAt: server.updatedAt || null, data: server.data || null };
}

// ---------------- 本地登录态持久化 ----------------
export function loadStoredAuth(): AuthResult | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthResult>;
    if (!parsed || typeof parsed.token !== 'string' || !parsed.user || typeof parsed.user.id !== 'string') return null;
    return { token: parsed.token, user: parsed.user as CloudUser };
  } catch {
    return null;
  }
}

export function saveStoredAuth(auth: AuthResult | null): void {
  try {
    if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
    else localStorage.removeItem(AUTH_KEY);
  } catch {
    /* ignore */
  }
}

export function describeCloudError(err: unknown): string {
  if (err instanceof CloudError) return err.message;
  if (err instanceof Error) return err.message;
  return '操作失败，请稍后重试';
}
