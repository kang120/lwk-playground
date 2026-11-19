import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getPhoto } from './db.js';

export default function IcelandMap({ sessions, memories, currentLocation, onError, mapRef }) {
  const container = useRef(null), routeLayer = useRef(null), photoLayer = useRef(null);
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
    const group = photoLayer.current;
    if (!group) return;
    group.clearLayers();
    let active = true;
    const urls = new Set();
    memories.filter(memory => memory.location && memory.photoIds?.length).forEach(memory => {
      const marker = L.marker([memory.location.lat, memory.location.lng], {
        title: 'Open photo',
        alt: 'Open saved photo',
        icon: L.divIcon({ className: 'photo-pin-wrap', iconSize: [40, 44], iconAnchor: [20, 42], popupAnchor: [0, -38],
          html: '<span class="photo-pin"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="4"/></svg></span>' }),
      }).addTo(group);
      marker.bindPopup('Opening photo…', { maxWidth: 360, minWidth: 190, className: 'photo-popup' });
      marker.on('popupopen', async () => {
        try {
          const photos = await Promise.all(memory.photoIds.map(getPhoto));
          if (!active) return;
          const content = document.createElement('div');
          content.className = 'popup-photos';
          for (const photo of photos) {
            if (!photo?.blob) continue;
            const url = URL.createObjectURL(photo.blob);
            urls.add(url);
            const image = document.createElement('img');
            image.src = url;
            image.alt = photo.name || 'Your saved photo';
            image.addEventListener('load', () => marker.getPopup()?.update());
            image.addEventListener('error', () => { image.alt = 'Preview unavailable in this browser.'; marker.getPopup()?.update(); });
            content.append(image);
          }
          const date = document.createElement('p');
          date.textContent = new Date(memory.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
          content.append(date);
          marker.setPopupContent(content);
        } catch (error) { if (active) marker.setPopupContent(error.message); }
      });
    });
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [memories]);
  useEffect(() => {
    if (!currentLocation || !mapRef.current) return;
    const map = mapRef.current;
    const dot = L.circleMarker([currentLocation.lat, currentLocation.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#2a7bc6', fillOpacity: 1 }).addTo(map);
    if (!map.getBounds().pad(-0.15).contains([currentLocation.lat, currentLocation.lng])) map.panTo([currentLocation.lat, currentLocation.lng]);
    return () => map.removeLayer(dot);
  }, [currentLocation]);
  return <div ref={container} className="iceland-map" aria-label="Iceland map with your recorded path and photo pins" />;
}
