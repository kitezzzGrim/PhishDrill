import { useEffect, useMemo } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import {
  canAccessNav,
  canCreateCampaign,
  homePath,
  personaOf,
} from '../lib/rbac';

const nav = [
  { to: '/', label: '总览看板', end: true, icon: 'dash' },
  { to: '/campaigns', label: '演练投放', icon: 'send' },
  { to: '/credentials', label: '中招凭证', icon: 'cred' },
  { to: '/templates', label: '模板库', icon: 'tpl' },
  { to: '/persons', label: '人员管理', icon: 'people' },
  { to: '/settings', label: '系统设置', icon: 'gear' },
];

const roleLabel: Record<string, string> = {
  admin: '系统管理员',
  auditor: '报告阅读者',
  dept_security: '部门安全员',
  operator: '业务操作员',
};

function NavIcon({ name }: { name: string }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (name) {
    case 'dash':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case 'send':
      return (
        <svg {...common}>
          <path d="M22 2L11 13" />
          <path d="M22 2l-7 20-4-9-9-4 20-7z" />
        </svg>
      );
    case 'tpl':
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
    case 'people':
      return (
        <svg {...common}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'page':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M9 21V9" />
        </svg>
      );
    case 'train':
      return (
        <svg {...common}>
          <path d="M22 10v6M2 10l10-5 10 5-10 5-10-5z" />
          <path d="M6 12.5V17c0 1 3 2.5 6 2.5s6-1.5 6-2.5v-4.5" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...common}>
          <path d="M18 20V10M12 20V4M6 20v-6" />
        </svg>
      );
    case 'plug':
      return (
        <svg {...common}>
          <path d="M12 2v6M8 2v4M16 2v4M6 10h12v3a6 6 0 0 1-12 0v-3zM12 19v3" />
        </svg>
      );
    case 'ext':
      return (
        <svg {...common}>
          <path d="M12 2l3 7h7l-5.5 4.5L19 22l-7-4.5L5 22l2.5-8.5L2 9h7z" />
        </svg>
      );
    case 'cred':
      return (
        <svg {...common}>
          <rect x="3" y="11" width="18" height="10" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          <circle cx="12" cy="16" r="1.4" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
        </svg>
      );
  }
}

export default function Layout() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();

  useEffect(() => {
    document.title = '我的钓鱼助手 · 管理服务';
  }, []);

  const visibleNav = useMemo(() => {
    return nav.filter((item) => canAccessNav(user?.role, item.to));
  }, [user?.role]);

  const showCreate = canCreateCampaign(user?.role);
  return (
    <div className="flex min-h-screen flex-col">
      {/* 顶部品牌渐变饰条 */}
      <div className="h-[3px] shrink-0 bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500" />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-3 px-4 sm:px-6">
          <Link to="/" className="group flex shrink-0 items-center gap-3">
            <div className="leading-tight">
              <div className="font-display text-[15px] font-bold tracking-tight text-slate-900">
                钓鱼演练平台
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">
                Phishing Drill Platform
              </div>
            </div>
          </Link>

          <span className="badge-sky ml-1 hidden shrink-0 md:inline-flex">私有部署</span>

          <div className="flex-1" />

          {showCreate ? (
            <Link to="/campaigns/new" className="btn-primary btn-sm shrink-0">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
              新建演练
            </Link>
          ) : (
            <Link to={homePath(user?.role)} className="btn-ghost btn-sm shrink-0">
              进入报表中心
            </Link>
          )}

          <div className="hidden shrink-0 items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-xs font-semibold text-white shadow-sm">
              {(user?.display_name || '?').slice(0, 1)}
            </div>
            <div className="leading-tight">
              <div className="max-w-[96px] truncate text-xs font-medium text-slate-800">{user?.display_name}</div>
              <div className="text-[10px] text-slate-400">
                {user ? roleLabel[user.role] || personaOf[user.role] : ''}
              </div>
            </div>
          </div>

          <button
            className="btn-ghost btn-sm shrink-0"
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            退出
          </button>
        </div>

        <nav className="mx-auto max-w-[1440px] overflow-x-auto px-2 sm:px-4">
          <div className="flex min-w-max gap-0.5">
            {visibleNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition ${
                    isActive
                      ? 'border-indigo-600 font-semibold text-indigo-700'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`
                }
              >
                <span className="opacity-75">
                  <NavIcon name={item.icon} />
                </span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-[1440px] animate-fade-up px-4 py-5 sm:px-6 sm:py-7">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-3">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 text-[11px] text-slate-400 sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-emerald-500" />
            私有部署在线
          </span>
          <span className="text-slate-300">|</span>
          <span>演练数据不出境</span>
          <span className="text-slate-300">|</span>
          <span>钓鱼演练平台 · 钓鱼邮件演练平台</span>
        </div>
      </footer>
    </div>
  );
}
