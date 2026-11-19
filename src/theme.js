export const THEME_KEY = 'iceland-map-theme';
export function readThemePreference(storage) {
  try { const value = storage.getItem(THEME_KEY); return value === 'light' || value === 'dark' ? value : null; }
  catch { return null; }
}
export const resolveTheme = (preference, systemDark) => preference || (systemDark ? 'dark' : 'light');
export function saveThemePreference(storage, theme) {
  try { storage.setItem(THEME_KEY, theme); } catch {}
}
export function applyTheme(document, theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const chrome = document.querySelector('meta[name="theme-color"]');
  if (chrome) chrome.content = theme === 'dark' ? '#111827' : '#ffffff';
}
