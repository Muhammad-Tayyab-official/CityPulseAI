import { describe, expect, it } from 'vitest';
import { statuses, nextStatus, advanceIssue, canAdvancePreview, stageOwnerFor, seedIssues, summary, evaluateAssignmentSla, summarizeSla, buildDepartmentSlaComparison, buildSlaAlertNotifications, filterIssuesByTimeframe, buildExecutiveIntelligence, buildDepartmentScorecard, getRoleAssistantSuggestions, buildLocalCivicAssistantReply, haversineDistanceMeters, buildSpatialHotspots, computeGeographicCoverage, buildIssuesCsvExport, buildCivicAuditJsonBundle, buildExecutiveBriefHtml, getRolePermissionMatrix, getUserInitials, SAHIWAL_NEIGHBOURHOODS, summarizeCitizenDashboard, type Issue, type SlaAssignmentRecord } from '@/lib/citypulse/model';
const base:Issue={id:'test',title:'Pothole report',description:'Large pothole on a road',category:'Road damage',severity:'High',status:'Reported',location:'Sahiwal',lat:30.6682,lng:73.1086,createdAt:'2026-11-26T09:00:00Z',department:'Public Works',assignee:'Ali Hassan',notes:['Repaired pothole'],afterPhoto:'data:image/png;base64,abc'};
describe('CityPulse workflow',()=>{
 it('moves through the strict multi-role handoff sequence',()=>{
   const steps:[string, Issue['status']][]=[
     ['Field Inspector','Under Review'],
     ['Field Inspector','Verified'],
   ];
   let issue=base;
   expect(issue.status).toBe('Reported');
   for (const [actor, expectedStatus] of steps) {
     issue=advanceIssue(issue, actor as Parameters<typeof advanceIssue>[1]);
     expect(issue.status).toBe(expectedStatus);
   }
   // Department assignment is persisted by the department-assignment RPC, not a crew selection.
   issue = { ...issue, status: 'Assigned', assignee: '' };
   issue = advanceIssue(issue, 'Department Administrator');
   expect(issue.status).toBe('In Progress');
   issue = advanceIssue(issue, 'Department Administrator');
   expect(issue.status).toBe('Resolved');
   issue = advanceIssue(issue, 'City Administrator');
   expect(issue.status).toBe('Verified Complete');
   expect(nextStatus(issue.status)).toBeUndefined();
   expect(statuses).toEqual(['Reported','Under Review','Verified','Assigned','In Progress','Resolved','Verified Complete']);
 });
 it('allows department-managed work without an individual crew assignee',()=>{expect(()=>advanceIssue({...base,status:'Verified',department:''},'Field Inspector')).toThrow();expect(advanceIssue({...base,status:'Assigned',assignee:''},'Department Administrator').status).toBe('In Progress');});
 it('requires maintenance evidence before resolving',()=>{const {afterPhoto,...withoutPhoto}=base;expect(()=>advanceIssue({...withoutPhoto,status:'In Progress'},'Department Administrator')).toThrow('photograph');expect(()=>advanceIssue({...base,status:'In Progress',notes:[]},'Department Administrator')).toThrow('note');});
 it('citizen preview cannot advance a maintenance stage',()=>{for(const status of statuses)expect(canAdvancePreview('Citizen',status)).toBe(false);expect(()=>advanceIssue(base,'Citizen')).toThrow();});
 it('automatic stage history is not a maintenance note',()=>{expect(()=>advanceIssue({...base,status:'In Progress',notes:['Assigned · City Administrator (sample workflow)']},'Maintenance Worker')).toThrow('maintenance note');});
 it('inspector handles intake and verification only',()=>{expect(canAdvancePreview('Field Inspector','Reported')).toBe(true);expect(canAdvancePreview('Field Inspector','Under Review')).toBe(true);expect(canAdvancePreview('Field Inspector','Verified')).toBe(false);expect(canAdvancePreview('Field Inspector','Resolved')).toBe(false);});
 it('city admin performs final Verified Complete closure only',()=>{expect(canAdvancePreview('City Administrator','Resolved')).toBe(true);expect(canAdvancePreview('City Administrator','Reported')).toBe(false);expect(canAdvancePreview('City Administrator','Assigned')).toBe(false);expect(stageOwnerFor('Resolved')).toBe('City Administrator');});
 it('department administrators manage assigned maintenance directly',()=>{expect(advanceIssue({...base,status:'Assigned',assignee:''},'Department Administrator').status).toBe('In Progress');expect(canAdvancePreview('Department Administrator','In Progress')).toBe(true);expect(canAdvancePreview('Maintenance Worker','Assigned')).toBe(true);});
 it('all sample metric counts derive from the same issues',()=>{const issues=seedIssues({});expect(summary(issues)).toEqual({total:128,verified:96,pending:48,resolved:48});const report={...base,id:'new',status:'Reported' as const};expect(summary([report,...issues]).total).toBe(129);});
});

