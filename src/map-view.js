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
