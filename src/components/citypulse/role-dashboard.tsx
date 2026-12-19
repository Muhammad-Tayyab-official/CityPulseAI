import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowRight, CircleCheck, ClipboardList, ShieldAlert, Inbox } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { supabase } from '@/lib/supabase';
import {
  buildDepartmentSlaComparison,
  evaluateIssueSla,
  formatSlaTiming,
  issueToSlaRecord,
  summarizeSla,
  type Issue,
} from '@/lib/citypulse/model';
import { useCity } from './store';
import { IssueDetail, SeverityBadge } from './shared';

type AssignmentRow = { id: string; issue_id: string; status: string; instructions: string | null; due_at: string | null; created_at: string };

function SlaEscalationPanel({
  title,
  subtitle,
  scopedIssues,
  onSelect,
  showDepartmentComparison = false,
}: {
  title: string;
  subtitle: string;
  scopedIssues: Issue[];
  onSelect: (issue: Issue) => void;
  showDepartmentComparison?: boolean;
}) {
  const slaRecords = useMemo(
    () => scopedIssues.map((i) => issueToSlaRecord(i)).filter((r): r is NonNullable<typeof r> => r !== null),
    [scopedIssues]
  );
  const slaSummary = useMemo(() => summarizeSla(slaRecords), [slaRecords]);
  const escalatedIssues = useMemo(
    () =>
      scopedIssues
        .map((issue) => ({ issue, evaluation: evaluateIssueSla(issue) }))
        .filter((item): item is { issue: Issue; evaluation: NonNullable<ReturnType<typeof evaluateIssueSla>> } =>
          Boolean(item.evaluation && item.evaluation.isEscalated)
        )
        .sort((a, b) => (a.evaluation.hoursRemaining ?? 0) - (b.evaluation.hoursRemaining ?? 0)),
    [scopedIssues]
  );
  const deptRows = useMemo(
    () => (showDepartmentComparison ? buildDepartmentSlaComparison(slaRecords) : []),
    [showDepartmentComparison, slaRecords]
  );

  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="activity-live">
          {slaSummary.overdue > 0 ? `${slaSummary.overdue} OVERDUE` : slaSummary.dueSoon > 0 ? `${slaSummary.dueSoon} DUE SOON` : 'SLA ON TRACK'}
        </span>
      </div>
      <div className="p-4 space-y-4">
        <div className="cp-sla-strip mb-0">
          <div className="cp-sla-kpi"><span>Overdue</span><strong className="cp-text-danger">{slaSummary.overdue}</strong><small>Past due_at</small></div>
          <div className="cp-sla-kpi"><span>Due soon (48h)</span><strong className="cp-text-warning">{slaSummary.dueSoon}</strong><small>Within 48 hours</small></div>
          <div className="cp-sla-kpi"><span>On track</span><strong className="cp-text-success">{slaSummary.onTrack}</strong><small>Beyond 48h</small></div>
          <div className="cp-sla-kpi"><span>No deadline</span><strong className="cp-text-muted">{slaSummary.noDeadline}</strong><small>due_at is null</small></div>
        </div>

        {escalatedIssues.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold cp-text-danger">
              <ShieldAlert className="size-4" />
              Escalated work orders ({escalatedIssues.length}) — advisory alert only
            </div>
            <div className="divide-y rounded-lg border">
              {escalatedIssues.slice(0, 6).map(({ issue, evaluation }) => (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => onSelect(issue)}
                  className="w-full text-left px-3 py-2.5 hover:bg-muted/40 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <small className="text-muted-foreground font-mono">{issue.id}</small>
                      <SeverityBadge severity={issue.severity} />
                      <span className={`cp-sla-badge ${evaluation.state === 'overdue' ? 'cp-sla-overdue' : 'cp-sla-due-soon'}`}>
                        {evaluation.label}
                      </span>
                    </div>
                    <div className="text-sm font-medium truncate mt-0.5">{issue.title}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {issue.department || 'Unassigned'} · {issue.assignee || 'Department-managed'}
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {formatSlaTiming(evaluation, issue.dueAt)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No overdue or due-soon (48h) work orders in this scope.</p>
        )}

        {showDepartmentComparison && deptRows.length > 0 && (
          <div className="overflow-x-auto pt-1">
            <table className="cp-sla-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Active</th>
                  <th>Overdue</th>
                  <th>Due soon (48h)</th>
                  <th>On track</th>
                  <th>On-time rate</th>
                </tr>
              </thead>
              <tbody>
                {deptRows.map((row) => (
                  <tr key={row.department}>
                    <td className="font-medium">{row.department}</td>
                    <td>{row.active}</td>
                    <td className={row.overdue > 0 ? 'cp-text-danger font-semibold' : ''}>{row.overdue}</td>
                    <td className={row.dueSoon > 0 ? 'cp-text-warning font-semibold' : ''}>{row.dueSoon}</td>
                    <td className="cp-text-success">{row.onTrack}</td>
                    <td>{row.complianceRate === null ? '—' : `${row.complianceRate}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

const DONE = ['Resolved', 'Verified Complete'];
const ACTIVE = ['Assigned', 'In Progress'];
const DAY = 86400000;

function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(target); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function useReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setReady(true), 120); return () => window.clearTimeout(t); }, []);
  return ready;
}

function monthlyBuckets(rows: Issue[]) {
  const stamps = rows.map(x => Date.parse(x.createdAt)).filter(n => !Number.isNaN(n));
  const anchor = stamps.length ? new Date(Math.max(...stamps)) : new Date();
  return Array.from({ length: 6 }, (_, idx) => {
    const d = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + idx - 5, 1));
    const inMonth = rows.filter(x => {
      const t = new Date(x.createdAt);
      return !Number.isNaN(t.getTime()) && t.getUTCFullYear() === d.getUTCFullYear() && t.getUTCMonth() === d.getUTCMonth();
    });
    return {
      month: d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }),
      Reported: inMonth.length,
      Resolved: inMonth.filter(x => DONE.includes(x.status)).length,
    };
  });
}

function shortPlace(location: string) {
  return (location || 'Sahiwal').split(',')[0].trim();
}

function Dashboard({ role, scope, trendRows, allIssues, query, onSelect }: {
  role: string; scope: Issue[]; trendRows: Issue[]; allIssues: Issue[]; query: string; onSelect: (i: Issue) => void;
}) {
  const ready = useReady();
  const now = Date.now();
  const match = (rows: Issue[]) => rows.filter(i => `${i.title} ${i.location} ${i.id}`.toLowerCase().includes(query.toLowerCase()));

  const total = scope.length;
  const resolved = scope.filter(i => DONE.includes(i.status)).length;
  const inProgress = scope.filter(i => ACTIVE.includes(i.status)).length;
  const rate = total ? Math.round((resolved / total) * 100) : 0;

  const week = scope.filter(i => now - Date.parse(i.createdAt) < 7 * DAY).length;
  const prev = scope.filter(i => { const a = now - Date.parse(i.createdAt); return a >= 7 * DAY && a < 14 * DAY; }).length;
  const change = prev ? Math.round(((week - prev) / prev) * 100) : week ? 100 : 0;
  const bars = Array.from({ length: 7 }, (_, i) => scope.filter(x => Math.floor((now - Date.parse(x.createdAt)) / DAY) === 6 - i).length);
  const barMax = Math.max(1, ...bars);

  const sla = useMemo(() => summarizeSla(scope.map(i => issueToSlaRecord(i)).filter((r): r is NonNullable<typeof r> => r !== null)), [scope]);
  const slaPct = sla.activeTotal ? Math.round(((sla.activeTotal - sla.overdue) / sla.activeTotal) * 100) : 100;

  const totalN = useCountUp(total);
  const rateN = useCountUp(rate);
  const slaN = useCountUp(slaPct);

  const trend = useMemo(() => monthlyBuckets(trendRows), [trendRows]);

  const dispatches = useMemo(
    () => match(scope)
      .filter(i => !DONE.includes(i.status))
      .map(issue => ({ issue, ev: evaluateIssueSla(issue) }))
      .sort((a, b) => (a.ev?.hoursRemaining ?? 1e9) - (b.ev?.hoursRemaining ?? 1e9))
      .slice(0, 3),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, query]
  );
  const activityBase = scope.length ? scope : allIssues;
  const activity = useMemo(
    () => [...match(activityBase)].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 4),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activityBase, query]
  );
  const departments = useMemo(() => {
    const map = new Map<string, number>();
    allIssues.forEach(i => { const k = i.department || 'Unassigned'; map.set(k, (map.get(k) ?? 0) + 1); });
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [allIssues]);

  const label = role === 'Citizen' ? 'My Reports' : role === 'City Administrator' ? 'All Reports' : role === 'Department Administrator' ? 'Department' : 'Assigned';
  const circ = 2 * Math.PI * 34;
  const seeAll = ['City Administrator', 'Department Administrator'].includes(role) ? '/analytics' : '/issues';

  return (
    <div className="rd-grid">
      <section className="rd-card rd-k1" data-tilt-3d>
        <div className="rd-card-head"><h2>{label}</h2></div>
        <div className="rd-k1-body">
          <div>
            <div className="rd-big">{totalN}</div>
            <span className="rd-chip">{change >= 0 ? '+' : ''}{change}% this week</span>
          </div>
          <div className="rd-bars" aria-hidden="true">
            {bars.map((n, i) => (
              <i key={i} className={i % 2 ? 'gold' : ''} style={{ height: `${ready ? Math.max(14, (n / barMax) * 100) : 0}%`, transitionDelay: `${i * 70}ms` }} />
            ))}
          </div>
        </div>
      </section>

      <section className="rd-card rd-k2" data-tilt-3d>
        <div className="rd-card-head"><h2>Resolution Rate</h2></div>
        <div className="rd-k2-body">
          <div>
            <div className="rd-big">{rateN}%</div>
            <small className="rd-sub">{inProgress} in progress · {resolved} resolved</small>
          </div>
          <svg className="rd-donut" viewBox="0 0 84 84" aria-hidden="true">
            <defs>
              <linearGradient id="rdDonut" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#2F7D62" /><stop offset="100%" stopColor="#C79A4A" /></linearGradient>
            </defs>
            <circle cx="42" cy="42" r="34" className="rd-donut-bg" />
            <circle cx="42" cy="42" r="34" className="rd-donut-fg" strokeDasharray={`${ready ? (circ * rate) / 100 : 0} ${circ}`} />
          </svg>
        </div>
      </section>

      <section className="rd-card rd-k3" data-tilt-3d>
        <div className="rd-card-head"><h2>SLA Compliance</h2></div>
        <div className="rd-k3-body">
          <div className="rd-big">{slaN}%</div>
          <span className={`rd-chip ${sla.overdue ? 'warn' : ''}`}>{sla.overdue ? `${sla.overdue} overdue` : 'On time'}</span>
        </div>
        <div className="rd-track"><i style={{ width: ready ? `${slaPct}%` : '0%' }} /></div>
      </section>

      <section className="rd-card rd-trend">
        <div className="rd-card-head">
          <h2>Issue Trends</h2>
          <div className="rd-legend"><span><i className="g" />Reported</span><span><i className="y" />Resolved</span></div>
        </div>
        <div className="rd-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trend} margin={{ top: 14, right: 12, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id="rdG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2F7D62" stopOpacity={0.35} /><stop offset="100%" stopColor="#2F7D62" stopOpacity={0.02} /></linearGradient>
                <linearGradient id="rdY" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#C79A4A" stopOpacity={0.35} /><stop offset="100%" stopColor="#C79A4A" stopOpacity={0.02} /></linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(31,90,69,.12)" strokeDasharray="3 5" vertical={false} />
              <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#5E7F72', fontSize: 12 }} dy={8} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#5E7F72', fontSize: 12 }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: 'rgba(255,255,255,.96)', border: '1px solid rgba(31,90,69,.15)', borderRadius: 12, fontSize: 12, color: '#173A2F' }} />
              <Area type="monotone" dataKey="Reported" stroke="#2F7D62" strokeWidth={2.6} fill="url(#rdG)" activeDot={{ r: 5 }} animationDuration={1400} />
              <Area type="monotone" dataKey="Resolved" stroke="#C79A4A" strokeWidth={2.6} fill="url(#rdY)" activeDot={{ r: 5 }} animationDuration={1700} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rd-card rd-dispatch">
        <div className="rd-card-head"><h2>Active Dispatches</h2></div>
        {dispatches.length ? dispatches.map(({ issue, ev }, i) => (
          <button key={issue.id} type="button" className="rd-row" style={{ animationDelay: `${i * 90}ms` }} onClick={() => onSelect(issue)}>
            <span className="rd-row-main">
              <strong>{issue.id} · {shortPlace(issue.location)}</strong>
              <small>{issue.category}{ev && ev.state !== 'no_deadline' && ev.state !== 'completed' ? ` · ${formatSlaTiming(ev, issue.dueAt)}` : ''}</small>
            </span>
            <span className={`rd-pill sev-${issue.severity.toLowerCase()}`}>{issue.severity}</span>
          </button>
        )) : <div className="rd-empty"><Inbox className="size-5" /></div>}
        <Link to="/issues" className="rd-link">View all</Link>
      </section>

      <section className="rd-card rd-activity">
        <div className="rd-card-head"><h2>Recent Activity</h2></div>
        {activity.length ? activity.map((issue, i) => (
          <button key={issue.id} type="button" className="rd-row" style={{ animationDelay: `${i * 90}ms` }} onClick={() => onSelect(issue)}>
            <span className={`rd-ico ${DONE.includes(issue.status) ? 'done' : ''}`}>{DONE.includes(issue.status) ? <CircleCheck className="size-4" /> : <ClipboardList className="size-4" />}</span>
            <span className="rd-row-main"><strong>{issue.id} · {issue.status}</strong><small>{issue.title}</small></span>
            <time>{new Date(issue.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</time>
          </button>
        )) : <div className="rd-empty"><Inbox className="size-5" /></div>}
      </section>

      <section className="rd-card rd-depts">
        <div className="rd-card-head"><h2>Departments</h2><Link to={seeAll as never} className="rd-see">See all</Link></div>
        {departments.length ? departments.map(([name, count], i) => (
          <div key={name} className="rd-row static" style={{ animationDelay: `${i * 90}ms` }}>
            <span className={`rd-av a${i}`}>{name.slice(0, 2).toUpperCase()}</span>
            <span className="rd-row-main"><strong>{name}</strong><small>{count} reports</small></span>
          </div>
        )) : <div className="rd-empty"><Inbox className="size-5" /></div>}
      </section>
    </div>
  );
}

export function RoleDashboard() {
  const { role, issues, profile, profileError, user, search } = useCity();
  const [selected, setSelected] = useState<Issue>();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadRoleData() {
      if (!supabase || !user) return;
      setLoadError('');
      try {
        if (profile?.department_id) {
          const { data, error } = await supabase.from('departments').select('name').eq('id', profile.department_id).maybeSingle();
          if (error) throw error;
          if (active) setDepartmentName(data?.name ?? '');
        }
        if (role === 'Field Inspector' || role === 'Maintenance Worker') {
          const { data, error } = await supabase.from('assignments').select('id,issue_id,status,instructions,due_at,created_at').eq('assigned_to', user.id).neq('status', 'cancelled').order('created_at', { ascending: false });
          if (error) throw error;
          if (active) setAssignments((data ?? []) as AssignmentRow[]);
        }
      } catch (error) {
        console.error('Role dashboard data could not be loaded', error);
        if (active) setLoadError(error instanceof Error ? error.message : 'Some data could not be loaded.');
      }
    }
    void loadRoleData();
    const channel = supabase && user
      ? supabase.channel(`role-dashboard-assignments-${user.id}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => { void loadRoleData(); })
          .subscribe()
      : null;
    return () => {
      active = false;
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [role, profile?.department_id, user?.id]);

  const ownIssues = useMemo(() => issues.filter(i => i.reporterId === user?.id), [issues, user?.id]);
  const departmentIssues = useMemo(() => departmentName ? issues.filter(i => i.department === departmentName) : [], [issues, departmentName]);
  const assignedIssues = useMemo(() => {
    const ids = new Set(assignments.map(a => a.issue_id));
    return issues.filter(i => i.dbId && ids.has(i.dbId));
  }, [issues, assignments]);

  const validDbRoles = ['citizen', 'field_inspector', 'maintenance_worker', 'department_admin', 'city_admin'];
  if (!profile || !validDbRoles.includes(profile.role)) {
    return (
      <section className="rd-card rd-error">
        <AlertTriangle className="size-5" />
        <div>
          <h2>Role profile unavailable</h2>
          <p>{profileError || 'The profile record is missing or has an unsupported role.'}</p>
          <small>{user?.email || ''}</small>
        </div>
      </section>
    );
  }

  const scope = role === 'Citizen' ? ownIssues
    : role === 'Department Administrator' ? departmentIssues
    : role === 'Field Inspector' || role === 'Maintenance Worker' ? assignedIssues
    : issues;
  const trendRows = role === 'Citizen' ? issues : scope;

  return (
    <>
      {loadError && <div className="rd-card rd-error"><AlertTriangle className="size-5" /><p>{loadError}</p></div>}
      <Dashboard role={role} scope={scope} trendRows={trendRows} allIssues={issues} query={search} onSelect={setSelected} />
      {(role === 'Maintenance Worker' || role === 'Department Administrator' || role === 'City Administrator') && (
        <div className="rd-extra">
          <SlaEscalationPanel title="SLA & Escalations" subtitle="" scopedIssues={scope} onSelect={setSelected} showDepartmentComparison={role === 'City Administrator'} />
        </div>
      )}
      <IssueDetail issue={selected} onClose={() => setSelected(undefined)} />
    </>
  );
}
