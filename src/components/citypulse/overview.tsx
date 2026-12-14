import { ClipboardList, ShieldCheck, Wrench, CircleCheck, ArrowUpRight } from 'lucide-react';
import { summary, type Issue } from '@/lib/citypulse/model';
import { RoleDashboard } from './role-dashboard';

export function Stats({ issues }: { issues: Issue[] }) {
  const s = summary(issues);
  const stats = [
    { label: 'Total reported issues', value: s.total, icon: ClipboardList, tone: 'blue', foot: 'Database-visible reports' },
    { label: 'Verified issues', value: s.verified, icon: ShieldCheck, tone: 'cyan', foot: 'Passed human verification' },
    { label: 'Pending maintenance', value: s.pending, icon: Wrench, tone: 'amber', foot: 'Awaiting or undergoing repair' },
    { label: 'Resolved issues', value: s.resolved, icon: CircleCheck, tone: 'green', foot: `${Math.round(s.resolved / (s.total || 1) * 100)}% resolution rate` },
  ];
  return <div className="stats-grid">{stats.map(item => <div className="stat-card" key={item.label}><div className="stat-top"><span>{item.label}</span><span className={`stat-icon tone-${item.tone}`}><item.icon className="size-4" /></span></div><div className="stat-number">{item.value.toLocaleString()}</div><div className="stat-foot">{item.tone === 'green' && <ArrowUpRight className="text-success" />}<span>{item.foot}</span></div></div>)}</div>;
}

export function OverviewPage() { return <RoleDashboard />; }