describe('Phase 2F SLA monitoring', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  const records: SlaAssignmentRecord[] = [
    { id: 'a1', issueId: 'i1', departmentName: 'Public Works', status: 'in_progress', dueAt: '2026-12-12T12:00:00Z', issueSeverity: 'High', issueStatus: 'In Progress' },
    { id: 'a2', issueId: 'i2', departmentName: 'Public Works', status: 'assigned', dueAt: '2026-12-14T12:00:00Z', issueSeverity: 'Medium', issueStatus: 'Assigned' },
    { id: 'a3', issueId: 'i3', departmentName: 'Sanitation', status: 'assigned', dueAt: '2026-12-20T12:00:00Z', issueSeverity: 'Low', issueStatus: 'Assigned' },
    { id: 'a4', issueId: 'i4', departmentName: 'Sanitation', status: 'assigned', dueAt: null, issueSeverity: 'High', issueStatus: 'Assigned' },
    { id: 'a5', issueId: 'i5', departmentName: 'Public Works', status: 'completed', dueAt: '2026-12-10T12:00:00Z', issueSeverity: 'High', issueStatus: 'Resolved' },
  ];

  it('classifies overdue, due soon (48h), on track, no deadline, and completed assignments', () => {
    expect(evaluateAssignmentSla(records[0]!, now).state).toBe('overdue');
    expect(evaluateAssignmentSla(records[1]!, now).state).toBe('due_soon');
    expect(evaluateAssignmentSla(records[2]!, now).state).toBe('on_track');
    expect(evaluateAssignmentSla(records[3]!, now).state).toBe('no_deadline');
    expect(evaluateAssignmentSla(records[4]!, now).state).toBe('completed');
  });

  it('summarizes active SLA counts and high-severity escalations', () => {
    expect(summarizeSla(records, now)).toEqual({
      activeTotal: 4,
      overdue: 1,
      dueSoon: 1,
      onTrack: 1,
      noDeadline: 1,
      highSeverityAtRisk: 1,
    });
  });

  it('builds department SLA comparison rows sorted by overdue count', () => {
    const rows = buildDepartmentSlaComparison(records, now);
    expect(rows[0]?.department).toBe('Public Works');
    expect(rows[0]?.overdue).toBe(1);
    expect(rows[0]?.complianceRate).toBe(50);
    expect(rows[1]?.department).toBe('Sanitation');
    expect(rows[1]?.complianceRate).toBe(100);
  });
});

describe('Phase 2G notification center & SLA alert scoping', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  const sampleIssues: Issue[] = [
    { ...base, id: 'CP-2001', dbId: 'db-1', status: 'In Progress', department: 'Public Works', departmentId: 'dept-pw', assignedToId: 'worker-1', dueAt: '2026-12-12T12:00:00Z' },
    { ...base, id: 'CP-2002', dbId: 'db-2', status: 'Assigned', department: 'Sanitation', departmentId: 'dept-san', assignedToId: 'worker-2', dueAt: '2026-12-14T12:00:00Z' },
  ];

  it('scopes SLA alert notifications strictly by role', () => {
    expect(buildSlaAlertNotifications(sampleIssues, 'Citizen', null, 'cit-1', new Set(), now)).toHaveLength(0);
    expect(buildSlaAlertNotifications(sampleIssues, 'Field Inspector', null, 'insp-1', new Set(), now)).toHaveLength(0);
    expect(buildSlaAlertNotifications(sampleIssues, 'City Administrator', null, 'admin-1', new Set(), now)).toHaveLength(2);
    expect(buildSlaAlertNotifications(sampleIssues, 'Department Administrator', 'dept-pw', 'dadmin-1', new Set(), now)).toHaveLength(1);
    expect(buildSlaAlertNotifications(sampleIssues, 'Maintenance Worker', 'dept-san', 'worker-2', new Set(), now)).toHaveLength(1);
  });
});

