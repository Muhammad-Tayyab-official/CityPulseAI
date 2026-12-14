import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import { hasValidCoordinates, type Issue, type SpatialHotspot } from '@/lib/citypulse/model';

export type MapLayerMode = 'combined' | 'markers' | 'hotspots';

interface Props {
  issues: Issue[];
  hotspots?: SpatialHotspot[];
  layerMode?: MapLayerMode;
  onSelect?: (issue: Issue) => void;
  onSelectHotspot?: (hotspot: SpatialHotspot) => void;
  onLocation?: (lat: number, lng: number) => void;
  selected?: { lat: number; lng: number };
  selectedIssueId?: string;
  focusTarget?: { lat: number; lng: number; zoom?: number; key: number } | null;
  fitKey?: number;
  compact?: boolean;
}

const SAHIWAL_CENTER: L.LatLngExpression = [30.6682, 73.1086];

export default function CityMap({
  issues,
  hotspots = [],
  layerMode = 'combined',
  onSelect,
  onSelectHotspot,
  onLocation,
  selected,
  selectedIssueId,
  focusTarget,
  fitKey = 0,
  compact,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const hotspotLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIssueRef = useRef(new Map<string, L.Marker>());
  const selectedLayerRef = useRef<L.CircleMarker | null>(null);
  const onSelectRef = useRef(onSelect);
  const onSelectHotspotRef = useRef(onSelectHotspot);
  const onLocationRef = useRef(onLocation);

  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onSelectHotspotRef.current = onSelectHotspot; }, [onSelectHotspot]);
  useEffect(() => { onLocationRef.current = onLocation; }, [onLocation]);

  // Create the Leaflet map once so data refreshes do not reset user zoom/pan.
  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current, {
      scrollWheelZoom: !compact,
      zoomControl: true,
    }).setView(SAHIWAL_CENTER, compact ? 12 : 13);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const hotspotGroup = L.layerGroup().addTo(map);
    const clusters = L.markerClusterGroup({
      maxClusterRadius: 40,
      showCoverageOnHover: false,
      iconCreateFunction: (cluster) =>
        L.divIcon({
          html: `<span>${cluster.getChildCount()}</span>`,
          className: 'city-cluster',
          iconSize: [32, 32],
        }),
    });
    map.addLayer(clusters);

    mapRef.current = map;
    hotspotLayerRef.current = hotspotGroup;
    clusterRef.current = clusters;

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);

    return () => {
      observer.disconnect();
      markerByIssueRef.current.clear();
      hotspotLayerRef.current = null;
      clusterRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, [compact]);

  // Rebuild marker layer according to layerMode
  useEffect(() => {
    const clusters = clusterRef.current;
    if (!clusters) return;
    clusters.clearLayers();
    markerByIssueRef.current.clear();

    if (layerMode === 'hotspots') return;

    issues.filter(hasValidCoordinates).forEach((issue) => {
      const marker = L.marker([issue.lat, issue.lng], {
        icon: L.divIcon({
          html: '<span></span>',
          className: `city-marker marker-${issue.severity.toLowerCase()}`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
        title: `${issue.title} · ${issue.severity}`,
        alt: `Issue ${issue.id}: ${issue.title}`,
      });
      const content = document.createElement('div');
      const heading = document.createElement('strong');
      heading.textContent = issue.title;
      const details = document.createElement('p');
      details.textContent = `${issue.id} · ${issue.status} · ${issue.severity}`;
      content.append(heading, details);
      marker.bindPopup(content);
      marker.on('click', () => onSelectRef.current?.(issue));
      markerByIssueRef.current.set(issue.id, marker);
      clusters.addLayer(marker);
    });
  }, [issues, layerMode]);

  // Rebuild spatial hotspot density circles according to layerMode
  useEffect(() => {
    const group = hotspotLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (layerMode === 'markers') return;

    hotspots.forEach((spot) => {
      const palette =
        spot.intensity === 'critical'
          ? { stroke: '#dc2626', fill: '#ef4444' }
          : spot.intensity === 'elevated'
          ? { stroke: '#d97706', fill: '#f59e0b' }
          : { stroke: '#2563eb', fill: '#3b82f6' };

      const circle = L.circle([spot.centerLat, spot.centerLng], {
        radius: spot.radiusMeters,
        color: palette.stroke,
        weight: 2,
        opacity: 0.78,
        fillColor: palette.fill,
        fillOpacity: layerMode === 'hotspots' ? 0.24 : 0.14,
      });

      const content = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = `${spot.id} · ${spot.label}`;
      const meta = document.createElement('p');
      meta.textContent = `${spot.activeCount} active / ${spot.totalCount} total · ${spot.dominantCategory} · ${spot.resolutionRatePct}% resolved`;
      content.append(title, meta);
      circle.bindPopup(content);
      circle.on('click', () => onSelectHotspotRef.current?.(spot));
      group.addLayer(circle);
    });
  }, [hotspots, layerMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedIssueId) return;
    const issue = issues.find((item) => item.id === selectedIssueId && hasValidCoordinates(item));
    const marker = markerByIssueRef.current.get(selectedIssueId);
    if (issue && marker) {
      map.flyTo([issue.lat, issue.lng], Math.max(map.getZoom(), 16), { duration: 0.45 });
      marker.openPopup();
    }
  }, [selectedIssueId, issues]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom ?? 15, { duration: 0.5 });
  }, [focusTarget]);

  useEffect(() => {
    const map = mapRef.current;
    const markers = [...markerByIssueRef.current.values()];
    if (!map) return;
    if (!markers.length) {
      if (hotspots.length) {
        const pts = hotspots.map((h) => [h.centerLat, h.centerLng] as L.LatLngTuple);
        map.fitBounds(L.latLngBounds(pts).pad(0.18), { maxZoom: 15, animate: true });
      } else {
        map.setView(SAHIWAL_CENTER, compact ? 12 : 13);
      }
      return;
    }
    const group = L.featureGroup(markers);
    map.fitBounds(group.getBounds().pad(0.12), { maxZoom: 15, animate: true });
  }, [fitKey, compact]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handleClick = (event: L.LeafletMouseEvent) =>
      onLocationRef.current?.(event.latlng.lat, event.latlng.lng);
    if (onLocation) map.on('click', handleClick);
    return () => { map.off('click', handleClick); };
  }, [onLocation]);

  useEffect(() => {
    const map = mapRef.current;
    selectedLayerRef.current?.remove();
    selectedLayerRef.current = null;
    if (!map || !selected || !Number.isFinite(selected.lat) || !Number.isFinite(selected.lng)) return;
    selectedLayerRef.current = L.circleMarker([selected.lat, selected.lng], {
      radius: 10,
      color: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
      fillOpacity: 0.5,
    }).addTo(map);
  }, [selected]);

  return (
    <div
      ref={container}
      className="city-map"
      aria-label="Interactive OpenStreetMap of Sahiwal civic reports and spatial hotspots"
    />
  );
}
