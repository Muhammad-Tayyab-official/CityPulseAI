import { useMemo, useState } from 'react';
import { Search, Download, ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { statuses, type Issue } from '@/lib/citypulse/model';
import { useCity } from './store';
import { PageHeading, ReportButton, Filters, IssuesTable, IssueDetail, downloadIssues, downloadAuditJson } from './shared';

export function IssuesPage() {
  const { issues, role, user, search, setSearch } = useCity();
  const [scope, setScope] = useState<'all' | 'mine' | 'community'>('all');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<Issue>();
  const [page, setPage] = useState(0);

  const isCitizen = role === 'Citizen';
  const myCount = useMemo(
    () => (user?.id ? issues.filter((i) => i.reporterId === user.id).length : 0),
    [issues, user?.id]
  );
  const othersCount = Math.max(0, issues.length - myCount);

  const filtered = useMemo(() => {
    return issues.filter((i) => {
      if (isCitizen && scope === 'mine' && i.reporterId !== user?.id) return false;
      if (isCitizen && scope === 'community' && i.reporterId === user?.id) return false;
      if (category !== 'all' && i.category !== category) return false;
      if (severity !== 'all' && i.severity !== severity) return false;
      if (status !== 'all' && i.status !== status) return false;
      return `${i.title} ${i.id} ${i.location}`.toLowerCase().includes(search.toLowerCase());
    });
  }, [issues, isCitizen, scope, user?.id, category, severity, status, search]);

  const maxPage = Math.max(0, Math.ceil(filtered.length / 10) - 1);
  const current = Math.min(page, maxPage);

  return (
    <>
      <PageHeading
        title={isCitizen ? 'Reports & community' : 'Issue reports'}
        description={
          isCitizen
            ? 'View your submitted reports alongside anonymized community reports across Sahiwal.'
            : 'All reports with their status and assigned department.'
        }
      >
        <Button variant="outline" onClick={() => downloadIssues(filtered)}>
          <Download />
          Export CSV
        </Button>
        <Button variant="outline" onClick={() => downloadAuditJson(filtered, role, 'all')}>
          JSON
        </Button>
        <ReportButton />
      </PageHeading>

      {isCitizen && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="cp-layer-switch" role="tablist" aria-label="Report visibility scope">
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all'}
              className={`cp-layer-btn ${scope === 'all' ? 'active' : ''}`}
              onClick={() => { setScope('all'); setPage(0); }}
            >
              All reports ({issues.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'mine'}
              className={`cp-layer-btn ${scope === 'mine' ? 'active' : ''}`}
              onClick={() => { setScope('mine'); setPage(0); }}
            >
              My reports ({myCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'community'}
              className={`cp-layer-btn ${scope === 'community' ? 'active' : ''}`}
              onClick={() => { setScope('community'); setPage(0); }}
            >
              Other citizens ({othersCount})
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-primary" />
            Reporter identities are hidden for privacy
          </span>
        </div>
      )}

      <div className="filter-bar">
        <label className="filter-search">
          <Search className="size-4" />
          <input
            className="field-input"
            aria-label="Search reports"
            placeholder="Search report ID, issue or location…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
        </label>
        <Filters
          category={category}
          setCategory={(s) => { setCategory(s); setPage(0); }}
          severity={severity}
          setSeverity={(s) => { setSeverity(s); setPage(0); }}
        />
        <select
          className="field-select"
          aria-label="Filter status"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(0); }}
        >
          <option value="all">All statuses</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      <section className="panel">
        <IssuesTable
          issues={filtered.slice(current * 10, current * 10 + 10)}
          onSelect={setSelected}
          {...(user?.id ? { currentUserId: user.id } : {})}
          showOwnership={isCitizen}
        />
        <div className="table-bottom">
          <span>
            {filtered.length} report{filtered.length === 1 ? '' : 's'} · Page {current + 1} of {maxPage + 1}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" title="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" title="Next page" disabled={current === maxPage} onClick={() => setPage(current + 1)}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      </section>

      <IssueDetail issue={selected} onClose={() => setSelected(undefined)} />
    </>
  );
}
