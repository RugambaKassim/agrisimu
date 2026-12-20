// Scenario comparison tray (up to four scenarios), saved per user in the browser.
const KEY = 'agrisimu_compare_v1';
export function loadTray(userId) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    return Array.isArray(all[userId]) ? all[userId] : [];
  } catch { return []; }
}
export function saveTray(userId, items) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}');
    all[userId] = items.slice(0, 4);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* ignore quota */ }
}
export function addToTray(userId, item) {
  const cur = loadTray(userId);
  const next = [...cur, item].slice(-4);
  saveTray(userId, next);
  return next;
}
export function removeFromTray(userId, key) {
  const next = loadTray(userId).filter((x) => x.key !== key);
  saveTray(userId, next);
  return next;
}
export function clearTray(userId) { saveTray(userId, []); return []; }
