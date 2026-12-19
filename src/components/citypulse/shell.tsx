import { useEffect, useMemo, useState } from 'react';
import { Link, useRouterState, useNavigate } from '@tanstack/react-router';
import {
  LayoutDashboard,
  PlusCircle,
  ClipboardList,
  Map,
  ScanLine,
  Wrench,
  ChartNoAxesCombined,
  Sparkles,
  Settings2,
  ChevronsLeft,
  ChevronsRight,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Search,
  Bell,
  MapPin,
  ArrowUpRight,
  CircleHelp,
  LogOut,
  CheckCheck,
  ShieldAlert,
  Check,
  BadgeCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getUserInitials } from '@/lib/citypulse/model';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useCity } from './store';
import { ScrollChrome, useUiEffects } from './ui-effects';

const switchableRoles = [
  { role: 'Citizen', label: 'Citizen' },
  { role: 'Maintenance Worker', label: 'Field Crew' },
  { role: 'Field Inspector', label: 'Field Inspector' },
  { role: 'City Administrator', label: 'Administration' },
] as const;

const roleRoutes: Record<string, string[]> = {
  'Citizen': ['/', '/report', '/issues', '/map', '/assistant', '/settings'],
  'Field Inspector': ['/', '/issues', '/map', '/detection', '/settings'],
  'Maintenance Worker': ['/', '/maintenance', '/issues', '/map', '/settings'],
  'Department Administrator': ['/', '/issues', '/map', '/maintenance', '/analytics', '/settings'],
  'City Administrator': ['/', '/report', '/issues', '/map', '/detection', '/maintenance', '/analytics', '/assistant', '/settings'],
};

