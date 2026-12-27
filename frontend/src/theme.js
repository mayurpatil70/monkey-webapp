import { useSyncExternalStore } from 'react';

// index.html sets the theme before the page draws, so it never flashes. This file changes it later.
const KEY = 'nm_theme';
const listeners = new Set();
const current = () => document.documentElement.dataset.theme;

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#000000' : '#ffffff';
  listeners.forEach((fn) => fn());
}

// Follow the phone's own setting until the person picks one here.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  try {
    if (localStorage.getItem(KEY)) return;
  } catch { /* storage is off */ }
  apply(e.matches ? 'dark' : 'light');
});

export function useTheme() {
  const theme = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, current);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch { /* storage is off */ }
    apply(next);
  };
  return [theme, toggle];
}
