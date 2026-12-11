import { Bookmark, Clock3, Compass, Globe2, Home, Settings, WifiOff } from 'lucide-react';
import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';

const NAV_ITEMS = [
  { to: '/', label: '首页', icon: Home },
  { to: '/map', label: '世界地图', icon: Globe2 },
  { to: '/random', label: '随机探索', icon: Compass },
  { to: '/favorites', label: '我的收藏', icon: Bookmark },
  { to: '/history', label: '浏览记录', icon: Clock3 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const { isOnline, apiKey, setSettingsOpen, favorites, history } = useAppState();

  const isStreetViewRoute = pathname.startsWith('/streetview');

  if (isStreetViewRoute) {
    return <>{children}</>;
  }

  return (
    <div className="app-shell">
      <aside className="desktop-sidebar" aria-label="主导航">
        <div className="sidebar-brand">
          <img
            src="./favicon.svg"
            alt="世界漫游"
            width={36}
            height={36}
            style={{ borderRadius: 10 }}
          />
          <div>
            <div className="sidebar-brand-title">世界漫游</div>
            <div className="sidebar-brand-sub">足不出户，探索真实世界</div>
          </div>
        </div>

        <nav className="sidebar-nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `sidebar-nav-item ${isActive ? 'active' : ''}`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.to === '/favorites' && favorites.length > 0 && (
                  <span className="badge badge-neutral tabular-nums" style={{ marginLeft: 'auto' }}>
                    {favorites.length}
                  </span>
                )}
                {item.to === '/history' && history.length > 0 && (
                  <span className="badge badge-neutral tabular-nums" style={{ marginLeft: 'auto' }}>
                    {history.length}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-nav-item"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={18} />
            <span>设置与密钥</span>
            {!apiKey && (
              <span className="badge badge-warning" style={{ marginLeft: 'auto' }}>
                演示
              </span>
            )}
          </button>
        </div>
      </aside>

      <div className="main-viewport">
        {!isOnline && (
          <div className="offline-banner" role="status">
            <WifiOff size={15} />
            <span>当前处于离线状态：可正常查看本地收藏与浏览记录，真实街景需要联网加载。</span>
          </div>
        )}
        {children}
      </div>

      <nav className="mobile-bottom-nav" aria-label="底部导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `mobile-nav-item ${isActive ? 'active' : ''}`
              }
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
