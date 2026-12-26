// Browser policies and privacy extensions can deny even reading localStorage.
const session = new Map();
export function readPreference(key) {
  try { return window.localStorage.getItem(key) ?? session.get(key) ?? null; }
  catch { return session.get(key) ?? null; }
}
export function writePreference(key, value) {
  session.set(key, value);
  try { window.localStorage.setItem(key, value); } catch { /* Session-only choice. */ }
}
