import { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  FileJson,
  Printer,
  CheckCircle2,
  Save,
  KeyRound,
  LogOut,
  BellRing,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useCity } from './store';
import { AdminAccounts } from './admin-accounts';
import { getRolePermissionMatrix, SAHIWAL_NEIGHBOURHOODS } from '@/lib/citypulse/model';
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
  const {
    role,
    profile,
    user,
    signOut,
    updateProfile,
    changePassword,
    notificationPrefs,
    updateNotificationPreferences,
    issues,
    unreadNotificationCount,
    configured,
  } = useCity();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [neighbourhood, setNeighbourhood] = useState(profile?.neighbourhood ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditMessage, setAuditMessage] = useState('');

  useEffect(() => {
    setFullName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
    setNeighbourhood(profile?.neighbourhood ?? '');
  }, [profile?.full_name, profile?.phone, profile?.neighbourhood]);

  const isCityAdmin = profile?.role === 'city_admin';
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
      setAuditMessage('No audit log records recorded yet.');
    } else {
      setAuditLogs(data as AuditLogRow[]);
    }
    setAuditLoading(false);
  }, [configured, isCityAdmin]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  async function handleProfileSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({ fullName, phone, neighbourhood });
      toast.success('Profile updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update password.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handlePrefToggle(key: 'statusUpdates' | 'slaAlerts', checked: boolean) {
    const next = { ...notificationPrefs, [key]: checked };
    try {
      await updateNotificationPreferences(next);
      toast.success('Notification preferences saved.');
    } catch {
      toast.error('Could not save notification preferences.');
    }
  }

  return (
    <>
      <PageHeading
        title="Workspace settings"
        description="Manage your Sahiwal profile, account security, notification preferences, and workspace governance."
      >
        {isCityAdmin && (
          <>
            <Button variant="outline" size="sm" onClick={() => downloadAuditJson(issues, role, 'all')}>
              <FileJson />
              Export JSON audit
            </Button>
            <Button size="sm" onClick={() => exportExecutiveBrief(issues, role, 'all')}>
              <Printer />
              Executive brief
            </Button>
          </>
        )}
      </PageHeading>

      {profile?.role === 'city_admin' && <AdminAccounts />}

      <section className="settings-section">
        <div>
          <h2>Profile management</h2>
          <p>Update your personal contact details and Sahiwal neighbourhood.</p>
        </div>
        <form className="panel p-6 space-y-4" onSubmit={handleProfileSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="field">
              <label htmlFor="settings-email">Email address (read-only)</label>
              <input
                id="settings-email"
                className="field-input cp-field-readonly cursor-not-allowed"
                value={user?.email ?? ''}
                readOnly
                disabled
              />
            </div>
            <div className="field">
              <label>Assigned role</label>
              <div className="field-input cp-field-readonly flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <ShieldCheck className="size-4" />
                  {role}
                </span>
                <span className="text-xs text-muted-foreground">Verified</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="field">
              <label htmlFor="settings-full-name">Full name</label>
              <input
                id="settings-full-name"
                className="field-input"
                placeholder="e.g. Laiba Ansari"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="settings-phone">Phone number</label>
              <input
                id="settings-phone"
                className="field-input"
                type="tel"
                placeholder="+92 300 1234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="settings-neighbourhood">Sahiwal neighbourhood / area</label>
              <select
                id="settings-neighbourhood"
                className="field-select w-full"
                value={neighbourhood}
                onChange={(e) => setNeighbourhood(e.target.value)}
              >
                <option value="">Select neighbourhood…</option>
                {SAHIWAL_NEIGHBOURHOODS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
              <UserCheck className="size-3.5 text-primary" />
              Sahiwal, Punjab, Pakistan
            </span>
            <Button type="submit" disabled={savingProfile}>
              <Save className="size-4" />
              {savingProfile ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </form>
      </section>

      <section className="settings-section">
        <div>
          <h2>Security</h2>
          <p>Update your account password or end your active session.</p>
        </div>
        <div className="panel p-6 space-y-5">
          <form className="space-y-4" onSubmit={handlePasswordSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="field">
                <label htmlFor="settings-new-password">New password</label>
                <input
                  id="settings-new-password"
                  className="field-input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="settings-confirm-password">Confirm password</label>
                <input
                  id="settings-confirm-password"
                  className="field-input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Button type="submit" variant="outline" disabled={savingPassword}>
                <KeyRound className="size-4" />
                {savingPassword ? 'Updating password…' : 'Change password'}
              </Button>
              <Button type="button" variant="ghost" className="cp-text-danger hover:opacity-85" onClick={() => void signOut()}>
                <LogOut className="size-4" />
                Sign out
              </Button>
            </div>
          </form>
        </div>
      </section>

      <section className="settings-section">
        <div>
          <h2>Notification preferences</h2>
          <p>Choose which live updates appear in your workspace notification center.</p>
        </div>
        <div className="setting-rows">
          <div className="setting-row">
            <div className="space-y-0.5">
              <strong className="inline-flex items-center gap-1.5">
                <BellRing className="size-3.5 text-primary" />
                Issue status updates
              </strong>
              <p className="text-xs text-muted-foreground">
                Receive notifications when reported issues are verified, assigned, or resolved.
              </p>
            </div>
            <Switch
              aria-label="Issue status updates"
              checked={notificationPrefs.statusUpdates}
              onCheckedChange={(checked) => void handlePrefToggle('statusUpdates', checked)}
            />
          </div>
          <div className="setting-row">
            <div className="space-y-0.5">
              <strong>SLA &amp; workflow alerts</strong>
              <p className="text-xs text-muted-foreground">
                Receive deadline reminders and escalation alerts for active maintenance tasks.
              </p>
            </div>
            <Switch
              aria-label="SLA & workflow alerts"
              checked={notificationPrefs.slaAlerts}
              onCheckedChange={(checked) => void handlePrefToggle('slaAlerts', checked)}
            />
          </div>
        </div>
      </section>

      <section className="settings-section">
        <div>
          <h2>Connected services</h2>
          <p>Services this workspace is connected to.</p>
        </div>
        <div className="setting-rows">
          {[
            ['City workspace', `Sahiwal, Punjab, Pakistan · ${issues.length} visible report(s) · ${unreadNotificationCount} unread`],
            ['Authentication & security', 'Supabase Auth · JWT session + PostgreSQL RLS'],
            ['Database & photograph storage', 'Supabase PostgreSQL + private Storage bucket'],
            ['AI vision & text triage', 'Google Gemini Edge Functions · Advisory mode'],
            ['AI civic assistant', 'CityPulse Civic Assistant · Role-scoped synthesis'],
            ['Geographic intelligence', 'OpenStreetMap tiles + Haversine spatial hotspot clustering'],
          ].map(([k, v]) => (
            <div className="setting-row" key={k}>
              <strong>{k}</strong>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-3.5 cp-text-success" />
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
                    {row.role} {row.role === role && <span className="text-xs text-primary font-semibold">(You)</span>}
                  </td>
                  <td>{row.dataScope}</td>
                  <td>{row.capabilities}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {isCityAdmin && (
        <section className="settings-section">
          <div>
            <h2>Immutable governance audit trail</h2>
            <p>System-recorded workflow transitions and work-order assignments (City Administrator scope only).</p>
          </div>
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
        </section>
      )}
    </>
  );
}
