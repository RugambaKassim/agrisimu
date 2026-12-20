// Small helpers used by pages and the app store (audit trail, notifications, access rules, formatting).
import { dayISO } from './seed.js';

export const uid = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

export function logAudit(db, actor, action, entity, entityId, detail) {
  db.auditLogs.unshift({
    id: uid('AUD'), actorId: actor ? actor.id : 'system', actor: actor ? actor.name : 'System', action, entity, entityId, detail,
    createdAt: new Date().toISOString(),
  });
}

export function notify(db, userId, role, title, body, type, link) {
  db.notifications.unshift({ id: uid('NTF'), userId, role, title, body, type: type || 'info', read: false, createdAt: new Date().toISOString(), link: link || '' });
}

// Role-based access rules. Farmers: own farms only. Agronomists: assigned farms only. Admins: all farms.
export function canAccessFarm(user, farm) {
  if (!user || !farm) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'farmer') return farm.ownerId === user.id;
  if (user.role === 'agronomist') return farm.agronomistId === user.id;
  return false;
}
export function visibleFarms(db, user) {
  return (db.farms || []).filter((f) => canAccessFarm(user, f));
}
export function canRunSimulation(user, farm) {
  if (!user || !farm) return false;
  return user.role === 'admin' || (user.role === 'farmer' && farm.ownerId === user.id);
}
export function canReview(user, farm) {
  return !!user && user.role === 'agronomist' && farm && farm.agronomistId === user.id;
}

export const fmt = (n, digits = 0) => (n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const todayISO = () => dayISO(new Date());
export function daysAgoISO(n) { const d = new Date(); d.setDate(d.getDate() - n); return dayISO(d); }
export function relTime(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} d ago`;
}
export function timeInMorocco(iso) {
  try {
    return new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Casablanca', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { return fmtDateTime(iso); }
}

// Valid daily irrigation records (ignores negative values and duplicates created by seeded data issues).
export function validIrrigation(db, farmId) {
  const seen = new Set();
  const rows = (db.irrigationRecords || []).filter((r) => r.farmId === farmId && Number(r.actualM3) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const out = [];
  rows.forEach((r) => {
    const k = `${r.zoneId}|${r.date}|${r.actualM3}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(r);
  });
  // collapse multiple zone rows per day into one farm total
  const byDate = {};
  out.forEach((r) => { byDate[r.date] = byDate[r.date] || { date: r.date, actualM3: 0, plannedM3: 0, rows: 0 }; byDate[r.date].actualM3 += Number(r.actualM3); byDate[r.date].plannedM3 = Math.max(byDate[r.date].plannedM3, Number(r.plannedM3)); byDate[r.date].rows += 1; });
  return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
}

export function weatherFor(db, date, region = 'Souss-Massa') {
  return (db.weatherRecords || []).find((w) => w.region === region && w.date === date) || (db.weatherRecords || []).find((w) => w.date === date);
}

export function farmZones(db, farmId) {
  return (db.productionZones || []).filter((z) => z.farmId === farmId);
}

export function farmSimulations(db, farmId) {
  return (db.simulations || []).filter((s) => s.farmId === farmId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function reviewBySim(db, simId) {
  return (db.agronomistReviews || []).find((r) => r.simulationId === simId);
}

export const RISK_COLORS = { low: 'green', moderate: 'orange', high: 'red', review: 'red' };
export const ANOMALY_SEVERITY = { critical: 'red', high: 'orange', medium: 'orange', low: 'grey' };

export function statusLabel(st) {
  const map = {
    pending_review: 'Pending Review', under_review: 'Under Review', reviewed: 'Reviewed', validated: 'Validated for Specified Conditions',
    rejected: 'Rejected', additional_info_required: 'Additional Information Required', completed: 'Completed (not submitted)',
    open: 'Open', investigating: 'Investigating', resolved: 'Resolved', dismissed: 'Dismissed',
    new: 'New', contacted: 'Contacted', qualified: 'Qualified', declined: 'Declined', in_progress: 'In progress',
  };
  return map[st] || st;
}
