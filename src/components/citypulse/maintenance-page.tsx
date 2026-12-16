import { useMemo, useState } from 'react';
import { Wrench, ClipboardCheck, UserRound, List, Columns3, Clock3, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCity } from './store';
import {
  buildDepartmentSlaComparison,
  evaluateIssueSla,
  formatSlaTiming,
  issueToSlaRecord,
  summarizeSla,
  type Issue,
  type SlaState,
} from '@/lib/citypulse/model';
import { PageHeading, SeverityBadge, IssueDetail, IssuesTable } from './shared';

const columns = [
  { title: 'Awaiting assignment', statuses: ['Verified'], tone: 'blue' },
  { title: 'Assigned', statuses: ['Assigned'], tone: 'cyan' },
  { title: 'In progress', statuses: ['In Progress'], tone: 'amber' },
  { title: 'Resolved', statuses: ['Resolved', 'Verified Complete'], tone: 'green' },
];

type SlaFilter = 'all' | 'escalated' | Exclude<SlaState, 'completed'>;

function SlaBadge({ issue }: { issue: Issue }) {
  const evaluation = evaluateIssueSla(issue);
  if (!evaluation || evaluation.state === 'completed') return null;
  const cls =
    evaluation.state === 'overdue'
      ? 'cp-sla-badge cp-sla-overdue'
      : evaluation.state === 'due_soon'
        ? 'cp-sla-badge cp-sla-due-soon'
        : evaluation.state === 'on_track'
          ? 'cp-sla-badge cp-sla-on-track'
          : 'cp-sla-badge cp-sla-no-deadline';
  return (
    <span className={cls} title={formatSlaTiming(evaluation, issue.dueAt)}>
      {evaluation.label}
    </span>
  );
}

