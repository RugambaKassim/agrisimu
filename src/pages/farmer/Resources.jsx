import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Droplets, Waves, CloudSun, Coins, Sprout, ShieldAlert, Upload, PenLine, AlertTriangle, Thermometer, Wind, Sun, CloudRain, Gauge, ArrowRight, CheckCircle2, Info, RefreshCw, Layers,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line, PieChart, Pie, Cell, AreaChart, Area } from 'recharts';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, KPI, Badge, SourceTag, Notice, Field, EmptyState, Progress } from '../../components/UI.jsx';
import { computeZoneView, RISK_FILL } from '../../components/DigitalTwin.jsx';
import { P, stageInfo, STAGES, PRESET_SCENARIOS, resolveInput, runSimulation, r1, r2, MODEL_VERSION } from '../../lib/engine.js';
import { validIrrigation, weatherFor, todayISO, fmt, fmtDate, fmtDateTime, statusLabel, uid, logAudit, notify, farmSimulations, daysAgoISO } from '../../lib/api.js';
import { downloadBlob } from '../../lib/reports.js';

const chart = { grid: '#E7ECE9', axis: '#64746B', tooltip: { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12, fontFamily: 'Manrope' } };
const NoFarm = ({ icon: Icon = Sprout, title, text }) => (
  <div className="page"><Card><EmptyState icon={Icon} title={title} text={text} action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>
);

function useFarmData() {
  const { db } = useApp();
  const { farm, zones } = useFarm();
  const data = useMemo(() => {
    if (!farm) return null;
    const p = (k) => P(db.agronomicParameters, k);
    const stage = stageInfo(db.cropStages, farm.growthStage);
    const w = weatherFor(db, todayISO());
    const et0 = (w && w.et0Mm) || 3.2;
    const kc = Number(stage.kc) || 1;
    const demandDay = et0 * kc * p('greenhouse_factor') * Number(farm.areaHa) * 10;
    const records = validIrrigation(db, farm.id);
    const flow = Number(farm.pumpFlowM3h) || 1, kw = Number(farm.pumpPowerKw) || 0;
    const views = zones.map((z) => ({ z, v: computeZoneView({ zone: z, farm, params: db.agronomicParameters, db }) }));
    return { p, stage, w, et0, kc, demandDay, records, flow, kw, views, daily: Number(farm.dailyIrrigationM3) || 0, el: Number(farm.electricityPriceMadKwh) || 0, wt: Number(farm.waterPriceMadM3) || 0 };
  }, [db, farm, zones]);
  return { db, farm, zones, data };
}

