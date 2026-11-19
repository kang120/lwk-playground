import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { applyTheme, readThemePreference, resolveTheme, saveThemePreference } from './theme.js';
const storage = { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) };
export default function ThemeToggle() {
  const [preference, setPreference] = useState(() => readThemePreference(storage));
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches || false);
  const theme = resolveTheme(preference, systemDark), next = theme === 'dark' ? 'light' : 'dark';
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return;
    const changed = event => setSystemDark(event.matches);
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);
  useEffect(() => { applyTheme(document, theme); }, [theme]);
  const toggle = () => { setPreference(next); saveThemePreference(storage, next); };
  return <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
    <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19}/><span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
  </button>;
}
