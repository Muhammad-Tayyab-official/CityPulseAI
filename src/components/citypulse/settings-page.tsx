import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw, FileJson, Printer, CheckCircle2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCity } from './store';
import { getRolePermissionMatrix } from '@/lib/citypulse/model';
import { PageHeading, downloadAuditJson, exportExecutiveBrief } from './shared';
import { supabase } from '@/lib/supabase';

type AuditLogRow = {
  id: number;
  actor_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
};

export function SettingsPage() {
  const { role, profile, user, signOut, issues, unreadNotificationCount, configured } = useCity();
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditMessage, setAuditMessage] = useState('');

  const isCityAdmin = profile?.role === 'city_admin' || role === 'City Administrator';
  const matrix = getRolePermissionMatrix();

  const loadAuditLogs = useCallback(async () => {
    if (!supabase || !configured || !isCityAdmin) return;
    setAuditLoading(true);
    setAuditMessage('');
    const { data, error } = await supabase
      .from('audit_logs')
      .select('id,actor_id,entity_type,entity_id,action,details,created_at')
      .order('created_at', { ascending: false })
      .limit(25);

    if (error) {
      setAuditMessage('Audit trail query unavailable. Confirm City Administrator RLS permissions.');
      setAuditLogs([]);
    } else if (!data?.length) {
      setAuditLogs([]);
      setAuditMessage(
        'No audit log records recorded yet. Apply migration 20261214150000_citypulse_audit_logs_triggers.sql to enable automatic trigger logging.'
      );
    } else {
      setAuditLogs(data as AuditLogRow[]);
    }
    setAuditLoading(false);
  }, [configured, isCityAdmin]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  return (
    <>
      <PageHeading
        title="Workspace settings & governance"
        description="System operations, role permission boundaries, compliance exports, and immutable audit trail."
      >
        <Button variant="outline" size="sm" onClick={() => downloadAuditJson(issues, role, 'all')}>
          <FileJson />
          Export JSON audit
        </Button>
        <Button size="sm" onClick={() => exportExecutiveBrief(issues, role, 'all')}>
          <Printer />
          Executive brief
        </Button>
      </PageHeading>

      <section className="settings-section">
        <div>
          <h2>City workspace</h2>
          <p>Active municipal operating context and database connection.</p>
        </div>
        <div className="setting-rows">
          <div className="setting-row">
            <strong>City</strong>
            <span>Sahiwal, Punjab, Pakistan</span>
          </div>
          <div className="setting-row">
            <strong>Environment</strong>
            <span>{configured ? 'Live Supabase PostgreSQL + RLS' : 'Offline preview'}</span>
          </div>
          <div className="setting-row">
            <strong>Visible records in current scope</strong>
            <span>{issues.length} issue report(s) · {unreadNotificationCount} unread notification(s)</span>
          </div>
          <div className="setting-row">
            <strong>Data retention & privacy</strong>
            <span>Role-scoped via PostgreSQL RLS; private photo storage with signed access</span>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div>
          <h2>Signed-in account</h2>
          <p>Database-enforced identity and role assignment.</p>
        </div>
        <div className="setting-rows">
          <div className="setting-row">
            <strong>Name</strong>
            <span>{profile?.full_name || 'Not provided'}</span>
          </div>
          <div className="setting-row">
            <strong>Email</strong>
            <span>{user?.email || '—'}</span>
          </div>
          <div className="setting-row">
            <strong>Authorized role</strong>
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
              <ShieldCheck className="size-4" />
              {role}
            </span>
          </div>
        </div>
        <button className="text-sm text-primary font-semibold mt-4" onClick={() => void signOut()}>
          Sign out
        </button>
      </section>

      <section className="settings-section">
        <div>
          <h2>Connected services</h2>
          <p>Phase 2 platform subsystems and security posture.</p>
        </div>
        <div className="setting-rows">
          {[
            ['Authentication', 'Supabase Auth · JWT session + PostgreSQL RLS'],
            ['Database & photograph storage', 'Supabase PostgreSQL + private Storage bucket'],
            ['AI vision & text triage', 'Google Gemini Edge Functions · Free-tier advisory mode'],
            ['AI civic assistant', 'CityPulse Civic Assistant · RLS-scoped synthesis'],
            ['Notifications & realtime', 'Supabase Realtime + SECURITY DEFINER workflow triggers'],
            ['Geographic intelligence', 'OpenStreetMap tiles + Haversine spatial hotspot clustering'],
          ].map(([k, v]) => (
            <div className="setting-row" key={k}>
              <strong>{k}</strong>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 text-emerald-600" />
                {v}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div>
          <h2>Role permission matrix</h2>
          <p>Enforced server-side by PostgreSQL Row-Level Security policies across all 5 CityPulse roles.</p>
        </div>
        <div className="panel table-overflow">
          <table className="cp-sla-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>RLS Data Scope</th>
                <th>Authorized Capabilities</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.dbCode} className={row.role === role ? 'bg-primary/5' : ''}>
                  <td className="font-semibold">
                    {row.role} {row.role === role && <span className="text-[10px] text-primary">(You)</span>}
                  </td>
                  <td>{row.dataScope}</td>
                  <td>{row.capabilities}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="settings-section">
        <div>
          <h2>Immutable governance audit trail</h2>
          <p>System-recorded workflow transitions and work-order assignments (City Administrator scope only).</p>
        </div>
        {!isCityAdmin ? (
          <div className="setting-rows">
            <div className="setting-row">
              <strong className="inline-flex items-center gap-1.5">
                <Lock className="size-4 text-muted-foreground" />
                Restricted to City Administrators
              </strong>
              <span>Enforced by audit_logs_admin_read RLS policy</span>
            </div>
          </div>
        ) : (
          <div className="panel table-overflow">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <span className="text-xs text-muted-foreground">
                Showing latest {auditLogs.length} governance log event(s)
              </span>
              <Button variant="outline" size="sm" onClick={() => void loadAuditLogs()} disabled={auditLoading}>
                <RefreshCw className={auditLoading ? 'animate-spin' : ''} />
                Refresh logs
              </Button>
            </div>
            {auditLogs.length ? (
              <table className="cp-sla-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Entity</th>
                    <th>Action</th>
                    <th>Reference / Details</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="font-mono text-[11px]">#{log.id}</td>
                      <td className="capitalize">{log.entity_type}</td>
                      <td className="font-medium">{log.action.replaceAll('_', ' ')}</td>
                      <td className="text-xs text-muted-foreground">
                        {typeof log.details?.reference_code === 'string'
                          ? `${log.details.reference_code}`
                          : '—'}
                        {typeof log.details?.new_status === 'string'
                          ? ` → ${log.details.new_status}`
                          : ''}
                      </td>
                      <td>
                        {new Date(log.created_at).toLocaleString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-xs text-muted-foreground p-5">{auditMessage || 'No audit entries found.'}</p>
            )}
          </div>
        )}
      </section>
    </>
  );
}