export function MaintenancePage() {
  const { issues, role, search, profile, user } = useCity();
  const [department, setDepartment] = useState('all');
  const [slaFilter, setSlaFilter] = useState<SlaFilter>('all');
  const [selected, setSelected] = useState<Issue>();
  const [view, setView] = useState('board');

  const isCityAdmin = role === 'City Administrator';
  const isDeptAdmin = role === 'Department Administrator';
  const isWorker = role === 'Maintenance Worker';
  const canViewSla = isCityAdmin || isDeptAdmin || isWorker;

  const roleScopedIssues = useMemo(() => {
    if (isDeptAdmin && profile?.department_id) {
      return issues.filter((i) => !i.departmentId || i.departmentId === profile.department_id);
    }
    if (isWorker && user?.id) {
      return issues.filter((i) => i.assignedToId === user.id);
    }
    return issues;
  }, [issues, isDeptAdmin, isWorker, profile?.department_id, user?.id]);

  const slaRecords = useMemo(
    () =>
      roleScopedIssues
        .map((i) => issueToSlaRecord(i))
        .filter((r): r is NonNullable<typeof r> => r !== null),
    [roleScopedIssues]
  );

  const slaSummary = useMemo(() => summarizeSla(slaRecords), [slaRecords]);
  const deptComparison = useMemo(
    () => (isCityAdmin ? buildDepartmentSlaComparison(slaRecords) : []),
    [isCityAdmin, slaRecords]
  );

  const filtered = useMemo(() => {
    return roleScopedIssues.filter((i) => {
      if (department !== 'all' && i.department !== department) return false;
      if (!`${i.title} ${i.location} ${i.id}`.toLowerCase().includes(search.toLowerCase())) return false;
      if (canViewSla && slaFilter !== 'all') {
        const evalResult = evaluateIssueSla(i);
        if (!evalResult || evalResult.state === 'completed') return false;
        if (slaFilter === 'escalated') return evalResult.isEscalated;
        return evalResult.state === slaFilter;
      }
      return true;
    });
  }, [roleScopedIssues, department, search, canViewSla, slaFilter]);

  return (
    <>
      <PageHeading
        title="Maintenance management"
        description="Turn verified reports into work that makes a difference."
      >
        <span className="connection-badge">
          <Wrench className="size-3.5" />
          {role} · authorized access
        </span>
      </PageHeading>

      <div className="info-note">
        <ClipboardCheck className="size-4 shrink-0 mt-0.5" />
        Live workflow · Reported → Under Review → Verified → Assigned → In Progress → Resolved → Verified Complete
      </div>

      {canViewSla && (
        <section className="cp-sla-strip" aria-label="SLA monitoring summary">
          <div className="cp-sla-kpi">
            <span>Overdue</span>
            <strong className="text-red-700">{slaSummary.overdue}</strong>
            <small>Past recorded due_at</small>
          </div>
          <div className="cp-sla-kpi">
            <span>Due soon (48h)</span>
            <strong className="text-amber-700">{slaSummary.dueSoon}</strong>
            <small>Within next 48 hours</small>
          </div>
          <div className="cp-sla-kpi">
            <span>On track</span>
            <strong className="text-emerald-700">{slaSummary.onTrack}</strong>
            <small>Beyond 48h window</small>
          </div>
          <div className="cp-sla-kpi">
            <span>No deadline</span>
            <strong className="text-slate-600">{slaSummary.noDeadline}</strong>
            <small>No due_at recorded</small>
          </div>
          {(isCityAdmin || isDeptAdmin) && (
            <div className="cp-sla-kpi">
              <span>High severity at risk</span>
              <strong className="text-red-700">{slaSummary.highSeverityAtRisk}</strong>
              <small>High priority escalated</small>
            </div>
          )}
        </section>
      )}

      {canViewSla && (slaSummary.overdue > 0 || slaSummary.dueSoon > 0) && (
        <div className="cp-sla-panel">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="size-4 shrink-0 text-red-700 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <strong className="text-red-800">SLA Escalation Alert:</strong>{' '}
              {slaSummary.overdue} overdue and {slaSummary.dueSoon} due-soon (48h) active work order(s) require staff attention.
              Escalation alerts are advisory only—CityPulse never auto-reassigns workers or alters official workflow status.
            </div>
          </div>
        </div>
      )}

      <div className="filter-bar">
        {!isDeptAdmin && (
          <select
            className="field-select"
            aria-label="Filter maintenance department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
          >
            <option value="all">All departments</option>
            {['Public Works', 'Sanitation', 'Electrical Services', 'Water & Sewerage'].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        )}

        {canViewSla && (
          <select
            className="field-select"
            aria-label="Filter by SLA status"
            value={slaFilter}
            onChange={(e) => setSlaFilter(e.target.value as SlaFilter)}
          >
            <option value="all">All SLA states</option>
            <option value="escalated">Escalated (Overdue + 48h)</option>
            <option value="overdue">Overdue only</option>
            <option value="due_soon">Due soon (48h)</option>
            <option value="on_track">On track</option>
            <option value="no_deadline">No deadline</option>
          </select>
        )}

        <div className="flex gap-1 ml-auto">
          <Button
            variant={view === 'board' ? 'secondary' : 'ghost'}
            size="icon"
            title="Board view"
            onClick={() => setView('board')}
          >
            <Columns3 />
          </Button>
          <Button
            variant={view === 'list' ? 'secondary' : 'ghost'}
            size="icon"
            title="List view"
            onClick={() => setView('list')}
          >
            <List />
          </Button>
        </div>
      </div>

      {view === 'board' ? (
        <div className="kanban">
          {columns.map((col) => {
            const rows = filtered.filter((i) => col.statuses.includes(i.status));
            return (
              <section className="kanban-col" key={col.title}>
                <h2>
                  <span>
                    <i className={`legend-dot tone-${col.tone}`} />
                    {col.title}
                  </span>
                  <span className="text-muted-foreground">{rows.length}</span>
                </h2>
                {rows.slice(0, 8).map((i) => {
                  const slaEval = canViewSla ? evaluateIssueSla(i) : null;
                  return (
                    <Button
                      variant="ghost"
                      className="work-card"
                      key={i.id}
                      onClick={() => setSelected(i)}
                    >
                      <div className="flex justify-between items-center gap-1">
                        <small>{i.id}</small>
                        <SeverityBadge severity={i.severity} />
                      </div>
                      <h3>{i.title}</h3>
                      <p>{i.location}</p>
                      {canViewSla && slaEval && slaEval.state !== 'completed' && (
                        <div className="flex items-center justify-between gap-1 mt-1">
                          <SlaBadge issue={i} />
                          <span className="text-[9px] text-muted-foreground flex items-center gap-1">
                            <Clock3 className="size-2.5" />
                            {formatSlaTiming(slaEval, i.dueAt)}
                          </span>
                        </div>
                      )}
                      <div className="work-meta">
                        <small>{i.department}</small>
                        <span className="text-[9px] text-muted-foreground flex items-center gap-1">
                          <UserRound className="size-3" />
                          {i.assignee || 'Unassigned'}
                        </span>
                      </div>
                    </Button>
                  );
                })}
                {rows.length > 8 && (
                  <Button variant="link" size="sm" onClick={() => setView('list')}>
                    View all {rows.length} work orders
                  </Button>
                )}
                {!rows.length && (
                  <p className="text-xs text-muted-foreground py-8 text-center">No work orders</p>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="panel">
          <IssuesTable
            issues={filtered.filter((i) => !['Reported', 'Under Review'].includes(i.status))}
            onSelect={setSelected}
          />
        </section>
      )}

      {isCityAdmin && deptComparison.length > 0 && (
        <section className="panel mt-4">
          <div className="panel-heading">
            <div>
              <h2>Department SLA comparison</h2>
              <p>Active assignments grouped by responsible department (read-only live data)</p>
            </div>
            <span className="activity-live">CITYWIDE SLA</span>
          </div>
          <div className="overflow-x-auto">
            <table className="cp-sla-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Active</th>
                  <th>Overdue</th>
                  <th>Due soon (48h)</th>
                  <th>On track</th>
                  <th>No deadline</th>
                  <th>On-time rate</th>
                </tr>
              </thead>
              <tbody>
                {deptComparison.map((row) => (
                  <tr key={row.department}>
                    <td className="font-medium">{row.department}</td>
                    <td>{row.active}</td>
                    <td className={row.overdue > 0 ? 'text-red-700 font-semibold' : ''}>{row.overdue}</td>
                    <td className={row.dueSoon > 0 ? 'text-amber-700 font-semibold' : ''}>{row.dueSoon}</td>
                    <td className="text-emerald-700">{row.onTrack}</td>
                    <td className="text-muted-foreground">{row.noDeadline}</td>
                    <td>{row.complianceRate === null ? '—' : `${row.complianceRate}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <IssueDetail issue={selected} onClose={() => setSelected(undefined)} />
    </>
  );
}
