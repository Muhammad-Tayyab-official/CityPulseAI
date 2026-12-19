import type { Issue } from '@/lib/citypulse/model';

/** Reports the signed-in citizen filed in each of the last 6 weeks (oldest on the left). */
export function WeeklyBars({ issues, userId }: { issues: Issue[]; userId?: string }) {
  const week = 7 * 86_400_000;
  const now = Date.now();
  const counts = [0, 0, 0, 0, 0, 0];
  issues.forEach(i => {
    if (!userId || i.reporterId !== userId) return;
    const age = Math.floor((now - new Date(i.createdAt).getTime()) / week);
    if (age >= 0 && age < 6) counts[5 - age] += 1;
  });
  const max = Math.max(1, ...counts);
  return (
    <div className="mini-bars" role="img" aria-label={`Your reports per week over the last 6 weeks: ${counts.join(', ')}`}>
      {counts.map((c, i) => <i key={i} title={`${c} report${c === 1 ? '' : 's'}`} style={{ height: `${16 + (c / max) * 84}%` }} />)}
    </div>
  );
}

/** Share of the citizen's own reports that are resolved. */
export function ResolutionDonut({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const c = 2 * Math.PI * 26;
  return (
    <svg className="donut" viewBox="0 0 64 64" role="img" aria-label={`${pct}% of your reports are resolved`}>
      <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(39,82,75,.13)" strokeWidth="8" />
      <circle cx="32" cy="32" r="26" fill="none" stroke="#27524B" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} transform="rotate(-90 32 32)" />
      <text x="32" y="36.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#17332E">{pct}%</text>
    </svg>
  );
}
