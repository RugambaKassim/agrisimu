import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, Settings, Globe, RefreshCw, LogOut, PenLine, UserRound, ShieldCheck, Home } from 'lucide-react';
import { useApp } from '../store/AppContext.jsx';
import { useFarm } from '../components/AppShell.jsx';
import { Card, Badge, Notice, Field, EmptyState, Tabs, SourceTag } from '../components/UI.jsx';
import { relTime, fmtDate, logAudit, notify, statusLabel } from '../lib/api.js';
import { LANGS } from '../lib/i18n.js';
import { STAGES } from '../lib/engine.js';

export function NotificationsPage() {
  const { db, user, act, t } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState('all');
  const all = useMemo(() => (db.notifications || []).filter((n) => n.userId === (user ? user.id : '')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [db.notifications, user]);
  const unread = all.filter((n) => !n.read).length;
  const list = tab === 'unread' ? all.filter((n) => !n.read) : all;
  const mark = (n, go) => {
    if (!n.read) act((d) => { const x = d.notifications.find((q) => q.id === n.id); if (x) x.read = true; });
    if (go && n.link) navigate(n.link);
  };
  const markAll = () => act((d) => { d.notifications.forEach((n) => { if (n.userId === user.id) n.read = true; }); });
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{t('Notifications')}</h1><p>Alerts, review updates and platform messages for {user?.name}.</p></div>
        <div className="page-actions"><button className="btn btn-outline" onClick={markAll} disabled={unread === 0}><CheckCheck size={15} /> Mark all read</button></div>
      </div>
      <div className="list-toolbar"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'all', label: 'All', count: all.length }, { key: 'unread', label: 'Unread', count: unread }]} /></div>
      <Card pad={false}>
        {list.length === 0 ? <EmptyState icon={Bell} title={tab === 'unread' ? 'No unread notifications' : 'No notifications'} text="New alerts and review updates will appear here." /> : (
          <ul className="notif-page-list">
            {list.map((n) => (
              <li key={n.id} className={n.read ? '' : 'unread'}>
                <span className={`np-ico np-${n.type || 'info'}`}><Bell size={16} /></span>
                <div className="np-main">
                  <div className="np-head"><strong>{n.title}</strong>{!n.read && <Badge tone="lime">New</Badge>}<Badge tone="grey">{n.type}</Badge></div>
                  <p>{n.body}</p>
                  <small>{relTime(n.createdAt)} · {fmtDate(n.createdAt)}</small>
                </div>
                <div className="np-actions">
                  {!n.read && <button className="btn btn-outline btn-xs" onClick={() => mark(n, false)}><Check size={13} /> Mark read</button>}
                  {n.link && <button className="btn btn-green btn-xs" onClick={() => mark(n, true)}>Open</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const { db, user, act, lang, setLang, t, isDemo, switchRole, resetDemo, signOut, pushToast, mode, homeFor } = useApp();
  const { farm } = useFarm();
  const navigate = useNavigate();
  const [prof, setProf] = useState(() => ({ name: user?.name || '', phone: user?.phone || '', commune: user?.commune || '' }));
  const [read, setRead] = useState(() => (farm ? { growthStage: farm.growthStage, soilMoisturePct: farm.soilMoisturePct, greenhouseTemp: farm.greenhouseTemp, humidityPct: farm.humidityPct, dailyIrrigationM3: farm.dailyIrrigationM3, availableWaterM3: farm.availableWaterM3 } : null));
  const [err, setErr] = useState('');

  const saveProfile = (e) => {
    e.preventDefault(); setErr('');
    if (!prof.name.trim()) { setErr('Name cannot be empty.'); return; }
    act((d, u) => {
      const x = d.users.find((q) => q.id === u.id);
      x.name = prof.name.trim(); x.phone = prof.phone.trim(); x.commune = prof.commune.trim();
      logAudit(d, u, 'Updated profile', 'user', u.id, `Name/phone/commune updated.`);
    });
    pushToast('Profile saved.');
  };
  const saveReadings = (e) => {
    e.preventDefault(); setErr('');
    if (!farm || !read) return;
    if (!(Number(read.soilMoisturePct) >= 0 && Number(read.soilMoisturePct) <= 100)) { setErr('Soil moisture must be between 0 and 100%.'); return; }
    if (!(Number(read.humidityPct) >= 0 && Number(read.humidityPct) <= 100)) { setErr('Humidity must be between 0 and 100%.'); return; }
    if (!(Number(read.greenhouseTemp) > -5 && Number(read.greenhouseTemp) < 60)) { setErr('Temperature looks invalid.'); return; }
    if (!(Number(read.dailyIrrigationM3) > 0) || !(Number(read.availableWaterM3) >= 0)) { setErr('Daily irrigation must be above 0 and available water 0 or more.'); return; }
    act((d, u) => {
      const f = d.farms.find((x) => x.id === farm.id);
      f.growthStage = read.growthStage; f.soilMoisturePct = Number(read.soilMoisturePct); f.greenhouseTemp = Number(read.greenhouseTemp); f.humidityPct = Number(read.humidityPct);
      f.dailyIrrigationM3 = Number(read.dailyIrrigationM3); f.availableWaterM3 = Number(read.availableWaterM3); f.updatedAt = new Date().toISOString();
      d.productionZones.filter((z) => z.farmId === farm.id).forEach((z) => { z.growthStage = read.growthStage; });
      const b = d.waterBudgets.find((x) => x.farmId === farm.id);
      if (b) { b.allocationM3 = Number(read.availableWaterM3); b.remainingM3 = Math.max(0, b.allocationM3 - b.usedM3); b.updatedAt = new Date().toISOString(); }
      logAudit(d, u, 'Updated farm profile readings', 'farm', farm.id, `Stage ${read.growthStage}; moisture ${read.soilMoisturePct}%; temp ${read.greenhouseTemp} °C; daily ${read.dailyIrrigationM3} m³; allocation ${read.availableWaterM3} m³.`);
    });
    pushToast('Farm profile updated. The digital twin now uses the new values.');
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>{t('Settings')}</h1><p>Profile, language, account and {isDemo ? 'demo controls' : 'farm readings'}.</p></div></div>
      {err && <Notice tone="red">{err}</Notice>}
      <div className="grid-2">
        <Card title={<span className="ins-title"><UserRound size={17} /> Profile</span>} subtitle="Shown on reports, reviews and audit entries">
          <form onSubmit={saveProfile}>
            <div className="form-row">
              <Field label="Full name"><input value={prof.name} onChange={(e) => setProf((p) => ({ ...p, name: e.target.value }))} /></Field>
              <Field label="Role"><input value={user?.role === 'farmer' ? 'Farm Manager' : user?.role === 'agronomist' ? 'Agronomist' : 'Administrator'} readOnly /></Field>
            </div>
            <div className="form-row">
              <Field label="Email"><input value={user?.email || ''} readOnly /></Field>
              <Field label="Phone"><input value={prof.phone} onChange={(e) => setProf((p) => ({ ...p, phone: e.target.value }))} placeholder="+212 ..." /></Field>
            </div>
            <Field label="Commune"><input value={prof.commune} onChange={(e) => setProf((p) => ({ ...p, commune: e.target.value }))} /></Field>
            <button type="submit" className="btn btn-green"><Check size={15} /> Save profile</button>
          </form>
        </Card>

        <Card title={<span className="ins-title"><Globe size={17} /> Language</span>} subtitle="English · Français · العربية (right-to-left layout)">
          <div className="lang-choices">
            {LANGS.map((l) => (
              <button key={l.code} className={`lang-choice ${lang === l.code ? 'active' : ''}`} onClick={() => { setLang(l.code); pushToast(`Language set to ${l.label}.`); }}>
                <strong>{l.label}</strong><small>{l.code.toUpperCase()} · {l.dir === 'rtl' ? 'Right-to-left' : 'Left-to-right'}</small>{lang === l.code && <Check size={16} />}
              </button>
            ))}
          </div>
          <p className="muted small">The landing page, navigation, simulator controls and key buttons are translated. Long tables, help texts and generated reports remain in English in this prototype. Currency: MAD · Time zone: Africa/Casablanca.</p>
          <section className="panel-sec">
            <h4><ShieldCheck size={15} /> Account</h4>
            <p className="muted small">{mode === 'demo' ? 'You are in the isolated demonstration space. Demonstration data never mixes with real accounts.' : 'Real account. Your data is stored separately from the demonstration data.'} {homeFor(user)}</p>
            <div className="btn-row"><button className="btn btn-outline" onClick={() => { signOut(); navigate('/'); }}><LogOut size={15} /> {isDemo ? t('Exit Demo') : t('Sign out')}</button><Link to="/" className="btn btn-outline"><Home size={15} /> {t('Return to Homepage')}</Link></div>
          </section>
        </Card>
      </div>

      {farm && read && (
        <Card title={<span className="ins-title"><PenLine size={17} /> Farm readings — {farm.name}</span>} subtitle="Manually entered values and latest readings used by the twin, charts and alerts" right={<SourceTag kind="entered" />}>
          <form onSubmit={saveReadings}>
            <div className="form-grid">
              <Field label="Growth stage"><select value={read.growthStage} onChange={(e) => setRead((r) => ({ ...r, growthStage: e.target.value }))}>{(db.cropStages && db.cropStages.length ? db.cropStages : STAGES).map((s) => <option key={s.key} value={s.name}>{s.name} — Kc {s.kc}</option>)}</select></Field>
              <Field label="Soil / substrate moisture (%)"><input type="number" step="0.1" min="0" max="100" value={read.soilMoisturePct} onChange={(e) => setRead((r) => ({ ...r, soilMoisturePct: e.target.value }))} /></Field>
              <Field label="Greenhouse temperature (°C)"><input type="number" step="0.1" value={read.greenhouseTemp} onChange={(e) => setRead((r) => ({ ...r, greenhouseTemp: e.target.value }))} /></Field>
              <Field label="Relative humidity (%)"><input type="number" step="1" min="0" max="100" value={read.humidityPct} onChange={(e) => setRead((r) => ({ ...r, humidityPct: e.target.value }))} /></Field>
              <Field label="Daily irrigation (m³/day)"><input type="number" step="0.1" min="0.1" value={read.dailyIrrigationM3} onChange={(e) => setRead((r) => ({ ...r, dailyIrrigationM3: e.target.value }))} /></Field>
              <Field label="Available water allocation (m³)"><input type="number" step="1" min="0" value={read.availableWaterM3} onChange={(e) => setRead((r) => ({ ...r, availableWaterM3: e.target.value }))} /></Field>
            </div>
            <button type="submit" className="btn btn-green"><Check size={15} /> Save farm readings</button>
          </form>
          <p className="muted small">Changing the growth stage or daily irrigation changes the baseline of future simulations. Saved simulations keep their own snapshot and do not change.</p>
        </Card>
      )}

      {isDemo && (
        <Card title={<span className="ins-title"><RefreshCw size={17} /> Demo controls</span>} subtitle="Demo roles are isolated from real accounts">
          <div className="demo-controls-inline">
            <div><h4>{t('Switch Demo Role')}</h4><div className="btn-row">{['farmer', 'agronomist', 'admin'].map((r) => <button key={r} className={`btn btn-sm ${user && user.role === r ? 'btn-dark' : 'btn-outline'}`} onClick={() => { switchRole(r); navigate(r === 'admin' ? '/admin' : `/${r}`); }}>{r === 'farmer' ? 'Farmer' : r === 'agronomist' ? 'Agronomist' : 'Administrator'}</button>)}</div></div>
            <div><h4>{t('Reset Demo Data')}</h4><p className="muted small">Restores the seed dataset. Real accounts and real farms are not touched.</p><button className="btn btn-outline" onClick={resetDemo}><RefreshCw size={15} /> {t('Reset Demo Data')}</button></div>
          </div>
        </Card>
      )}
    </div>
  );
}
