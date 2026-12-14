import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell, BarChart, Bar } from 'recharts';
import { categories, summary, type Issue } from '@/lib/citypulse/model';

const palette = ['var(--primary)', 'var(--cyan)', 'var(--warning)', 'var(--violet)', 'var(--success)', 'var(--muted-foreground)'];

export function TrendChart({ issues, large = false }: { issues: Issue[]; large?: boolean }) {
  // Build dynamic 6-month chronological buckets anchored to the latest report month (or current month)
  const validTimestamps = issues
    .map((x) => Date.parse(x.createdAt))
    .filter((ts) => !Number.isNaN(ts));
  const anchorDate = validTimestamps.length ? new Date(Math.max(...validTimestamps)) : new Date();
  const anchorYear = anchorDate.getUTCFullYear();
  const anchorMonth = anchorDate.getUTCMonth();

  const monthly = Array.from({ length: 6 }, (_, idx) => {
    const offset = idx - 5;
    const bucketDate = new Date(Date.UTC(anchorYear, anchorMonth + offset, 1));
    const y = bucketDate.getUTCFullYear();
    const m = bucketDate.getUTCMonth();
    const label = bucketDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    const reports = issues.filter((x) => {
      const d = new Date(x.createdAt);
      return !Number.isNaN(d.getTime()) && d.getUTCFullYear() === y && d.getUTCMonth() === m;
    });
    return {
      month: label,
      Reported: reports.length,
      Resolved: summary(reports).resolved,
    };
  });

  return (
    <div className={`chart-wrap ${large ? 'large-chart' : ''}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={monthly} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="reportedFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.12} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="resolvedFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--cyan)" stopOpacity={0.08} />
              <stop offset="100%" stopColor="var(--cyan)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} dy={8} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} allowDecimals={false} />
          <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }} />
          <Area type="monotone" dataKey="Reported" stroke="var(--primary)" strokeWidth={2.5} fill="url(#reportedFill)" activeDot={{ r: 4 }} />
          <Area type="monotone" dataKey="Resolved" stroke="var(--cyan)" strokeWidth={2.5} fill="url(#resolvedFill)" activeDot={{ r: 4 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryChart({ issues }: { issues: Issue[] }) {
  const data = categories.map((category) => ({
    name: category,
    value: issues.filter((i) => i.category === category).length,
  }));
  return (
    <div className="donut-layout">
      <div className="donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius="72%" outerRadius="93%" paddingAngle={3} stroke="none" startAngle={90} endAngle={-270}>
              {data.map((d, i) => (
                <Cell key={d.name} fill={palette[i]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <strong>{issues.length}</strong>
          <span>Total issues</span>
        </div>
      </div>
      <div className="category-legend">
        {data.map((d, i) => (
          <div key={d.name}>
            <i className={`legend-dot category-${i}`} />
            <span>{d.name.replace(' accumulation', '').replace(' failure', 's').replace('Infrastructure damage', 'Other damage')}</span>
            <strong>{issues.length ? Math.round((d.value / issues.length) * 100) : 0}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DepartmentChart({ issues }: { issues: Issue[] }) {
  const data = ['Public Works', 'Sanitation', 'Electrical Services', 'Water & Sewerage'].map((department) => {
    const reports = issues.filter((i) => i.department === department);
    return {
      department: department.replace('Electrical Services', 'Electrical').replace('Water & Sewerage', 'Water & sewer'),
      reported: reports.length,
      resolved: summary(reports).resolved,
    };
  });
  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 4" />
          <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} allowDecimals={false} />
          <YAxis type="category" dataKey="department" width={82} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 9 }} />
          <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 11 }} />
          <Bar dataKey="reported" name="Reported" fill="var(--primary)" radius={[0, 3, 3, 0]} barSize={10} />
          <Bar dataKey="resolved" name="Resolved" fill="var(--cyan)" radius={[0, 3, 3, 0]} barSize={10} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
