import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, MapPin, TrendingUp, RefreshCw, BrainCircuit, ShieldCheck, Clock3, CheckCircle2, XCircle, AlertTriangle, Gauge, Building2, FileSpreadsheet, FileJson, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCity } from './store';
import {
  buildDepartmentScorecard,
  buildExecutiveIntelligence,
  filterIssuesByTimeframe,
  summary,
  type TimeframeFilter,
} from '@/lib/citypulse/model';
import { PageHeading, downloadIssues, downloadAuditJson, exportExecutiveBrief } from './shared';
import { Stats } from './overview';
import { TrendChart, CategoryChart, DepartmentChart } from './charts';
import { supabase } from '@/lib/supabase';

type CategoryMetric = { category: string; total: number; accepted: number; rejected: number; corrections: number };
type AIQualityMetrics = {
  scope: 'city' | 'department'; total_analyses: number; processing: number; pending_review: number;
  accepted: number; rejected: number; failed: number; reviewed: number;
  category_corrections: number; severity_corrections: number; department_corrections: number;
  category_agreement_pct: number | null; severity_agreement_pct: number | null;
  department_agreement_pct: number | null; avg_reviewed_confidence: number | null;
  analyses_last_30_days: number; by_category: CategoryMetric[];
};

const metricPercent = (value: number | null) => value == null ? '—' : `${Number(value).toFixed(1)}%`;
const categoryNames: Record<string, string> = {
  pothole: 'Pothole', road_damage: 'Road damage', waste: 'Waste', streetlight: 'Streetlight',
  water_leakage: 'Water leakage', drainage: 'Drainage', road_obstruction: 'Road obstruction', other: 'Other',
};
const categoryLabel = (value: string) => categoryNames[value] ?? value;

