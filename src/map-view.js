// Reset the previous country's constraints before moving: Singapore's minimum
// zoom must never prevent fitting Iceland (or its old bounds pull the map back).
export function focusRegion(map, bounds) {
  map.stop();
  map.closePopup();
  map.setMaxBounds(null);
  map.setMinZoom(0);
  const minimum = map.getBoundsZoom(bounds, false, [32, 32]);
  map.setView(bounds.getCenter(), minimum, { animate: false });
  map.setMinZoom(minimum);
  map.setMaxBounds(bounds.pad(0.12));
}

export function resizeRegion(map, bounds) {
  const atOverview = map.getZoom() <= map.getMinZoom() + 0.01;
  // getBoundsZoom clamps to the current minimum; clear it before recalculating.
  map.setMinZoom(0);
  const minimum = map.getBoundsZoom(bounds, false, [32, 32]);
  map.setMinZoom(minimum);
  if (atOverview) map.setView(bounds.getCenter(), minimum, { animate: false });
}

// Scan without spreading large GPS arrays; include photos without recorded route points.
export function fullPathBounds(sessions, memories) {
  let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
  const include = point => {
    if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)
      || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return;
    south = Math.min(south, point.lat); north = Math.max(north, point.lat);
    west = Math.min(west, point.lng); east = Math.max(east, point.lng);
  };
  for (const session of sessions) for (const point of session.points || []) include(point);
  for (const memory of memories) include(memory.location);
  return south === Infinity ? null : [[south, west], [north, east]];
}

export function focusAllLocations(map, bounds) {
  map.stop();
  map.closePopup();
  map.setMaxBounds(null);
  map.setMinZoom(0);
  if (bounds) map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13, animate: false });
  else map.fitWorld({ padding: [24, 24], animate: false });
}
