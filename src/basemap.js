export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
export const MAP_ATTRIBUTION = '<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';
export const basemapTheme = root => root.dataset.theme === 'dark' ? 'dark' : 'light';

// Change only the basemap style; routes, markers, popups and the map camera remain in place.
export function watchBasemapTheme(glMap, root, Observer = MutationObserver) {
  let theme = basemapTheme(root);
  const observer = new Observer(() => {
    const next = basemapTheme(root);
    if (next === theme) return;
    theme = next;
    glMap.setStyle(MAP_STYLES[theme], { diff: false });
  });
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