function AIQualityPanel() {
  const { profile } = useCity();
  const [metrics, setMetrics] = useState<AIQualityMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const canView = profile?.role === 'city_admin' || profile?.role === 'department_admin';

  const loadMetrics = useCallback(async () => {
    if (!supabase || !canView) return;
    setLoading(true);
    setError('');
    const { data, error: rpcError } = await supabase.rpc('get_citypulse_ai_quality_metrics');
    if (rpcError) {
      setError(rpcError.message.includes('function')
        ? 'AI analytics database migration has not been applied yet.'
        : 'AI quality metrics could not be loaded. Check your access and database connection.');
      setMetrics(null);
    } else {
      setMetrics(data as AIQualityMetrics);
    }
    setLoading(false);
  }, [canView]);

  useEffect(() => { void loadMetrics(); }, [loadMetrics]);
  if (!canView) return null;

  return (
    <section className="panel ai-quality-panel">
      <div className="panel-heading">
        <div>
          <h2><BrainCircuit className="inline-icon" /> AI performance & review quality</h2>
          <p>{profile?.role === 'city_admin' ? 'City-wide aggregate metrics' : 'Department-scoped aggregate metrics'} · based on recorded human reviews</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadMetrics()} disabled={loading}>
          <RefreshCw className={loading ? 'animate-spin' : ''} /> Refresh
        </Button>
      </div>
      {error ? (
        <div className="ai-quality-message" role="alert"><AlertTriangle className="size-4" />{error}</div>
      ) : loading && !metrics ? (
        <div className="ai-quality-message">Loading AI performance metrics…</div>
      ) : metrics ? (
        <>
          <div className="ai-quality-cards">
            <div className="ai-quality-card"><span>Total analyses</span><strong>{metrics.total_analyses}</strong><small>{metrics.analyses_last_30_days} in last 30 days</small></div>
            <div className="ai-quality-card"><span>Awaiting review</span><strong>{metrics.pending_review}</strong><small><Clock3 className="size-3" /> Pending human decisions</small></div>
            <div className="ai-quality-card"><span>Accepted</span><strong>{metrics.accepted}</strong><small><CheckCircle2 className="size-3" /> Accepted after review</small></div>
            <div className="ai-quality-card"><span>Rejected</span><strong>{metrics.rejected}</strong><small><XCircle className="size-3" /> Rejected after review</small></div>
            <div className="ai-quality-card"><span>Failed analyses</span><strong>{metrics.failed}</strong><small><AlertTriangle className="size-3" /> Provider or processing errors</small></div>
          </div>
          <div className="ai-quality-detail-grid">
            <div className="ai-quality-detail">
              <h3>Agreement with human review</h3>
              <p>Among accepted suggestions, how often the reviewer kept the AI recommendation unchanged.</p>
              {[
                ['Category', metrics.category_agreement_pct, metrics.category_corrections],
                ['Severity', metrics.severity_agreement_pct, metrics.severity_corrections],
                ['Department', metrics.department_agreement_pct, metrics.department_corrections],
              ].map(([label, value, corrections]) => (
                <div className="ai-agreement-row" key={String(label)}>
                  <div><strong>{label}</strong><span>{metricPercent(value as number | null)} agreement · {corrections} corrections</span></div>
                  <progress max={100} value={value == null ? 0 : Number(value)} />
                </div>
              ))}
              <small className="ai-quality-footnote">These are review-agreement indicators, not independently validated model accuracy scores. Rejected suggestions are not counted as correct or incorrect.</small>
            </div>
            <div className="ai-quality-detail">
              <h3>Review outcomes by suggested category</h3>
              <p>Counts from the AI analysis history visible within your role's scope.</p>
              {metrics.by_category.length ? (
                <div className="ai-category-list">
                  {metrics.by_category.map(item => (
                    <div className="ai-category-row" key={item.category}>
                      <strong>{categoryLabel(item.category)}</strong>
                      <span>{item.total} analyses</span>
                      <small>{item.accepted} accepted · {item.rejected} rejected · {item.corrections} category corrections</small>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ai-quality-empty">No AI analysis records in this scope yet.</div>
              )}
            </div>
          </div>
          <div className="ai-quality-note">
            <ShieldCheck className="size-4" />
            <span>Metrics are aggregate only. They do not change official issue categories, severity, verification, department routing or work-order status. Average confidence across reviewed analyses: <strong>{metrics.avg_reviewed_confidence == null ? '—' : `${(Number(metrics.avg_reviewed_confidence) * 100).toFixed(1)}%`}</strong>.</span>
          </div>
        </>
      ) : (
        <div className="ai-quality-message">No metrics available.</div>
      )}
    </section>
  );
}

export function AnalyticsPage() {
  const { issues, role } = useCity();
  const [period, setPeriod] = useState<TimeframeFilter>('all');

  const filtered = useMemo(() => filterIssuesByTimeframe(issues, period), [issues, period]);
  const intel = useMemo(() => buildExecutiveIntelligence(filtered), [filtered]);
  const scorecard = useMemo(() => buildDepartmentScorecard(filtered), [filtered]);

  const locations = useMemo(() => {
    return [...new Set(filtered.map(i => i.location))]
      .map(location => {
        const rows = filtered.filter(i => i.location === location);
        return { location, total: rows.length, resolved: summary(rows).resolved };
      })
      .sort((a, b) => b.total - a.total);
  }, [filtered]);

  return (
    <>
      <PageHeading
        title="City intelligence & analytics"
        description="Executive operational metrics, SLA compliance, and geographic trends across Sahiwal."
      >
        <select
          className="field-select"
          aria-label="Analytics date range"
          value={period}
          onChange={e => setPeriod(e.target.value as TimeframeFilter)}
        >
          <option value="all">All recorded reports</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
        </select>
        <Button variant="outline" size="sm" onClick={() => downloadIssues(filtered)}>
          <FileSpreadsheet />CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadAuditJson(filtered, role, period)}>
          <FileJson />JSON bundle
        </Button>
        <Button size="sm" onClick={() => exportExecutiveBrief(filtered, role, period)}>
          <Printer />Executive brief (PDF)
        </Button>
      </PageHeading>

      <Stats issues={filtered} />

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2><Gauge className="inline-icon" /> Executive operational intelligence</h2>
            <p>
              {role === 'Department Administrator'
                ? 'Department-scoped verification, backlog, severity, and SLA compliance indicators'
                : 'Citywide verification, backlog, high-severity resolution, and SLA compliance indicators'}
            </p>
          </div>
          <span className="activity-live">{role === 'Department Administrator' ? 'DEPARTMENT SCOPE' : 'EXECUTIVE KPI'}</span>
        </div>

        <div className="cp-intel-grid">
          <div className="cp-intel-card">
            <span>Verification rate</span>
            <strong>{intel.verificationRatePct}%</strong>
            <small>{intel.verifiedCount} of {intel.totalReports} reports verified</small>
          </div>
          <div className="cp-intel-card">
            <span>Open backlog</span>
            <strong>{intel.openBacklogCount}</strong>
            <small>Reports not yet resolved</small>
          </div>
          <div className="cp-intel-card">
            <span>High-severity resolution</span>
            <strong>{intel.highSeverityResolutionPct}%</strong>
            <small>{intel.highSeverityResolved} of {intel.highSeverityTotal} high-priority resolved</small>
          </div>
          <div className="cp-intel-card">
            <span>SLA on-time compliance</span>
            <strong>{intel.slaCompliancePct === null ? '—' : `${intel.slaCompliancePct}%`}</strong>
            <small>{intel.overdueSlaCount} overdue · {intel.dueSoonSlaCount} due within 48h</small>
          </div>
        </div>

        <div className="cp-severity-bars">
          {intel.bySeverity.map((row) => (
            <div className="cp-severity-row" key={row.severity}>
              <div className="flex items-center justify-between text-xs">
                <strong>{row.severity} severity</strong>
                <span className="text-muted-foreground">
                  {row.resolved} resolved · {row.open} open ({row.resolutionRatePct}% resolved)
                </span>
              </div>
              <progress max={row.total || 1} value={row.resolved} />
            </div>
          ))}
        </div>
      </section>

      <AIQualityPanel />

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Issue & resolution trends</h2><p>Submitted vs resolved reports across the last 6 active months</p></div>
            <TrendingUp className="size-4 text-primary" />
          </div>
          <TrendChart issues={filtered} />
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Category distribution</h2><p>Distribution of submitted infrastructure reports</p></div>
          </div>
          <CategoryChart issues={filtered} />
        </section>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Department performance</h2><p>Reported vs resolved issues</p></div>
          </div>
          <DepartmentChart issues={filtered} />
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Geographic hotspots</h2><p>Reported issue concentrations by neighborhood</p></div>
            <MapPin className="size-4 text-primary" />
          </div>
          <div className="hotspot-list">
            {locations.slice(0, 6).map((l, i) => (
              <div className="hotspot-row" key={l.location}>
                <span className="hotspot-rank">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <strong>{l.location}</strong>
                  <div className="hotspot-bar"><progress max={filtered.length || 1} value={l.total} /></div>
                </div>
                <strong>{l.total}<small> reports</small></strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel table-panel">
        <div className="panel-heading">
          <div>
            <h2><Building2 className="inline-icon" /> Department operational & SLA scorecard</h2>
            <p>Combined throughput, resolution rate, and active SLA compliance by department</p>
          </div>
          <span className="activity-live">SCORECARD</span>
        </div>
        <div className="table-overflow">
          <table className="cp-sla-table">
            <thead>
              <tr>
                <th>Department</th>
                <th>Total</th>
                <th>Verified</th>
                <th>Active</th>
                <th>Resolved</th>
                <th>Resolution rate</th>
                <th>Overdue SLA</th>
                <th>Due soon (48h)</th>
                <th>SLA compliance</th>
              </tr>
            </thead>
            <tbody>
              {scorecard.map((row) => (
                <tr key={row.department}>
                  <td className="font-medium">{row.department}</td>
                  <td>{row.total}</td>
                  <td>{row.verified}</td>
                  <td>{row.active}</td>
                  <td className="cp-text-success font-medium">{row.resolved}</td>
                  <td>{row.resolutionRatePct}%</td>
                  <td className={row.overdueSla > 0 ? 'cp-text-danger font-semibold' : ''}>{row.overdueSla}</td>
                  <td className={row.dueSoonSla > 0 ? 'cp-text-warning font-semibold' : ''}>{row.dueSoonSla}</td>
                  <td>{row.slaCompliancePct === null ? '—' : `${row.slaCompliancePct}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel table-panel">
        <div className="panel-heading">
          <div><h2>Recurring infrastructure issues</h2><p>Repeated reports at a shared location and category; not confirmed repeat faults</p></div>
          <RefreshCw className="size-4 text-primary" />
        </div>
        <div className="table-overflow">
          <table className="issues-table">
            <thead>
              <tr><th>Location</th><th>Recurring category</th><th>Reports</th><th>Resolution rate</th></tr>
            </thead>
            <tbody>
              {locations.slice(0, 6).map(l => (
                <tr key={l.location}>
                  <td>{l.location}</td>
                  <td>{filtered.find(i => i.location === l.location)?.category}</td>
                  <td>{l.total}</td>
                  <td><span className="text-success">{Math.round((l.resolved / l.total) * 100)}%</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