/* ------------------------------------------------------------------ */
export function IrrigationPage() {
  const { db, farm, data } = useFarmData();
  if (!farm) return <NoFarm title="No farm yet" text="Register a farm to manage irrigation." />;
  const d = data;
  const last7 = d.records.slice(-7);
  const avg7 = last7.length ? last7.reduce((a, r) => a + r.actualM3, 0) / last7.length : 0;
  const last30 = d.records.slice(-30);
  const total30 = last30.reduce((a, r) => a + r.actualM3, 0);
  const chartRows = last30.map((r) => ({ date: r.date.slice(5), Planned: r2(r.plannedM3), Actual: r2(r.actualM3) }));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Irrigation Management</h1><p>{farm.name} · {farm.irrigationMethod} · {farm.frequencyPerDay} cycles/day · source: {farm.waterSource}</p></div><div className="page-actions"><Link to="/farmer/simulator" className="btn btn-green"><Droplets size={15} /> Test an irrigation change</Link></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Planned daily volume" value={fmt(d.daily, 1)} unit="m³/day" icon={Droplets} tone="blue" badge={<SourceTag kind="entered" />} hint="Farm irrigation system setting" />
        <KPI label="Actual daily average (7 days)" value={fmt(avg7, 1)} unit="m³/day" icon={Gauge} badge={<SourceTag kind="measured" />} hint={`${avg7 >= d.daily ? '+' : ''}${fmt(((avg7 - d.daily) / Math.max(1, d.daily)) * 100, 1)}% vs plan`} />
        <KPI label="Volume applied (30 days)" value={fmt(total30, 0)} unit="m³" icon={Waves} badge={<SourceTag kind="measured" />} hint={`${last30.length} recorded days · irrigation records`} />
        <KPI label="Remaining allocation" value={fmt(farm.availableWaterM3, 0)} unit="m³" icon={Droplets} badge={<SourceTag kind="entered" />} hint={`≈ ${d.daily > 0 ? Math.floor(farm.availableWaterM3 / d.daily) : '—'} days at planned volume`} />
      </div>
      <Card title="Actual versus planned irrigation" subtitle="Last 30 recorded days. Negative or duplicate records are excluded from this chart and flagged in Risk Analysis." right={<SourceTag kind="measured" />}>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartRows} margin={{ top: 8, right: 10, left: -12, bottom: 0 }} barGap={1}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 10, fill: chart.axis }} interval={2} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" m³" axisLine={false} tickLine={false} width={58} />
            <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${v} m³`, n]} />
            <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
            <Bar dataKey="Planned" fill="#B8C7BF" radius={[3, 3, 0, 0]} />
            <Bar dataKey="Actual" fill="#3298DB" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <div className="grid-2">
        <Card title="Irrigation settings" subtitle="From the farm profile and irrigation system record">
          <ul className="cond-list">
            <li><span><Droplets size={15} /> Method</span><strong>{farm.irrigationMethod}</strong></li>
            <li><span><RefreshCw size={15} /> Frequency</span><strong>{farm.frequencyPerDay} cycles/day</strong></li>
            <li><span><Waves size={15} /> Water source</span><strong>{farm.waterSource}</strong></li>
            <li><span><Waves size={15} /> Available water</span><strong>{fmt(farm.availableWaterM3, 0)} m³ <SourceTag kind="entered" /></strong></li>
            <li><span><Gauge size={15} /> Pump flow / power</span><strong>{farm.pumpFlowM3h} m³/h · {farm.pumpPowerKw} kW</strong></li>
            <li><span><Coins size={15} /> Tariffs</span><strong>{farm.electricityPriceMadKwh} MAD/kWh · {farm.waterPriceMadM3} MAD/m³</strong></li>
          </ul>
          <Notice tone="sand">This prototype does not send commands to pumps or valves. Settings are records only.</Notice>
        </Card>
        <Card title="Recent irrigation records" subtitle="Latest 12 records, including manually entered and imported rows" pad={false}>
          <div className="tbl-wrap tbl-scroll">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Planned</th><th>Actual</th><th>Variance</th><th>Source</th></tr></thead>
              <tbody>
                {[...(db.irrigationRecords || [])].filter((r) => r.farmId === farm.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map((r) => {
                  const bad = Number(r.actualM3) < 0;
                  const varc = r.plannedM3 ? ((Number(r.actualM3) - r.plannedM3) / r.plannedM3) * 100 : 0;
                  return <tr key={r.id} className={bad ? 'row-bad' : ''}><td>{fmtDate(r.date)}</td><td>{fmt(r.plannedM3, 1)} m³</td><td>{bad ? <span className="neg">{fmt(r.actualM3, 1)} m³ (invalid)</span> : `${fmt(r.actualM3, 1)} m³`}</td><td className={Math.abs(varc) > 20 ? 'neg' : ''}>{bad ? 'Flagged' : `${varc >= 0 ? '+' : ''}${fmt(varc, 1)}%`}</td><td><SourceTag kind={r.source === 'manual' ? 'entered' : r.source === 'csv-import' ? 'entered' : 'measured'} /> {r.source}</td></tr>;
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function parseCsv(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows = []; const errors = [];
  lines.forEach((line, i) => {
    const parts = line.split(/[,;]/).map((p) => p.trim().replace(/^"|"$/g, ''));
    if (i === 0 && /date|jour|تاريخ/i.test(parts[0])) return;
    const date = parts[0]; const vol = Number(parts[parts.length - 1]); const zoneRef = parts.length > 2 ? parts[1] : null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(vol)) { errors.push(`Line ${i + 1}: skipped (expected date, optional zone, volume_m3)`); return; }
    rows.push({ date, vol, zoneRef });
  });
  return { rows, errors };
}

export function WaterBudgetPage() {
  const { db, farm, zones, data } = useFarmData();
  const { act, user, pushToast } = useApp();
  const [reading, setReading] = useState({ date: todayISO(), zoneId: '', volume: '' });
  const [csvInfo, setCsvInfo] = useState(null);
  const [err, setErr] = useState('');
  if (!farm) return <NoFarm icon={Waves} title="No farm yet" text="Register a farm to manage your water budget." />;
  const d = data;
  const budget = (db.waterBudgets || []).find((b) => b.farmId === farm.id) || { allocationM3: farm.availableWaterM3, usedM3: 0, remainingM3: farm.availableWaterM3, period: todayISO().slice(0, 7) };
  const remainingPct = budget.allocationM3 > 0 ? Math.max(0, Math.min(100, (budget.remainingM3 / budget.allocationM3) * 100)) : 0;
  const week = d.records.slice(-7).reduce((a, r) => a + r.actualM3, 0);
  const monthRecs = d.records.slice(-30);
  const monthWater = monthRecs.reduce((a, r) => a + r.actualM3, 0);
  const flow = d.flow, kw = d.kw;
  const monthCost = monthWater * d.wt + (monthWater / flow) * kw * d.el;
  const daysLeft = d.daily > 0 ? Math.floor(budget.remainingM3 / d.daily) : null;
  const ghData = (db.greenhouses || []).filter((g) => g.farmId === farm.id).map((g) => {
    const zs = zones.filter((z) => z.greenhouseId === g.id);
    return { name: g.name, irrigation: r2(zs.reduce((a, z) => a + Number(z.dailyIrrigationM3), 0)), areaHa: g.areaHa };
  });

  const alerts = [];
  if (daysLeft != null && daysLeft < d.p('water_alert_days')) alerts.push({ tone: 'red', title: 'Water budget approaching depletion', detail: `About ${daysLeft} days of allocation remain at ${fmt(d.daily, 1)} m³/day (alert below ${d.p('water_alert_days')} days).` });
  const lastReading = (db.sensorReadings || []).filter((s) => s.farmId === farm.id).map((s) => s.timestamp).sort().pop();
  if (!lastReading || (Date.now() - new Date(lastReading).getTime()) / 3600000 > 24) alerts.push({ tone: 'orange', title: 'Missing or outdated measurements', detail: lastReading ? `The latest sensor reading is ${Math.round((Date.now() - new Date(lastReading).getTime()) / 3600000)} hours old.` : 'No sensor readings are recorded for this farm.' });
  if (monthRecs.length >= 7) {
    const avg = monthRecs.reduce((a, r) => a + r.actualM3, 0) / monthRecs.length;
    const recent = d.records.slice(-3);
    if (recent.length && recent.some((r) => Math.abs(r.actualM3 - avg) / Math.max(1, avg) > 0.25)) alerts.push({ tone: 'orange', title: 'Unusual change in water consumption', detail: `The last 3 recorded days differ by more than 25% from the 30-day average of ${fmt(avg, 1)} m³/day.` });
  }
  if (d.demandDay > d.daily) alerts.push({ tone: 'orange', title: 'Estimated demand exceeds planned supply', detail: `Illustrative daily demand is ${fmt(d.demandDay, 1)} m³ versus ${fmt(d.daily, 1)} m³ planned irrigation. Agronomic validation required.` });
  d.views.filter(({ v }) => v.sm < d.p('sm_low') || v.sm > d.p('sm_high') || v.temp > d.p('temp_high')).forEach(({ z, v }) => alerts.push({ tone: 'orange', title: 'Sensor reading outside configured limits', detail: `${z.name}: ${v.sm}% moisture, ${v.temp} °C (limits: moisture ${d.p('sm_low')}–${d.p('sm_high')}%, temperature ≤ ${d.p('temp_high')} °C).` }));

  const saveReading = (e) => {
    e.preventDefault(); setErr('');
    const vol = Number(reading.volume);
    if (!reading.date || !(vol > 0)) { setErr('Enter a date and a volume greater than 0 m³.'); return; }
    if (vol > d.daily * 5) { setErr(`This volume looks unusual (more than 5× the daily plan of ${fmt(d.daily, 1)} m³). Check the measurement or unit.`); return; }
    const zone = zones.find((z) => z.id === reading.zoneId) || zones[0];
    act((dbx, u) => {
      dbx.irrigationRecords.push({ id: uid('IRR'), farmId: farm.id, zoneId: zone ? zone.id : null, date: reading.date, plannedM3: r2(d.daily), actualM3: r2(vol), method: farm.irrigationMethod, source: 'manual', createdAt: new Date().toISOString() });
      const b = dbx.waterBudgets.find((x) => x.farmId === farm.id);
      if (b) { b.usedM3 = r2(b.usedM3 + vol); b.remainingM3 = r2(Math.max(0, b.allocationM3 - b.usedM3)); b.updatedAt = new Date().toISOString(); }
      logAudit(dbx, u, 'Entered manual water reading', 'irrigationRecord', farm.id, `${reading.date}: ${r2(vol)} m³ for ${zone ? zone.name : 'farm'}.`);
    });
    pushToast(`Reading saved: ${r2(vol)} m³ on ${reading.date}.`);
    setReading({ date: todayISO(), zoneId: '', volume: '' });
  };

  const onCsv = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setCsvInfo(null);
    try {
      const text = await file.text();
      const { rows, errors } = parseCsv(text);
      const valid = rows.filter((r) => r.vol >= 0 && r.vol <= d.daily * 10);
      const rejected = rows.length - valid.length;
      if (valid.length === 0) { setCsvInfo({ tone: 'red', text: `No valid rows found in ${file.name}. Expected columns: date (YYYY-MM-DD), optional zone code, volume_m3.${errors.length ? ' ' + errors.slice(0, 3).join(' ') : ''}` }); return; }
      act((dbx, u) => {
        let added = 0; let sum = 0;
        valid.forEach((r) => {
          const zone = zones.find((z) => z.code === r.zoneRef || z.name === r.zoneRef) || zones[0];
          dbx.irrigationRecords.push({ id: uid('IRR'), farmId: farm.id, zoneId: zone ? zone.id : null, date: r.date, plannedM3: r2(d.daily), actualM3: r2(r.vol), method: farm.irrigationMethod, source: 'csv-import', createdAt: new Date().toISOString() });
          added += 1; sum += r.vol;
        });
        const b = dbx.waterBudgets.find((x) => x.farmId === farm.id);
        if (b) { b.usedM3 = r2(b.usedM3 + sum); b.remainingM3 = r2(Math.max(0, b.allocationM3 - b.usedM3)); b.updatedAt = new Date().toISOString(); }
        logAudit(dbx, u, 'Imported CSV sensor records', 'irrigationRecord', farm.id, `${file.name}: ${added} rows imported, ${rejected + errors.length} skipped.`);
      });
      setCsvInfo({ tone: 'green', text: `Imported ${valid.length} row(s) from ${file.name} (${fmt(valid.reduce((a, r) => a + r.vol, 0), 1)} m³). ${rejected + errors.length ? `${rejected + errors.length} invalid row(s) were skipped.` : 'All rows were valid.'}` });
      pushToast(`${valid.length} CSV rows imported.`);
    } catch (ex) { setCsvInfo({ tone: 'red', text: 'The file could not be read. Use a plain CSV file: date,optional zone code,volume_m3.' }); }
    e.target.value = '';
  };
  const sampleCsv = () => {
    const csv = `date,zone,volume_m3\n${daysAgoISO(1)},Z-01,${r1(zones[0] ? zones[0].dailyIrrigationM3 : 10)}\n${daysAgoISO(2)},Z-01,${r1(zones[0] ? zones[0].dailyIrrigationM3 * 0.95 : 9.5)}\n${daysAgoISO(3)},Z-01,${r1(zones[0] ? zones[0].dailyIrrigationM3 * 1.05 : 10.5)}\n`;
    downloadBlob(new Blob([csv], { type: 'text/csv' }), 'AgriSimu_sample_sensor_records.csv');
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Water Budget</h1><p>{farm.name} · period {budget.period} · water source: {farm.waterSource}</p></div><div className="page-actions"><button className="btn btn-outline" onClick={sampleCsv}><Upload size={15} /> Sample CSV</button><Link to="/farmer/simulator" className="btn btn-green"><Waves size={15} /> Simulate a water cut</Link></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Total available water" value={fmt(budget.allocationM3, 0)} unit="m³" icon={Waves} tone="blue" badge={<SourceTag kind="entered" />} hint="Current allocation (water budget)" />
        <KPI label="Daily consumption" value={fmt(d.daily, 1)} unit="m³/day" icon={Droplets} badge={<SourceTag kind="entered" />} hint="Planned irrigation today" />
        <KPI label="Weekly consumption" value={fmt(week, 0)} unit="m³" icon={Droplets} badge={<SourceTag kind="measured" />} hint="Last 7 recorded days" />
        <KPI label="Remaining allocation" value={fmt(budget.remainingM3, 0)} unit="m³" icon={Gauge} tone={daysLeft != null && daysLeft < d.p('water_alert_days') ? 'red' : 'default'} badge={<SourceTag kind="estimated" />} hint={daysLeft != null ? `≈ ${daysLeft} days of availability at today's volume` : '—'} />
      </div>

      <div className="water-top">
        <Card title="Water storage" subtitle="Visual tank follows the remaining allocation (illustrative, not a live sensor)" right={<SourceTag kind="estimated" />}>
          <div className="tank-visual">
            <svg viewBox="0 0 220 220" className="tank-svg" role="img" aria-label={`Water tank ${Math.round(remainingPct)} percent full`}>
              <defs>
                <clipPath id="tankClip"><rect x="52" y="34" width="116" height="150" rx="18" /></clipPath>
                <linearGradient id="tankWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7CC4F2" /><stop offset="1" stopColor="#3298DB" /></linearGradient>
              </defs>
              <rect x="48" y="30" width="124" height="158" rx="20" fill="#F5F2E9" stroke="#102F27" strokeWidth="3" />
              <g clipPath="url(#tankClip)">
                <rect x="52" y={184 - (150 * remainingPct) / 100} width="116" height={(150 * remainingPct) / 100 + 4} fill="url(#tankWater)" />
                <path d={`M 52 ${184 - (150 * remainingPct) / 100} Q 81 ${174 - (150 * remainingPct) / 100} 110 ${184 - (150 * remainingPct) / 100} T 168 ${184 - (150 * remainingPct) / 100} L 168 ${190 - (150 * remainingPct) / 100} L 52 ${190 - (150 * remainingPct) / 100} Z`} fill="#7CC4F2" opacity="0.7" className="tank-wave" />
                {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="60" x2="96" y1={184 - 150 * f} y2={184 - 150 * f} stroke="#102F27" strokeOpacity="0.25" strokeWidth="1" />)}
              </g>
              <rect x="96" y="18" width="28" height="14" rx="4" fill="#102F27" />
              <line x1="40" y1="190" x2="180" y2="190" stroke="#102F27" strokeWidth="4" strokeLinecap="round" />
              <text x="110" y="112" textAnchor="middle" fontSize="30" fontWeight="800" fill={remainingPct < 15 ? '#FFFFFF' : '#102F27'}>{Math.round(remainingPct)}%</text>
              <text x="110" y="130" textAnchor="middle" fontSize="10" fill={remainingPct < 15 ? '#EAF4F8' : '#64746B'}>remaining</text>
            </svg>
            <ul className="tank-legend">
              <li><span>Allocation</span><strong>{fmt(budget.allocationM3, 0)} m³</strong></li>
              <li><span>Recorded use this period</span><strong>{fmt(budget.usedM3, 0)} m³</strong></li>
              <li><span>Remaining</span><strong>{fmt(budget.remainingM3, 0)} m³</strong></li>
              <li><span>Daily consumption</span><strong>{fmt(d.daily, 1)} m³</strong></li>
              <li><span>Estimated days left</span><strong>{daysLeft == null ? '—' : daysLeft + ' days'}</strong></li>
              <li><span>Monthly variable cost (30 days)</span><strong>{fmt(monthCost, 0)} MAD</strong></li>
            </ul>
          </div>
        </Card>
        <Card title="Water usage by greenhouse" subtitle="Planned daily irrigation per greenhouse (from zone records)" right={<SourceTag kind="entered" />}>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={ghData} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" m³" axisLine={false} tickLine={false} width={54} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${v} m³/day`, 'Planned irrigation']} />
              <Bar dataKey="irrigation" fill="#3298DB" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="tbl-wrap">
            <table className="tbl tbl-compact">
              <thead><tr><th>Greenhouse</th><th>Area</th><th>Zones</th><th>Planned irrigation</th><th>Share</th></tr></thead>
              <tbody>{ghData.map((g, i) => {
                const zc = zones.filter((z) => z.greenhouseId === (db.greenhouses.filter((x) => x.farmId === farm.id)[i] || {}).id).length;
                return <tr key={g.name}><td><strong>{g.name}</strong></td><td>{g.areaHa} ha</td><td>{zc}</td><td>{g.irrigation} m³/day</td><td>{Math.round((g.irrigation / Math.max(1, d.daily)) * 100)}%</td></tr>;
              })}</tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Alerts and observations" subtitle="Configurable rules evaluated on the current records">
          {alerts.length === 0 ? <Notice tone="green"><CheckCircle2 size={15} /> No alert rule is currently triggered.</Notice> : (
            <ul className="alert-list">
              {alerts.map((a, i) => <li key={i}><span className={`al-ico al-${a.tone === 'red' ? 'critical' : 'medium'}`}><AlertTriangle size={14} /></span><div><strong>{a.title}</strong><small>{a.detail}</small></div></li>)}
            </ul>
          )}
          <p className="muted small">Rules: depletion below {d.p('water_alert_days')} days · missing measurements older than 24 h · consumption change &gt; 25% · demand above planned supply · readings outside configured limits. Thresholds are illustrative and configurable in Agronomic Parameters.</p>
        </Card>
        <Card title="Add records" subtitle="Manual daily reading or CSV sensor import">
          <form onSubmit={saveReading} className="reading-form">
            <div className="form-row">
              <Field label="Date"><input type="date" value={reading.date} onChange={(e) => setReading((r) => ({ ...r, date: e.target.value }))} /></Field>
              <Field label="Zone"><select value={reading.zoneId} onChange={(e) => setReading((r) => ({ ...r, zoneId: e.target.value }))}><option value="">Whole farm</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.code} — {z.name}</option>)}</select></Field>
            </div>
            <div className="form-row reading-row">
              <Field label="Volume applied (m³)"><input type="number" step="0.1" min="0" value={reading.volume} onChange={(e) => setReading((r) => ({ ...r, volume: e.target.value }))} placeholder="e.g. 8.3" /></Field>
              <button type="submit" className="btn btn-green"><PenLine size={15} /> Save reading</button>
            </div>
            {err && <Notice tone="red">{err}</Notice>}
          </form>
          <div className="csv-import">
            <label className="btn btn-outline btn-block"><Upload size={15} /> Import CSV sensor records<input type="file" accept=".csv,text/csv" onChange={onCsv} hidden /></label>
            <small>CSV columns: <code>date,zone,volume_m3</code> (zone optional; extra columns are ignored, the last column is the volume). Values are validated and skipped rows are reported.</small>
            {csvInfo && <Notice tone={csvInfo.tone}>{csvInfo.text}</Notice>}
          </div>
        </Card>
      </div>

      <Card title="Historical irrigation records" subtitle={`${db.irrigationRecords.filter((r) => r.farmId === farm.id).length} records for ${farm.name} · negative and flagged rows are shown in red`} pad={false}>
        <div className="tbl-wrap tbl-scroll-lg">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Zone</th><th>Planned</th><th>Actual</th><th>Variance</th><th>Source</th><th>Record ID</th></tr></thead>
            <tbody>
              {[...db.irrigationRecords].filter((r) => r.farmId === farm.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 45).map((r) => {
                const bad = Number(r.actualM3) < 0;
                const zone = zones.find((z) => z.id === r.zoneId);
                const varc = r.plannedM3 ? ((Number(r.actualM3) - r.plannedM3) / r.plannedM3) * 100 : 0;
                return <tr key={r.id} className={bad ? 'row-bad' : ''}><td>{fmtDate(r.date)}</td><td>{zone ? `${zone.code} ${zone.name}` : 'Whole farm'}</td><td>{fmt(r.plannedM3, 1)} m³</td><td>{bad ? <span className="neg">{fmt(r.actualM3, 1)} m³ (invalid)</span> : `${fmt(r.actualM3, 1)} m³`}</td><td>{bad ? '—' : `${varc >= 0 ? '+' : ''}${fmt(varc, 1)}%`}</td><td>{r.source === 'manual' ? 'Entered manually' : r.source === 'csv-import' ? 'CSV import' : 'Sensor'}</td><td className="muted">{r.id}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function WeatherPage() {
  const { db, farm, data } = useFarmData();
  const navigate = useNavigate();
  const [dist, setDist] = useState({ on: false, days: 3, boost: 4 });
  const today = todayISO();
  const region = farm ? farm.region : 'Souss-Massa';
  const all = useMemo(() => (db.weatherRecords || []).filter((w) => w.region === region).sort((a, b) => a.date.localeCompare(b.date)), [db, region]);
  const cur = all.find((w) => w.date === today);
  const forecast = all.filter((w) => w.date > today).slice(0, 7);
  const history = all.filter((w) => w.date <= today).slice(-30);
  if (!farm) return <NoFarm icon={CloudSun} title="No farm yet" text="Register a farm to see weather for its region." />;
  const d = data;
  const lastUpdate = all.length ? all[all.length - 1].updatedAt : null;
  const heatThreshold = d.p('temp_high');
  const hotDays = forecast.filter((w) => w.tmaxC >= 34);
  const disturbed = dist.on ? forecast.map((w, i) => (i < dist.days ? { ...w, tmaxC: r1(w.tmaxC + dist.boost), tminC: r1(w.tminC + dist.boost * 0.5), et0Mm: r1(w.et0Mm * d.p('heatwave_et0_factor')), humidityPct: Math.max(20, w.humidityPct - 8), kind: 'disturbed' } : w)) : forecast;
  const distImpact = disturbed.slice(0, 7).reduce((a, w) => a + w.et0Mm * d.kc * d.p('greenhouse_factor') * farm.areaHa * 10, 0);
  const baseImpact = forecast.reduce((a, w) => a + w.et0Mm * d.kc * d.p('greenhouse_factor') * farm.areaHa * 10, 0);
  const wIcon = (w) => (w.rainfallMm >= 1 ? <CloudRain size={18} /> : w.tmaxC >= 34 ? <Sun size={18} /> : <CloudSun size={18} />);

  return (
    <div className="page">
      <div className="page-head"><div><h1>Weather and Climate</h1><p>{region}, Morocco · outdoor weather is kept separate from greenhouse sensor readings.</p></div><div className="page-actions"><Badge tone="sand"><SourceTag kind="demo" /> Synthetic demonstration weather</Badge></div></div>
      <Notice tone="sand"><Info size={15} /><strong>Data source:</strong> {cur ? cur.source : 'Synthetic demonstration weather dataset'} · last update: {lastUpdate ? fmtDateTime(lastUpdate) : '—'} · region {region}. A weather service integration layer is ready for a future external API; no external API or key is connected in this prototype.</Notice>

      <div className="weather-top">
        <Card className="wx-now">
          <div className="wx-now-head"><div><span className="wx-place">{farm.commune}, {region}</span><h2>{cur ? Math.round(cur.tmaxC) : '—'}°<small> / {cur ? Math.round(cur.tminC) : '—'}°</small></h2><span className="wx-day">Today · {fmtDate(today)} · observed (demo)</span></div><span className="wx-big">{cur ? wIcon(cur) : <CloudSun size={26} />}</span></div>
          <div className="wx-now-grid">
            <div><span><Thermometer size={14} /> Min / max</span><strong>{cur ? `${cur.tminC} / ${cur.tmaxC} °C` : '—'}</strong><SourceTag kind="measured" /></div>
            <div><span><Wind size={14} /> Relative humidity</span><strong>{cur ? `${cur.humidityPct}%` : '—'}</strong><SourceTag kind="measured" /></div>
            <div><span><CloudRain size={14} /> Rainfall</span><strong>{cur ? `${cur.rainfallMm} mm` : '—'}</strong><SourceTag kind="measured" /></div>
            <div><span><Wind size={14} /> Wind speed</span><strong>{cur ? `${cur.windKmh} km/h` : '—'}</strong><SourceTag kind="measured" /></div>
            <div><span><Sun size={14} /> Solar radiation</span><strong>{cur ? `${cur.solarMj} MJ/m²` : '—'}</strong><SourceTag kind="measured" /></div>
            <div><span><Waves size={14} /> Reference ET0</span><strong>{cur ? `${cur.et0Mm} mm/day` : '—'}</strong><SourceTag kind="estimated" /></div>
          </div>
          {hotDays.length > 0 && <div className="heat-banner"><Sun size={16} /><div><strong>Heatwave indicator</strong><span>{hotDays.length} forecast day(s) at or above 34 °C: {hotDays.map((h) => `${fmtDate(h.date)} (${h.tmaxC} °C)`).join(', ')}. Outdoor values are not greenhouse values.</span></div></div>}
        </Card>
        <Card title="Greenhouse measurements" subtitle="Latest zone readings — separate from outdoor weather" right={<SourceTag kind="measured" />}>
          <ul className="cond-list">
            <li><span><Thermometer size={15} /> Indoor temperature (avg)</span><strong>{fmt(d.views.reduce((a, x) => a + x.v.temp, 0) / Math.max(1, d.views.length), 1)} °C</strong></li>
            <li><span><Wind size={15} /> Relative humidity (avg)</span><strong>{Math.round(d.views.reduce((a, x) => a + x.v.hum, 0) / Math.max(1, d.views.length))}%</strong></li>
            <li><span><Droplets size={15} /> Soil moisture (avg)</span><strong>{fmt(d.views.reduce((a, x) => a + x.v.sm, 0) / Math.max(1, d.views.length), 1)}%</strong></li>
            <li><span><Gauge size={15} /> Review thresholds</span><strong>{d.p('temp_high')} °C · moisture {d.p('sm_low')}–{d.p('sm_high')}%</strong></li>
          </ul>
          <p className="muted small">Outdoor conditions drive the illustrative ET0 demand model. Indoor sensor readings feed the twin and risk flags. Both remain clearly labelled.</p>
        </Card>
      </div>

      <Card title="Seven-day forecast" subtitle="Synthetic demonstration forecast · heatwave indicator uses 34 °C outdoor maximum" right={dist.on ? <Badge tone="orange">Disturbance simulated</Badge> : <Badge tone="sand">Demo forecast</Badge>}>
        <div className="forecast-strip">
          {disturbed.map((w) => (
            <div key={w.date} className={`fc-day ${dist.on && w.kind === 'disturbed' ? 'disturbed' : ''} ${w.tmaxC >= 34 ? 'hot' : ''}`}>
              <span className="fc-date">{new Date(w.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short' })}<small>{w.date.slice(8)}/{w.date.slice(5, 7)}</small></span>
              <span className="fc-ico">{wIcon(w)}{dist.on && w.kind === 'disturbed' && <em>+{dist.boost}°</em>}</span>
              <strong>{Math.round(w.tmaxC)}° <small>{Math.round(w.tminC)}°</small></strong>
              <span className="fc-meta">ET0 {w.et0Mm} mm</span>
              <span className="fc-meta">{w.humidityPct}% RH · {w.rainfallMm} mm</span>
              {w.tmaxC >= 34 && <Badge tone="orange">Heat</Badge>}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid-2">
        <Card title="Simulate a weather disturbance" subtitle="Preview a heatwave on the forecast and its effect on estimated crop demand">
          <div className="dist-controls">
            <label className="switch-row"><input type="checkbox" checked={dist.on} onChange={(e) => setDist((s) => ({ ...s, on: e.target.checked }))} /><span>Apply disturbance to the forecast preview</span></label>
            <label className="field-inline"><span>Heatwave length</span><select value={dist.days} onChange={(e) => setDist((s) => ({ ...s, days: Number(e.target.value) }))} disabled={!dist.on}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} day{n > 1 ? 's' : ''}</option>)}</select></label>
            <label className="field-inline"><span>Temperature boost</span><select value={dist.boost} onChange={(e) => setDist((s) => ({ ...s, boost: Number(e.target.value) }))} disabled={!dist.on}>{[2, 4, 6, 8].map((n) => <option key={n} value={n}>+{n} °C</option>)}</select></label>
          </div>
          {dist.on ? (
            <div className="dist-result">
              <div className="dist-stat"><span>7-day estimated crop demand</span><strong>{fmt(baseImpact, 1)} → {fmt(distImpact, 1)} m³</strong><small>{distImpact > baseImpact ? '+' : ''}{fmt(distImpact - baseImpact, 1)} m³ ({baseImpact > 0 ? fmt(((distImpact - baseImpact) / baseImpact) * 100, 1) : 0}%)</small></div>
              <div className="dist-stat"><span>Illustrative ET0 multiplier on hot days</span><strong>× {d.p('heatwave_et0_factor')}</strong><small>Applied because a heatwave is simulated; threshold {heatThreshold} °C</small></div>
              <Notice tone="orange"><AlertTriangle size={15} /> This is a what-if preview using illustrative weather multipliers, not a forecast. Crop response to heat is not modelled. <strong>Agronomic validation required.</strong></Notice>
              <div className="dist-btns"><button className="btn btn-green" onClick={() => navigate('/farmer/simulator')}>Open heatwave scenario in simulator <ArrowRight size={15} /></button><button className="btn btn-outline" onClick={() => setDist((s) => ({ ...s, on: false }))}>Remove disturbance</button></div>
            </div>
          ) : <p className="muted">Turn on the disturbance to add a heatwave to the forecast preview and see the effect on estimated crop demand. The 3-day heatwave preset also exists in the What-If Simulator.</p>}
        </Card>
        <Card title="Observed weather — last 30 days" subtitle="Outdoor temperature and reference evapotranspiration (synthetic)" right={<SourceTag kind="demo" />}>
          <ResponsiveContainer width="100%" height={210}>
            <LineChart data={history.map((w) => ({ date: w.date.slice(5), max: w.tmaxC, min: w.tminC }))} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: chart.axis }} interval={4} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" °C" axisLine={false} tickLine={false} width={52} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${v} °C`, n === 'max' ? 'Max' : 'Min']} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
              <Line dataKey="max" name="Max" stroke="#D97745" strokeWidth={2.2} dot={false} />
              <Line dataKey="min" name="Min" stroke="#3298DB" strokeWidth={2.2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
          <ResponsiveContainer width="100%" height={110}>
            <AreaChart data={history.map((w) => ({ date: w.date.slice(5), et0: w.et0Mm }))} margin={{ top: 4, right: 10, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: chart.axis }} interval={5} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: chart.axis }} unit=" mm" axisLine={false} tickLine={false} width={52} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${v} mm/day`, 'ET0']} />
              <Area type="monotone" dataKey="et0" stroke="#347853" fill="#B8E66B" fillOpacity={0.3} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function CostsPage() {
  const { db, farm, zones, data } = useFarmData();
  const { act, user, pushToast } = useApp();
  const [tar, setTar] = useState(() => (farm ? { el: farm.electricityPriceMadKwh, wt: farm.waterPriceMadM3 } : { el: 1.45, wt: 2.3 }));
  const [err, setErr] = useState('');
  if (!farm) return <NoFarm icon={Coins} title="No farm yet" text="Register a farm to see resource costs." />;
  const d = data;
  const recs = d.records.slice(-30);
  const water30 = recs.reduce((a, r) => a + r.actualM3, 0);
  const hours30 = water30 / d.flow, energy30 = hours30 * d.kw;
  const waterCost = water30 * d.wt, elecCost = energy30 * d.el, total30 = waterCost + elecCost;
  const dailyCost = (d.daily * d.wt) + (d.daily / d.flow) * d.kw * d.el;
  const costPerM3 = water30 > 0 ? total30 / water30 : 0;
  const curve = [-30, -20, -10, 0, 10, 20, 30].map((pct) => {
    const daily = d.daily * (1 + pct / 100);
    const wk = daily * 7;
    return { name: `${pct > 0 ? '+' : ''}${pct}%`, Water: r2(wk * d.wt), Electricity: r2((wk / d.flow) * d.kw * d.el), total: r2((wk * d.wt) + (wk / d.flow) * d.kw * d.el) };
  });
  const presetCosts = PRESET_SCENARIOS.filter((p) => p.key !== 'G').map((p) => {
    const inp = resolveInput(farm, { startDate: todayISO() }, p.key);
    const res = runSimulation({ farm, input: inp, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
    return { key: p.key, name: p.name, ...res.scenario };
  });
  const saveTariffs = (e) => {
    e.preventDefault(); setErr('');
    const el = Number(tar.el), wt = Number(tar.wt);
    if (!(el > 0) || !(wt >= 0)) { setErr('Enter a valid electricity price (> 0) and water price (≥ 0).'); return; }
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === farm.id);
      f.electricityPriceMadKwh = el; f.waterPriceMadM3 = wt; f.updatedAt = new Date().toISOString();
      const t0 = dbx.resourceTariffs.find((x) => x.region === f.region); if (t0) { t0.electricityMadKwh = el; t0.waterMadM3 = wt; t0.updatedAt = new Date().toISOString(); }
      logAudit(dbx, u, 'Updated resource tariffs', 'farm', farm.id, `Electricity ${el} MAD/kWh, water ${wt} MAD/m³.`);
    });
    pushToast('Tariffs updated. Future simulations use the new values.');
  };
  const resetTariffs = () => { setTar({ el: 1.45, wt: 2.3 }); };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Resource Costs</h1><p>{farm.name} · estimated from irrigation records, pump characteristics and tariffs.</p></div><div className="page-actions"><Link to="/farmer/simulator" className="btn btn-green"><Coins size={15} /> Simulate cost changes</Link></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Daily variable cost" value={fmt(dailyCost, 1)} unit="MAD/day" icon={Coins} tone="orange" badge={<SourceTag kind="estimated" />} hint={`Water ${fmt(d.daily * d.wt, 1)} + pumping ${fmt((d.daily / d.flow) * d.kw * d.el, 1)} MAD`} />
        <KPI label="Last 30 recorded days" value={fmt(total30, 0)} unit="MAD" icon={Coins} badge={<SourceTag kind="estimated" />} hint={`${fmt(water30, 0)} m³ · ${fmt(hours30, 1)} pump hours`} />
        <KPI label="Cost per m³ applied" value={fmt(costPerM3, 2)} unit="MAD/m³" icon={Droplets} badge={<SourceTag kind="estimated" />} hint="Water + electricity cost divided by volume" />
        <KPI label="Cost per hectare (30 days)" value={fmt(total30 / Math.max(0.1, farm.areaHa), 0)} unit="MAD/ha" icon={Sprout} badge={<SourceTag kind="estimated" />} hint={`${farm.areaHa} ha greenhouse area`} />
      </div>
      <div className="grid-2">
        <Card title="Cost structure — last 30 recorded days" right={<SourceTag kind="estimated" />}>
          <div className="pie-wrap">
            <ResponsiveContainer width="52%" height={200}>
              <PieChart>
                <Pie data={[{ name: 'Water', value: r2(waterCost) }, { name: 'Electricity', value: r2(elecCost) }]} dataKey="value" innerRadius={48} outerRadius={74} paddingAngle={2} stroke="none"><Cell fill="#3298DB" /><Cell fill="#D97745" /></Pie>
                <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${fmt(v, 1)} MAD`, '']} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="pie-legend">
              <li><i style={{ background: '#3298DB' }} /><span>Water · {fmt(water30, 1)} m³ × {d.wt} MAD/m³</span><strong>{fmt(waterCost, 1)} MAD</strong></li>
              <li><i style={{ background: '#D97745' }} /><span>Electricity · {fmt(energy30, 1)} kWh ({fmt(hours30, 1)} h)</span><strong>{fmt(elecCost, 1)} MAD</strong></li>
              <li className="pie-total"><span>Total variable cost</span><strong>{fmt(total30, 1)} MAD</strong></li>
            </ul>
          </div>
          <p className="muted small">Fixed costs, labour, fertilisers, depreciation and financing are not included. Values are estimates.</p>
        </Card>
        <Card title="Tariffs" subtitle="Used by the simulator and cost calculations">
          <form onSubmit={saveTariffs}>
            <div className="form-row">
              <Field label="Electricity price (MAD/kWh)"><input type="number" step="0.01" min="0" value={tar.el} onChange={(e) => setTar((s) => ({ ...s, el: e.target.value }))} /></Field>
              <Field label="Water price (MAD/m³)"><input type="number" step="0.01" min="0" value={tar.wt} onChange={(e) => setTar((s) => ({ ...s, wt: e.target.value }))} /></Field>
            </div>
            {err && <Notice tone="red">{err}</Notice>}
            <div className="tar-btns"><button type="submit" className="btn btn-green"><CheckCircle2 size={15} /> Save tariffs</button><button type="button" className="btn btn-outline" onClick={resetTariffs}>Reset to demo defaults</button></div>
          </form>
          <p className="muted small">Demo defaults: 1.45 MAD/kWh and 2.30 MAD/m³ (illustrative Souss-Massa tariffs, <SourceTag kind="demo" />). Replace them with your contract values.</p>
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Weekly cost sensitivity" subtitle="How the variable cost changes with daily irrigation volume (pump 12 m³/h · 7.5 kW replaced by farm values)">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={curve} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" MAD" axisLine={false} tickLine={false} width={58} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${fmt(v, 1)} MAD`, n]} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
              <Bar dataKey="Water" stackId="s" fill="#3298DB" />
              <Bar dataKey="Electricity" stackId="s" fill="#D97745" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="muted small">Illustrative calculation with current tariffs: {d.el} MAD/kWh and {d.wt} MAD/m³, pump {d.flow} m³/h · {d.kw} kW. Cost only — not a recommendation.</p>
        </Card>
        <Card title="Preset scenarios — 7-day variable cost" pad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Scenario</th><th>Water</th><th>Pumping</th><th>Electricity</th><th>Water cost</th><th>Electricity cost</th><th>Total</th></tr></thead>
              <tbody>{presetCosts.map((x) => <tr key={x.key}><td><strong>{x.key}</strong> · {PRESET_SCENARIOS.find((p) => p.key === x.key).short}</td><td>{fmt(x.totalVolumeM3, 0)} m³</td><td>{fmt(x.pumpHours, 1)} h</td><td>{fmt(x.energyKwh, 1)} kWh</td><td>{fmt(x.waterCost, 0)} MAD</td><td>{fmt(x.electricityCost, 0)} MAD</td><td><strong>{fmt(x.totalCost, 0)} MAD</strong></td></tr>)}</tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function CropsPage() {
  const { db, farm, zones, data } = useFarmData();
  if (!farm) return <NoFarm title="No farm yet" text="Register a farm to monitor crops." />;
  const d = data;
  const stages = (db.cropStages && db.cropStages.length ? db.cropStages : STAGES).slice().sort((a, b) => a.order - b.order);
  const curIdx = stages.findIndex((s) => s.name === farm.growthStage);
  const daysToHarvest = farm.expectedHarvest ? Math.ceil((new Date(farm.expectedHarvest) - new Date()) / 86400000) : null;
  const daysPlanted = farm.plantingDate ? Math.max(0, Math.ceil((new Date() - new Date(farm.plantingDate)) / 86400000)) : null;
  return (
    <div className="page">
      <div className="page-head"><div><h1>Crop Monitoring</h1><p>{farm.name} · {farm.crop} · {farm.variety} · {farm.areaHa} ha across {farm.greenhouseCount} greenhouses</p></div><div className="page-actions"><Link to="/farmer/digital-twin" className="btn btn-outline">Open digital twin</Link></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Growth stage" value={d.stage.name.split(' / ')[0]} icon={Sprout} tone="green" badge={<SourceTag kind="entered" />} hint={`Kc ${d.stage.kc} · ${d.stage.name}`} />
        <KPI label="Days since planting" value={daysPlanted == null ? '—' : daysPlanted} unit="days" icon={Sprout} badge={<SourceTag kind="entered" />} hint={`Planted ${fmtDate(farm.plantingDate)}`} />
        <KPI label="Days to expected harvest" value={daysToHarvest == null ? '—' : daysToHarvest} unit="days" icon={Sprout} badge={<SourceTag kind="entered" />} hint={`Expected ${fmtDate(farm.expectedHarvest)}`} />
        <KPI label="Estimated daily water demand" value={fmt(d.demandDay, 1)} unit="m³/day" icon={Droplets} tone="blue" badge={<SourceTag kind="estimated" />} hint={`ET0 ${d.et0} mm × Kc ${d.kc} × ${d.p('greenhouse_factor')} × ${farm.areaHa} ha`} />
      </div>
      <div className="grid-2">
        <Card title="Growth stage timeline" subtitle="Illustrative crop coefficients (Kc) per stage — require local agronomic validation">
          <div className="stage-track">
            {stages.map((s, i) => (
              <div key={s.key} className={`stage-step ${i === curIdx ? 'current' : ''} ${i < curIdx ? 'done' : ''}`}>
                <span className="stage-dot">{i + 1}</span>
                <strong>{s.name}</strong><small>Kc {s.kc}</small>
                {i === curIdx && <Badge tone="green">Current</Badge>}
              </div>
            ))}
          </div>
          <div className="stage-bar"><span style={{ width: `${((curIdx + 1) / stages.length) * 100}%` }} /></div>
          <p className="muted small">Stage change does not happen automatically with the calendar in this prototype: update the growth stage in the farm record (or change it in the simulator) when the crop moves to a new stage.</p>
        </Card>
        <Card title="Crop profile">
          <ul className="cond-list">
            <li><span><Sprout size={15} /> Crop / variety</span><strong>{farm.crop} · {farm.variety}</strong></li>
            <li><span><Sprout size={15} /> Plant density</span><strong>{farm.plantDensity} plants/m²</strong></li>
            <li><span><Layers size={15} /> Estimated plant count</span><strong>{fmt(farm.areaHa * 10000 * farm.plantDensity, 0)} plants (demo)</strong></li>
            <li><span><Droplets size={15} /> Substrate / root zone</span><strong>{farm.substrate} · {farm.rootZone}</strong></li>
            <li><span><Thermometer size={15} /> Greenhouse set-point</span><strong>{farm.greenhouseTemp} °C · {farm.humidityPct}% RH</strong></li>
            <li><span><Gauge size={15} /> Soil / substrate moisture</span><strong>{farm.soilMoisturePct}%</strong></li>
          </ul>
          <p className="muted small">Crop database: {(db.crops || []).length} crops configured (tomato first, plus cucumber, pepper, strawberry, melon and others). Architecture supports more crops and regions.</p>
        </Card>
      </div>
      <Card title="Zones and crop status" subtitle="Latest per-zone readings and estimated demand (illustrative)" pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Zone</th><th>Greenhouse</th><th>Area</th><th>Crop / stage</th><th>Plants</th><th>Daily irrigation</th><th>Soil moisture</th><th>Temp</th><th>Humidity</th><th>Est. demand</th><th>Status</th></tr></thead>
            <tbody>{d.views.map(({ z, v }) => (
              <tr key={z.id}>
                <td><strong>{z.code}</strong> {z.name}</td><td>{z.greenhouseName}</td><td>{z.areaHa} ha</td><td>{z.crop} · {z.growthStage}</td><td>{fmt(z.plants || 0, 0)}</td><td>{fmt(v.irr, 1)} m³/day <SourceTag kind="entered" /></td><td>{v.sm}% <SourceTag kind="measured" /></td><td>{v.temp} °C</td><td>{v.hum}%</td><td>{v.demand} m³/day <SourceTag kind="estimated" /></td>
                <td><Badge tone={v.risk === 'high' ? 'red' : v.risk === 'moderate' ? 'orange' : 'green'}>{v.risk === 'high' ? 'High-risk — review' : v.risk === 'moderate' ? 'Requires attention' : 'In range'}</Badge></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function RiskPage() {
  const { db, farm, zones, data } = useFarmData();
  const { act, user, pushToast } = useApp();
  if (!farm) return <NoFarm icon={ShieldAlert} title="No farm yet" text="Register a farm to see risk analysis." />;
  const d = data;
  const anomalies = (db.anomalies || []).filter((a) => a.farmId === farm.id).sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  const obs = (db.farmObservations || []).filter((o) => o.farmId === farm.id).sort((a, b) => b.date.localeCompare(a.date));
  const sims = farmSimulations(db, farm.id);
  const last = sims[0];
  const farmRisks = last ? last.results.risks : [];
  const coverage = d.demandDay > 0 ? (d.daily / d.demandDay) * 100 : null;
  const askAgro = (a) => {
    act((dbx, u) => {
      const ag = dbx.farms.find((f) => f.id === farm.id).agronomistId;
      if (ag) notify(dbx, ag, 'agronomist', 'Farmer asks about an anomaly', `${u.name} asks about ${a.id}: ${a.issue} (${farm.name}).`, 'alert', '/agronomist/risks');
      logAudit(dbx, u, 'Requested agronomist help on anomaly', 'anomaly', a.id, a.issue);
    });
    pushToast('Your agronomist was notified about this anomaly.');
  };
  const sevTone = { critical: 'red', high: 'orange', medium: 'orange', low: 'grey' };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Risk Analysis</h1><p>{farm.name} · rule-based flags from current readings, the latest simulation and data-quality anomalies.</p></div><div className="page-actions"><Link to="/farmer/simulator" className="btn btn-green"><ShieldAlert size={15} /> Test a risky scenario</Link></div></div>
      <Notice tone="orange"><AlertTriangle size={15} /><strong>Agronomic validation required.</strong> The thresholds below are illustrative and configurable. They are not scientifically validated crop-stress thresholds, and this prototype does not predict yield.</Notice>
      <div className="risk-summary-grid">
        {d.views.map(({ z, v }) => (
          <div key={z.id} className={`risk-zone-card rz-${v.risk}`} style={{ borderTopColor: RISK_FILL[v.risk] }}>
            <div className="rz-head"><div><strong>{z.code} · {z.name}</strong><small>{z.greenhouseName} · {z.areaHa} ha · {z.crop}</small></div><Badge tone={v.risk === 'high' ? 'red' : v.risk === 'moderate' ? 'orange' : 'green'}>{v.risk === 'high' ? 'High risk' : v.risk === 'moderate' ? 'Review' : 'In range'}</Badge></div>
            <div className="rz-metrics"><span>Moisture <strong>{v.sm}%</strong></span><span>Temp <strong>{v.temp} °C</strong></span><span>Coverage <strong>{v.coverage == null ? '—' : Math.round(v.coverage) + '%'}</strong></span></div>
            <small className="rz-note">{RISK_FILL && (v.risk === 'low' ? 'Conditions inside configured ranges.' : v.risk === 'moderate' ? 'At least one reading or estimate is outside the configured range. Review with an agronomist.' : 'A reading or estimate is in the high-priority review zone. Investigate before changing irrigation.')}</small>
          </div>
        ))}
      </div>
      <div className="grid-2">
        <Card title="Farm-level indicators" subtitle="Current readings and the latest simulation">
          <ul className="risk-list">
            <li><Badge tone={coverage != null && coverage < d.p('stress_ratio_threshold') * 100 ? 'orange' : 'green'}>{coverage != null && coverage < d.p('stress_ratio_threshold') * 100 ? 'Review' : 'In range'}</Badge><div><strong>Demand coverage (current practice)</strong><small>Planned {fmt(d.daily, 1)} m³/day covers {coverage == null ? '—' : fmt(coverage, 1) + '%'} of estimated demand ({fmt(d.demandDay, 1)} m³/day). Illustrative ETc model. Agronomic validation required.</small></div></li>
            <li><Badge tone={d.daily > 0 && farm.availableWaterM3 / d.daily < d.p('water_alert_days') ? 'red' : 'green'}>{d.daily > 0 && farm.availableWaterM3 / d.daily < d.p('water_alert_days') ? 'High' : 'In range'}</Badge><div><strong>Water allocation horizon</strong><small>{fmt(farm.availableWaterM3, 0)} m³ available · about {d.daily > 0 ? Math.floor(farm.availableWaterM3 / d.daily) : '—'} days at the planned volume (alert below {d.p('water_alert_days')} days).</small></div></li>
            {farmRisks.map((rk) => <li key={rk.code}><Badge tone={rk.level === 'high' ? 'red' : rk.level === 'moderate' ? 'orange' : 'green'}>{rk.level === 'high' ? 'High' : rk.level === 'moderate' ? 'Review' : 'In range'}</Badge><div><strong>{rk.label} <em className="muted">· latest simulation {last.id}</em></strong><small>{rk.detail}</small></div></li>)}
            {!last && <li className="muted">No simulation yet for this farm. Run one to see scenario-specific risk indicators.</li>}
          </ul>
        </Card>
        <Card title="Data-quality anomalies" subtitle="Detected by rules. Farmers can view and ask for help; agronomists and administrators resolve them." pad={false}>
          {anomalies.length === 0 ? <div className="card-body"><Notice tone="green">No anomaly is recorded for this farm.</Notice></div> : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>ID</th><th>Measurement / issue</th><th>Severity</th><th>Status</th><th>Reviewer</th><th>Action</th></tr></thead>
                <tbody>{anomalies.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.id}</strong><small className="block muted">{fmtDate(a.detectedAt)}</small></td>
                    <td><strong>{a.measurement}</strong><small className="block muted">{a.issue}</small></td>
                    <td><Badge tone={sevTone[a.severity]}>{a.severity}</Badge></td>
                    <td><Badge tone={a.status === 'resolved' ? 'green' : a.status === 'dismissed' ? 'grey' : a.status === 'investigating' ? 'blue' : 'orange'}>{statusLabel(a.status)}</Badge></td>
                    <td>{(db.users.find((u) => u.id === a.assignedTo) || {}).name || '—'}</td>
                    <td>{['open', 'investigating'].includes(a.status) ? <button className="btn btn-outline btn-sm" onClick={() => askAgro(a)}>Ask agronomist</button> : <span className="muted small">Closed</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
      <Card title="Agronomist observations" subtitle="Notes recorded by the agronomist assigned to your farm">
        {obs.length === 0 ? <p className="muted">No observations recorded for this farm yet.</p> : (
          <ul className="obs-list">
            {obs.map((o) => <li key={o.id}><div className="obs-head"><Badge tone="blue">{o.type}</Badge><strong>{(db.users.find((u) => u.id === o.agronomistId) || {}).name || 'Agronomist'}</strong><span className="muted small">{fmtDate(o.date)}</span></div><p>{o.note}</p></li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