describe('Phase 2H executive city intelligence & department scorecard', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  const sampleIssues: Issue[] = [
    { ...base, id: 'CP-3001', status: 'Verified Complete', severity: 'High', department: 'Public Works', createdAt: '2026-12-10T09:00:00Z' },
    { ...base, id: 'CP-3002', status: 'In Progress', severity: 'High', department: 'Public Works', createdAt: '2026-12-11T09:00:00Z', dueAt: '2026-12-12T09:00:00Z' },
    { ...base, id: 'CP-3003', status: 'Reported', severity: 'Low', department: 'Sanitation', createdAt: '2026-09-01T09:00:00Z' },
  ];

  it('filters issues by timeframe accurately', () => {
    expect(filterIssuesByTimeframe(sampleIssues, '7d', now)).toHaveLength(2);
    expect(filterIssuesByTimeframe(sampleIssues, 'all', now)).toHaveLength(3);
  });

  it('computes executive intelligence and department scorecard metrics', () => {
    const intel = buildExecutiveIntelligence(sampleIssues, now);
    expect(intel.totalReports).toBe(3);
    expect(intel.verifiedCount).toBe(2);
    expect(intel.verificationRatePct).toBe(67);
    expect(intel.highSeverityTotal).toBe(2);
    expect(intel.highSeverityResolved).toBe(1);
    expect(intel.highSeverityResolutionPct).toBe(50);
    expect(intel.overdueSlaCount).toBe(1);

    const scorecard = buildDepartmentScorecard(sampleIssues, now);
    const pw = scorecard.find((d) => d.department === 'Public Works');
    expect(pw?.total).toBe(2);
    expect(pw?.resolved).toBe(1);
    expect(pw?.overdueSla).toBe(1);
  });
});

describe('Phase 2I AI civic assistant synthesis & role suggestions', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  const sampleIssues: Issue[] = [
    { ...base, id: 'CP-4001', title: 'Deep pothole near Farid Town Gate', status: 'In Progress', severity: 'High', category: 'Pothole', department: 'Public Works', location: 'Farid Town', lat: 30.6712, lng: 73.1121, dueAt: '2026-12-12T12:00:00Z' },
    { ...base, id: 'CP-4002', title: 'Streetlight outage on High Street', status: 'Verified Complete', severity: 'Low', category: 'Streetlight failure', department: 'Electrical Services', location: 'High Street', lat: 30.6650, lng: 73.1050 },
  ];

  it('provides role-tailored assistant suggestions', () => {
    expect(getRoleAssistantSuggestions('Citizen')).toHaveLength(4);
    expect(getRoleAssistantSuggestions('Department Administrator')[0].text).toContain('department');
    expect(getRoleAssistantSuggestions('City Administrator')[0].text).toContain('citywide');
  });

  it('answers reference-code, SLA, hotspot, and summary queries strictly from visible scope', () => {
    const refReply = buildLocalCivicAssistantReply('What is the status of CP-4001?', sampleIssues, 'City Administrator', now);
    expect(refReply).toContain('CP-4001');
    expect(refReply).toContain('Farid Town');

    const missingRefReply = buildLocalCivicAssistantReply('Check CP-9999', sampleIssues, 'Citizen', now);
    expect(missingRefReply).toContain('No record matching **CP-9999**');

    const slaReply = buildLocalCivicAssistantReply('Show overdue SLA work orders', sampleIssues, 'City Administrator', now);
    expect(slaReply).toContain('1 overdue');

    const summaryReply = buildLocalCivicAssistantReply('Summarize infrastructure issues', sampleIssues, 'City Administrator', now);
    expect(summaryReply).toContain('2 visible reports');
  });
});

describe('Phase 2J geographic intelligence & spatial hotspot clustering', () => {
  const sampleIssues: Issue[] = [
    { ...base, id: 'CP-5001', location: 'Farid Town', category: 'Pothole', department: 'Public Works', severity: 'High', status: 'Reported', lat: 30.6710, lng: 73.1120 },
    { ...base, id: 'CP-5002', location: 'Farid Town', category: 'Pothole', department: 'Public Works', severity: 'High', status: 'In Progress', lat: 30.6715, lng: 73.1124 },
    { ...base, id: 'CP-5003', location: 'Jinnah Town', category: 'Waste accumulation', department: 'Sanitation', severity: 'Low', status: 'Resolved', lat: 30.6520, lng: 73.0950 },
    { ...base, id: 'CP-5004', location: 'Unmapped Road', category: 'Drainage', department: 'Water & Sewerage', severity: 'Medium', status: 'Reported', lat: Number.NaN, lng: Number.NaN },
  ];

  it('computes Haversine distances accurately', () => {
    const d = haversineDistanceMeters(30.6710, 73.1120, 30.6715, 73.1124);
    expect(d).toBeGreaterThan(50);
    expect(d).toBeLessThan(100);
  });

  it('clusters nearby GPS reports into ranked hotspots and computes coverage', () => {
    const hotspots = buildSpatialHotspots(sampleIssues, 450);
    expect(hotspots).toHaveLength(2);
    expect(hotspots[0].id).toBe('HS-01');
    expect(hotspots[0].label).toBe('Farid Town');
    expect(hotspots[0].totalCount).toBe(2);
    expect(hotspots[0].intensity).toBe('critical');

    const coverage = computeGeographicCoverage(sampleIssues, 450);
    expect(coverage.totalIssues).toBe(4);
    expect(coverage.mappedIssues).toBe(3);
    expect(coverage.unmappedIssues).toBe(1);
    expect(coverage.mappedPct).toBe(75);
    expect(coverage.criticalHotspotCount).toBe(1);
  });
});

