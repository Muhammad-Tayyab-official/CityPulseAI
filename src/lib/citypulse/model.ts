export const categories = ['Road damage', 'Waste accumulation', 'Streetlight failure', 'Water & drainage', 'Road obstruction', 'Infrastructure damage'] as const;
export type Category = typeof categories[number];
export const statuses = ['Reported', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Verified Complete'] as const;
export type Status = typeof statuses[number];
export const roles = ['Citizen', 'Field Inspector', 'Maintenance Worker', 'Department Administrator', 'City Administrator'] as const;
export type Role = typeof roles[number];
export type Severity = 'High' | 'Medium' | 'Low';
export interface Issue { dbId?: string; reporterId?: string; id: string; title: string; description: string; category: Category; severity: Severity; status: Status; location: string; lat: number; lng: number; createdAt: string; department: string; assignee: string; notes: string[]; photo?: string; afterPhoto?: string; assignmentId?: string; assignmentStatus?: string; assignedToId?: string; departmentId?: string; dueAt?: string | null }
export const departmentFor = (category: Category) => category === 'Waste accumulation' ? 'Sanitation' : category === 'Streetlight failure' ? 'Electrical Services' : category === 'Water & drainage' ? 'Water & Sewerage' : 'Public Works';
export function nextStatus(status: Status): Status | undefined { return statuses[statuses.indexOf(status) + 1]; }
// This is a demonstration of navigation and workflow access, not an authorization boundary.
export function canAdvancePreview(role: Role, status: Status): boolean {
  if (role === 'Field Inspector') return ['Reported', 'Under Review'].includes(status);
  if (role === 'Department Administrator') return ['Assigned', 'In Progress'].includes(status);
  if (role === 'Maintenance Worker') return status === 'Assigned' || status === 'In Progress';
  if (role === 'City Administrator') return status === 'Resolved';
  return false;
}
export function stageOwnerFor(status: Status): string {
  if (status === 'Reported' || status === 'Under Review') return 'Field Inspector';
  if (status === 'Verified') return 'Department Administrator';
  if (status === 'Assigned' || status === 'In Progress') return 'Department Administrator';
  if (status === 'Resolved') return 'City Administrator';
  return 'Closed';
}
export function advanceIssue(issue: Issue, role: Role): Issue {
  const next = nextStatus(issue.status);
  if (!next || !canAdvancePreview(role, issue.status)) throw new Error('This role cannot advance this stage.');
  if (next === 'Assigned' && !issue.department) throw new Error('Choose a responsible department before assignment.');
  if (next === 'Resolved' && (!issue.afterPhoto || !issue.notes.some(note => note.trim() && !note.endsWith('(sample workflow)')))) throw new Error('Add a completion photograph and maintenance note before resolving.');
  return { ...issue, status: next };
}
export function seedIssues(photos: Record<string, string>): Issue[] {
  const titles = ['Pothole on College Road', 'Waste accumulation near market', 'Streetlight out on Railway Road', 'Water leakage on Farid Town Road', 'Obstruction near High Street', 'Damaged pavement in Civil Lines'];
  const locations = ['College Road', 'High Street Market', 'Railway Road', 'Farid Town', 'High Street', 'Civil Lines'];
  const distribution: Status[] = ['Reported', 'Under Review', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Verified Complete', 'Verified Complete'];
  return Array.from({ length: 128 }, (_, i) => {
    const category = categories[i % categories.length] ?? 'Road damage';
    const status = distribution[i % distribution.length] ?? 'Reported';
    const p = category === 'Waste accumulation' ? photos['waste'] : category === 'Water & drainage' ? photos['water'] : category === 'Road damage' ? photos['road'] : undefined;
    return { id: `CP-${String(1048 - i).padStart(4, '0')}`, title: titles[i % 6] ?? 'Infrastructure report', description: 'Sample citizen report. Infrastructure damage needs an on-site inspection and appropriate maintenance.', category, severity: i % 3 === 0 ? 'High' : i % 3 === 1 ? 'Medium' : 'Low', status, location: locations[i % 6] ?? 'Sahiwal', lat: 30.6682 + Math.sin(i * 3.7) * .025, lng: 73.1086 + Math.cos(i * 2.4) * .036, createdAt: new Date(Date.UTC(2026, 10 - Math.floor(i / 23), 26 - i % 24, 9)).toISOString(), department: departmentFor(category), assignee: status === 'Assigned' || status === 'In Progress' ? 'Ali Hassan' : '', notes: [], ...(p ? { photo: p } : {}) };
  });
}
export function summary(issues: Issue[]) { return { total: issues.length, verified: issues.filter(x => statuses.indexOf(x.status) >= 2).length, pending: issues.filter(x => ['Verified', 'Assigned', 'In Progress'].includes(x.status)).length, resolved: issues.filter(x => ['Resolved', 'Verified Complete'].includes(x.status)).length }; }


// Phase 2F — Read-only SLA Monitoring & Work-Order Escalation helpers
export type SlaState = 'overdue' | 'due_soon' | 'on_track' | 'no_deadline' | 'completed';

export interface SlaAssignmentRecord {
  id: string;
  issueId: string;
  departmentId?: string | null;
  departmentName?: string | null;
  assignedTo?: string | null;
  assigneeName?: string | null;
  status: string;
  dueAt?: string | null;
  issueTitle?: string;
  issueSeverity?: Severity | 'Critical';
  issueStatus?: string;
}

export interface SlaEvaluation {
  state: SlaState;
  label: string;
  hoursRemaining: number | null;
  isEscalated: boolean;
}

export interface SlaSummaryMetrics {
  activeTotal: number;
  overdue: number;
  dueSoon: number;
  onTrack: number;
  noDeadline: number;
  highSeverityAtRisk: number;
}

export interface DepartmentSlaRow {
  department: string;
  active: number;
  overdue: number;
  dueSoon: number;
  onTrack: number;
  noDeadline: number;
  complianceRate: number | null;
}

const DUE_SOON_WINDOW_MS = 48 * 60 * 60 * 1000;
const COMPLETED_ASSIGNMENT_STATUSES = new Set(['completed', 'resolved', 'verified_complete', 'cancelled']);

export function evaluateAssignmentSla(
  record: Pick<SlaAssignmentRecord, 'status' | 'dueAt' | 'issueStatus'>,
  now: Date = new Date()
): SlaEvaluation {
  const normalizedStatus = (record.status || '').toLowerCase();
  const normalizedIssueStatus = (record.issueStatus || '').toLowerCase();

  if (
    COMPLETED_ASSIGNMENT_STATUSES.has(normalizedStatus) ||
    normalizedIssueStatus === 'resolved' ||
    normalizedIssueStatus === 'verified complete' ||
    normalizedIssueStatus === 'verified_complete'
  ) {
    return { state: 'completed', label: 'Completed', hoursRemaining: null, isEscalated: false };
  }

  if (!record.dueAt) {
    return { state: 'no_deadline', label: 'No deadline', hoursRemaining: null, isEscalated: false };
  }

  const dueTime = Date.parse(record.dueAt);
  if (Number.isNaN(dueTime)) {
    return { state: 'no_deadline', label: 'No deadline', hoursRemaining: null, isEscalated: false };
  }

  const diffMs = dueTime - now.getTime();
  const hoursRemaining = Math.round((diffMs / (60 * 60 * 1000)) * 10) / 10;

  if (diffMs < 0) {
    return { state: 'overdue', label: 'Overdue', hoursRemaining, isEscalated: true };
  }
  if (diffMs <= DUE_SOON_WINDOW_MS) {
    return { state: 'due_soon', label: 'Due soon (48h)', hoursRemaining, isEscalated: true };
  }
  return { state: 'on_track', label: 'On track', hoursRemaining, isEscalated: false };
}

export function issueToSlaRecord(issue: Issue): SlaAssignmentRecord | null {
  const isActiveWorkflow = ['Assigned', 'In Progress'].includes(issue.status);
  if (!issue.assignmentId && !isActiveWorkflow) return null;
  return {
    id: issue.assignmentId ?? issue.dbId ?? issue.id,
    issueId: issue.dbId ?? issue.id,
    departmentId: issue.departmentId ?? null,
    departmentName: issue.department || null,
    assignedTo: issue.assignedToId ?? null,
    assigneeName: issue.assignee || null,
    status: issue.assignmentStatus ?? (issue.status === 'In Progress' ? 'in_progress' : issue.status === 'Assigned' ? 'assigned' : issue.status.toLowerCase()),
    dueAt: issue.dueAt ?? null,
    issueTitle: issue.title,
    issueSeverity: issue.severity,
    issueStatus: issue.status,
  };
}

export function evaluateIssueSla(issue: Issue, now: Date = new Date()): SlaEvaluation | null {
  const record = issueToSlaRecord(issue);
  if (!record) return null;
  return evaluateAssignmentSla(record, now);
}

export function formatSlaTiming(evaluation: SlaEvaluation, dueAt?: string | null): string {
  if (evaluation.state === 'completed') return 'Completed';
  if (evaluation.state === 'no_deadline' || evaluation.hoursRemaining === null) return 'No due date set';
  const absHours = Math.abs(evaluation.hoursRemaining);
  const formatted =
    absHours >= 48
      ? `${Math.round((absHours / 24) * 10) / 10}d`
      : `${Math.max(0.1, Math.round(absHours * 10) / 10)}h`;
  const datePart = dueAt ? ` · Due ${new Date(dueAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : '';
  if (evaluation.state === 'overdue') return `Overdue by ${formatted}${datePart}`;
  return `Due in ${formatted}${datePart}`;
}

export function summarizeSla(records: SlaAssignmentRecord[], now: Date = new Date()): SlaSummaryMetrics {
  const result: SlaSummaryMetrics = {
    activeTotal: 0,
    overdue: 0,
    dueSoon: 0,
    onTrack: 0,
    noDeadline: 0,
    highSeverityAtRisk: 0,
  };

  for (const record of records) {
    const evalResult = evaluateAssignmentSla(record, now);
    if (evalResult.state === 'completed') continue;

    result.activeTotal += 1;
    if (evalResult.state === 'overdue') result.overdue += 1;
    else if (evalResult.state === 'due_soon') result.dueSoon += 1;
    else if (evalResult.state === 'on_track') result.onTrack += 1;
    else result.noDeadline += 1;

    const isHighPriority = record.issueSeverity === 'High' || record.issueSeverity === 'Critical';
    if (isHighPriority && evalResult.isEscalated) {
      result.highSeverityAtRisk += 1;
    }
  }

  return result;
}

export function buildDepartmentSlaComparison(
  records: SlaAssignmentRecord[],
  now: Date = new Date()
): DepartmentSlaRow[] {
  const map = new Map<string, DepartmentSlaRow>();

  for (const record of records) {
    const evalResult = evaluateAssignmentSla(record, now);
    if (evalResult.state === 'completed') continue;

    const department = record.departmentName?.trim() || 'Unassigned Department';
    const row = map.get(department) ?? {
      department,
      active: 0,
      overdue: 0,
      dueSoon: 0,
      onTrack: 0,
      noDeadline: 0,
      complianceRate: null,
    };

    row.active += 1;
    if (evalResult.state === 'overdue') row.overdue += 1;
    else if (evalResult.state === 'due_soon') row.dueSoon += 1;
    else if (evalResult.state === 'on_track') row.onTrack += 1;
    else row.noDeadline += 1;

    map.set(department, row);
  }

  return Array.from(map.values())
    .map((row) => {
      const tracked = row.overdue + row.dueSoon + row.onTrack;
      return {
        ...row,
        complianceRate: tracked > 0 ? Math.round(((tracked - row.overdue) / tracked) * 100) : null,
      };
    })
    .sort((a, b) => b.overdue - a.overdue || b.dueSoon - a.dueSoon || a.department.localeCompare(b.department));
}


// Phase 2G — Notification Center & Role-Scoped SLA Alert Helpers
export type NotificationCategory = 'workflow' | 'sla';
export type NotificationTone = 'overdue' | 'due_soon' | 'info';

export interface CityNotification {
  id: string;
  userId: string;
  issueId?: string | null;
  issueRef?: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  category: NotificationCategory;
  tone: NotificationTone;
  targetRoute: '/issues' | '/maintenance';
}

export function buildSlaAlertNotifications(
  issues: Issue[],
  role: Role,
  departmentId: string | null | undefined,
  userId: string | undefined,
  acknowledgedIds: ReadonlySet<string> = new Set(),
  now: Date = new Date()
): CityNotification[] {
  if (!userId) return [];
  if (!['City Administrator', 'Department Administrator', 'Maintenance Worker'].includes(role)) {
    return [];
  }

  const scoped = issues.filter((issue) => {
    if (role === 'Department Administrator') {
      return Boolean(departmentId) && issue.departmentId === departmentId;
    }
    if (role === 'Maintenance Worker') {
      return issue.assignedToId === userId;
    }
    return true;
  });

  const alerts: CityNotification[] = [];
  for (const issue of scoped) {
    const evalResult = evaluateIssueSla(issue, now);
    if (!evalResult || !evalResult.isEscalated) continue;

    const alertId = `sla-${evalResult.state}-${issue.assignmentId ?? issue.dbId ?? issue.id}`;
    const timing = formatSlaTiming(evalResult, issue.dueAt);
    alerts.push({
      id: alertId,
      userId,
      issueId: issue.dbId ?? null,
      issueRef: issue.id,
      title:
        evalResult.state === 'overdue'
          ? `${issue.id} · Overdue work order`
          : `${issue.id} · Work order due within 48h`,
      message: `${issue.title} (${issue.department || 'Unassigned'}) — ${timing}.`,
      readAt: acknowledgedIds.has(alertId) ? now.toISOString() : null,
      createdAt: issue.dueAt ?? issue.createdAt,
      category: 'sla',
      tone: evalResult.state === 'overdue' ? 'overdue' : 'due_soon',
      targetRoute: '/maintenance',
    });
  }

  return alerts.sort((a, b) => {
    if (a.tone !== b.tone) return a.tone === 'overdue' ? -1 : 1;
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  });
}

// Phase 2H — Advanced City Intelligence & Executive Analytics Helpers
export type TimeframeFilter = 'all' | '7d' | '30d' | '90d';

export function filterIssuesByTimeframe(
  issues: Issue[],
  timeframe: TimeframeFilter,
  now: Date = new Date()
): Issue[] {
  if (timeframe === 'all') return issues;
  const days = timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 90;
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
  return issues.filter((issue) => {
    const ts = Date.parse(issue.createdAt);
    return !Number.isNaN(ts) && ts >= cutoff;
  });
}

export interface SeverityBreakdownRow {
  severity: Severity;
  total: number;
  open: number;
  resolved: number;
  resolutionRatePct: number;
}

export interface ExecutiveIntelligenceMetrics {
  totalReports: number;
  verifiedCount: number;
  verificationRatePct: number;
  openBacklogCount: number;
  resolvedCount: number;
  resolutionRatePct: number;
  highSeverityTotal: number;
  highSeverityResolved: number;
  highSeverityResolutionPct: number;
  activeSlaTotal: number;
  overdueSlaCount: number;
  dueSoonSlaCount: number;
  slaCompliancePct: number | null;
  bySeverity: SeverityBreakdownRow[];
}

export interface DepartmentScorecardRow {
  department: string;
  total: number;
  verified: number;
  active: number;
  resolved: number;
  resolutionRatePct: number;
  overdueSla: number;
  dueSoonSla: number;
  slaCompliancePct: number | null;
}

export function buildExecutiveIntelligence(
  issues: Issue[],
  now: Date = new Date()
): ExecutiveIntelligenceMetrics {
  const base = summary(issues);
  const totalReports = base.total;
  const verifiedCount = base.verified;
  const resolvedCount = base.resolved;
  const openBacklogCount = issues.filter((i) => !['Resolved', 'Verified Complete'].includes(i.status)).length;

  const highIssues = issues.filter((i) => i.severity === 'High');
  const highSeverityTotal = highIssues.length;
  const highSeverityResolved = highIssues.filter((i) => ['Resolved', 'Verified Complete'].includes(i.status)).length;

  const slaRecords = issues
    .map((i) => issueToSlaRecord(i))
    .filter((r): r is NonNullable<typeof r> => r !== null);
  const slaSummary = summarizeSla(slaRecords, now);
  const trackedSla = slaSummary.overdue + slaSummary.dueSoon + slaSummary.onTrack;

  const bySeverity: SeverityBreakdownRow[] = (['High', 'Medium', 'Low'] as Severity[]).map((severity) => {
    const subset = issues.filter((i) => i.severity === severity);
    const resolved = subset.filter((i) => ['Resolved', 'Verified Complete'].includes(i.status)).length;
    const open = subset.length - resolved;
    return {
      severity,
      total: subset.length,
      open,
      resolved,
      resolutionRatePct: subset.length ? Math.round((resolved / subset.length) * 100) : 0,
    };
  });

  return {
    totalReports,
    verifiedCount,
    verificationRatePct: totalReports ? Math.round((verifiedCount / totalReports) * 100) : 0,
    openBacklogCount,
    resolvedCount,
    resolutionRatePct: totalReports ? Math.round((resolvedCount / totalReports) * 100) : 0,
    highSeverityTotal,
    highSeverityResolved,
    highSeverityResolutionPct: highSeverityTotal ? Math.round((highSeverityResolved / highSeverityTotal) * 100) : 0,
    activeSlaTotal: slaSummary.activeTotal,
    overdueSlaCount: slaSummary.overdue,
    dueSoonSlaCount: slaSummary.dueSoon,
    slaCompliancePct: trackedSla > 0 ? Math.round(((trackedSla - slaSummary.overdue) / trackedSla) * 100) : null,
    bySeverity,
  };
}

export function buildDepartmentScorecard(
  issues: Issue[],
  now: Date = new Date()
): DepartmentScorecardRow[] {
  const departments = ['Public Works', 'Sanitation', 'Electrical Services', 'Water & Sewerage'];
  const extraDepts = [...new Set(issues.map((i) => i.department).filter((d) => d && !departments.includes(d)))];
  const allDepts = [...departments, ...extraDepts];

  return allDepts
    .map((department) => {
      const deptIssues = issues.filter((i) => i.department === department);
      const total = deptIssues.length;
      const verified = deptIssues.filter((i) => statuses.indexOf(i.status) >= 2).length;
      const active = deptIssues.filter((i) => ['Verified', 'Assigned', 'In Progress'].includes(i.status)).length;
      const resolved = deptIssues.filter((i) => ['Resolved', 'Verified Complete'].includes(i.status)).length;

      const slaRecords = deptIssues
        .map((i) => issueToSlaRecord(i))
        .filter((r): r is NonNullable<typeof r> => r !== null);
      const sla = summarizeSla(slaRecords, now);
      const tracked = sla.overdue + sla.dueSoon + sla.onTrack;

      return {
        department,
        total,
        verified,
        active,
        resolved,
        resolutionRatePct: total ? Math.round((resolved / total) * 100) : 0,
        overdueSla: sla.overdue,
        dueSoonSla: sla.dueSoon,
        slaCompliancePct: tracked > 0 ? Math.round(((tracked - sla.overdue) / tracked) * 100) : null,
      };
    })
    .sort((a, b) => b.total - a.total || a.department.localeCompare(b.department));
}


// Phase 2I — AI Civic Assistant Role-Scoped Synthesis & Suggestions
export interface AssistantSuggestion {
  text: string;
  category: 'summary' | 'hotspots' | 'maintenance' | 'workflow';
}

export function getRoleAssistantSuggestions(role: Role): AssistantSuggestion[] {
  if (role === 'Citizen') {
    return [
      { text: 'Summarize my submitted civic reports and statuses', category: 'summary' },
      { text: 'Which Sahiwal areas currently have active reports?', category: 'hotspots' },
      { text: 'How does report verification and resolution work?', category: 'workflow' },
      { text: 'Show status of high-priority infrastructure issues', category: 'maintenance' },
    ];
  }
  if (role === 'Department Administrator') {
    return [
      { text: 'Summarize my department backlog and resolution rate', category: 'summary' },
      { text: 'Which work orders are overdue or due within 48h?', category: 'maintenance' },
      { text: 'Identify top recurring issue locations in our scope', category: 'hotspots' },
      { text: 'List high-severity issues awaiting completion', category: 'workflow' },
    ];
  }
  return [
    { text: 'Summarize citywide infrastructure issues and backlog', category: 'summary' },
    { text: 'Which Sahiwal neighborhoods are top spatial hotspots?', category: 'hotspots' },
    { text: 'Review overdue and upcoming SLA maintenance deadlines', category: 'maintenance' },
    { text: 'Explain the end-to-end verification and routing workflow', category: 'workflow' },
  ];
}

export function buildLocalCivicAssistantReply(
  question: string,
  issues: Issue[],
  role: Role,
  now: Date = new Date()
): string {
  const q = question.trim().toLowerCase();
  const scopeTitle =
    role === 'City Administrator'
      ? 'Citywide workspace scope'
      : role === 'Department Administrator'
      ? 'Department-scoped workspace'
      : role === 'Field Inspector'
      ? 'Field inspection scope'
      : role === 'Maintenance Worker'
      ? 'Assigned work-order scope'
      : 'Citizen workspace scope';

  // Direct reference lookup (e.g., CP-1001)
  const refMatch = question.match(/\bCP-\d+\b/i);
  if (refMatch) {
    const ref = refMatch[0].toUpperCase();
    const match = issues.find((i) => i.id.toUpperCase() === ref);
    if (!match) {
      return `No record matching **${ref}** was found inside your current ${scopeTitle.toLowerCase()}. Verify the reference code or check permissions in Issue reports.`;
    }
    const sla = evaluateIssueSla(match, now);
    const slaNote = sla ? ` · SLA: ${formatSlaTiming(sla, match.dueAt)}` : '';
    return [
      `**${match.id} — ${match.title}** (${scopeTitle})`,
      `• **Status & Severity:** ${match.status} · ${match.severity} severity`,
      `• **Category & Department:** ${match.category} → ${match.department || 'Unassigned'}`,
      `• **Location:** ${match.location}${slaNote}`,
      `• **Summary:** ${match.description}`,
    ].join('\n');
  }

  const intel = buildExecutiveIntelligence(issues, now);
  const hotspots = buildSpatialHotspots(issues, 450);

  if (q.includes('verif') || q.includes('workflow') || q.includes('process') || q.includes('how does')) {
    return [
      `**CityPulse Verification & Routing Workflow** (${scopeTitle})`,
      `1. **Reported → Under Review:** Citizens or staff submit geo-tagged reports. Field Inspectors review evidence (with optional advisory AI triage).`,
      `2. **Verified:** Authorized inspectors confirm valid civic issues, automatically routing them to the responsible municipal department.`,
      `3. **Assigned → In Progress:** Department Administrators assign work orders with target SLA due dates to Maintenance Workers.`,
      `4. **Resolved → Verified Complete:** Crews submit completion evidence and administrators confirm final closure.`,
      `• **Current Snapshot:** ${intel.verifiedCount} of ${intel.totalReports} visible reports (${intel.verificationRatePct}%) have passed verification.`,
    ].join('\n');
  }

  if (q.includes('sla') || q.includes('mainten') || q.includes('overdue') || q.includes('due') || q.includes('work order')) {
    const escalated = issues
      .map((issue) => ({ issue, sla: evaluateIssueSla(issue, now) }))
      .filter((entry): entry is { issue: Issue; sla: NonNullable<ReturnType<typeof evaluateIssueSla>> } =>
        Boolean(entry.sla && entry.sla.isEscalated)
      );

    const lines = [
      `**Maintenance & SLA Deadline Summary** (${scopeTitle})`,
      `• **Active SLA-tracked orders:** ${intel.activeSlaTotal} (${intel.overdueSlaCount} overdue · ${intel.dueSoonSlaCount} due within 48h)`,
      `• **On-time SLA compliance:** ${intel.slaCompliancePct === null ? 'No active deadlines' : `${intel.slaCompliancePct}%`}`,
    ];
    if (escalated.length) {
      lines.push(`• **Priority escalations:**`);
      for (const { issue, sla } of escalated.slice(0, 4)) {
        lines.push(`  - **${issue.id}** (${issue.title}) · ${issue.department} — ${formatSlaTiming(sla, issue.dueAt)}`);
      }
    } else {
      lines.push(`• No overdue or 48-hour escalated work orders currently appear in your scope.`);
    }
    return lines.join('\n');
  }

  if (q.includes('area') || q.includes('hotspot') || q.includes('location') || q.includes('map') || q.includes('where') || q.includes('attention')) {
    if (!hotspots.length) {
      return `**Geographic Hotspot Analysis** (${scopeTitle})\n• No GPS-plotted reports are currently available in this scope to form spatial clusters. Submit or filter reports with coordinates on the City intelligence map.`;
    }
    const lines = [
      `**Top Sahiwal Spatial Hotspots (450m radius)** (${scopeTitle})`,
      `• **Identified clusters:** ${hotspots.length} spatial zone(s) across ${computeGeographicCoverage(issues).mappedIssues} GPS-mapped reports.`,
    ];
    for (const spot of hotspots.slice(0, 4)) {
      lines.push(
        `• **${spot.id} · ${spot.label}:** ${spot.activeCount} active / ${spot.totalCount} total reports (${spot.highSeverityCount} high severity · primary: ${spot.dominantCategory} · ${spot.resolutionRatePct}% resolved)`
      );
    }
    return lines.join('\n');
  }

  // Default executive/operational summary
  const scorecard = buildDepartmentScorecard(issues, now).filter((d) => d.total > 0);
  const topDept = scorecard[0];
  const topHotspot = hotspots[0];

  const lines = [
    `**Operational Infrastructure Summary** (${scopeTitle})`,
    `• **Volume & Backlog:** ${intel.totalReports} visible reports (${intel.openBacklogCount} open backlog · ${intel.resolvedCount} resolved, ${intel.resolutionRatePct}% resolution rate).`,
    `• **High-Severity Priority:** ${intel.highSeverityResolved} of ${intel.highSeverityTotal} high-severity issues resolved (${intel.highSeverityResolutionPct}%).`,
    `• **SLA Health:** ${intel.overdueSlaCount} overdue and ${intel.dueSoonSlaCount} due within 48 hours.`,
  ];
  if (topDept) {
    lines.push(`• **Highest-Volume Department:** ${topDept.department} (${topDept.total} reports · ${topDept.resolutionRatePct}% resolved).`);
  }
  if (topHotspot) {
    lines.push(`• **Primary Geographic Cluster:** ${topHotspot.label} (${topHotspot.totalCount} reports · dominant category: ${topHotspot.dominantCategory}).`);
  }
  return lines.join('\n');
}

// Phase 2J — Geographic Intelligence & Spatial Hotspot Clustering Helpers
export const hasValidCoordinates = (issue: Pick<Issue, 'lat' | 'lng'>): boolean =>
  Number.isFinite(issue.lat) &&
  Number.isFinite(issue.lng) &&
  Math.abs(issue.lat) <= 90 &&
  Math.abs(issue.lng) <= 180 &&
  !(issue.lat === 0 && issue.lng === 0);

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export type HotspotIntensity = 'critical' | 'elevated' | 'moderate';

export interface SpatialHotspot {
  id: string;
  label: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  totalCount: number;
  activeCount: number;
  resolvedCount: number;
  highSeverityCount: number;
  resolutionRatePct: number;
  dominantCategory: Category;
  dominantDepartment: string;
  intensity: HotspotIntensity;
  issueIds: string[];
}

export function buildSpatialHotspots(
  issues: Issue[],
  radiusMeters: number = 450
): SpatialHotspot[] {
  const mapped = issues.filter(hasValidCoordinates);
  if (!mapped.length) return [];

  // Score each point by neighbor count within radiusMeters (active & high-severity weighted)
  const neighborMap = mapped.map((anchor) => {
    const members = mapped.filter(
      (candidate) =>
        haversineDistanceMeters(anchor.lat, anchor.lng, candidate.lat, candidate.lng) <= radiusMeters
    );
    const activeMembers = members.filter((m) => !['Resolved', 'Verified Complete'].includes(m.status));
    const highMembers = members.filter((m) => m.severity === 'High');
    const score = activeMembers.length * 3 + highMembers.length * 2 + members.length;
    return { anchor, members, score };
  });

  neighborMap.sort((a, b) => b.score - a.score || b.members.length - a.members.length);

  const assignedIds = new Set<string>();
  const clusters: Omit<SpatialHotspot, 'id'>[] = [];

  for (const candidate of neighborMap) {
    if (assignedIds.has(candidate.anchor.id)) continue;
    const unassignedMembers = candidate.members.filter((m) => !assignedIds.has(m.id));
    if (!unassignedMembers.length) continue;

    unassignedMembers.forEach((m) => assignedIds.add(m.id));

    const totalCount = unassignedMembers.length;
    const resolvedCount = unassignedMembers.filter((m) =>
      ['Resolved', 'Verified Complete'].includes(m.status)
    ).length;
    const activeCount = totalCount - resolvedCount;
    const highSeverityCount = unassignedMembers.filter((m) => m.severity === 'High').length;

    const centerLat =
      unassignedMembers.reduce((sum, m) => sum + m.lat, 0) / totalCount;
    const centerLng =
      unassignedMembers.reduce((sum, m) => sum + m.lng, 0) / totalCount;

    const countBy = <T extends string>(items: T[]): T => {
      const counts = new Map<T, number>();
      for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    };

    const label = countBy(unassignedMembers.map((m) => m.location || 'Sahiwal'));
    const dominantCategory = countBy(unassignedMembers.map((m) => m.category));
    const dominantDepartment = countBy(
      unassignedMembers.map((m) => m.department || 'Public Works')
    );

    const intensity: HotspotIntensity =
      (activeCount >= 3 && highSeverityCount >= 1) || highSeverityCount >= 2 || activeCount >= 4
        ? 'critical'
        : activeCount >= 2 || highSeverityCount >= 1
        ? 'elevated'
        : 'moderate';

    clusters.push({
      label,
      centerLat: Number(centerLat.toFixed(6)),
      centerLng: Number(centerLng.toFixed(6)),
      radiusMeters,
      totalCount,
      activeCount,
      resolvedCount,
      highSeverityCount,
      resolutionRatePct: Math.round((resolvedCount / totalCount) * 100),
      dominantCategory,
      dominantDepartment,
      intensity,
      issueIds: unassignedMembers.map((m) => m.id),
    });
  }

  return clusters
    .sort(
      (a, b) =>
        b.activeCount - a.activeCount ||
        b.highSeverityCount - a.highSeverityCount ||
        b.totalCount - a.totalCount
    )
    .map((cluster, index) => ({
      ...cluster,
      id: `HS-${String(index + 1).padStart(2, '0')}`,
    }));
}

export interface GeographicCoverageMetrics {
  totalIssues: number;
  mappedIssues: number;
  unmappedIssues: number;
  mappedPct: number;
  hotspotCount: number;
  criticalHotspotCount: number;
}

export function computeGeographicCoverage(
  issues: Issue[],
  radiusMeters: number = 450
): GeographicCoverageMetrics {
  const totalIssues = issues.length;
  const mappedIssues = issues.filter(hasValidCoordinates).length;
  const unmappedIssues = totalIssues - mappedIssues;
  const hotspots = buildSpatialHotspots(issues, radiusMeters);
  return {
    totalIssues,
    mappedIssues,
    unmappedIssues,
    mappedPct: totalIssues ? Math.round((mappedIssues / totalIssues) * 100) : 0,
    hotspotCount: hotspots.length,
    criticalHotspotCount: hotspots.filter((h) => h.intensity === 'critical').length,
  };
}


// Phase 2K — Civic Reports, Audits & Multi-Format Export Builders
function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  return `"${str.replaceAll('"', '""')}"`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildIssuesCsvExport(issues: Issue[], now: Date = new Date()): string {
  const headers = [
    'reference_code',
    'title',
    'category',
    'severity',
    'status',
    'department',
    'location',
    'latitude',
    'longitude',
    'created_at',
    'due_at',
    'sla_state',
  ];

  const rows = issues.map((issue) => {
    const sla = evaluateIssueSla(issue, now);
    return [
      issue.id,
      issue.title,
      issue.category,
      issue.severity,
      issue.status,
      issue.department || 'Unassigned',
      issue.location,
      hasValidCoordinates(issue) ? issue.lat : '',
      hasValidCoordinates(issue) ? issue.lng : '',
      issue.createdAt,
      issue.dueAt ?? '',
      sla ? sla.state : 'unscheduled',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export interface CivicAuditJsonBundle {
  schemaVersion: 'citypulse-export-v1';
  workspace: {
    city: 'Sahiwal, Punjab, Pakistan';
    exportedAt: string;
    roleScope: Role;
    timeframe: TimeframeFilter;
    recordCount: number;
    privacyNotice: string;
  };
  executiveIntelligence: ExecutiveIntelligenceMetrics;
  departmentScorecard: DepartmentScorecardRow[];
  geographicCoverage: GeographicCoverageMetrics;
  spatialHotspots: SpatialHotspot[];
  records: Array<{
    referenceCode: string;
    title: string;
    category: Category;
    severity: Severity;
    status: Status;
    department: string;
    location: string;
    coordinates: { lat: number; lng: number } | null;
    createdAt: string;
    dueAt: string | null;
    slaState: string;
  }>;
}

export function buildCivicAuditJsonBundle(
  issues: Issue[],
  role: Role,
  timeframe: TimeframeFilter = 'all',
  now: Date = new Date()
): CivicAuditJsonBundle {
  return {
    schemaVersion: 'citypulse-export-v1',
    workspace: {
      city: 'Sahiwal, Punjab, Pakistan',
      exportedAt: now.toISOString(),
      roleScope: role,
      timeframe,
      recordCount: issues.length,
      privacyNotice:
        'Role-scoped operational export. Personal reporter contact details are excluded.',
    },
    executiveIntelligence: buildExecutiveIntelligence(issues, now),
    departmentScorecard: buildDepartmentScorecard(issues, now),
    geographicCoverage: computeGeographicCoverage(issues, 450),
    spatialHotspots: buildSpatialHotspots(issues, 450),
    records: issues.map((issue) => {
      const sla = evaluateIssueSla(issue, now);
      return {
        referenceCode: issue.id,
        title: issue.title,
        category: issue.category,
        severity: issue.severity,
        status: issue.status,
        department: issue.department || 'Unassigned',
        location: issue.location,
        coordinates: hasValidCoordinates(issue) ? { lat: issue.lat, lng: issue.lng } : null,
        createdAt: issue.createdAt,
        dueAt: issue.dueAt ?? null,
        slaState: sla ? sla.state : 'unscheduled',
      };
    }),
  };
}

export function buildExecutiveBriefHtml(
  issues: Issue[],
  role: Role,
  timeframe: TimeframeFilter = 'all',
  now: Date = new Date()
): string {
  const intel = buildExecutiveIntelligence(issues, now);
  const scorecard = buildDepartmentScorecard(issues, now);
  const hotspots = buildSpatialHotspots(issues, 450).slice(0, 5);
  const timeframeLabel =
    timeframe === '7d'
      ? 'Last 7 days'
      : timeframe === '30d'
      ? 'Last 30 days'
      : timeframe === '90d'
      ? 'Last 90 days'
      : 'All recorded reports';

  const deptRows = scorecard
    .map(
      (d) => `<tr>
        <td>${escapeHtml(d.department)}</td>
        <td>${d.total}</td>
        <td>${d.verified}</td>
        <td>${d.active}</td>
        <td>${d.resolved} (${d.resolutionRatePct}%)</td>
        <td>${d.overdueSla}</td>
        <td>${d.slaCompliancePct === null ? '—' : `${d.slaCompliancePct}%`}</td>
      </tr>`
    )
    .join('');

  const hotspotRows = hotspots.length
    ? hotspots
        .map(
          (h) => `<tr>
            <td><strong>${escapeHtml(h.id)}</strong> · ${escapeHtml(h.label)}</td>
            <td>${escapeHtml(h.intensity.toUpperCase())}</td>
            <td>${h.activeCount} active / ${h.totalCount} total</td>
            <td>${escapeHtml(h.dominantCategory)}</td>
            <td>${h.resolutionRatePct}%</td>
          </tr>`
        )
        .join('')
    : `<tr><td colspan="5">No GPS-clustered hotspots in current scope.</td></tr>`;

  const issueRows = issues
    .slice(0, 25)
    .map(
      (i) => `<tr>
        <td><strong>${escapeHtml(i.id)}</strong></td>
        <td>${escapeHtml(i.title)}</td>
        <td>${escapeHtml(i.category)}</td>
        <td>${escapeHtml(i.severity)}</td>
        <td>${escapeHtml(i.status)}</td>
        <td>${escapeHtml(i.department || 'Unassigned')}</td>
        <td>${escapeHtml(i.location)}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>CityPulse AI — Sahiwal Executive Civic Brief (${escapeHtml(now.toISOString().slice(0, 10))})</title>
<style>
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 28px; line-height: 1.45; }
  header { border-bottom: 2px solid #1d4ed8; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
  h1 { font-size: 20px; margin: 0; color: #0f172a; }
  .meta { font-size: 11px; color: #475569; text-align: right; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #f8fafc; }
  .kpi span { display: block; font-size: 10px; text-transform: uppercase; color: #475569; }
  .kpi strong { font-size: 18px; color: #0f172a; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: #1e3a8a; margin: 18px 0 8px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 16px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
  footer { margin-top: 20px; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>CityPulse AI — Executive Civic Intelligence Brief</h1>
      <div style="font-size:12px;color:#334155;margin-top:3px;">Sahiwal, Punjab, Pakistan · Scope: <strong>${escapeHtml(role)}</strong> · Window: ${escapeHtml(timeframeLabel)}</div>
    </div>
    <div class="meta">Generated: ${escapeHtml(now.toUTCString())}<br/>Records included: ${issues.length}</div>
  </header>

  <section class="kpis">
    <div class="kpi"><span>Total Reports</span><strong>${intel.totalReports}</strong></div>
    <div class="kpi"><span>Verification Rate</span><strong>${intel.verificationRatePct}%</strong></div>
    <div class="kpi"><span>Resolution Rate</span><strong>${intel.resolutionRatePct}%</strong></div>
    <div class="kpi"><span>SLA Compliance</span><strong>${intel.slaCompliancePct === null ? '—' : `${intel.slaCompliancePct}%`}</strong></div>
  </section>

  <h2>1. Department Operational &amp; SLA Scorecard</h2>
  <table>
    <thead><tr><th>Department</th><th>Total</th><th>Verified</th><th>Active</th><th>Resolved</th><th>Overdue SLA</th><th>SLA Compliance</th></tr></thead>
    <tbody>${deptRows}</tbody>
  </table>

  <h2>2. Top Spatial Hotspots (450m Radius)</h2>
  <table>
    <thead><tr><th>Hotspot Zone</th><th>Intensity</th><th>Volume</th><th>Primary Category</th><th>Resolution Rate</th></tr></thead>
    <tbody>${hotspotRows}</tbody>
  </table>

  <h2>3. Issue Register Snapshot (Top ${Math.min(25, issues.length)} of ${issues.length})</h2>
  <table>
    <thead><tr><th>Ref</th><th>Title</th><th>Category</th><th>Severity</th><th>Status</th><th>Department</th><th>Location</th></tr></thead>
    <tbody>${issueRows || '<tr><td colspan="7">No records in current scope.</td></tr>'}</tbody>
  </table>

  <footer>CityPulse AI Governance Export · Advisory intelligence grounded in role-scoped database records. Human verification remains authoritative.</footer>
</body>
</html>`;
}

// Phase 2L — Governance Role Permission Matrix
export interface RoleGovernanceRow {
  role: Role;
  dbCode: string;
  dataScope: string;
  capabilities: string;
}

export function getRolePermissionMatrix(): RoleGovernanceRow[] {
  return [
    {
      role: 'Citizen',
      dbCode: 'citizen',
      dataScope: 'Community report feed (PII-free) & personal notifications',
      capabilities: 'Submit geo-tagged civic reports with photos, track own & community reports, query civic AI assistant',
    },
    {
      role: 'Field Inspector',
      dbCode: 'field_inspector',
      dataScope: 'Citywide intake, review, and verified reports',
      capabilities: 'Inspect evidence, run advisory Gemini triage, verify reports, and route verified issues to the responsible department',
    },
    {
      role: 'Maintenance Worker',
      dbCode: 'maintenance_worker',
      dataScope: 'Legacy assigned work orders retained for historical records',
      capabilities: 'Legacy field-crew access retained for existing records; new issues are managed by Department Administrators',
    },
    {
      role: 'Department Administrator',
      dbCode: 'department_admin',
      dataScope: 'All issues within the assigned department',
      capabilities: 'Assign verified issues to the department, manage progress, add work notes and completion evidence, and monitor department analytics',
    },
    {
      role: 'City Administrator',
      dbCode: 'city_admin',
      dataScope: 'Full citywide Sahiwal workspace & immutable audit logs',
      capabilities: 'Provision staff, grant final Resolved -> Verified Complete closure, permanently delete reports, export briefs',
    },
  ];
}


export const SAHIWAL_NEIGHBOURHOODS = [
  'Farid Town',
  'Shadman Town',
  'High Street',
  'Satellite Town',
  'Civil Lines',
  'Other',
] as const;

export function getUserInitials(fullName?: string | null, email?: string | null): string {
  const cleanName = (fullName ?? '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
    }
    return parts[0]!.slice(0, 2).toUpperCase();
  }

  const cleanEmail = (email ?? '').trim();
  if (cleanEmail) {
    const localPart = cleanEmail.split('@')[0] ?? '';
    const segments = localPart.split(/[._-]+/).filter(Boolean);
    if (segments.length >= 2) {
      return `${segments[0]![0] ?? ''}${segments[1]![0] ?? ''}`.toUpperCase();
    }
    const alnum = localPart.replace(/[^a-zA-Z0-9]/g, '');
    if (alnum.length >= 2) return alnum.slice(0, 2).toUpperCase();
    if (alnum.length === 1) return alnum.toUpperCase();
  }

  return 'CP';
}


export type CitizenDashboardMetrics = {
  myTotal: number;
  myAwaitingReview: number;
  myInProgress: number;
  myCompleted: number;
  communityTotal: number;
  communityInProgress: number;
  communityCompleted: number;
};

export function summarizeCitizenDashboard(
  allIssues: Issue[],
  currentUserId?: string | null
): CitizenDashboardMetrics {
  const mine = currentUserId
    ? allIssues.filter((issue) => issue.reporterId === currentUserId)
    : [];
  const countActive = (rows: Issue[]) =>
    rows.filter((issue) => ['Assigned', 'In Progress'].includes(issue.status)).length;
  const countDone = (rows: Issue[]) =>
    rows.filter((issue) => ['Resolved', 'Verified Complete'].includes(issue.status)).length;
  const countReview = (rows: Issue[]) =>
    rows.filter((issue) => ['Reported', 'Under Review', 'Verified'].includes(issue.status)).length;

  return {
    myTotal: mine.length,
    myAwaitingReview: countReview(mine),
    myInProgress: countActive(mine),
    myCompleted: countDone(mine),
    communityTotal: allIssues.length,
    communityInProgress: countActive(allIssues),
    communityCompleted: countDone(allIssues),
  };
}
