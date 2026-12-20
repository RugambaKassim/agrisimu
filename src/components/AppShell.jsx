import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate, useOutletContext, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Warehouse, Boxes, FlaskConical, Droplets, Waves, CloudSun, Coins, Sprout, ShieldAlert, History, FileText, UserCheck, Bell, Settings,
  MapPin, ChevronDown, ChevronLeft, Menu, X, LogOut, RefreshCw, Home, UserRound, Users, ClipboardCheck, Microscope, SlidersHorizontal, Ruler, Handshake, LifeBuoy,
  TrendingUp, Database, ScrollText, Gauge, Server, Languages, Palette, Building2, Map, BookOpen, BadgeCheck, UserCog, ShieldCheck, MessageSquare, CreditCard, Send, Check, Globe,
} from 'lucide-react';
import { useApp, DEMO_IDS } from '../store/AppContext.jsx';
import { visibleFarms, weatherFor, todayISO, relTime, canAccessFarm } from '../lib/api.js';
import { LANGS } from '../lib/i18n.js';
import Logo from './Logo.jsx';

const ICONS = { LayoutDashboard, Warehouse, Boxes, FlaskConical, Droplets, Waves, CloudSun, Coins, Sprout, ShieldAlert, History, FileText, UserCheck, Bell, Settings, Users, ClipboardCheck, Microscope, SlidersHorizontal, Ruler, Handshake, LifeBuoy, TrendingUp, Database, ScrollText, Gauge, Server, Languages, Palette, Building2, Map, BookOpen, BadgeCheck, UserCog, ShieldCheck, MessageSquare, CreditCard, Send, Globe };

export const NAV = {
  farmer: [
    { group: '', items: [['Overview', '/farmer', 'LayoutDashboard', true]] },
    {
      group: 'Farm',
      items: [
        ['My Farms', '/farmer/farms', 'Warehouse'],
        ['Digital Twin', '/farmer/digital-twin', 'Boxes'],
        ['What-If Simulator', '/farmer/simulator', 'FlaskConical'],
        ['Irrigation Management', '/farmer/irrigation', 'Droplets'],
        ['Water Budget', '/farmer/water', 'Waves'],
        ['Weather and Climate', '/farmer/weather', 'CloudSun'],
        ['Resource Costs', '/farmer/costs', 'Coins'],
        ['Crop Monitoring', '/farmer/crops', 'Sprout'],
        ['Risk Analysis', '/farmer/risk', 'ShieldAlert'],
      ],
    },
    {
      group: 'Decisions & support',
      items: [
        ['Simulation History', '/farmer/history', 'History'],
        ['Reports', '/farmer/reports', 'FileText'],
        ['Agronomist Support', '/farmer/agronomist', 'UserCheck'],
        ['Notifications', '/farmer/notifications', 'Bell'],
        ['Settings', '/farmer/settings', 'Settings'],
      ],
    },
  ],
  agronomist: [
    { group: '', items: [['Assigned Farms', '/agronomist', 'Warehouse', true]] },
    {
      group: 'Review workspace',
      items: [
        ['Farm Monitoring', '/agronomist/monitoring', 'Gauge'],
        ['Simulation Review', '/agronomist/reviews', 'ClipboardCheck'],
        ['Crop Observations', '/agronomist/observations', 'Sprout'],
        ['Agronomic Parameters', '/agronomist/parameters', 'SlidersHorizontal'],
        ['Water Demand Models', '/agronomist/models', 'Microscope'],
        ['Risk Flags', '/agronomist/risks', 'ShieldAlert'],
        ['Farmer Recommendations', '/agronomist/recommendations', 'Handshake'],
        ['Validation Reports', '/agronomist/validation', 'BadgeCheck'],
      ],
    },
    { group: 'Account', items: [['Notifications', '/agronomist/notifications', 'Bell'], ['Settings', '/agronomist/settings', 'Settings']] },
  ],
  admin: [
    { group: 'Overview', items: [['Dashboard', '/admin', 'LayoutDashboard', true], ['Platform Analytics', '/admin/analytics', 'TrendingUp'], ['Notifications', '/admin/notifications', 'Bell']] },
    { group: 'Farm management', items: [['Registered Farms', '/admin/farms', 'Warehouse'], ['Farmers', '/admin/farmers', 'Users'], ['Greenhouses', '/admin/greenhouses', 'Building2'], ['Agricultural Regions', '/admin/regions', 'Map'], ['Crop Database', '/admin/crops', 'BookOpen'], ['Cooperatives', '/admin/cooperatives', 'Handshake']] },
    { group: 'Simulation management', items: [['Simulation History', '/admin/simulations', 'FlaskConical'], ['Model Configuration', '/admin/model-config', 'SlidersHorizontal'], ['Agronomic Parameters', '/admin/parameters', 'Ruler'], ['Model Versions', '/admin/model-versions', 'Database'], ['Data Quality', '/admin/data-quality', 'Gauge'], ['Validation Records', '/admin/validation-records', 'BadgeCheck']] },
    { group: 'User management', items: [['Farm Managers', '/admin/managers', 'Users'], ['Agronomists', '/admin/agronomists', 'Microscope'], ['Administrators', '/admin/administrators', 'UserCog'], ['Roles and Permissions', '/admin/roles', 'ShieldCheck']] },
    { group: 'Business management', items: [['Pilot Applications', '/admin/pilots', 'Send'], ['Subscription Plans', '/admin/plans', 'CreditCard'], ['Customer Feedback', '/admin/feedback', 'MessageSquare'], ['Support Requests', '/admin/support', 'LifeBuoy']] },
    { group: 'Monitoring', items: [['Risk Alerts', '/admin/risk-alerts', 'ShieldAlert'], ['Anomalies', '/admin/anomalies', 'ScrollText'], ['Audit Logs', '/admin/audit-logs', 'History'], ['System Reports', '/admin/system-reports', 'FileText']] },
    { group: 'Settings', items: [['Weather Integrations', '/admin/integrations-weather', 'CloudSun'], ['Sensor Integrations', '/admin/integrations-sensors', 'Server'], ['Language Settings', '/admin/languages', 'Languages'], ['Demo Management', '/admin/demo', 'RefreshCw'], ['Platform Settings', '/admin/platform', 'Settings']] },
  ],
};

