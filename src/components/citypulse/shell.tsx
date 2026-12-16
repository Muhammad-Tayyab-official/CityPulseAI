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
  Menu,
  Search,
  Bell,
  MapPin,
  ArrowUpRight,
  CircleHelp,
  LogOut,
  CheckCheck,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getUserInitials } from '@/lib/citypulse/model';
import { useCity } from './store';

const roleRoutes: Record<string, string[]> = {
  'Citizen': ['/', '/report', '/issues', '/map', '/assistant', '/settings'],
  'Field Inspector': ['/', '/issues', '/map', '/detection', '/settings'],
  'Maintenance Worker': ['/', '/maintenance', '/issues', '/map', '/settings'],
  'Department Administrator': ['/', '/issues', '/map', '/maintenance', '/analytics', '/settings'],
  'City Administrator': ['/', '/report', '/issues', '/map', '/detection', '/maintenance', '/analytics', '/assistant', '/settings'],
};

const navigation = [
  { to: '/', title: 'Overview', icon: LayoutDashboard },
  { to: '/report', title: 'Report issue', icon: PlusCircle },
  { to: '/issues', title: 'Issues', icon: ClipboardList },
  { to: '/map', title: 'City map', icon: Map },
  { to: '/detection', title: 'AI scan', icon: ScanLine },
  { to: '/maintenance', title: 'Maintenance', icon: Wrench },
  { to: '/analytics', title: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/assistant', title: 'AI assistant', icon: Sparkles },
] as const;

type NotificationFilter = 'all' | 'unread' | 'workflow' | 'sla';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<NotificationFilter>('all');
  const [help, setHelp] = useState(false);
  const path = useRouterState({ select: s => s.location.pathname });
  const navigate = useNavigate();
  const {
    role,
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

  const allowedRoutes = roleRoutes[role] ?? ['/'];
  useEffect(() => {
    if (!allowedRoutes.includes(path)) void navigate({ to: '/' });
  }, [path, role, navigate]);

  const getNavLabel = (to: string, defaultTitle: string) =>
    to === '/issues' && role === 'Citizen' ? 'My reports' : defaultTitle;

  const matchedNav = navigation.find(n => n.to === path);
  const current = matchedNav ? getNavLabel(matchedNav.to, matchedNav.title) : 'Workspace settings';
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

  return (
    <div className={`app-layout ${collapsed ? 'sidebar-collapsed' : ''} ${mobile ? 'mobile-nav-open' : ''}`}>
      {mobile && <div className="mobile-scrim" onClick={() => setMobile(false)} />}
      <aside className="app-sidebar">
        <Link to="/" className="brand">
          <span className="brand-symbol"><img src="/logo-mark.svg" alt="" width={40} height={40} /></span>
          <span className="brand-name">CityPulse<span> AI</span><small>URBAN INTELLIGENCE</small></span>
        </Link>
        <div className="sidebar-city">
          <span className="city-avatar"><MapPin className="size-4" /></span>
          <span className="sidebar-label"><strong>Sahiwal</strong><small>Punjab, Pakistan</small></span>
        </div>
        <div className="navigation-label sidebar-label">WORKSPACE</div>
        <nav>
          {visible.map(n => {
            const label = getNavLabel(n.to, n.title);
            return (
              <Link
                key={n.to}
                to={n.to}
                title={label}
                onClick={() => setMobile(false)}
                className={`nav-item ${path === n.to ? 'active' : ''}`}
              >
                <n.icon className="size-[18px]" />
                <span className="sidebar-label">{label}</span>
                {n.to === '/issues' && (
                  <span className="nav-count sidebar-label">
                    {issues.filter(i => i.status === 'Reported').length}
                  </span>
                )}
                {n.to === '/detection' && <span className="nav-ai sidebar-label">AI</span>}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/settings" onClick={() => setMobile(false)} className={`nav-item ${path === '/settings' ? 'active' : ''}`}>
            <Settings2 className="size-[18px]" />
            <span className="sidebar-label">Settings</span>
          </Link>
          <Button variant="sidebar" className="nav-item" onClick={() => setHelp(true)} title="Help & resources">
            <CircleHelp className="size-[18px]" />
            <span className="sidebar-label">Help & resources<ArrowUpRight className="size-3 inline ml-3" /></span>
          </Button>
          <div className="sidebar-user">
            <span className="avatar">{initials}</span>
            <div className="sidebar-label">
              <strong>{profile?.full_name || user?.email || 'CityPulse user'}</strong>
              <small>{role}</small>
            </div>
            <Button variant="sidebar" size="icon" title="Sign out" onClick={() => void signOut()}>
              <LogOut className="size-4" />
            </Button>
            <Button variant="sidebar" size="icon" title="Collapse sidebar" onClick={() => setCollapsed(!collapsed)}>
              <ChevronsLeft className="size-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="app-workspace">
        <header className="app-header">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="mobile-menu" title="Open navigation" onClick={() => setMobile(!mobile)}>
              <Menu />
            </Button>
            {collapsed && (
              <Button variant="ghost" size="icon" title="Expand navigation" onClick={() => setCollapsed(false)}>
                <Menu />
              </Button>
            )}
            <span className="header-breadcrumb">Workspace<span>/</span><strong>{current}</strong></span>
          </div>
          <div className="header-tools">
            <label className="global-search">
              <Search className="size-4" />
              <input
                aria-label="Search issue reports"
                placeholder="Search issues, locations…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </label>
            <Button
              variant="ghost"
              size="icon"
              title={unreadNotificationCount > 0 ? `${unreadNotificationCount} unread notifications` : 'Notification center'}
              onClick={() => setNotificationsOpen(true)}
              className="notification-button relative"
            >
              <Bell />
              {unreadNotificationCount > 0 && (
                <span className="cp-notif-badge" aria-label={`${unreadNotificationCount} unread`}>
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              )}
            </Button>
            <span className="header-divider" />
            <span className="avatar header-avatar">{initials}</span>
          </div>
        </header>

        <main className="page-content">{children}</main>

        <footer className="workspace-footer">
          <span>CityPulse AI <span className="footer-separator">/</span> Civic issue reports for Sahiwal</span>
          <span>Sahiwal pilot</span>
        </footer>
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
                      <ShieldAlert className={`size-4 shrink-0 ${item.tone === 'overdue' ? 'text-red-600' : 'text-amber-600'}`} />
                    ) : (
                      <ClipboardList className="size-4 shrink-0 text-primary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="truncate">{item.title}</strong>
                        {isUnread && <span className="cp-notif-dot" title="Unread" />}
                      </div>
                      <small className="block text-muted-foreground">{item.message}</small>
                      <small className="block text-[10px] text-muted-foreground mt-0.5">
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
              <p className="text-xs text-muted-foreground py-8 text-center">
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
            Submit geo-tagged reports with photos for road damage, waste, streetlights, or drainage issues across Sahiwal. Track verification, department assignment, and repair progress live from your workspace.
          </p>
          <div className="flex items-center gap-4 pt-1">
            {allowedRoutes.includes('/report') && (
              <Link to="/report" onClick={() => setHelp(false)} className="text-primary text-sm font-medium">
                Report an issue →
              </Link>
            )}
            <Link to="/issues" onClick={() => setHelp(false)} className="text-primary text-sm font-medium">
              {role === 'Citizen' ? 'Open my reports →' : 'Open issue reports →'}
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
