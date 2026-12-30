import type { Role } from '../store/auth';

/** 三角色业务映射 */
export const personaOf: Record<Role, string> = {
  admin: '系统管理员',
  operator: '业务操作员',
  dept_security: '业务操作员（部门）',
  auditor: '报告阅读者',
};

type NavKey =
  | '/'
  | '/campaigns'
  | '/templates'
  | '/persons'
  | '/landing-pages'
  | '/trainings'
  | '/credentials'
  | '/reports'
  | '/integrations'
  | '/extended'
  | '/settings';

const navByRole: Record<Role, NavKey[]> = {
  admin: [
    '/',
    '/campaigns',
    '/credentials',
    '/templates',
    '/persons',
    '/landing-pages',
    '/trainings',
    '/reports',
    '/integrations',
    '/extended',
    '/settings',
  ],
  operator: [
    '/',
    '/campaigns',
    '/credentials',
    '/templates',
    '/persons',
    '/landing-pages',
    '/trainings',
    '/reports',
    '/extended',
  ],
  dept_security: [
    '/',
    '/campaigns',
    '/credentials',
    '/templates',
    '/persons',
    '/landing-pages',
    '/trainings',
    '/reports',
    '/extended',
  ],
  auditor: ['/', '/campaigns', '/reports', '/trainings', '/settings'],
};

export function canAccessNav(role: Role | undefined, path: string): boolean {
  if (!role) return false;
  const allowed = navByRole[role] || [];
  if (path === '/campaigns/new' || /^\/campaigns\/[^/]+\/edit$/.test(path)) {
    return canCreateCampaign(role);
  }
  return allowed.some((p) => p === path || (p !== '/' && path.startsWith(p + '/')));
}

export function homePath(role: Role | undefined): string {
  if (role === 'auditor') return '/reports';
  return '/';
}

export function canCreateCampaign(role?: Role) {
  return role === 'admin' || role === 'operator' || role === 'dept_security';
}

export function canApproveCampaign(role?: Role) {
  return role === 'admin' || role === 'auditor';
}

export function canOperateCampaign(role?: Role) {
  return role === 'admin' || role === 'operator' || role === 'dept_security';
}

export function canManageSystem(role?: Role) {
  return role === 'admin';
}

/** 系统集成页可展示，写操作/对接功能暂未开放 */
export const INTEGRATIONS_ACTIONS_ENABLED = false;

export function canViewIntegrations(role?: Role) {
  return role === 'admin' || role === 'dept_security';
}

export function canEditIntegrations(role?: Role) {
  if (!INTEGRATIONS_ACTIONS_ENABLED) return false;
  return role === 'admin';
}

export function canViewAuditLogs(role?: Role) {
  return role === 'admin' || role === 'auditor';
}

export function canManageUsers(role?: Role) {
  return role === 'admin';
}

/** 报告阅读者：侧重摘要，默认隐藏明细级敏感操作引导 */
export function isReportReader(role?: Role) {
  return role === 'auditor';
}