const MOBILE_NAV = {
  farmer: [
    ['Dashboard', '/farmer', 'LayoutDashboard', true], ['Digital Twin', '/farmer/digital-twin', 'Boxes'], ['Simulate', '/farmer/simulator', 'FlaskConical'], ['Resources', '/farmer/water', 'Droplets'], ['Profile', '/farmer/settings', 'UserRound'],
  ],
  agronomist: [
    ['Farms', '/agronomist', 'Warehouse', true], ['Reviews', '/agronomist/reviews', 'ClipboardCheck'], ['Risks', '/agronomist/risks', 'ShieldAlert'], ['Profile', '/agronomist/settings', 'UserRound'],
  ],
  admin: [
    ['Dashboard', '/admin', 'LayoutDashboard', true], ['Farms', '/admin/farms', 'Warehouse'], ['Anomalies', '/admin/anomalies', 'ScrollText'], ['Settings', '/admin/platform', 'Settings'],
  ],
};

export function useFarm() { return useOutletContext(); }

export default function AppShell({ role }) {
  const { db, user, t, lang, setLang, isDemo, signOut, switchRole, resetDemo, act, toast, pushToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('agrisimu_sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef(null), profileRef = useRef(null);

  const farms = useMemo(() => visibleFarms(db, user), [db, user]);
  const farmKey = `agrisimu_farm_${user ? user.id : 'x'}`;
  const [farmId, setFarmIdState] = useState(() => localStorage.getItem(farmKey) || '');
  useEffect(() => {
    const saved = localStorage.getItem(farmKey) || '';
    if (farms.some((f) => f.id === saved)) setFarmIdState(saved);
    else if (farms.length) { setFarmIdState(farms[0].id); localStorage.setItem(farmKey, farms[0].id); }
    else setFarmIdState('');
  }, [farmKey, farms]);
  const setFarmId = (id) => { setFarmIdState(id); try { localStorage.setItem(farmKey, id); } catch { /* ignore */ } };
  const farm = farms.find((f) => f.id === farmId) || null;

  useEffect(() => { setMobileOpen(false); setNotifOpen(false); setProfileOpen(false); }, [location.pathname]);
  useEffect(() => {
    const close = (e) => { if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false); if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const notifs = useMemo(() => (db.notifications || []).filter((n) => n.userId === (user ? user.id : '')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [db.notifications, user]);
  const unread = notifs.filter((n) => !n.read).length;
  const today = todayISO();
  const wx = weatherFor(db, today);
  const navGroups = NAV[role] || [];
  const mobileItems = MOBILE_NAV[role] || [];

  const toggleCollapsed = () => { setCollapsed((c) => { localStorage.setItem('agrisimu_sidebar', c ? '0' : '1'); return !c; }); };
  const openNotif = (n) => {
    if (!n.read) act((d) => { const x = d.notifications.find((q) => q.id === n.id); if (x) x.read = true; });
    setNotifOpen(false);
    if (n.link) navigate(n.link.replace(/^\/farmer/, role === 'farmer' ? '/farmer' : n.link.startsWith('/farmer') ? '/admin/simulations' : n.link));
  };
  const markAll = () => act((d) => { d.notifications.forEach((n) => { if (n.userId === user.id) n.read = true; }); });

  const sidebar = (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-brand">
        <NavLink to="/" aria-label="AgriSimu homepage"><Logo light size={34} compact={collapsed} /></NavLink>
        <button className="sidebar-collapse" onClick={toggleCollapsed} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <Menu size={16} /> : <ChevronLeft size={16} />}</button>
      </div>
      <div className="sidebar-role">{!collapsed && (role === 'farmer' ? 'FARMER WORKSPACE' : role === 'agronomist' ? 'AGRONOMIST WORKSPACE' : 'ADMINISTRATION')}</div>
      <nav className="sidebar-nav">
        {navGroups.map((g, gi) => (
          <div key={gi} className="nav-group">
            {g.group && !collapsed && <div className="nav-group-title">{t(g.group)}</div>}
            {g.items.map(([label, to, icon, end]) => {
              const Icon = ICONS[icon] || LayoutDashboard;
              return (
                <NavLink key={to} to={to} end={!!end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`} title={t(label)}>
                  <Icon size={17} /><span>{t(label)}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="sidebar-foot">
        {isDemo && (
          <div className={`sidebar-demo ${collapsed ? 'mini' : ''}`}>
            <span className="demo-dot" />
            {!collapsed && <div><strong>Demo mode</strong><small>Isolated demonstration data</small></div>}
          </div>
        )}
        {!collapsed && <div className="sidebar-version">Model AS-WR-1.0.0 · Prototype</div>}
      </div>
    </aside>
  );

  return (
    <div className={`shell ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="shell-side">{sidebar}</div>
      {mobileOpen && (
        <div className="drawer-back" onClick={() => setMobileOpen(false)}>
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <button className="drawer-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button>
            <Logo light size={32} />
            <nav>
              {navGroups.map((g, gi) => (
                <div key={gi}>
                  {g.group && <div className="nav-group-title">{t(g.group)}</div>}
                  {g.items.map(([label, to, icon, end]) => {
                    const Icon = ICONS[icon] || LayoutDashboard;
                    return <NavLink key={to} to={to} end={!!end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={17} /><span>{t(label)}</span></NavLink>;
                  })}
                </div>
              ))}
            </nav>
          </div>
        </div>
      )}

      <div className="shell-main">
        <header className="topbar">
          <button className="icon-btn topbar-burger" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
          {farms.length > 0 ? (
            <label className="farm-picker">
              <Warehouse size={16} />
              <select value={farmId} onChange={(e) => setFarmId(e.target.value)} aria-label="Select farm">
                {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
              <ChevronDown size={14} />
            </label>
          ) : (
            <span className="farm-picker farm-picker-empty"><Warehouse size={16} /> No farm yet</span>
          )}
          <div className="topbar-info">
            {farm && <span className="topbar-loc"><MapPin size={14} />{farm.commune}, {farm.region}</span>}
            <span className="topbar-date">{new Date().toLocaleDateString(lang === 'ar' ? 'ar-MA' : lang === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Casablanca' })}</span>
            {wx && (
              <span className="topbar-wx" title="Synthetic demonstration weather">
                <CloudSun size={16} /> {Math.round(wx.tmaxC)}° / {Math.round(wx.tminC)}° · {wx.humidityPct}%
                <em>{wx.kind === 'forecast' ? 'forecast' : 'observed'} · demo</em>
              </span>
            )}
          </div>
          <div className="topbar-actions">
            <label className="lang-select" title="Language">
              <Globe size={15} />
              <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
                {LANGS.map((l) => <option key={l.code} value={l.code}>{l.code.toUpperCase()}</option>)}
              </select>
            </label>
            <div className="pop-wrap" ref={notifRef}>
              <button className="icon-btn bell-btn" onClick={() => setNotifOpen((o) => !o)} aria-label={`Notifications (${unread} unread)`}>
                <Bell size={18} />{unread > 0 && <span className="bell-count">{unread}</span>}
              </button>
              {notifOpen && (
                <div className="pop pop-notif">
                  <div className="pop-head"><strong>Notifications</strong><button className="link-btn" onClick={markAll}>Mark all read</button></div>
                  <div className="pop-list">
                    {notifs.length === 0 && <div className="pop-empty">No notifications.</div>}
                    {notifs.slice(0, 9).map((n) => (
                      <button key={n.id} className={`notif-row ${n.read ? '' : 'unread'}`} onClick={() => openNotif(n)}>
                        <span className="notif-dot" />
                        <span className="notif-text"><strong>{n.title}</strong><small>{n.body}</small><em>{relTime(n.createdAt)}</em></span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="pop-wrap" ref={profileRef}>
              <button className="profile-btn" onClick={() => setProfileOpen((o) => !o)} aria-label="User menu">
                <span className="avatar">{(user?.name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
                <span className="profile-meta"><strong>{user?.name}</strong><small>{role === 'farmer' ? 'Farm Manager' : role === 'agronomist' ? 'Agronomist' : 'Administrator'}{isDemo && ' · Demo'}</small></span>
                <ChevronDown size={14} />
              </button>
              {profileOpen && (
                <div className="pop pop-profile">
                  <div className="pop-head"><strong>{user?.name}</strong><small>{user?.email}</small></div>
                  <button onClick={() => { setProfileOpen(false); navigate(role === 'admin' ? '/admin/platform' : `/${role}/settings`); }}><Settings size={15} /> Settings</button>
                  {role === 'farmer' && <button onClick={() => { setProfileOpen(false); navigate('/farmer/settings'); }}><UserRound size={15} /> Profile</button>}
                  {isDemo && (
                    <>
                      <div className="pop-label">{t('Switch Demo Role')}</div>
                      {['farmer', 'agronomist', 'admin'].map((r) => (
                        <button key={r} className={r === role ? 'on' : ''} onClick={() => { setProfileOpen(false); switchRole(r); navigate(r === 'admin' ? '/admin' : `/${r}`); }}>
                          {r === 'farmer' ? 'Farmer' : r === 'agronomist' ? 'Agronomist' : 'Administrator'}{r === role && <Check size={14} />}
                        </button>
                      ))}
                      <div className="pop-label">{t('Demo controls')}</div>
                      <button onClick={() => { setProfileOpen(false); resetDemo(); }}><RefreshCw size={15} /> {t('Reset Demo Data')}</button>
                    </>
                  )}
                  <div className="pop-sep" />
                  <button onClick={() => { setProfileOpen(false); navigate('/'); }}><Home size={15} /> {t('Return to Homepage')}</button>
                  <button onClick={() => { setProfileOpen(false); signOut(); navigate('/'); }}><LogOut size={15} /> {isDemo ? t('Exit Demo') : t('Sign out')}</button>
                </div>
              )}
            </div>
          </div>
        </header>

        {isDemo && (
          <div className="demo-strip">
            <span><i className="demo-dot" /> <strong>{t('Demo mode')}:</strong> {t('You are exploring isolated demonstration data. Real accounts and real farms are never mixed with demo data.')}</span>
            <span className="demo-strip-actions">
              <button onClick={() => switchRole(role === 'farmer' ? 'agronomist' : 'farmer')}><RefreshCw size={12} /> {t('Switch Demo Role')}</button>
              <button onClick={resetDemo}><RefreshCw size={12} /> {t('Reset Demo Data')}</button>
              <button onClick={() => navigate('/')}><Home size={12} /> {t('Return to Homepage')}</button>
            </span>
          </div>
        )}

        <main className={`content content-${role}`}>
          <Outlet context={{ farm, farms, farmId, setFarmId, zones: farm ? db.productionZones.filter((z) => z.farmId === farm.id) : [] }} />
        </main>

        <nav className="bottom-nav" aria-label="Mobile navigation">
          {mobileItems.map(([label, to, icon, end]) => {
            const Icon = ICONS[icon] || LayoutDashboard;
            return <NavLink key={to} to={to} end={!!end} className={({ isActive }) => `bn-item ${isActive ? 'active' : ''}`}><Icon size={20} /><span>{t(label)}</span></NavLink>;
          })}
        </nav>
      </div>
      {toast && <div className={`toast toast-${toast.type}`} role="status">{toast.msg}</div>}
    </div>
  );
}