describe('Phase 2K multi-format civic exports & executive brief generation', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const sampleIssues: Issue[] = [
    { ...base, id: 'CP-6001', title: 'Damaged culvert on Jail Road', category: 'Water & drainage', severity: 'High', status: 'In Progress', department: 'Water & Sewerage', location: 'Jail Road', lat: 30.6691, lng: 73.1095, dueAt: '2026-12-13T10:00:00Z' },
  ];

  it('builds CSV, JSON audit bundle, and print-ready HTML brief without PII', () => {
    const csv = buildIssuesCsvExport(sampleIssues, now);
    expect(csv).toContain('reference_code,title,category,severity,status,department,location,latitude,longitude,created_at,due_at,sla_state');
    expect(csv).toContain('"CP-6001"');
    expect(csv).toContain('"overdue"');

    const bundle = buildCivicAuditJsonBundle(sampleIssues, 'City Administrator', '30d', now);
    expect(bundle.schemaVersion).toBe('citypulse-export-v1');
    expect(bundle.workspace.roleScope).toBe('City Administrator');
    expect(bundle.workspace.recordCount).toBe(1);
    expect(bundle.records[0].slaState).toBe('overdue');

    const html = buildExecutiveBriefHtml(sampleIssues, 'City Administrator', '30d', now);
    expect(html).toContain('CityPulse AI — Executive Civic Intelligence Brief');
    expect(html).toContain('CP-6001');
    expect(html).toContain('Water &amp; Sewerage');
  });
});

describe('Phase 2L governance role permission matrix', () => {
  it('defines all five CityPulse roles with RLS scopes', () => {
    const matrix = getRolePermissionMatrix();
    expect(matrix).toHaveLength(5);
    expect(matrix.map((r) => r.dbCode)).toEqual([
      'citizen',
      'field_inspector',
      'maintenance_worker',
      'department_admin',
      'city_admin',
    ]);
  });
});

describe('UI cleanup & Citizen profile helpers', () => {
  it('computes dynamic user initials from full name or email with CP fallback', () => {
    expect(getUserInitials('Laiba Ansari', 'laiba@example.com')).toBe('LA');
    expect(getUserInitials('Muhammad Usman Tariq', null)).toBe('MT');
    expect(getUserInitials('', 'ali.raza@example.com')).toBe('AR');
    expect(getUserInitials('', 'sara@example.com')).toBe('SA');
    expect(getUserInitials(null, null)).toBe('CP');
  });

  it('provides Sahiwal local neighbourhoods including Farid Town and Civil Lines', () => {
    expect(SAHIWAL_NEIGHBOURHOODS).toEqual([
      'Farid Town',
      'Shadman Town',
      'High Street',
      'Satellite Town',
      'Civil Lines',
      'Other',
    ]);
  });
});

describe('Shared Citizen visibility & live dashboard metrics', () => {
  it('separates own report counts from community totals without hiding community activity', () => {
    const sample: Issue[] = [
      { ...base, id: 'CP-1', reporterId: 'citizen-a', status: 'Reported' },
      { ...base, id: 'CP-2', reporterId: 'citizen-a', status: 'In Progress' },
      { ...base, id: 'CP-3', reporterId: 'citizen-a', status: 'Verified Complete' },
      { ...base, id: 'CP-4', reporterId: 'citizen-b', status: 'Assigned' },
      { ...base, id: 'CP-5', reporterId: 'citizen-b', status: 'Resolved' },
    ];
    expect(summarizeCitizenDashboard(sample, 'citizen-a')).toEqual({
      myTotal: 3,
      myAwaitingReview: 1,
      myInProgress: 1,
      myCompleted: 1,
      communityTotal: 5,
      communityInProgress: 2,
      communityCompleted: 2,
    });
  });
});