const navigation = [
  { to: '/', title: 'Dashboard', icon: LayoutDashboard },
  { to: '/report', title: 'Report issue', icon: PlusCircle },
  { to: '/issues', title: 'Issues', icon: ClipboardList },
  { to: '/map', title: 'City map', icon: Map },
  { to: '/detection', title: 'AI scan', icon: ScanLine },
  { to: '/maintenance', title: 'Maintenance', icon: Wrench },
  { to: '/analytics', title: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/assistant', title: 'AI assistant', icon: Sparkles },
] as const;

type NotificationFilter = 'all' | 'unread' | 'workflow' | 'sla';

function readBoolPref(key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function Leaves() {
  const leaf = 'M0 0C28-46 96-58 136 0C96 58 28 46 0 0Z';
  const angles = [-84, -62, -40, -18, 4, -108];
  const cluster = (
    <g transform="translate(40 360)">
      {angles.map((r, i) => (
        <g key={r} transform={`rotate(${r}) scale(${1.25 - i * 0.1})`} opacity={0.55 + (i % 3) * 0.15}>
          <path d={leaf} />
          <path d="M0 0H128" stroke="rgba(255,255,255,.4)" strokeWidth="2" fill="none" />
        </g>
      ))}
    </g>
  );
  return (
    <div className="leaf-deco" aria-hidden="true">
      <i className="blob b1" /><i className="blob b2" /><i className="blob b3" />
      <svg className="leaf leaf-l" viewBox="0 0 320 380">{cluster}</svg>
      <svg className="leaf leaf-r" viewBox="0 0 320 380">{cluster}</svg>
      <svg className="leaf leaf-bl blur" viewBox="0 0 320 380">{cluster}</svg>
      <svg className="leaf leaf-tr blur" viewBox="0 0 320 380">{cluster}</svg>
      <svg className="leaf leaf-m" viewBox="0 0 320 380">{cluster}</svg>
      <i className="orb o1" /><i className="orb o2" /><i className="orb o3" /><i className="orb o4" /><i className="orb o5" />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [prefsLoaded, setPrefsLoaded] = useState(false);

  useEffect(() => {
    setCollapsed(readBoolPref('cp-sidebar-collapsed'));
    setSidebarHidden(readBoolPref('cp-sidebar-hidden'));
    setPrefsLoaded(true);
  }, []);
  const [mobile, setMobile] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<NotificationFilter>('all');
  const [help, setHelp] = useState(false);
  const path = useRouterState({ select: s => s.location.pathname });
  const navigate = useNavigate();
  const {
    role,
    actualRole,
    canSwitchRole,
    setRole,
    search,
    setSearch,
    issues,
    profile,
    user,
    signOut,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useCity();
  useUiEffects(path);
  useEffect(() => {
    try {
      if (window.localStorage.getItem('cp-remember') === '0' && !window.sessionStorage.getItem('cp-alive')) void signOut();
    } catch { /* storage unavailable */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem('cp-sidebar-collapsed', collapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [collapsed, prefsLoaded]);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      window.localStorage.setItem('cp-sidebar-hidden', sidebarHidden ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarHidden, prefsLoaded]);

  useEffect(() => {
    if (!mobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobile(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobile]);

  const allowedRoutes = roleRoutes[role] ?? ['/'];
  useEffect(() => {
    if (!allowedRoutes.includes(path)) void navigate({ to: '/' });
  }, [path, role, navigate]);

  const getNavLabel = (to: string, defaultTitle: string) =>
    to === '/issues' && role === 'Citizen' ? 'My reports' : defaultTitle;

  const visible = navigation.filter(n => allowedRoutes.includes(n.to));
  const hasSlaAccess = ['City Administrator', 'Department Administrator', 'Maintenance Worker'].includes(role);
  const initials = useMemo(
    () => getUserInitials(profile?.full_name, user?.email),
    [profile?.full_name, user?.email]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (notifFilter === 'unread') return !item.readAt;
      if (notifFilter === 'workflow') return item.category === 'workflow';
      if (notifFilter === 'sla') return item.category === 'sla';
      return true;
    });
  }, [notifications, notifFilter]);

  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'there';
  const navItems = [
    ...visible.map(n => ({ to: n.to as string, title: getNavLabel(n.to, n.title), icon: n.icon })),
    { to: '/settings', title: 'Settings', icon: Settings2 },
  ];
  const layoutClass = [
    'app-layout',
    mobile ? 'mobile-nav-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={layoutClass}>
      <Leaves />
      <ScrollChrome />
      {mobile && <div className="mobile-scrim" onClick={() => setMobile(false)} aria-hidden="true" />}
      <aside className="app-sidebar" aria-label="Primary navigation">
        <Link to="/" className="brand" onClick={() => setMobile(false)}>
          <span className="brand-symbol"><img src="/logo-mark.svg" alt="" width={40} height={40} /></span>
          <span className="brand-name">CityPulse<span> AI</span><small>Urban Intelligence · Sahiwal</small></span>
        </Link>
        <nav className="sidebar-nav">
          {navItems.map((n, i) => (
            <Link
              key={n.to}
              to={n.to as never}
              title={n.title}
              onClick={() => setMobile(false)}
              className={`nav-item ${path === n.to ? 'active' : ''}`}
              style={{ animationDelay: `${80 + i * 55}ms` }}
            >
              <n.icon className="nav-icon" />
              <span className="nav-text">{n.title}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="avatar">{initials}</span>
          <div className="min-w-0 flex-1">
            <strong className="block truncate">{displayName}</strong>
            <small className="block truncate">{role === 'Citizen' ? 'Citizen · Sahiwal' : role}</small>
          </div>
          <Button variant="sidebar" size="icon" className="sidebar-logout" title="Sign out" aria-label="Sign out" onClick={() => void signOut()}>
            <LogOut className="size-4" />
          </Button>
        </div>
      </aside>

      <div className="app-workspace">
        <header className="app-header">
          <Button variant="ghost" size="icon" className="mobile-menu" title="Menu" aria-label="Open navigation menu" onClick={() => setMobile(!mobile)}>
            <Menu className="size-5" />
          </Button>
          <div className="welcome">
            <small>Welcome back,</small>
            <h1>{displayName}</h1>
          </div>
          <div className="header-tools">
            <label className="global-search">
              <Search className="size-4 shrink-0" />
              <input aria-label="Search issue reports" placeholder="Search issues, locations…" value={search} onChange={e => setSearch(e.target.value)} />
            </label>
            <Button
              variant="ghost"
              size="icon"
              title="Notifications"
              onClick={() => setNotificationsOpen(true)}
              className={`notification-button relative ${unreadNotificationCount > 0 ? 'has-unread' : ''}`}
            >
              <Bell className="size-5" />
              {unreadNotificationCount > 0 && <span className="cp-notif-badge">{unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}</span>}
            </Button>
            <span className="city-pill"><BadgeCheck className="size-4" />Sahiwal Smart City</span>
            {canSwitchRole && role !== actualRole && <span className="view-as-chip">{role}</span>}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="avatar header-avatar" aria-label="Account menu" title={displayName}>{initials}</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <span className="block truncate">{displayName}</span>
                  <small className="block truncate font-normal opacity-70">{user?.email}</small>
                </DropdownMenuLabel>
                {canSwitchRole && (
                  <>
                    <DropdownMenuSeparator />
                    {switchableRoles.map(r => (
                      <DropdownMenuItem key={r.role} onSelect={() => setRole(r.role)}>
                        <span className="flex-1">{r.label}</span>{role === r.role && <Check className="size-4" />}
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void signOut()}><LogOut className="size-4 mr-2" />Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="page-content">{children}</main>


      </div>

      <Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}>
        <DialogContent className="max-w-lg">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle>Notification center</DialogTitle>
              <DialogDescription>
                Live issue updates and deadline alerts.
              </DialogDescription>
            </div>
            {unreadNotificationCount > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void markAllNotificationsRead()}
              >
                <CheckCheck className="size-3.5" />
                Mark all read
              </Button>
            )}
          </div>

          <div className="cp-notif-tabs" role="tablist" aria-label="Notification categories">
            <button
              type="button"
              className={`cp-notif-tab ${notifFilter === 'all' ? 'active' : ''}`}
              onClick={() => setNotifFilter('all')}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={`cp-notif-tab ${notifFilter === 'unread' ? 'active' : ''}`}
              onClick={() => setNotifFilter('unread')}
            >
              Unread ({unreadNotificationCount})
            </button>
            <button
              type="button"
              className={`cp-notif-tab ${notifFilter === 'workflow' ? 'active' : ''}`}
              onClick={() => setNotifFilter('workflow')}
            >
              Workflow
            </button>
            {hasSlaAccess && (
              <button
                type="button"
                className={`cp-notif-tab ${notifFilter === 'sla' ? 'active' : ''}`}
                onClick={() => setNotifFilter('sla')}
              >
                SLA Alerts
              </button>
            )}
          </div>

          <div className="cp-notif-list">
            {filteredNotifications.length ? (
              filteredNotifications.map((item) => {
                const isUnread = !item.readAt;
                const target = allowedRoutes.includes(item.targetRoute) ? item.targetRoute : '/issues';
                return (
                  <Link
                    key={item.id}
                    to={target as never}
                    onClick={() => {
                      void markNotificationRead(item.id);
                      setNotificationsOpen(false);
                    }}
                    className={`notification-row ${isUnread ? 'cp-notif-unread' : ''}`}
                  >
                    {item.category === 'sla' ? (
                      <ShieldAlert className={`size-4 shrink-0 ${item.tone === 'overdue' ? 'cp-text-danger' : 'cp-text-warning'}`} />
                    ) : (
                      <ClipboardList className="size-4 shrink-0 text-primary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="truncate">{item.title}</strong>
                        {isUnread && <span className="cp-notif-dot" title="Unread" />}
                      </div>
                      <small className="block text-muted-foreground">{item.message}</small>
                      <small className="block text-[11px] text-muted-foreground mt-0.5">
                        {item.category === 'sla' ? 'SLA Alert' : 'Workflow event'} ·{' '}
                        {new Date(item.createdAt).toLocaleString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </small>
                    </div>
                  </Link>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No notifications in this view.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent>
          <DialogTitle>Help &amp; resources</DialogTitle>
          <DialogDescription>Sahiwal Civic Issue Reporting &amp; Tracking</DialogDescription>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Submit geo-tagged reports with photos for road damage, waste, streetlights, or drainage issues across Sahiwal. Track your own submissions alongside anonymized community reports in real time.
          </p>
          <div className="flex items-center gap-4 pt-1">
            {allowedRoutes.includes('/report') && (
              <Link to="/report" onClick={() => setHelp(false)} className="text-primary text-sm font-medium hover:underline">
                Report an issue →
              </Link>
            )}
            <Link to="/issues" onClick={() => setHelp(false)} className="text-primary text-sm font-medium hover:underline">
              {role === 'Citizen' ? 'Open reports →' : 'Open issue reports →'}
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
