import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MAP_ATTRIBUTION, MAP_STYLES, basemapTheme, watchBasemapTheme } from './basemap.js';
import { bindPhotoViewer, PHOTO_MARKER_OPTIONS } from './photo-viewer.js';
import { groupPhotoPins } from './photo-pins.js';
import { inRegion } from './regions.js';
import { flightAirports, flightLegs } from './flight-route.js';
import { focusAllLocations, focusRegion, fullPathBounds, resizeRegion } from './map-view.js';
setWorkerUrl(workerUrl);

export default function TripMap({ region, viewRequest, sessions, memories, showPhotoPins = true, dataReady, currentLocation, onError, onOpenPhotos, mapRef }) {
  const container = useRef(null), routeLayer = useRef(null), photoLayer = useRef(null), coastLayer = useRef(null);
  const focusedLocation = useRef(null);
  const latestData = useRef({ sessions, memories });
  latestData.current = { sessions, memories };
  const overviewReady = region.id === 'all' && dataReady;
  const callbacks = useRef({ onError, onOpenPhotos });
  callbacks.current = { onError, onOpenPhotos };
  useEffect(() => {
    const map = L.map(container.current, { zoomControl: false, minZoom: 0, maxZoom: 19, zoomSnap: 0.25, maxBoundsViscosity: 1, bounceAtZoomLimits: false }).setView(region.center, region.zoom);
    mapRef.current = map;
    map.createPane('atlas').style.zIndex = 150;
    map.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    coastLayer.current = L.layerGroup().addTo(map);
    let basemap, glMap, stopTheme = () => {}, warned = false;
    const warn = () => {
      if (!warned) {
        warned = true;
        callbacks.current.onError('Detailed maps are unavailable. Your saved path and photo pins are still available.');
      }
    };
    const offline = () => { if (basemap) basemap.getContainer().style.visibility = 'hidden'; };
    const online = () => {
      if (glMap && basemap) {
        basemap.getContainer().style.visibility = '';
        glMap.setStyle(MAP_STYLES[basemapTheme(document.documentElement)], { diff: false });
      }
    };
    try {
      basemap = maplibreGL({
        style: MAP_STYLES[basemapTheme(document.documentElement)],
        attributionControl: { customAttribution: MAP_ATTRIBUTION },
        renderWorldCopies: false,
      });
      basemap.addTo(map);
      glMap = basemap.getMaplibreMap();
      glMap.on('error', () => { if (!glMap.isStyleLoaded()) offline(); warn(); });
      glMap.on('load', () => { if (navigator.onLine) basemap.getContainer().style.visibility = ''; });
      glMap.on('idle', () => { if (navigator.onLine && glMap.isStyleLoaded()) basemap.getContainer().style.visibility = ''; });
      stopTheme = watchBasemapTheme(glMap, document.documentElement);
      if (!navigator.onLine) offline();
    } catch {
      // Country outlines, routes and photo pins work even when WebGL is unavailable.
      if (basemap) {
        // A failed GPU constructor leaves the adapter without a GL map to dispose.
        if (!basemap.getMaplibreMap()) basemap.onRemove = () => basemap.getContainer()?.remove();
        if (map.hasLayer(basemap)) map.removeLayer(basemap);
        basemap = null; glMap = null;
      }
      warn();
    }
    window.addEventListener('offline', offline);
    window.addEventListener('online', online);
    routeLayer.current = L.layerGroup().addTo(map);
    photoLayer.current = L.layerGroup().addTo(map);
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container.current);
    return () => { resize.disconnect(); stopTheme(); window.removeEventListener('offline', offline); window.removeEventListener('online', online); map.remove(); mapRef.current = null; };
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (region.id === 'all') {
      const extent = fullPathBounds(latestData.current.sessions, latestData.current.memories);
      const overview = L.latLngBounds(flightLegs.flat());
      if (extent) overview.extend(L.latLngBounds(extent));
      focusAllLocations(map, overview);
      return;
    }
    const bounds = L.latLngBounds(region.bounds);
    focusRegion(map, bounds);
    const resized = () => resizeRegion(map, bounds);
    map.on('resize', resized);
    return () => { map.off('resize', resized); };
    // Refit on selection or the first completed load, not on each background GPS update.
  }, [region, viewRequest, overviewReady]);
  useEffect(() => {
    if (region.id !== 'all') return;
    const map = mapRef.current;
    const flight = L.layerGroup().addTo(map);
    L.polyline(flightLegs, { color: 'var(--location)', weight: 3, dashArray: '7 7', interactive: false }).addTo(flight);
    for (const [index, leg] of flightLegs.entries()) {
      const label = `${flightAirports[index].code} to ${flightAirports[index + 1].code} · schematic flight route`;
      L.marker(leg[Math.floor(leg.length / 2)], {
        title: label, alt: label,
        icon: L.divIcon({
          className: 'flight-marker', iconSize: [34, 34], iconAnchor: [17, 17],
          html: '<span aria-hidden="true">✈</span>',
        }),
      }).addTo(flight).bindPopup(label);
    }
    for (const { code, name, position } of flightAirports) {
      L.circleMarker(position, { radius: 5, color: 'var(--location)', fillColor: 'var(--surface)', weight: 2, fillOpacity: 1 })
        .addTo(flight).bindTooltip(code, { permanent: true, direction: 'right' }).bindPopup(name);
    }
    return () => map.removeLayer(flight);
  }, [region]);
  useEffect(() => {
    const coast = coastLayer.current;
    coast.clearLayers();
    if (!region.outline) return;
    const controller = new AbortController();
    fetch(region.outline, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Map outline unavailable.');
      return response.json();
    }).then(shape => {
      if (controller.signal.aborted) return;
      L.geoJSON(shape, { pane: 'atlas', style: { color: 'var(--map-outline)', weight: 1, fillColor: 'var(--map-land)', fillOpacity: 1 }, interactive: false }).addTo(coast);
      coast.eachLayer(layer => layer.bringToBack?.());
    }).catch(() => {});
    return () => controller.abort();
  }, [region]);
  useEffect(() => {
    const group = routeLayer.current;
    if (!group) return;
    group.clearLayers();
    sessions.forEach(session => {
      const points = session.points.map(point => [point.lat, point.lng]);
      if (points.length > 1) {
        L.polyline(points, { color: 'var(--route-halo)', weight: 7, opacity: 0.9 }).addTo(group);
        L.polyline(points, { color: 'var(--route)', weight: 4, opacity: 1 }).addTo(group);
      }
      if (points.length) L.circleMarker(points[0], { radius: 4, color: 'var(--route-halo)', weight: 2, fillColor: 'var(--route)', fillOpacity: 1 }).addTo(group);
    });
  }, [sessions]);
  useEffect(() => {
    const group = photoLayer.current, map = mapRef.current;
    if (!group || !map) return;
    if (!showPhotoPins) { group.clearLayers(); return; }
    const renderPins = () => {
      group.clearLayers();
      const pins = groupPhotoPins(memories, location => map.project([location.lat, location.lng], map.getZoom()));
      for (const pin of pins) {
        const count = pin.photos.length;
        const label = count === 1 ? 'Open saved memory' : `Open ${count} saved memories`;
        const marker = L.marker([pin.location.lat, pin.location.lng], {
          ...PHOTO_MARKER_OPTIONS, title: label, alt: label,
          icon: L.divIcon({ className: 'photo-pin-wrap', iconSize: [40, 44], iconAnchor: [20, 42],
            html: count > 1 ? `<span class="photo-pin photo-pin-count">${count > 99 ? '99+' : count}</span>`
              : '<span class="photo-pin"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="4"/></svg></span>' }),
        }).addTo(group);
        bindPhotoViewer(marker, pin.photos, selection => callbacks.current.onOpenPhotos(selection));
      }
    };
    renderPins();
    map.on('zoomend', renderPins);
    return () => { map.off('zoomend', renderPins); group.clearLayers(); };
  }, [memories, showPhotoPins]);
  useEffect(() => {
    if (!inRegion(currentLocation, region) || !mapRef.current) return;
    const map = mapRef.current;
    const dot = L.circleMarker([currentLocation.lat, currentLocation.lng], { radius: 7, color: 'var(--route-halo)', weight: 3, fillColor: 'var(--location)', fillOpacity: 1 }).addTo(map);
    if (focusedLocation.current !== currentLocation) {
      focusedLocation.current = currentLocation;
      map.setView([currentLocation.lat, currentLocation.lng], Math.max(map.getMinZoom(), 12), { animate: false });
    }
    return () => map.removeLayer(dot);
  }, [currentLocation, region]);
  return <div ref={container} className="iceland-map" aria-label={`${region.name} map with your recorded path${region.id === 'all' ? ', schematic flight route' : ''}${showPhotoPins ? ' and memory pins' : ''}`} />;
}
