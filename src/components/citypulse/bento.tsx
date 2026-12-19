import { Link } from '@tanstack/react-router';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Issue } from '@/lib/citypulse/model';
import { ResolutionDonut, WeeklyBars } from './mini-viz';

const st = (i: Issue) => String(i.status);
const isDone = (i: Issue) => st(i) === 'Resolved' || st(i) === 'Verified Complete';
const sev = (i: Issue) => String(i.severity).toLowerCase();
const when = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
function rel(due: string) {
  const ms = new Date(due).getTime() - Date.now();
  const h = Math.round(Math.abs(ms) / 36e5);
  const t = h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
  return ms < 0 ? `${t} overdue` : `due in ${t}`;
}

export function BentoDashboard({ issues, userId, onSelect }: { issues: Issue[]; userId?: string | undefined; onSelect: (i: Issue) => void }) {
  const mine = issues.filter(i => userId && i.reporterId === userId);
  const weekAgo = Date.now() - 7 * 864e5;
  const newThisWeek = mine.filter(i => new Date(i.createdAt).getTime() > weekAgo).length;
  const done = issues.filter(isDone).length;
  const inProgress = issues.filter(i => st(i) === 'In Progress' || st(i) === 'Assigned').length;
  const withDue = issues.filter(i => i.dueAt);
  const onTime = withDue.filter(i => isDone(i) || new Date(i.dueAt as string).getTime() >= Date.now()).length;
  const sla = withDue.length ? Math.round((onTime / withDue.length) * 100) : null;

  const months = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (5 - k));
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleString('en', { month: 'short' }), reported: 0, resolved: 0 };
  });
  issues.forEach(i => {
    const d = new Date(i.createdAt);
    const m = months.find(x => x.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (m) { m.reported += 1; if (isDone(i)) m.resolved += 1; }
  });

  const active = issues.filter(i => !isDone(i));
  const dispatches = [
    ...active.filter(i => i.dueAt).sort((a, b) => new Date(a.dueAt as string).getTime() - new Date(b.dueAt as string).getTime()),
    ...active.filter(i => !i.dueAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  ].slice(0, 3);
  const recent = [...issues].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const depts = new Map<string, { open: number; total: number }>();
  issues.forEach(i => {
    const key = i.department || 'Unassigned';
    const e = depts.get(key) ?? { open: 0, total: 0 };
    e.total += 1; if (!isDone(i)) e.open += 1; depts.set(key, e);
  });
  const deptRows = [...depts.entries()].sort((a, b) => b[1].open - a[1].open).slice(0, 4);
  const maxOpen = Math.max(1, ...deptRows.map(d => d[1].open));

  return (
    <div className="bento">
      <section className="bento-card kpi">
        <div className="kpi-head"><span>My Reports</span></div>
        <div className="kpi-row">
          <div><div className="kpi-num">{mine.length}</div><span className="kpi-chip">+{newThisWeek} this week</span></div>
          <WeeklyBars issues={issues} {...(userId ? { userId } : {})} />
        </div>
      </section>
      <section className="bento-card kpi">
        <div className="kpi-head"><span>Resolution Rate</span></div>
        <div className="kpi-row">
          <div><div className="kpi-num">{issues.length ? Math.round((done / issues.length) * 100) : 0}%</div><small className="kpi-sub">{inProgress} in progress · {done} resolved</small></div>
          <ResolutionDonut done={done} total={issues.length} />
        </div>
      </section>
      <section className="bento-card kpi">
        <div className="kpi-head"><span>SLA Compliance</span>{sla !== null && <span className={`kpi-chip ${sla >= 80 ? '' : 'warn'}`}>{sla >= 80 ? 'On time' : 'At risk'}</span>}</div>
        <div className="kpi-num">{sla === null ? '—' : `${sla}%`}</div>
        <div className="sla-bar" role="img" aria-label={sla === null ? 'No deadlines set' : `${sla}% of deadlines met`}><i style={{ width: `${sla ?? 0}%` }} /></div>
        {sla === null && <small className="kpi-sub">No deadlines set yet</small>}
      </section>

      <section className="bento-card b-chart">
        <div className="b-head"><div><h2>Issue Trends</h2><small>Last 6 months in Sahiwal</small></div>
          <div className="b-legend"><span><i className="g" />Reported</span><span><i className="t" />Resolved</span></div></div>
        <div style={{ height: 230 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={months} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="bRep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#27524B" stopOpacity=".32" /><stop offset="1" stopColor="#27524B" stopOpacity=".02" /></linearGradient>
                <linearGradient id="bRes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C9A55C" stopOpacity=".4" /><stop offset="1" stopColor="#C9A55C" stopOpacity=".02" /></linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(39,82,75,.12)" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#5E7A73', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: '#5E7A73', fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Area type="monotone" dataKey="reported" name="Reported" stroke="#27524B" strokeWidth={2.5} fill="url(#bRep)" />
              <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#B8975E" strokeWidth={2.5} fill="url(#bRes)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bento-card b-disp">
        <div className="b-head"><h2>Active Dispatches &amp; Deadlines</h2></div>
        {dispatches.length === 0 && <small className="kpi-sub">Nothing active right now.</small>}
        {dispatches.map(i => (
          <button key={i.id} type="button" className="dispatch-row" onClick={() => onSelect(i)}>
            <span><strong>{i.id} · {i.location}</strong><small>{i.category} · {i.dueAt ? rel(i.dueAt) : st(i)}</small></span>
            <span className={`badge badge-${sev(i)}`}>{i.severity}</span>
          </button>
        ))}
        <Link to="/issues" className="b-link">View All</Link>
      </section>

      <section className="bento-card b-act">
        <div className="b-head"><h2>Recent Civic Activity</h2></div>
        {recent.length === 0 && <small className="kpi-sub">No activity yet.</small>}
        {recent.map(i => (
          <button key={i.id} type="button" className="dispatch-row" onClick={() => onSelect(i)}>
            <span className="act-line"><i className={isDone(i) ? 'done' : ''} /><span><strong>{i.id} · {i.title}</strong><small>{st(i)} · {i.location}</small></span></span>
            <small>{when(i.createdAt)}</small>
          </button>
        ))}
      </section>

      <section className="bento-card b-dept">
        <div className="b-head"><div><h2>Departments</h2><small>Open issues</small></div></div>
        {deptRows.length === 0 && <small className="kpi-sub">No department data yet.</small>}
        {deptRows.map(([name, v]) => (
          <div key={name} className="dept-row">
            <span><strong>{name}</strong><small>{v.open} open · {v.total} total</small></span>
            <div className="sla-bar"><i style={{ width: `${(v.open / maxOpen) * 100}%` }} /></div>
          </div>
        ))}
      </section>
    </div>
  );
}
