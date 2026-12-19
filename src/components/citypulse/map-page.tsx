import { useMemo, useState } from 'react';
import { MapPin, RotateCcw, LocateFixed, Flame, Layers, Crosshair } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCity } from './store';
import {
  buildSpatialHotspots,
  categories,
  computeGeographicCoverage,
  hasValidCoordinates,
  statuses,
  type Issue,
  type SpatialHotspot,
} from '@/lib/citypulse/model';
import { MapView } from './map-view';
import type { MapLayerMode } from './city-map';
import { PageHeading, ReportButton, SeverityBadge, StatusBadge, IssueDetail } from './shared';

export function MapPage() {
  const { issues, search } = useCity();
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [department, setDepartment] = useState('all');
  const [active, setActive] = useState(true);
  const [radiusMeters, setRadiusMeters] = useState<number>(450);
  const [layerMode, setLayerMode] = useState<MapLayerMode>('combined');
  const [railTab, setRailTab] = useState<'hotspots' | 'reports'>('hotspots');
  const [selected, setSelected] = useState<Issue>();
  const [activeHotspotId, setActiveHotspotId] = useState<string>('');
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom?: number; key: number } | null>(null);
  const [fitKey, setFitKey] = useState(0);

  const filtered = useMemo(
    () =>
      issues.filter(
        (issue) =>
          (category === 'all' || issue.category === category) &&
          (severity === 'all' || issue.severity === severity) &&
          (status === 'all' || issue.status === status) &&
          (department === 'all' || issue.department === department) &&
          (!active || !['Resolved', 'Verified Complete'].includes(issue.status)) &&
          `${issue.title} ${issue.location} ${issue.id}`.toLowerCase().includes(search.toLowerCase())
      ),
    [issues, category, severity, status, department, active, search]
  );

  const coverage = useMemo(() => computeGeographicCoverage(filtered, radiusMeters), [filtered, radiusMeters]);
  const hotspots = useMemo(() => buildSpatialHotspots(filtered, radiusMeters), [filtered, radiusMeters]);

  const reset = () => {
    setCategory('all');
    setSeverity('all');
    setStatus('all');
    setDepartment('all');
    setActive(true);
    setRadiusMeters(450);
    setLayerMode('combined');
    setSelected(undefined);
    setActiveHotspotId('');
    setFocusTarget(null);
    setFitKey((value) => value + 1);
  };

  const focusHotspot = (spot: SpatialHotspot) => {
    setActiveHotspotId(spot.id);
    setFocusTarget((prev) => ({
      lat: spot.centerLat,
      lng: spot.centerLng,
      zoom: 15,
      key: (prev?.key ?? 0) + 1,
    }));
  };

  return (
    <>
      <PageHeading
        title="Geographic intelligence & hotspot map"
        description="Spatial clustering, density overlays, and neighborhood hotspot analysis across Sahiwal."
      >
        <span className="city-label">
          <MapPin className="size-4" />
          Sahiwal, Punjab
        </span>
        <ReportButton />
      </PageHeading>

      <div className="filter-bar">
        <select
          aria-label="Filter by category"
          className="field-select"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by severity"
          className="field-select"
          value={severity}
          onChange={(event) => setSeverity(event.target.value)}
        >
          <option value="all">All severities</option>
          {['High', 'Medium', 'Low'].map((item) => (
            <option key={item} value={item}>
              {item} severity
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by department"
          className="field-select"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
        >
          <option value="all">All departments</option>
          {['Public Works', 'Sanitation', 'Electrical Services', 'Water & Sewerage'].map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          className="field-select"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">All statuses</option>
          {statuses.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          aria-label="Spatial cluster radius"
          className="field-select"
          value={String(radiusMeters)}
          onChange={(event) => setRadiusMeters(Number(event.target.value))}
        >
          <option value="250">250m cluster radius</option>
          <option value="450">450m cluster radius</option>
          <option value="750">750m cluster radius</option>
          <option value="1200">1200m cluster radius</option>
        </select>
        <label className="flex gap-2 items-center text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          Active only
        </label>
        <Button variant="ghost" size="sm" onClick={reset}>
          <RotateCcw />
          Reset
        </Button>
      </div>

      <div className="cp-geo-kpi-grid">
        <div className="panel map-metric">
          <span>Reports in view</span>
          <strong>{coverage.totalIssues}</strong>
          <small className="text-[10px] text-muted-foreground">{coverage.unmappedIssues} without GPS</small>
        </div>
        <div className="panel map-metric">
          <span>GPS coverage</span>
          <strong>{coverage.mappedIssues}</strong>
          <small className="text-[10px] text-muted-foreground">{coverage.mappedPct}% geo-tagged</small>
        </div>
        <div className="panel map-metric">
          <span>Spatial hotspots</span>
          <strong>{coverage.hotspotCount}</strong>
          <small className="text-[10px] text-muted-foreground">Within {radiusMeters}m radius</small>
        </div>
        <div className="panel map-metric">
          <span>Critical zones</span>
          <strong className={coverage.criticalHotspotCount > 0 ? 'cp-text-danger' : ''}>
            {coverage.criticalHotspotCount}
          </strong>
          <small className="text-[10px] text-muted-foreground">High-severity / dense clusters</small>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="cp-layer-switch" role="group" aria-label="Map visualization layers">
          <Layers className="size-3.5 text-muted-foreground ml-1" />
          {(
            [
              ['combined', 'Combined view'],
              ['markers', 'Markers & clusters'],
              ['hotspots', 'Hotspot density'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className={`cp-layer-btn ${layerMode === mode ? 'active' : ''}`}
              onClick={() => setLayerMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => setFitKey((value) => value + 1)}>
          <LocateFixed />
          Fit visible reports
        </Button>
      </div>

      <div className="full-map-layout">
        <div className="full-map">
          <MapView
            issues={filtered.filter(hasValidCoordinates)}
            hotspots={hotspots}
            layerMode={layerMode}
            onSelect={setSelected}
            onSelectHotspot={focusHotspot}
            selectedIssueId={selected?.id}
            focusTarget={focusTarget}
            fitKey={fitKey}
          />
          <div className="map-key">
            <span>
              <i className="high-dot" />
              High
            </span>
            <span>
              <i className="medium-dot" />
              Medium
            </span>
            <span>
              <i className="low-dot" />
              Low
            </span>
            <span>
              <i className="cp-hotspot-dot" />
              {radiusMeters}m hotspot ring
            </span>
          </div>
        </div>

        <section className="panel map-issue-list">
          <div className="cp-rail-tabs">
            <button
              type="button"
              className={`cp-rail-tab ${railTab === 'hotspots' ? 'active' : ''}`}
              onClick={() => setRailTab('hotspots')}
            >
              <Flame className="size-3.5" />
              Hotspot zones ({hotspots.length})
            </button>
            <button
              type="button"
              className={`cp-rail-tab ${railTab === 'reports' ? 'active' : ''}`}
              onClick={() => setRailTab('reports')}
            >
              Reports ({filtered.length})
            </button>
          </div>

          {railTab === 'hotspots' ? (
            hotspots.length ? (
              hotspots.map((spot) => (
                <div
                  key={spot.id}
                  className={`cp-hotspot-card ${activeHotspotId === spot.id ? 'active' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xs">
                      {spot.id} · {spot.label}
                    </strong>
                    <span className={`cp-intensity-pill ${spot.intensity}`}>{spot.intensity}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {spot.activeCount} active · {spot.totalCount} total · {spot.highSeverityCount} high severity
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Primary: {spot.dominantCategory} ({spot.dominantDepartment})
                  </p>
                  <div className="hotspot-bar mt-2">
                    <progress max={100} value={spot.resolutionRatePct} />
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[10px] text-muted-foreground">
                      {spot.resolutionRatePct}% resolved
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => focusHotspot(spot)}
                    >
                      <Crosshair className="size-3" />
                      Focus on map
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state">
                <Flame />
                <p>No GPS-clustered hotspots match these filters.</p>
              </div>
            )
          ) : filtered.length ? (
            filtered.slice(0, 50).map((issue) => (
              <Button
                variant="ghost"
                className="map-issue-item"
                key={issue.id}
                onClick={() => setSelected(issue)}
              >
                <div>
                  <h3>{issue.title}</h3>
                  <p>
                    {issue.id} · {issue.location}
                  </p>
                  <div className="flex gap-2">
                    <SeverityBadge severity={issue.severity} />
                    <StatusBadge status={issue.status} />
                  </div>
                  {!hasValidCoordinates(issue) && (
                    <span className="map-unlocated-label">
                      No saved GPS coordinates · not shown on map
                    </span>
                  )}
                </div>
              </Button>
            ))
          ) : (
            <div className="empty-state">
              <MapPin />
              <p>No reports match these filters.</p>
            </div>
          )}
        </section>
      </div>

      <p className="text-[10px] text-muted-foreground mt-4">
        Spatial hotspots are computed deterministically from saved GPS coordinates within the selected radius ({radiusMeters}m). Reports without coordinates remain accessible in the Reports tab but are excluded from spatial clusters. OpenStreetMap provides the basemap only.
      </p>
      <IssueDetail issue={selected} onClose={() => setSelected(undefined)} />
    </>
  );
}
