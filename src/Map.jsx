import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import PhotoGallery from './PhotoGallery.jsx';
import { groupPhotoPins } from './photo-pins.js';

export default function IcelandMap({ sessions, memories, currentLocation, onError, mapRef }) {
  const container = useRef(null), routeLayer = useRef(null), photoLayer = useRef(null);
  const [gallery, setGallery] = useState(null);
  const callbacks = useRef({ onError });
  callbacks.current = { onError };
  useEffect(() => {
    const map = L.map(container.current, { zoomControl: false, minZoom: 3 }).setView([64.9, -18.6], 6);
    mapRef.current = map;
    map.createPane('atlas').style.zIndex = 150;
    map.attributionControl.setPrefix(false);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    let active = true;
    const coast = L.layerGroup().addTo(map);
    fetch('/assets/iceland.geo.json').then(response => {
      if (!response.ok) throw new Error('Map outline unavailable.');
      return response.json();
    }).then(shape => {
      if (!active) return;
      L.geoJSON(shape, { pane: 'atlas', style: { color: '#9cae9b', weight: 1, fillColor: '#edf0e4', fillOpacity: 1 }, interactive: false }).addTo(coast);
      coast.eachLayer(layer => layer.bringToBack?.());
    }).catch(() => {});
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    let tileWarningShown = false;
    tiles.on('tileerror', () => {
      if (!tileWarningShown) {
        tileWarningShown = true;
        callbacks.current.onError('Street details need internet. Your saved path and photo pins still work.');
      }
    });
    routeLayer.current = L.layerGroup().addTo(map);
    photoLayer.current = L.layerGroup().addTo(map);
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container.current);
    map.fitBounds([[63.3, -24.7], [66.6, -13.3]], { padding: [45, 45] });
    return () => { active = false; resize.disconnect(); map.remove(); mapRef.current = null; };
  }, []);
  useEffect(() => {
    const group = routeLayer.current;
    if (!group) return;
    group.clearLayers();
    sessions.forEach(session => {
      const points = session.points.map(point => [point.lat, point.lng]);
      if (points.length > 1) {
        L.polyline(points, { color: '#fff', weight: 7, opacity: 0.9 }).addTo(group);
        L.polyline(points, { color: '#25765b', weight: 4, opacity: 1 }).addTo(group);
      }
      if (points.length) L.circleMarker(points[0], { radius: 4, color: '#fff', weight: 2, fillColor: '#25765b', fillOpacity: 1 }).addTo(group);
    });
  }, [sessions]);
  useEffect(() => {
    const group = photoLayer.current, map = mapRef.current;
    if (!group || !map) return;
    const renderPins = () => {
      group.clearLayers();
      const pins = groupPhotoPins(memories, location => map.project([location.lat, location.lng], map.getZoom()));
      for (const pin of pins) {
        const count = pin.photos.length;
        const label = count === 1 ? 'Open saved photo' : `Open ${count} saved photos`;
        const marker = L.marker([pin.location.lat, pin.location.lng], {
          title: label, alt: label,
          icon: L.divIcon({ className: 'photo-pin-wrap', iconSize: [40, 44], iconAnchor: [20, 42], popupAnchor: [0, -38],
            html: count > 1 ? `<span class="photo-pin photo-pin-count">${count > 99 ? '99+' : count}</span>`
              : '<span class="photo-pin"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="4"/></svg></span>' }),
        }).addTo(group);
        const content = document.createElement('div');
        marker.bindPopup(content, { maxWidth: 360, minWidth: 210, className: 'photo-popup' });
        marker.on('popupopen', () => setGallery({ content, photos: pin.photos, onResize: () => marker.getPopup()?.update() }));
        marker.on('popupclose', () => setGallery(current => current?.content === content ? null : current));
      }
    };
    renderPins();
    map.on('zoomend', renderPins);
    return () => { map.off('zoomend', renderPins); group.clearLayers(); };
  }, [memories]);
  useEffect(() => {
    if (!currentLocation || !mapRef.current) return;
    const map = mapRef.current;
    const dot = L.circleMarker([currentLocation.lat, currentLocation.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#2a7bc6', fillOpacity: 1 }).addTo(map);
    if (!map.getBounds().pad(-0.15).contains([currentLocation.lat, currentLocation.lng])) map.panTo([currentLocation.lat, currentLocation.lng]);
    return () => map.removeLayer(dot);
  }, [currentLocation]);
  return <><div ref={container} className="iceland-map" aria-label="Iceland map with your recorded path and photo pins" />
    {gallery && createPortal(<PhotoGallery photos={gallery.photos} onResize={gallery.onResize}/>, gallery.content)}
  </>;
}
