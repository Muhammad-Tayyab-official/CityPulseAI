import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, MapPin, Check, ImageIcon, Plus, ArrowRight, UploadCloud, ClipboardList, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  categories,
  statuses,
  advanceIssue,
  canAdvancePreview,
  nextStatus,
  stageOwnerFor,
  buildIssuesCsvExport,
  buildCivicAuditJsonBundle,
  buildExecutiveBriefHtml,
  type Issue,
  type Role,
  type TimeframeFilter,
} from '@/lib/citypulse/model';
import { useCity } from './store';

export function PageHeading({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1></div><div className="heading-actions">{children}</div></div>;
}
export function ReportButton() {
  return <Button asChild><Link to="/report"><Plus />Report an issue</Link></Button>;
}
export function SeverityBadge({ severity }: { severity: Issue['severity'] }) {
  return <span className={`badge badge-${severity.toLowerCase()}`}><span>●</span>{severity}</span>;
}
export function StatusBadge({ status }: { status: Issue['status'] }) {
  return (
    <span className={`badge badge-status badge-${status.toLowerCase().replaceAll(' ', '-')}`}>
      {status === 'Verified Complete' ? <Check className="size-2.5" /> : null}
      {status}
    </span>
  );
}

export function IssuesTable({
  issues,
  onSelect,
  compact,
  currentUserId,
  showOwnership = false,
}: {
  issues: Issue[];
  onSelect: (issue: Issue) => void;
  compact?: boolean;
  currentUserId?: string | undefined;
  showOwnership?: boolean;
}) {
  if (!issues.length) {
    return <div className="empty-state"><ClipboardList /><h2>No matching issues</h2><p>There are no reports matching these filters.</p></div>;
  }
  return (
    <div className="table-overflow">
      <table className="issues-table">
        <thead>
          <tr>
            <th>Issue</th>
            <th>Location</th>
            <th>Severity</th>
            <th>Status</th>
            {!compact && <th>Department</th>}
            <th>Reported</th>
            <th aria-label="Open report" />
          </tr>
        </thead>
        <tbody>
          {issues.map(issue => (
            <tr key={issue.id}>
              <td>
                <div className="issue-title-cell">
                  {issue.photo ? (
                    <img className="issue-thumb" src={issue.photo} alt={issue.category} loading="lazy" decoding="async" />
                  ) : (
                    <span className="issue-thumb"><ImageIcon className="size-4" /></span>
                  )}
                  <div>
                    <strong>{issue.title}</strong>
                    <small>
                      {issue.id} · {issue.category}
                      {showOwnership && currentUserId ? (
                        <> · <span className={`cp-owner-chip ${issue.reporterId === currentUserId ? 'mine' : 'community'}`}>{issue.reporterId === currentUserId ? 'My report' : 'Community'}</span></>
                      ) : null}
                    </small>
                  </div>
                </div>
              </td>
              <td><span className="location-text"><MapPin className="size-3" />{issue.location}</span></td>
              <td><SeverityBadge severity={issue.severity} /></td>
              <td><StatusBadge status={issue.status} /></td>
              {!compact && <td>{issue.department || 'Unassigned'}</td>}
              <td className="text-muted-foreground">
                {new Date(issue.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' })}
              </td>
              <td>
                <Button variant="ghost" size="icon" title={`Open ${issue.id}`} onClick={() => onSelect(issue)}>
                  <ArrowUpRight className="size-3.5" />
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadIssues(issues: Issue[]) {
  const dateTag = new Date().toISOString().slice(0, 10);
  const csv = '\uFEFF' + buildIssuesCsvExport(issues);
  triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `citypulse-sahiwal-issues-${dateTag}.csv`);
  toast.success(`Exported ${issues.length} report(s) to CSV.`);
}

export function downloadAuditJson(issues: Issue[], role: Role, timeframe: TimeframeFilter = 'all') {
  const dateTag = new Date().toISOString().slice(0, 10);
  const bundle = buildCivicAuditJsonBundle(issues, role, timeframe);
  triggerBlobDownload(
    new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' }),
    `citypulse-sahiwal-audit-${dateTag}.json`
  );
  toast.success(`Exported structured JSON audit bundle (${issues.length} records).`);
}

export function exportExecutiveBrief(issues: Issue[], role: Role, timeframe: TimeframeFilter = 'all') {
  const dateTag = new Date().toISOString().slice(0, 10);
  const html = buildExecutiveBriefHtml(issues, role, timeframe);
  const popup = window.open('', '_blank', 'noopener,noreferrer');
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => {
      try { popup.print(); } catch { /* user can print manually from preview */ }
    }, 250);
    toast.success('Opened print-ready Executive Civic Brief (choose Save as PDF in print dialog).');
    return;
  }
  triggerBlobDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `citypulse-sahiwal-brief-${dateTag}.html`);
  toast.success('Downloaded Executive Civic Brief HTML report.');
}

export function PhotoInput({
  value,
  onChange,
  label = 'Add a photograph',
  required = false,
}: {
  value?: string;
  onChange: (value: string) => void;
  label?: string;
  required?: boolean;
}) {
  return (
    <label className="upload-zone">
      {value ? (
        <img src={value} alt="Uploaded report photograph" loading="lazy" decoding="async" />
      ) : (
        <>
          <UploadCloud />
          <strong>{label}{required ? ' *' : ''}</strong>
          <span>Choose a photo or drop it here</span>
          <small>JPG, PNG or WebP · up to 10 MB</small>
        </>
      )}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label={label}
        onChange={e => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) { toast.error('Please choose a photo smaller than 10 MB.'); return; }
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast.error('Choose a JPG, PNG or WebP photograph.'); return; }
          const reader = new FileReader();
          reader.onload = () => { if (typeof reader.result === 'string') onChange(reader.result); };
          reader.readAsDataURL(file);
        }}
      />
    </label>
  );
}

export function IssueDetail({ issue, onClose }: { issue: Issue | undefined; onClose: () => void }) {
  const {
    issues,
    departments,
    updateIssue,
    deleteIssue,
    assignIssue,
    role,
    profile,
    user,
  } = useCity();

  const [note, setNote] = useState('');
  const [departmentId, setDepartmentId] = useState(profile?.department_id ?? '');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigning, setAssigning] = useState(false);


  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  const current = issues.find(i => i.id === issue?.id);
  const isRealCityAdmin = profile?.role === 'city_admin';
  const canDelete = isRealCityAdmin && role === 'City Administrator';
  const canAllocate = role === 'Department Administrator' || role === 'City Administrator';

  const deptOptions = role === 'Department Administrator' && profile?.department_id
    ? departments.filter(d => d.id === profile.department_id)
    : departments;


  useEffect(() => {
    if (!issue || !canAllocate) return;
    const issueDept = deptOptions.find(d => d.name === current?.department || d.id === current?.departmentId);
    setDepartmentId(issueDept?.id ?? profile?.department_id ?? deptOptions[0]?.id ?? '');
  }, [issue?.id, canAllocate, deptOptions.length, profile?.department_id, current?.department, current?.departmentId]);

  async function patch(values: Partial<Issue>) {
    if (current) {
      try {
        await updateIssue({ ...current, ...values });
        toast.success('Report updated.');
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Unable to update report.');
      }
    }
  }

  async function submitAssignment() {
    if (!current?.dbId || !departmentId) {
      toast.error('Choose a responsible department first.');
      return;
    }
    setAssigning(true);
    try {
      await assignIssue({
        issueId: current.dbId,
        departmentId,
        assignedTo: null,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
        ...(dueDate ? { dueAt: new Date(`${dueDate}T23:59:59`).toISOString() } : {}),
      });
      toast.success(`Issue assigned to ${departments.find(d => d.id === departmentId)?.name ?? 'department'}.`);
      setInstructions('');
      setDueDate('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to assign this issue.');
    } finally {
      setAssigning(false);
    }
  }

  async function confirmDelete() {
    if (!current) return;
    setDeleting(true);
    try {
      await deleteIssue(current, deleteReason);
      toast.success(`Report ${current.id} permanently deleted. Audit snapshot preserved.`);
      setDeleteDialogOpen(false);
      setDeleteReason('');
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to delete this report.');
    } finally {
      setDeleting(false);
    }
  }

  const next = current ? nextStatus(current.status) : undefined;
  const stageOwner = current ? stageOwnerFor(current.status) : '';

  return (
    <>
      <Dialog
        open={Boolean(issue)}
        onOpenChange={open => {
          if (!open) {
            setNote('');
            setDeleteDialogOpen(false);
            setDeleteReason('');
            onClose();
          }
        }}
      >
        <DialogContent className="max-w-2xl cp-detail-dialog">
          <DialogTitle>{current?.title ?? 'Issue details'}</DialogTitle>
          <DialogDescription>{current?.id} · {current?.location}</DialogDescription>
          {current && (
            <div className="detail-body">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={current.severity} />
                <StatusBadge status={current.status} />
                <span className="cp-stage-owner">Next step: {stageOwner}</span>
                {role === 'Citizen' && current.reporterId && user?.id && (
                  current.reporterId === user.id ? (
                    <span className="cp-owner-chip mine">Submitted by you</span>
                  ) : (
                    <span className="cp-owner-chip community">Community report · identity hidden</span>
                  )
                )}
              </div>

              {current.photo && (
                <img className="detail-photo" src={current.photo} alt="Before maintenance" loading="lazy" decoding="async" />
              )}

              <p className="text-sm text-muted-foreground leading-relaxed mt-3">{current.description}</p>

              <dl className="detail-grid">
                <div><dt>Category</dt><dd>{current.category}</dd></div>
                <div>
                  <dt>Coordinates</dt>
                  <dd>{Number.isFinite(current.lat) && Number.isFinite(current.lng) ? `${current.lat.toFixed(5)}, ${current.lng.toFixed(5)}` : 'Not provided'}</dd>
                </div>
                <div><dt>Responsible department</dt><dd>{current.department || 'Not assigned'}</dd></div>
              </dl>

              <div className="workflow">
                {statuses.map((s, index) => (
                  <div key={s} className={`workflow-step ${index <= statuses.indexOf(current.status) ? 'complete' : ''}`}>
                    <span>{index < statuses.indexOf(current.status) ? <Check className="size-3" /> : index + 1}</span>
                    {s}
                  </div>
                ))}
              </div>

              {canAllocate && (
                <section className="panel p-4 space-y-3 mt-4">
                  <div>
                    <h3 className="text-sm font-semibold">Assign to department</h3>
                    <p className="text-xs text-muted-foreground">
                      The responsible department manages the issue directly. No individual worker needs to be selected.
                    </p>
                  </div>
                  {current.status === 'Verified' || current.status === 'Assigned' ? (
                    <>
                      <div className="field">
                        <label htmlFor="assignment-department">Responsible department</label>
                        <select
                          id="assignment-department"
                          className="field-select"
                          value={departmentId}
                          disabled={role === 'Department Administrator'}
                          onChange={e => setDepartmentId(e.target.value)}
                        >
                          <option value="">Select department</option>
                          {deptOptions.map(d => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="assignment-instructions">Work instructions (optional)</label>
                        <textarea
                          id="assignment-instructions"
                          className="field-textarea"
                          placeholder="Describe the required repair or site visit…"
                          value={instructions}
                          onChange={e => setInstructions(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="assignment-due-date">Target completion date (optional)</label>
                        <input
                          id="assignment-due-date"
                          className="field-input"
                          type="date"
                          min={new Date().toISOString().slice(0, 10)}
                          value={dueDate}
                          onChange={e => setDueDate(e.target.value)}
                        />
                      </div>
                      <Button
                        className="w-full"
                        disabled={assigning || !departmentId || !current.dbId}
                        onClick={() => void submitAssignment()}
                      >
                        {assigning ? 'Assigning…' : current.status === 'Assigned' ? 'Update department assignment' : 'Assign to department'}
                      </Button>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      This report is currently {current.status.toLowerCase()}. Department assignment is available after verification.
                    </p>
                  )}
                </section>
              )}

              {role !== 'Citizen' && (
                <>
                  <div className="field mt-4">
                    <label htmlFor="maintenance-note">Inspection / maintenance note</label>
                    <textarea
                      id="maintenance-note"
                      className="field-textarea"
                      placeholder="Record inspection findings or completed work…"
                      value={note}
                      onChange={e => setNote(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="self-end"
                      disabled={!note.trim()}
                      onClick={() => { void patch({ notes: [...current.notes, note.trim()] }); setNote(''); }}
                    >
                      Add note
                    </Button>
                  </div>
                  <PhotoInput
                    {...(current.afterPhoto ? { value: current.afterPhoto } : {})}
                    onChange={afterPhoto => patch({ afterPhoto })}
                    label="Upload completion photograph"
                  />
                </>
              )}

              {current.afterPhoto && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold">After maintenance</h3>
                  <img className="detail-photo" src={current.afterPhoto} alt="After maintenance" loading="lazy" decoding="async" />
                </div>
              )}

              <div className="mt-4">
                {current.notes.map((n, index) => (
                  <p key={`${index}-${n}`} className="maintenance-note">{n}</p>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 mt-5 pt-3 border-t border-white/10">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{role}</span>
                  {canDelete && (
                    <button
                      type="button"
                      className="cp-danger-btn"
                      onClick={() => setDeleteDialogOpen(true)}
                    >
                      <Trash2 className="size-3.5" />
                      Delete report
                    </button>
                  )}
                </div>

                {next && !(canAllocate && current.status === 'Verified') ? (
                  <Button
                    disabled={!canAdvancePreview(role, current.status)}
                    {...(!canAdvancePreview(role, current.status) ? { title: `Owned by ${stageOwner}` } : {})}
                    onClick={async () => {
                      try {
                        await updateIssue(advanceIssue(current, role));
                        toast.success(`Report moved to ${next}.`);
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : 'Unable to update report');
                      }
                    }}
                  >
                    Move to {next}
                    <ArrowRight />
                  </Button>
                ) : current.status === 'Verified Complete' ? (
                  <span className="text-success text-xs flex gap-2 items-center">
                    <Check className="size-4" />
                    Verified complete
                  </span>
                ) : null}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete {current?.id}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the report, attached photographs, work orders, and AI analyses from Supabase. An immutable deletion snapshot stays in the City Administrator audit log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="field">
            <label htmlFor="delete-reason">Audit reason (optional)</label>
            <textarea
              id="delete-reason"
              className="field-textarea"
              placeholder="e.g. Duplicate submission or invalid spam report…"
              value={deleteReason}
              onChange={e => setDeleteReason(e.target.value)}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={e => {
                e.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? 'Deleting…' : 'Delete permanently'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function Filters({
  category,
  setCategory,
  severity,
  setSeverity,
}: {
  category: string;
  setCategory: (s: string) => void;
  severity: string;
  setSeverity: (s: string) => void;
}) {
  return (
    <>
      <select className="field-select" aria-label="Filter category" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="all">All categories</option>
        {categories.map(c => <option key={c}>{c}</option>)}
      </select>
      <select className="field-select" aria-label="Filter severity" value={severity} onChange={e => setSeverity(e.target.value)}>
        <option value="all">All severities</option>
        {['High', 'Medium', 'Low'].map(s => <option key={s}>{s}</option>)}
      </select>
    </>
  );
}
