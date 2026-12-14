import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Activity, ArrowRight, ClipboardCheck, ClipboardList, Clock3, MapPin, ShieldCheck, ShieldAlert, Users, Wrench, Building2, ChartNoAxesCombined, CircleCheck, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import {
  buildDepartmentSlaComparison,
  evaluateIssueSla,
  formatSlaTiming,
  issueToSlaRecord,
  summary,
  summarizeSla,
  type Issue,
} from '@/lib/citypulse/model';
import { useCity } from './store';
import { PageHeading, ReportButton, IssuesTable, IssueDetail, SeverityBadge } from './shared';

type AssignmentRow = { id: string; issue_id: string; status: string; instructions: string | null; due_at: string | null; created_at: string };

function Metric({ label, value, hint, icon: Icon }: { label: string; value: number | string; hint: string; icon: typeof Activity }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon tone-blue"><Icon className="size-4" /></span></div><div className="stat-number">{value}</div><div className="stat-foot"><span>{hint}</span></div></div>;
}
function QuickLink({ to, title, detail, icon: Icon }: { to: string; title: string; detail: string; icon: typeof Activity }) {
  return <Link to={to as never} className="panel flex items-center gap-3 p-4 hover:border-primary/40"><span className="stat-icon tone-cyan"><Icon className="size-4" /></span><span className="min-w-0 flex-1"><strong className="block text-sm">{title}</strong><small className="text-muted-foreground">{detail}</small></span><ArrowRight className="size-4 text-muted-foreground" /></Link>;
}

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
          <div className="cp-sla-kpi"><span>Overdue</span><strong className="text-red-700">{slaSummary.overdue}</strong><small>Past due_at</small></div>
          <div className="cp-sla-kpi"><span>Due soon (48h)</span><strong className="text-amber-700">{slaSummary.dueSoon}</strong><small>Within 48 hours</small></div>
          <div className="cp-sla-kpi"><span>On track</span><strong className="text-emerald-700">{slaSummary.onTrack}</strong><small>Beyond 48h</small></div>
          <div className="cp-sla-kpi"><span>No deadline</span><strong className="text-slate-600">{slaSummary.noDeadline}</strong><small>due_at is null</small></div>
        </div>

        {escalatedIssues.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-red-800">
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
                      {issue.department || 'Unassigned'} · {issue.assignee || 'Unassigned worker'}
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
                    <td className={row.overdue > 0 ? 'text-red-700 font-semibold' : ''}>{row.overdue}</td>
                    <td className={row.dueSoon > 0 ? 'text-amber-700 font-semibold' : ''}>{row.dueSoon}</td>
                    <td className="text-emerald-700">{row.onTrack}</td>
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

export function RoleDashboard() {
  const { role, issues, profile, profileError, user, search } = useCity();
  const [selected, setSelected] = useState<Issue>();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  const [auditCount, setAuditCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadRoleData() {
      if (!supabase || !user) return;
      setLoading(true); setLoadError('');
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
        if (role === 'City Administrator') {
          const { count, error } = await supabase.from('audit_logs').select('id', { count: 'exact', head: true });
          if (error) throw error;
          if (active) setAuditCount(count ?? 0);
        }
      } catch (error) {
        console.error('Role dashboard data could not be loaded', error);
        if (active) setLoadError(error instanceof Error ? error.message : 'Some workspace data could not be loaded.');
      } finally { if (active) setLoading(false); }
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
  const filtered = (rows: Issue[]) => rows.filter(i => `${i.title} ${i.location} ${i.id}`.toLowerCase().includes(search.toLowerCase()));

  // Never silently fall back to a Citizen dashboard when a staff profile fails to load.
  const validDbRoles = ['citizen', 'field_inspector', 'maintenance_worker', 'department_admin', 'city_admin'];
  if (!profile || !validDbRoles.includes(profile.role)) {
    return <div className="space-y-4">
      <PageHeading title="Workspace access could not be identified" description="CityPulse could not confirm the role assigned to this signed-in account." />
      <section className="panel p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-1 size-5 text-amber-600" />
          <div className="space-y-2">
            <h2 className="font-semibold">Role profile unavailable</h2>
            <p className="text-sm text-muted-foreground">{profileError || 'The profile record is missing or contains an unsupported role. The app will not display a misleading Citizen dashboard.'}</p>
            <p className="text-sm text-muted-foreground">Signed-in account: {user?.email || 'Unknown'}</p>
            <p className="text-sm text-muted-foreground">Expected database roles: citizen, field_inspector, maintenance_worker, department_admin, city_admin.</p>
          </div>
        </div>
      </section>
    </div>;
  }

  if (role === 'Citizen') {
    const s = summary(ownIssues);
    return <><PageHeading title="My civic dashboard" description="Report local problems and follow every update to your submissions."><ReportButton /></PageHeading>
      <div className="stats-grid"><Metric label="My reports" value={s.total} hint="Reports submitted by your account" icon={ClipboardList}/><Metric label="Under review" value={ownIssues.filter(i => ['Reported','Under Review','Verified'].includes(i.status)).length} hint="Awaiting the next workflow step" icon={Clock3}/><Metric label="In progress" value={ownIssues.filter(i => ['Assigned','In Progress'].includes(i.status)).length} hint="Currently being addressed" icon={Wrench}/><Metric label="Completed" value={s.resolved} hint="Resolved or verified complete" icon={CircleCheck}/></div>
      <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h2>My recent reports</h2><p>Only reports submitted by your signed-in account</p></div><Button variant="outline" size="sm" asChild><Link to="/issues">All my reports</Link></Button></div><IssuesTable issues={filtered(ownIssues).slice(0,6)} onSelect={setSelected}/></section><section className="panel"><div className="panel-heading"><div><h2>What you can do</h2><p>Citizen services</p></div></div><div className="grid gap-3"><QuickLink to="/report" title="Submit a civic report" detail="Share a road, waste, lighting or water issue" icon={MapPin}/><QuickLink to="/map" title="Explore the city map" detail="See mapped reports visible to your account" icon={Activity}/><QuickLink to="/assistant" title="CityPulse assistant" detail="Get guidance about using the prototype" icon={ShieldCheck}/></div></section></div><IssueDetail issue={selected} onClose={()=>setSelected(undefined)}/></>;
  }

  if (role === 'Field Inspector' || role === 'Maintenance Worker') {
    const inspector = role === 'Field Inspector';
    const rows = filtered(assignedIssues);
    const open = rows.filter(i => !['Resolved','Verified Complete'].includes(i.status));
    return <><PageHeading title={inspector ? 'Inspection workspace' : 'My maintenance workspace'} description={inspector ? 'Review the work orders assigned to your inspector account.' : 'Track and update the work orders assigned to your worker account.'}><Button variant="outline" asChild><Link to={inspector ? '/issues' : '/maintenance'}>{inspector ? 'Browse accessible reports' : 'Open maintenance board'}<ArrowRight/></Link></Button></PageHeading>
      <div className="stats-grid"><Metric label="Assigned work orders" value={assignments.length} hint="Assignments linked to your account" icon={ClipboardList}/><Metric label="Active" value={open.length} hint="Assigned issues not yet completed" icon={Clock3}/><Metric label="In progress" value={rows.filter(i=>i.status==='In Progress').length} hint="Currently in progress" icon={Wrench}/><Metric label="Completed" value={rows.filter(i=>['Resolved','Verified Complete'].includes(i.status)).length} hint="Completed assigned issues" icon={CircleCheck}/></div>
      {loadError && <div className="info-note"><AlertTriangle className="size-4"/>{loadError}</div>}
      {!inspector && (
        <SlaEscalationPanel
          title="My work-order SLA status"
          subtitle="Deadlines for active work orders assigned directly to your account"
          scopedIssues={assignedIssues}
          onSelect={setSelected}
        />
      )}
      <section className="panel"><div className="panel-heading"><div><h2>{inspector ? 'My inspection queue' : 'My assigned work orders'}</h2><p>Loaded from the Supabase assignments table and matched to accessible issue records</p></div><span className="activity-live">{loading ? 'SYNCING' : 'LIVE DATA'}</span></div>{rows.length ? <IssuesTable issues={rows} onSelect={setSelected}/> : <div className="empty-state"><ClipboardCheck/><h2>No assignments yet</h2><p>{loading ? 'Checking assignments for your account…' : 'No work orders have been assigned to this account yet. Ask the department administrator to assign an issue to your user.'}</p></div>}</section>
      <div className="grid gap-3 md:grid-cols-2"><QuickLink to="/map" title="Open inspection map" detail="Review locations of accessible reports" icon={MapPin}/><QuickLink to={inspector ? "/issues" : "/maintenance"} title={inspector ? "Accessible issue register" : "Workflow board"} detail={inspector ? "Review reports available for inspection" : "View the maintenance workflow"} icon={Wrench}/></div><IssueDetail issue={selected} onClose={()=>setSelected(undefined)}/></>;
  }

  if (role === 'Department Administrator') {
    const s = summary(departmentIssues);
    return <><PageHeading title="Department operations" description={`Monitor reports routed to ${departmentName || 'your assigned department'}.`}><Button variant="outline" asChild><Link to="/maintenance">Manage maintenance queue<ArrowRight/></Link></Button></PageHeading>
      <div className="stats-grid"><Metric label="Department reports" value={s.total} hint="Reports assigned to this department" icon={Building2}/><Metric label="Awaiting action" value={departmentIssues.filter(i=>['Reported','Under Review','Verified'].includes(i.status)).length} hint="Needs review or assignment" icon={Clock3}/><Metric label="Active work" value={departmentIssues.filter(i=>['Assigned','In Progress'].includes(i.status)).length} hint="Assigned or being repaired" icon={Wrench}/><Metric label="Completed" value={s.resolved} hint="Resolved reports" icon={CircleCheck}/></div>
      <SlaEscalationPanel
        title="Department SLA & escalation monitor"
        subtitle={`Active work-order deadlines strictly scoped to ${departmentName || 'your department'}`}
        scopedIssues={departmentIssues}
        onSelect={setSelected}
      />
      <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h2>Department issue queue</h2><p>Filtered using your profile's assigned department</p></div><span className="activity-live">{departmentName || 'DEPARTMENT NOT SET'}</span></div><IssuesTable issues={filtered(departmentIssues).slice(0,10)} onSelect={setSelected}/></section><section className="panel"><div className="panel-heading"><div><h2>Operational shortcuts</h2><p>Department tools</p></div></div><div className="grid gap-3"><QuickLink to="/maintenance" title="Work allocation board" detail="Review verified and active maintenance" icon={Wrench}/><QuickLink to="/analytics" title="Department analytics" detail="Review trends in accessible records" icon={ChartNoAxesCombined}/><QuickLink to="/map" title="Department map" detail="Locate department issue reports" icon={MapPin}/></div></section></div>{!departmentName && <div className="info-note"><AlertTriangle className="size-4"/>Your profile has no department assigned. Ask the City Administrator to configure it.</div>}<IssueDetail issue={selected} onClose={()=>setSelected(undefined)}/></>;
  }

  const s = summary(issues);
  return <><PageHeading title="City administration" description="Citywide operational visibility for the Sahiwal prototype."><Button variant="outline" asChild><Link to="/analytics">Open city analytics<ChartNoAxesCombined/></Link></Button></PageHeading>
    <div className="stats-grid"><Metric label="Citywide reports" value={s.total} hint="All reports visible under current RLS policies" icon={ClipboardList}/><Metric label="Verified reports" value={s.verified} hint="Passed the recorded verification stage" icon={ShieldCheck}/><Metric label="Active maintenance" value={issues.filter(i=>['Assigned','In Progress'].includes(i.status)).length} hint="Assigned or being repaired" icon={Wrench}/><Metric label="Audit events" value={auditCount ?? '—'} hint="Rows visible in the audit log" icon={Activity}/></div>
    {loadError && <div className="info-note"><AlertTriangle className="size-4"/>{loadError}</div>}
    <SlaEscalationPanel
      title="Citywide SLA & work-order escalation"
      subtitle="Read-only deadline monitoring across all municipal departments"
      scopedIssues={issues}
      onSelect={setSelected}
      showDepartmentComparison
    />
    <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h2>Citywide issue register</h2><p>Live issue records returned by Supabase RLS</p></div><span className="activity-live">CITYWIDE</span></div><IssuesTable issues={filtered(issues).slice(0,10)} onSelect={setSelected}/></section><section className="panel"><div className="panel-heading"><div><h2>Administration tools</h2><p>Operational oversight</p></div></div><div className="grid gap-3"><QuickLink to="/analytics" title="City analytics" detail="Review citywide categories and trends" icon={ChartNoAxesCombined}/><QuickLink to="/maintenance" title="All maintenance queues" detail="Review work across departments" icon={Wrench}/><QuickLink to="/settings" title="Workspace configuration" detail="Review account and environment settings" icon={Users}/></div></section></div><IssueDetail issue={selected} onClose={()=>setSelected(undefined)}/></>;
}
