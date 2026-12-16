import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, MapPin, Check, ImageIcon, Plus, ArrowRight, UploadCloud, ClipboardList } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { categories, statuses, advanceIssue, canAdvancePreview, nextStatus, buildIssuesCsvExport, buildCivicAuditJsonBundle, buildExecutiveBriefHtml, type Issue, type Role, type TimeframeFilter } from '@/lib/citypulse/model';
import { useCity } from './store';
import { supabase } from '@/lib/supabase';
export function PageHeading({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) { return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div><div className="heading-actions">{children}</div></div>; }
export function ReportButton() { return <Button asChild><Link to="/report"><Plus />Report an issue</Link></Button>; }
export function SeverityBadge({ severity }: { severity: Issue['severity'] }) { return <span className={`badge badge-${severity.toLowerCase()}`}><span>●</span>{severity}</span>; }
export function StatusBadge({ status }: { status: Issue['status'] }) { return <span className={`badge badge-status badge-${status.toLowerCase().replaceAll(' ','-')}`}>{status === 'Verified Complete' ? <Check className="size-2.5" /> : null}{status}</span>; }
export function IssuesTable({ issues, onSelect, compact }: { issues: Issue[]; onSelect: (issue: Issue) => void; compact?: boolean }) {
  if (!issues.length) return <div className="empty-state"><ClipboardList /><h2>No matching issues</h2><p>There are no reports matching these filters.</p></div>;
  return <div className="table-overflow"><table className="issues-table"><thead><tr><th>Issue</th><th>Location</th><th>Severity</th><th>Status</th>{!compact && <th>Department</th>}<th>Reported</th><th aria-label="Open report" /></tr></thead><tbody>{issues.map(issue => <tr key={issue.id}><td><div className="issue-title-cell">{issue.photo ? <img className="issue-thumb" src={issue.photo} alt={issue.category} /> : <span className="issue-thumb"><ImageIcon className="size-4" /></span>}<div><strong>{issue.title}</strong><small>{issue.id} · {issue.category}</small></div></div></td><td><span className="location-text"><MapPin className="size-3" />{issue.location}</span></td><td><SeverityBadge severity={issue.severity} /></td><td><StatusBadge status={issue.status} /></td>{!compact && <td>{issue.department || 'Unassigned'}</td>}<td className="text-muted-foreground">{new Date(issue.createdAt).toLocaleDateString('en-GB',{day:'2-digit',month:'short',timeZone:'UTC'})}</td><td><Button variant="ghost" size="icon" title={`Open ${issue.id}`} onClick={() => onSelect(issue)}><ArrowUpRight className="size-3.5" /></Button></td></tr>)}</tbody></table></div>;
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
export function PhotoInput({ value, onChange, label='Add a photograph', required=false }: { value?: string; onChange: (value: string) => void; label?: string; required?: boolean }) {
  return <label className="upload-zone">{value ? <img src={value} alt="Uploaded report photograph" /> : <><UploadCloud /><strong>{label}{required ? ' *' : ''}</strong><span>Choose a photo or drop it here</span><small>JPG, PNG or WebP · up to 10 MB</small></>}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={label} onChange={e => { const file = e.target.files?.[0]; if (!file) return; if (file.size>10*1024*1024) { toast.error('Please choose a photo smaller than 10 MB.'); return; } if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { toast.error('Choose a JPG, PNG or WebP photograph.'); return; } const reader = new FileReader(); reader.onload = () => { if (typeof reader.result === 'string') onChange(reader.result); }; reader.readAsDataURL(file); }} /></label>;
}
export function IssueDetail({ issue, onClose }: { issue: Issue | undefined; onClose: () => void }) {
  const { issues, updateIssue, assignIssue, role, profile } = useCity();
  const [note,setNote] = useState('');
  const [departments,setDepartments] = useState<{id:string;name:string}[]>([]);
  const [workers,setWorkers] = useState<{id:string;full_name:string|null}[]>([]);
  const [departmentId,setDepartmentId] = useState(profile?.department_id ?? '');
  const [workerId,setWorkerId] = useState('');
  const [instructions,setInstructions] = useState('');
  const [dueDate,setDueDate] = useState('');
  const [loadingStaff,setLoadingStaff] = useState(false);
  const [assigning,setAssigning] = useState(false);
  const current = issues.find(i => i.id === issue?.id);
  const canAllocate = role === 'Department Administrator' || role === 'City Administrator';

  useEffect(() => {
    if (!issue || !canAllocate || !supabase) return;
    let active = true;
    async function loadDepartments() {
      if (role === 'Department Administrator' && !profile?.department_id) {
        setDepartments([]); setDepartmentId('');
        return;
      }
      const query = supabase!.from('departments').select('id,name').eq('is_active',true).order('name');
      const { data, error } = role === 'Department Administrator'
        ? await query.eq('id',profile!.department_id!)
        : await query;
      if (!active) return;
      if (error) { toast.error(`Could not load departments: ${error.message}`); return; }
      const options = (data ?? []) as {id:string;name:string}[];
      setDepartments(options);
      const issueDepartment = options.find(d => d.name === current?.department);
      setDepartmentId(issueDepartment?.id ?? profile?.department_id ?? options[0]?.id ?? '');
    }
    void loadDepartments();
    return () => { active = false; };
  }, [issue?.id, canAllocate, role, profile?.department_id, current?.department]);

  useEffect(() => {
    if (!issue || !canAllocate || !supabase || !departmentId) { setWorkers([]); setWorkerId(''); return; }
    let active = true;
    async function loadWorkers() {
      setLoadingStaff(true);
      const { data, error } = await supabase!.from('profiles')
        .select('id,full_name').eq('role','maintenance_worker').eq('department_id',departmentId)
        .order('full_name',{ascending:true});
      if (!active) return;
      setLoadingStaff(false);
      if (error) { toast.error(`Could not load maintenance staff: ${error.message}`); setWorkers([]); return; }
      const options = (data ?? []) as {id:string;full_name:string|null}[];
      setWorkers(options);
      setWorkerId(options.length === 1 ? options[0]!.id : '');
    }
    void loadWorkers();
    return () => { active = false; };
  }, [issue?.id, canAllocate, departmentId]);

  async function patch(values: Partial<Issue>) {
    if (current) {
      try { await updateIssue({ ...current, ...values }); toast.success("Report updated."); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Unable to update report."); }
    }
  }

  async function submitAssignment() {
    if (!current?.dbId || !departmentId || !workerId) {
      toast.error('Choose a department and an available maintenance worker first.');
      return;
    }
    setAssigning(true);
    try {
      await assignIssue({
        issueId: current.dbId,
        departmentId,
        assignedTo: workerId,
        ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
        ...(dueDate ? { dueAt: new Date(`${dueDate}T23:59:59`).toISOString() } : {}),
      });
      const worker = workers.find(w => w.id === workerId);
      toast.success(`Issue assigned to ${worker?.full_name?.trim() || 'the selected maintenance worker'}.`);
      setInstructions(''); setDueDate('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to assign this issue.');
    } finally { setAssigning(false); }
  }

  return <Dialog open={Boolean(issue)} onOpenChange={open => { if (!open) {setNote(''); onClose();} }}><DialogContent className="max-w-2xl"><DialogTitle>{current?.title ?? 'Issue details'}</DialogTitle><DialogDescription>{current?.id} · {current?.location}</DialogDescription>{current && <div className="detail-body"><div className="flex gap-2"><SeverityBadge severity={current.severity} /><StatusBadge status={current.status} /></div>{current.photo && <img className="detail-photo" src={current.photo} alt="Before maintenance" />}<p className="text-sm text-muted-foreground leading-relaxed mt-3">{current.description}</p><dl className="detail-grid"><div><dt>Category</dt><dd>{current.category}</dd></div><div><dt>Coordinates</dt><dd>{Number.isFinite(current.lat) && Number.isFinite(current.lng) ? `${current.lat.toFixed(5)}, ${current.lng.toFixed(5)}` : 'Not provided'}</dd></div><div><dt>Department</dt><dd>{current.department || 'Not assigned'}</dd></div><div><dt>Assigned worker</dt><dd>{current.assignee || 'Not assigned'}</dd></div></dl><div className="workflow">{statuses.map((s,index) => <div key={s} className={`workflow-step ${index<=statuses.indexOf(current.status) ? 'complete' : ''}`}><span>{index<statuses.indexOf(current.status) ? <Check className="size-3" /> : index+1}</span>{s}</div>)}</div>
    {canAllocate && <section className="panel p-4 space-y-3">
      <div><h3 className="text-sm font-semibold">Assign maintenance work</h3><p className="text-xs text-muted-foreground">Only verified reports can be assigned. The selected worker must belong to the chosen department.</p></div>
      {current.status === 'Verified' || current.status === 'Assigned' ? <>
        <div className="field"><label htmlFor="assignment-department">Responsible department</label><select id="assignment-department" className="field-select" value={departmentId} disabled={role === 'Department Administrator'} onChange={e => {setDepartmentId(e.target.value);setWorkerId('');}}><option value="">Select department</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>{role === 'Department Administrator' && <p className="text-[10px] text-muted-foreground">Department access is restricted to your assigned department.</p>}</div>
        <div className="field"><label htmlFor="assignment-worker">Maintenance worker</label><select id="assignment-worker" className="field-select" value={workerId} onChange={e=>setWorkerId(e.target.value)} disabled={!departmentId || loadingStaff || workers.length===0}><option value="">{loadingStaff ? 'Loading staff…' : workers.length ? 'Select a worker' : 'No maintenance workers in this department'}</option>{workers.map(w=><option key={w.id} value={w.id}>{w.full_name?.trim() || `Maintenance worker · ${w.id.slice(0,8)}`}</option>)}</select>{!loadingStaff && departmentId && workers.length===0 && <p className="text-[10px] text-muted-foreground">No worker profile is currently provisioned for this department. CityPulse will not invent staff accounts.</p>}</div>
        <div className="field"><label htmlFor="assignment-instructions">Work instructions (optional)</label><textarea id="assignment-instructions" className="field-textarea" placeholder="Describe the required repair or site visit…" value={instructions} onChange={e=>setInstructions(e.target.value)} /></div>
        <div className="field"><label htmlFor="assignment-due-date">Target completion date (optional)</label><input id="assignment-due-date" className="field-input" type="date" min={new Date().toISOString().slice(0,10)} value={dueDate} onChange={e=>setDueDate(e.target.value)} /></div>
        <Button className="w-full" disabled={assigning || loadingStaff || !departmentId || !workerId || !current.dbId} onClick={()=>void submitAssignment()}>{assigning ? 'Assigning…' : current.status === 'Assigned' ? 'Reassign work order' : 'Assign work order'}</Button>
      </> : <p className="text-xs text-muted-foreground">This report is currently {current.status.toLowerCase()}. Move it through verification before assigning maintenance work.</p>}
    </section>}
    {role !== 'Citizen' && <><div className="field"><label htmlFor="maintenance-note">Maintenance note</label><textarea id="maintenance-note" className="field-textarea" placeholder="Record inspection findings or completed work…" value={note} onChange={e => setNote(e.target.value)} /><Button variant="outline" size="sm" className="self-end" disabled={!note.trim()} onClick={() => { void patch({notes:[...current.notes,note.trim()]}); setNote(''); }}>Add note</Button></div><PhotoInput {...(current.afterPhoto ? {value:current.afterPhoto} : {})} onChange={afterPhoto => patch({afterPhoto})} label="Upload completion photograph" /></>}
    {current.afterPhoto && <div className="mt-4"><h3 className="text-xs font-semibold">After maintenance</h3><img className="detail-photo" src={current.afterPhoto} alt="After maintenance" /></div>}<div className="mt-4">{current.notes.map((n,index) => <p key={`${index}-${n}`} className="maintenance-note">{n}</p>)}</div><div className="flex items-center justify-between gap-3 mt-5"><span className="text-[10px] text-muted-foreground">{role} · authorized role</span>{nextStatus(current.status) && !(canAllocate && current.status === 'Verified') ? <Button disabled={!canAdvancePreview(role,current.status)} onClick={async () => { try { await updateIssue(advanceIssue(current,role)); toast.success(`Report moved to ${nextStatus(current.status)}.`); } catch(error) { toast.error(error instanceof Error ? error.message : 'Unable to update report'); } }}>Move to {nextStatus(current.status)}<ArrowRight /></Button> : current.status === 'Verified Complete' ? <span className="text-success text-xs flex gap-2 items-center"><Check className="size-4" />Verified complete</span> : null}</div></div>}</DialogContent></Dialog>;
}
export function Filters({ category, setCategory, severity, setSeverity }: { category:string; setCategory:(s:string)=>void; severity:string; setSeverity:(s:string)=>void }) { return <><select className="field-select" aria-label="Filter category" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select><select className="field-select" aria-label="Filter severity" value={severity} onChange={e=>setSeverity(e.target.value)}><option value="all">All severities</option>{['High','Medium','Low'].map(s=><option key={s}>{s}</option>)}</select></>; }
