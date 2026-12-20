import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Warehouse, Users, MapPin, FlaskConical, Clock, Droplets, Zap, ShieldAlert, TrendingUp, RefreshCw, Plus, Save, Search, Eye, Download, FileDown, CheckCircle2, AlertTriangle, Info,
  CloudSun, Server, Languages, Settings, Database, Handshake, CreditCard, MessageSquare, LifeBuoy, Send, UserCog, Microscope, ShieldCheck, Building2, BookOpen, Map, Play, FileText, Trash2, Globe, Gauge,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, LineChart, Line } from 'recharts';
import { useApp } from '../../store/AppContext.jsx';
import { Card, KPI, Badge, SourceTag, Notice, EmptyState, Modal, Field, Tabs } from '../../components/UI.jsx';
import { fmt, fmtDate, fmtDateTime, statusLabel, uid, logAudit, notify, todayISO, daysAgoISO, reviewBySim } from '../../lib/api.js';
import { downloadPdf, downloadCsv, downloadBlob } from '../../lib/reports.js';
import { MODEL_VERSION, STAGES, PRESET_SCENARIOS } from '../../lib/engine.js';
import { LANGS } from '../../lib/i18n.js';

const chart = { grid: '#E7ECE9', axis: '#64746B', tooltip: { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12, fontFamily: 'Manrope' } };
const COLORS = ['#102F27', '#3297DB', '#D97745', '#B8E66B', '#347853', '#64746B'];
const PIE = ['#102F27', '#3298DB', '#D97745', '#B8E66B', '#347853', '#F5B942'];
const simTone = (st) => (st === 'validated' ? 'green' : st === 'rejected' ? 'red' : st === 'pending_review' || st === 'additional_info_required' ? 'orange' : st === 'completed' ? 'grey' : 'blue');

function useAdminData() {
  const { db } = useApp();
  return useMemo(() => {
    const farms = db.farms || [];
    const sims = db.simulations || [];
    const users = db.users || [];
    const pending = sims.filter((s) => ['pending_review', 'under_review'].includes(s.status));
    const projectedWater = sims.reduce((a, s) => a + Math.max(0, Number(s.results?.delta?.waterSavedM3) || 0), 0);
    const projectedEnergy = sims.reduce((a, s) => a + Math.max(0, Number(s.results?.delta?.energySavedKwh) || 0), 0);
    const totalArea = farms.reduce((a, f) => a + Number(f.areaHa || 0), 0);
    const farmers = users.filter((u) => u.role === 'farmer');
    return { farms, sims, users, pending, projectedWater, projectedEnergy, totalArea, farmers };
  }, [db]);
}

/* =================== Dashboard =================== */
export function AdminDashboard() {
  const { db } = useApp();
  const a = useAdminData();
  const navigate = useNavigate();
  const activePilots = a.farms.filter((f) => f.status === 'pilot').length;
  const byCommune = {};
  a.farms.forEach((f) => { byCommune[f.commune] = (byCommune[f.commune] || 0) + 1; });
  const communeData = Object.entries(byCommune).map(([name, count]) => ({ name, farms: count, area: a.farms.filter((f) => f.commune === name).reduce((s, f) => s + Number(f.areaHa || 0), 0) }));
  const statusCount = {};
  a.sims.forEach((s) => { statusCount[s.status] = (statusCount[s.status] || 0) + 1; });
  const statusData = Object.entries(statusCount).map(([name, value]) => ({ name: statusLabel(name), value }));
  const last14 = Array.from({ length: 14 }, (_, i) => { const d = daysAgoISO(13 - i); return { date: d.slice(5), simulations: a.sims.filter((s) => s.createdAt.slice(0, 10) === d).length, reviews: (db.agronomistReviews || []).filter((r) => r.createdAt.slice(0, 10) === d).length }; });
  const savedByFarm = a.farms.map((f) => ({ name: f.name.replace('Greenhouses', 'GH').replace(' Farm', ''), saved: +a.sims.filter((s) => s.farmId === f.id).reduce((x, s) => x + Math.max(0, Number(s.results?.delta?.waterSavedM3) || 0), 0).toFixed(1) })).sort((x, y) => y.saved - x.saved).slice(0, 7);
  const pilots = (db.pilotApplications || []).filter((p) => p.status === 'new').length;
  const openAn = (db.anomalies || []).filter((x) => ['open', 'investigating'].includes(x.status)).length;
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Administration Dashboard</h1><p>Platform overview for the Souss-Massa water and resource digital twin. All values are computed from the demonstration database.</p></div>
        <div className="page-actions"><Badge tone="sand"><SourceTag kind="demo" /> Demo dataset</Badge><Link to="/admin/system-reports" className="btn btn-outline"><FileText size={15} /> System reports</Link><Link to="/admin/analytics" className="btn btn-green"><TrendingUp size={15} /> Platform analytics</Link></div>
      </div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Registered farms" value={a.farms.length} icon={Warehouse} tone="green" hint={`${a.farms.filter((f) => f.status === 'pilot').length} pilot · ${a.farms.filter((f) => f.status === 'onboarding').length} onboarding`} />
        <KPI label="Active farmers" value={a.farmers.filter((f) => f.active).length} icon={Users} hint={`${a.users.filter((u) => u.role === 'agronomist').length} agronomists · ${a.users.filter((u) => u.role === 'admin').length} administrator`} />
        <KPI label="Total greenhouse area" value={fmt(a.totalArea, 1)} unit="ha" icon={Map} tone="blue" hint={`${(db.greenhouses || []).length} greenhouses · ${(db.productionZones || []).length} zones`} />
        <KPI label="Simulations performed" value={a.sims.length} icon={FlaskConical} hint={`${a.sims.filter((s) => s.origin !== 'seed').length} created by users since seed`} />
        <KPI label="Scenarios awaiting review" value={a.pending.length} icon={Clock} tone={a.pending.length ? 'orange' : 'green'} hint={`${(db.agronomistReviews || []).filter((r) => r.status === 'pending_review').length} pending · ${(db.agronomistReviews || []).filter((r) => r.status === 'under_review').length} under review`} />
        <KPI label="Estimated water savings (projected)" value={fmt(a.projectedWater, 1)} unit="m³" icon={Droplets} tone="blue" badge={<SourceTag kind="simulated" />} hint="Sum of positive scenario savings — NOT measured" />
        <KPI label="Estimated energy savings (projected)" value={fmt(a.projectedEnergy, 1)} unit="kWh" icon={Zap} tone="orange" badge={<SourceTag kind="simulated" />} hint="Sum of positive scenario savings — NOT measured" />
        <KPI label="Active pilot farms" value={activePilots} icon={Handshake} tone="green" hint={`${pilots} new pilot application(s) waiting`} />
      </div>
      <Notice tone="orange"><AlertTriangle size={15} /><strong>Projected savings are kept separate from measured and verified savings.</strong> The projected figures above are the sum of scenario estimates over different farms and durations; they are not additive field results. <strong>Measured savings:</strong> none recorded (no before/after metering in this prototype). <strong>Verified savings:</strong> none — no third-party verification exists.</Notice>

      <div className="grid-2">
        <Card title="Simulations and reviews — last 14 days" subtitle="Records created per day from the database">
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={last14} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} width={46} />
              <Tooltip contentStyle={chart.tooltip} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
              <Line type="monotone" dataKey="simulations" name="Simulations" stroke="#102F27" strokeWidth={2.4} dot={{ r: 2.5 }} />
              <Line type="monotone" dataKey="reviews" name="Review events" stroke="#D97745" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Farms by commune" subtitle="Souss-Massa demonstration portfolio">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={communeData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.axis }} interval={0} angle={-18} textAnchor="end" height={46} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} width={46} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [v, n === 'farms' ? 'Farms' : 'Hectares']} />
              <Bar dataKey="farms" name="Farms" fill="#347853" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Projected water savings by farm (top 7)" subtitle="Sum of positive scenario estimates per farm — projections, not measured savings">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={savedByFarm} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10, fill: chart.axis }} unit=" m³" axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={104} tick={{ fontSize: 10, fill: chart.axis }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${v} m³ (projected)`, '']} />
              <Bar dataKey="saved" fill="#3298DB" radius={[0, 5, 5, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Simulation status distribution" subtitle="All simulations in the database">
          <div className="pie-wrap">
            <ResponsiveContainer width="55%" height={210}>
              <PieChart><Pie data={statusData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={2} stroke="none">{statusData.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip contentStyle={chart.tooltip} /></PieChart>
            </ResponsiveContainer>
            <ul className="pie-legend">{statusData.map((s, i) => <li key={s.name}><i style={{ background: PIE[i % PIE.length] }} /><span>{s.name}</span><strong>{s.value}</strong></li>)}</ul>
          </div>
        </Card>
      </div>

      <div className="grid-3">
        <Card title="Operations needing attention" subtitle="Open items from the database">
          <ul className="ops-list">
            <li><span><Clock size={15} /> Pending reviews</span><strong>{a.pending.length}</strong><button className="link-btn" onClick={() => navigate('/admin/simulations')}>Open</button></li>
            <li><span><ShieldAlert size={15} /> Open anomalies</span><strong>{openAn}</strong><button className="link-btn" onClick={() => navigate('/admin/anomalies')}>Open</button></li>
            <li><span><Send size={15} /> New pilot applications</span><strong>{pilots}</strong><button className="link-btn" onClick={() => navigate('/admin/pilots')}>Open</button></li>
            <li><span><LifeBuoy size={15} /> Open support requests</span><strong>{(db.supportRequests || []).filter((s) => s.status !== 'resolved').length}</strong><button className="link-btn" onClick={() => navigate('/admin/support')}>Open</button></li>
            <li><span><Database size={15} /> Draft model versions</span><strong>{(db.modelVersions || []).filter((m) => m.status === 'draft').length}</strong><button className="link-btn" onClick={() => navigate('/admin/model-versions')}>Open</button></li>
          </ul>
        </Card>
        <Card title="Platform at a glance">
          <ul className="cond-list">
            <li><span><Warehouse size={15} /> Greenhouses / zones</span><strong>{(db.greenhouses || []).length} / {(db.productionZones || []).length}</strong></li>
            <li><span><Database size={15} /> Verified savings</span><strong>None (not measured)</strong></li>
            <li><span><FlaskConical size={15} /> Active model</span><strong>{MODEL_VERSION}</strong></li>
            <li><span><Users size={15} /> Users</span><strong>{a.users.length}</strong></li>
            <li><span><FileText size={15} /> Reports generated</span><strong>{(db.reports || []).length}</strong></li>
            <li><span><MessageSquare size={15} /> Feedback items</span><strong>{(db.feedback || []).length}</strong></li>
          </ul>
        </Card>
        <Card title="Recent audit activity">
          <ul className="audit-mini">{(db.auditLogs || []).slice(0, 6).map((l) => <li key={l.id}><strong>{l.action}</strong><small>{l.actor} · {fmtDateTime(l.createdAt)}</small></li>)}</ul>
          <button className="link-btn" onClick={() => navigate('/admin/audit-logs')}>View full audit log</button>
        </Card>
      </div>
    </div>
  );
}

/* =================== Analytics =================== */
export function AdminAnalytics() {
  const { db } = useApp();
  const a = useAdminData();
  const scenarioData = PRESET_SCENARIOS.map((p) => ({ name: p.name.replace(' by ', ' ').replace('Current Irrigation Practice', 'Current practice').replace('Water Availability Reduced ', 'Water '), count: a.sims.filter((s) => s.scenarioKey === p.key).length }));
  const cropCount = {}; a.farms.forEach((f) => { cropCount[f.crop] = (cropCount[f.crop] || 0) + 1; });
  const cropData = Object.entries(cropCount).map(([name, value]) => ({ name, value }));
  const regionData = {};
  a.farms.forEach((f) => { regionData[f.commune] = (regionData[f.commune] || 0) + Number(f.areaHa || 0); });
  const areaData = Object.entries(regionData).map(([name, area]) => ({ name, area: +area.toFixed(1) }));
  const season = {};
  a.sims.forEach((s) => { const m = s.createdAt.slice(0, 7); season[m] = (season[m] || 0) + 1; });
  const monthData = Object.entries(season).sort().map(([name, count]) => ({ name, count }));
  const validated = a.sims.filter((s) => s.status === 'validated').length;
  const completed = a.sims.filter((s) => s.status !== 'completed');
  const avgReview = a.sims.filter((s) => s.reviewedAt).reduce((x, s) => x + (new Date(s.reviewedAt) - new Date(s.createdAt)) / 86400000, 0) / Math.max(1, a.sims.filter((s) => s.reviewedAt).length);
  const avgSavingPct = a.sims.filter((s) => s.results.delta.waterSavedM3 > 0).reduce((x, s) => x + s.results.delta.waterSavedPct, 0) / Math.max(1, a.sims.filter((s) => s.results.delta.waterSavedM3 > 0).length);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Platform Analytics</h1><p>Aggregated indicators computed from the demonstration database. Projected figures are shown separately from verified results.</p></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Submitted simulations" value={completed.length} icon={FlaskConical} hint={`${a.sims.length} total · ${a.sims.filter((s) => s.status === 'completed').length} not submitted`} />
        <KPI label="Validation rate (for specified conditions)" value={`${completed.length ? Math.round((validated / completed.length) * 100) : 0}%`} icon={CheckCircle2} tone="green" hint={`${validated} validated of ${completed.length} submitted`} />
        <KPI label="Average projected water saving" value={fmt(avgSavingPct, 1)} unit="%" icon={Droplets} tone="blue" hint="Mean of scenarios with a positive saving — projection" />
        <KPI label="Average review turnaround" value={fmt(avgReview, 1)} unit="days" icon={Clock} hint="From submission to review date" />
      </div>
      <div className="grid-2">
        <Card title="Simulations by scenario type" subtitle="Count of saved simulations per preset (custom scenarios excluded)">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={scenarioData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 9.5, fill: chart.axis }} interval={0} angle={-16} textAnchor="end" height={58} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} width={44} />
              <Tooltip contentStyle={chart.tooltip} />
              <Bar dataKey="count" name="Simulations" fill="#347853" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Greenhouse area by commune (ha)" subtitle="Sum of farm area records">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={areaData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.axis }} interval={0} angle={-18} textAnchor="end" height={50} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" ha" axisLine={false} tickLine={false} width={52} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${v} ha`, 'Area']} />
              <Bar dataKey="area" fill="#3298DB" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Crops in the database" subtitle="Registered farms by crop">
          <div className="pie-wrap">
            <ResponsiveContainer width="52%" height={200}><PieChart><Pie data={cropData} dataKey="value" nameKey="name" innerRadius={46} outerRadius={72} paddingAngle={2} stroke="none">{cropData.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip contentStyle={chart.tooltip} /></PieChart></ResponsiveContainer>
            <ul className="pie-legend">{cropData.map((c, i) => <li key={c.name}><i style={{ background: PIE[i % PIE.length] }} /><span>{c.name}</span><strong>{c.value} farms</strong></li>)}</ul>
          </div>
        </Card>
        <Card title="Simulation activity by month" subtitle="Saved simulations per calendar month">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} width={44} />
              <Tooltip contentStyle={chart.tooltip} />
              <Bar dataKey="count" name="Simulations" fill="#D97745" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
      <Card title="Projected vs measured vs verified savings" pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Category</th><th>Basis</th><th>Water</th><th>Energy</th><th>Status</th></tr></thead>
            <tbody>
              <tr><td><strong>Projected</strong></td><td>Sum of positive scenario estimates (different farms and durations)</td><td>{fmt(a.projectedWater, 1)} m³</td><td>{fmt(a.projectedEnergy, 1)} kWh</td><td><SourceTag kind="simulated" /></td></tr>
              <tr><td><strong>Measured</strong></td><td>Before/after metering on a farm</td><td>No measurement recorded</td><td>No measurement recorded</td><td><SourceTag kind="measured" /></td></tr>
              <tr><td><strong>Verified</strong></td><td>Independent third-party verification</td><td>None</td><td>None</td><td><Badge tone="grey">Not available</Badge></td></tr>
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* =================== Registered Farms =================== */
export function RegisteredFarms() {
  const { db, act, user, pushToast } = useApp();
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [editOpen, setEditOpen] = useState(null);
  const [form, setForm] = useState({ agronomistId: '', status: 'onboarding' });
  const farms = (db.farms || []).filter((f) => `${f.name} ${f.commune} ${f.ownerId} ${f.crop}`.toLowerCase().includes(q.toLowerCase()));
  const agronomists = db.users.filter((u) => u.role === 'agronomist');
  const open = db.farms.find((f) => f.id === openId);
  const startEdit = (f) => { setEditOpen(f); setForm({ agronomistId: f.agronomistId || '', status: f.status || 'onboarding' }); };
  const save = () => {
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === editOpen.id);
      f.agronomistId = form.agronomistId || null; f.status = form.status; f.updatedAt = new Date().toISOString();
      dbx.greenhouses.filter((g) => g.farmId === f.id).forEach((g) => { g.agronomistId = f.agronomistId; });
      const ag = dbx.users.find((x) => x.id === f.agronomistId);
      if (ag) notify(dbx, ag.id, 'agronomist', 'Farm assignment', `You are now assigned to ${f.name} (${f.commune}).`, 'farm', '/agronomist');
      notify(dbx, f.ownerId, 'farmer', 'Farm status updated', `${f.name} is now "${form.status}". Agronomist: ${ag ? ag.name : 'not assigned'}.`, 'farm', '/farmer/farms');
      logAudit(dbx, u, 'Updated farm assignment', 'farm', f.id, `Agronomist ${ag ? ag.name : 'none'} · status ${form.status}.`);
    });
    pushToast('Farm updated and farmer notified.');
    setEditOpen(null);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Registered Farms</h1><p>{db.farms.length} farms with boundaries, greenhouses, zones and irrigation systems. Assign an agronomist or change the farm status.</p></div><div className="page-actions"><label className="mini-search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search farm, commune, owner…" aria-label="Search farms" /></label></div></div>
      <Card pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Farm</th><th>Location</th><th>Area / GH</th><th>Zones</th><th>Crop / stage</th><th>Farmer</th><th>Agronomist</th><th>Status</th><th>Simulations</th><th>Actions</th></tr></thead>
            <tbody>{farms.map((f) => {
              const zc = db.productionZones.filter((z) => z.farmId === f.id).length;
              const sc = db.simulations.filter((s) => s.farmId === f.id).length;
              return (
                <tr key={f.id}>
                  <td><strong>{f.name}</strong><small className="block muted">{f.id}{f.isDemo ? ' · demo farm' : ''}</small></td>
                  <td>{f.commune}, {f.region}</td><td>{f.areaHa} ha · {f.greenhouseCount}</td><td>{zc}</td><td>{f.crop}<small className="block muted">{f.growthStage}</small></td>
                  <td>{f.farmerName}</td><td>{(db.users.find((u) => u.id === f.agronomistId) || {}).name || <span className="muted">Not assigned</span>}</td>
                  <td><Badge tone={f.status === 'pilot' ? 'green' : 'grey'}>{statusLabel(f.status)}</Badge></td><td>{sc}</td>
                  <td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => setOpenId(f.id)}><Eye size={13} /> View</button><button className="btn btn-green btn-sm" onClick={() => startEdit(f)}>Manage</button></div></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </Card>
      <Modal open={!!open} onClose={() => setOpenId(null)} title={open ? open.name : ''} subtitle={open ? `${open.id} · ${open.commune}, ${open.region} · ${open.areaHa} ha · ${open.greenhouseCount} greenhouses` : ''} wide>
        {open && (() => {
          const zones = db.productionZones.filter((z) => z.farmId === open.id);
          const owner = db.users.find((u) => u.id === open.ownerId);
          const bnd = db.farmBoundaries.find((b) => b.farmId === open.id);
          const sims = db.simulations.filter((s) => s.farmId === open.id);
          const an = db.anomalies.filter((a) => a.farmId === open.id);
          return (
            <div className="farm-detail">
              <div className="fd-grid">
                <div><span>Farm manager</span><strong>{open.farmerName} ({owner ? owner.email : open.ownerId})</strong></div>
                <div><span>Agronomist</span><strong>{(db.users.find((u) => u.id === open.agronomistId) || {}).name || 'Not assigned'}</strong></div>
                <div><span>Crop / variety</span><strong>{open.crop} · {open.variety}</strong></div>
                <div><span>Planting / harvest</span><strong>{open.plantingDate} → {open.expectedHarvest}</strong></div>
                <div><span>Substrate / root zone</span><strong>{open.substrate} · {open.rootZone}</strong></div>
                <div><span>Irrigation</span><strong>{open.irrigationMethod} · {open.dailyIrrigationM3} m³/day · {open.frequencyPerDay} cycles/day</strong></div>
                <div><span>Water source / allocation</span><strong>{open.waterSource} · {fmt(open.availableWaterM3, 0)} m³</strong></div>
                <div><span>Pump / tariffs</span><strong>{open.pumpFlowM3h} m³/h · {open.pumpPowerKw} kW · {open.electricityPriceMadKwh} MAD/kWh · {open.waterPriceMadM3} MAD/m³</strong></div>
                <div><span>Coordinates / boundary</span><strong>{open.lat}, {open.lng} · {bnd ? `${bnd.points.length} boundary points` : 'no boundary'}</strong></div>
                <div><span>Simulations / anomalies</span><strong>{sims.length} simulations · {an.length} anomalies</strong></div>
              </div>
              <h4 className="fd-h">Production zones ({zones.length})</h4>
              <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Zone</th><th>Greenhouse</th><th>Area</th><th>Stage</th><th>Daily irrigation</th><th>Moisture</th><th>Temp</th><th>RH</th></tr></thead><tbody>{zones.map((z) => <tr key={z.id}><td><strong>{z.code}</strong> {z.name}</td><td>{z.greenhouseName}</td><td>{z.areaHa} ha</td><td>{z.growthStage}</td><td>{z.dailyIrrigationM3} m³</td><td>{z.soilMoisturePct}%</td><td>{z.tempC} °C</td><td>{z.humidityPct}%</td></tr>)}</tbody></table></div>
            </div>
          );
        })()}
      </Modal>
      <Modal open={!!editOpen} onClose={() => setEditOpen(null)} title={editOpen ? `Manage — ${editOpen.name}` : ''} subtitle={editOpen ? editOpen.id : ''}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setEditOpen(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save changes</button></div>}>
        <Field label="Assigned agronomist"><select value={form.agronomistId} onChange={(e) => setForm((s) => ({ ...s, agronomistId: e.target.value }))}><option value="">Not assigned</option>{agronomists.map((ag) => <option key={ag.id} value={ag.id}>{ag.name}</option>)}</select></Field>
        <Field label="Farm status"><select value={form.status} onChange={(e) => setForm((s) => ({ ...s, status: e.target.value }))}><option value="onboarding">Onboarding</option><option value="pilot">Pilot</option><option value="inactive">Inactive</option></select></Field>
        <Notice tone="sand">Role-based access: the agronomist will see this farm only after assignment. The farmer is notified of the change.</Notice>
      </Modal>
    </div>
  );
}

/* =================== Users =================== */
export function UsersAdmin({ role }) {
  const { db, act, user, pushToast } = useApp();
  const [modal, setModal] = useState(null); // {mode, user}
  const [form, setForm] = useState({ name: '', email: '', phone: '', commune: '', password: '' });
  const [err, setErr] = useState('');
  const titles = { farmer: 'Farm Managers', agronomist: 'Agronomists', admin: 'Administrators' };
  const list = db.users.filter((u) => u.role === role);
  const openAdd = () => { setErr(''); setForm({ name: '', email: '', phone: '', commune: '', password: 'demo1234' }); setModal({ mode: 'add' }); };
  const openEdit = (u) => { setErr(''); setForm({ name: u.name, email: u.email, phone: u.phone || '', commune: u.commune || '', password: '' }); setModal({ mode: 'edit', user: u }); };
  const save = () => {
    setErr('');
    if (!form.name.trim() || !form.email.trim()) { setErr('Name and email are required.'); return; }
    if (modal.mode === 'add' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { setErr('Enter a valid email address.'); return; }
    if (db.users.some((u) => u.email.toLowerCase() === form.email.trim().toLowerCase() && (!modal.user || u.id !== modal.user.id))) { setErr('Another user already uses this email.'); return; }
    const pw = form.password ? hashDemo(form.password) : null;
    if (modal.mode === 'add' && (!pw || form.password.length < 6)) { setErr('Password must have at least 6 characters.'); return; }
    act((dbx, u) => {
      if (modal.mode === 'add') {
        const nu = { id: uid(role === 'farmer' ? 'USR' : role === 'agronomist' ? 'AGRO' : 'ADM'), role, name: form.name.trim(), email: form.email.trim().toLowerCase(), phone: form.phone.trim(), commune: form.commune.trim(), passwordHash: pw, active: true, demo: false, createdAt: new Date().toISOString() };
        dbx.users.push(nu);
        if (role === 'agronomist') notify(dbx, nu.id, 'agronomist', 'Welcome to AgriSimu', 'Your agronomist account was created by an administrator. Farms will appear once assigned.', 'info', '/agronomist');
        logAudit(dbx, u, `Created ${role} account`, 'user', nu.id, `${nu.name} <${nu.email}>`);
      } else {
        const x = dbx.users.find((q) => q.id === modal.user.id);
        x.name = form.name.trim(); x.email = form.email.trim().toLowerCase(); x.phone = form.phone.trim(); x.commune = form.commune.trim();
        if (pw) x.passwordHash = pw;
        logAudit(dbx, u, `Updated ${role} account`, 'user', x.id, `${x.name} <${x.email}>${pw ? ' · password reset' : ''}`);
      }
    });
    pushToast(modal.mode === 'add' ? `${titles[role]} account created.` : 'Account updated.');
    setModal(null);
  };
  const toggle = (u) => {
    act((dbx, actor) => { const x = dbx.users.find((q) => q.id === u.id); x.active = !x.active; logAudit(dbx, actor, x.active ? 'Reactivated account' : 'Deactivated account', 'user', x.id, `${x.name} (${x.role})`); });
    pushToast(u.active ? 'Account deactivated. Sign-in is blocked.' : 'Account reactivated.');
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>{titles[role]}</h1><p>{list.length} account(s). {role === 'agronomist' ? 'Agronomists only see farms assigned to them.' : role === 'farmer' ? 'Farmers only see and manage their own farms.' : 'Administrators manage platform functions.'}</p></div><div className="page-actions"><button className="btn btn-green" onClick={openAdd}><Plus size={15} /> Add {role === 'farmer' ? 'farm manager' : role === 'agronomist' ? 'agronomist' : 'administrator'}</button></div></div>
      <Card pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Commune</th><th>{role === 'farmer' ? 'Farms owned' : role === 'agronomist' ? 'Assigned farms' : 'Admin since'}</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
            <tbody>{list.map((u) => {
              const farms = role === 'farmer' ? db.farms.filter((f) => f.ownerId === u.id) : role === 'agronomist' ? db.farms.filter((f) => f.agronomistId === u.id) : [];
              return (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong><small className="block muted">{u.id}{u.id === user.id ? ' · you' : ''}{u.demo ? ' · demo user' : ''}</small></td>
                  <td>{u.email}</td><td>{u.phone || '—'}</td><td>{u.commune || '—'}</td>
                  <td>{role === 'admin' ? fmtDate(u.createdAt) : farms.length ? farms.map((f) => f.name).join(', ') : <span className="muted">None</span>}</td>
                  <td><Badge tone={u.active ? 'green' : 'grey'}>{u.active ? 'Active' : 'Inactive'}</Badge></td><td>{fmtDate(u.createdAt)}</td>
                  <td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => openEdit(u)}>Edit</button><button className="btn btn-outline btn-sm" onClick={() => toggle(u)} disabled={u.id === user.id}>{u.active ? 'Deactivate' : 'Reactivate'}</button></div></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </Card>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal ? (modal.mode === 'add' ? `Add ${role}` : `Edit — ${modal.user.name}`) : ''}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save</button></div>}>
        {err && <Notice tone="red">{err}</Notice>}
        <div className="form-row"><Field label="Full name *"><input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} /></Field><Field label="Email *"><input type="email" value={form.email} onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))} /></Field></div>
        <div className="form-row"><Field label="Phone"><input value={form.phone} onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))} /></Field><Field label="Commune"><input value={form.commune} onChange={(e) => setForm((s) => ({ ...s, commune: e.target.value }))} /></Field></div>
        <Field label={modal && modal.mode === 'edit' ? 'Set new password (leave empty to keep the current one)' : 'Initial password (min 6 characters)'} hint="Passwords are stored as a simple demo hash — this is a prototype, not production authentication."><input value={form.password} onChange={(e) => setForm((s) => ({ ...s, password: e.target.value }))} placeholder={modal && modal.mode === 'edit' ? 'Unchanged' : ''} /></Field>
      </Modal>
    </div>
  );
}
import { hashPass as hashDemo } from '../../lib/seed.js';

/* =================== Greenhouses =================== */
export function GreenhousesAdmin() {
  const { db } = useApp();
  const [q, setQ] = useState('');
  const rows = (db.greenhouses || []).filter((g) => `${g.name} ${g.farmId} ${g.crop}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Greenhouses</h1><p>{(db.greenhouses || []).length} greenhouse records across {db.farms.length} farms. Each greenhouse groups one or more production zones.</p></div><div className="page-actions"><label className="mini-search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search greenhouse or farm…" aria-label="Search greenhouses" /></label></div></div>
      <Card pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Greenhouse</th><th>Farm</th><th>Area</th><th>Crop / stage</th><th>Zones</th><th>Daily irrigation</th><th>Cover</th><th>Created</th></tr></thead>
            <tbody>{rows.map((g) => { const f = db.farms.find((x) => x.id === g.farmId) || {}; const zs = db.productionZones.filter((z) => z.greenhouseId === g.id); return <tr key={g.id}><td><strong>{g.name}</strong><small className="block muted">{g.code} · {g.id}</small></td><td>{f.name}<small className="block muted">{f.commune}</small></td><td>{g.areaHa} ha</td><td>{g.crop} · {g.growthStage}</td><td>{zs.map((z) => z.code).join(', ')}</td><td>{zs.reduce((a, z) => a + Number(z.dailyIrrigationM3 || 0), 0).toFixed(2)} m³/day</td><td>{g.cover}</td><td>{fmtDate(g.createdAt)}</td></tr>; })}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* =================== Regions =================== */
export function RegionsAdmin() {
  const { db, act, user, pushToast } = useApp();
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ name: '', country: 'Morocco', status: 'planned', note: '' });
  const openAdd = () => { setForm({ name: '', country: 'Morocco', status: 'planned', note: '' }); setModal({ mode: 'add' }); };
  const openEdit = (r) => { setForm({ name: r.name, country: r.country, status: r.status, note: r.note }); setModal({ mode: 'edit', row: r }); };
  const save = () => {
    if (!form.name.trim()) { pushToast('Enter a region name.', 'info'); return; }
    act((dbx, u) => {
      if (modal.mode === 'add') { const nr = { id: uid('REG'), ...form, name: form.name.trim() }; dbx.regions.push(nr); logAudit(dbx, u, 'Added agricultural region', 'region', nr.id, nr.name); }
      else { const r = dbx.regions.find((x) => x.id === modal.row.id); Object.assign(r, form, { name: form.name.trim() }); logAudit(dbx, u, 'Updated agricultural region', 'region', r.id, r.name); }
    });
    pushToast('Region saved.');
    setModal(null);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Agricultural Regions</h1><p>Target market and expansion regions. Souss-Massa is the pilot region; other regions are planned. The architecture supports additional crops, regions and countries.</p></div><div className="page-actions"><button className="btn btn-green" onClick={openAdd}><Plus size={15} /> Add region</button></div></div>
      <Card pad={false}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Region</th><th>Country</th><th>Status</th><th>Farms</th><th>Greenhouse area</th><th>Note</th><th></th></tr></thead><tbody>{db.regions.map((r) => { const fs = db.farms.filter((f) => f.region === r.name); return <tr key={r.id}><td><strong>{r.name}</strong><small className="block muted">{r.id}</small></td><td>{r.country}</td><td><Badge tone={r.status === 'pilot region' ? 'green' : 'grey'}>{r.status}</Badge></td><td>{fs.length}</td><td>{fs.reduce((a, f) => a + Number(f.areaHa || 0), 0).toFixed(1)} ha</td><td className="cell-sum">{r.note}</td><td><button className="btn btn-outline btn-sm" onClick={() => openEdit(r)}>Edit</button></td></tr>; })}</tbody></table></div>
      </Card>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal ? (modal.mode === 'add' ? 'Add agricultural region' : `Edit — ${modal.row.name}`) : ''} footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save</button></div>}>
        <div className="form-row"><Field label="Name"><input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} /></Field><Field label="Country"><input value={form.country} onChange={(e) => setForm((s) => ({ ...s, country: e.target.value }))} /></Field></div>
        <Field label="Status"><select value={form.status} onChange={(e) => setForm((s) => ({ ...s, status: e.target.value }))}><option>pilot region</option><option>planned</option><option>active</option></select></Field>
        <Field label="Note"><textarea rows="2" value={form.note} onChange={(e) => setForm((s) => ({ ...s, note: e.target.value }))} /></Field>
      </Modal>
    </div>
  );
}

/* =================== Crops =================== */
export function CropsAdmin() {
  const { db, act, user, pushToast } = useApp();
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ name: '', scientificName: '', initial: 0.6, development: 0.9, flowering: 1.1, harvest: 0.8, cycleDays: 100, system: 'Greenhouse' });
  const openAdd = () => { setForm({ name: '', scientificName: '', initial: 0.6, development: 0.9, flowering: 1.1, harvest: 0.8, cycleDays: 100, system: 'Greenhouse' }); setModal({ mode: 'add' }); };
  const openEdit = (c) => { setForm({ name: c.name, scientificName: c.scientificName, initial: c.kc.initial, development: c.kc.development, flowering: c.kc.flowering, harvest: c.kc.harvest, cycleDays: c.cycleDays, system: c.system }); setModal({ mode: 'edit', row: c }); };
  const save = () => {
    if (!form.name.trim()) { pushToast('Enter a crop name.', 'info'); return; }
    const kc = { initial: Number(form.initial), development: Number(form.development), flowering: Number(form.flowering), harvest: Number(form.harvest) };
    if (Object.values(kc).some((v) => !(v > 0 && v < 2))) { pushToast('Kc values must be between 0 and 2 (illustrative).', 'info'); return; }
    act((dbx, u) => {
      if (modal.mode === 'add') { const nc = { id: uid('CROP'), name: form.name.trim(), scientificName: form.scientificName.trim(), kc, cycleDays: Number(form.cycleDays) || 100, system: form.system, regions: ['Souss-Massa'], status: 'demo', createdAt: new Date().toISOString() }; dbx.crops.push(nc); logAudit(dbx, u, 'Added crop to database', 'crop', nc.id, nc.name); }
      else { const c = dbx.crops.find((x) => x.id === modal.row.id); Object.assign(c, { name: form.name.trim(), scientificName: form.scientificName.trim(), kc, cycleDays: Number(form.cycleDays) || 100, system: form.system }); logAudit(dbx, u, 'Updated crop', 'crop', c.id, c.name); }
    });
    pushToast('Crop saved. Kc values are illustrative and require agronomic validation.');
    setModal(null);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Crop Database</h1><p>{db.crops.length} crops configured. Tomato is the first operational crop; the model supports others through the same Kc-by-stage interface.</p></div><div className="page-actions"><button className="btn btn-green" onClick={openAdd}><Plus size={15} /> Add crop</button></div></div>
      <Notice tone="orange"><Info size={15} /> Crop coefficients (Kc) are illustrative literature-style values. They are not locally calibrated for Souss-Massa. <strong>Agronomic validation required.</strong></Notice>
      <Card pad={false}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Crop</th><th>Scientific name</th><th>Kc initial</th><th>Kc development</th><th>Kc flowering</th><th>Kc harvest</th><th>Cycle (days)</th><th>System</th><th>Farms</th><th></th></tr></thead><tbody>{db.crops.map((c) => <tr key={c.id}><td><strong>{c.name}</strong><small className="block muted">{c.id}</small></td><td><em>{c.scientificName}</em></td><td>{c.kc.initial}</td><td>{c.kc.development}</td><td>{c.kc.flowering}</td><td>{c.kc.harvest}</td><td>{c.cycleDays}</td><td>{c.system}</td><td>{db.farms.filter((f) => f.crop === c.name).length}</td><td><button className="btn btn-outline btn-sm" onClick={() => openEdit(c)}>Edit</button></td></tr>)}</tbody></table></div>
      </Card>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal ? (modal.mode === 'add' ? 'Add crop' : `Edit — ${modal.row.name}`) : ''} footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save crop</button></div>}>
        <div className="form-row"><Field label="Crop name *"><input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} /></Field><Field label="Scientific name"><input value={form.scientificName} onChange={(e) => setForm((s) => ({ ...s, scientificName: e.target.value }))} /></Field></div>
        <div className="form-row form-row-4"><Field label="Kc initial"><input type="number" step="0.05" value={form.initial} onChange={(e) => setForm((s) => ({ ...s, initial: e.target.value }))} /></Field><Field label="Kc development"><input type="number" step="0.05" value={form.development} onChange={(e) => setForm((s) => ({ ...s, development: e.target.value }))} /></Field><Field label="Kc flowering"><input type="number" step="0.05" value={form.flowering} onChange={(e) => setForm((s) => ({ ...s, flowering: e.target.value }))} /></Field><Field label="Kc harvest"><input type="number" step="0.05" value={form.harvest} onChange={(e) => setForm((s) => ({ ...s, harvest: e.target.value }))} /></Field></div>
        <div className="form-row"><Field label="Cycle length (days)"><input type="number" value={form.cycleDays} onChange={(e) => setForm((s) => ({ ...s, cycleDays: e.target.value }))} /></Field><Field label="Production system"><input value={form.system} onChange={(e) => setForm((s) => ({ ...s, system: e.target.value }))} /></Field></div>
      </Modal>
    </div>
  );
}

/* =================== Cooperatives =================== */
export function CooperativesAdmin() {
  const { db, act, user, pushToast } = useApp();
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ name: '', commune: '', members: 0, farmIds: [] });
  const openAdd = () => { setForm({ name: '', commune: '', members: 0, farmIds: [] }); setModal({ mode: 'add' }); };
  const openEdit = (c) => { setForm({ name: c.name, commune: c.commune, members: c.members, farmIds: c.farmIds || [] }); setModal({ mode: 'edit', row: c }); };
  const save = () => {
    if (!form.name.trim()) { pushToast('Enter a cooperative name.', 'info'); return; }
    act((dbx, u) => {
      if (modal.mode === 'add') { const nc = { id: uid('COOP'), name: form.name.trim(), commune: form.commune.trim(), members: Number(form.members) || 0, farmIds: form.farmIds, createdAt: new Date().toISOString() }; dbx.cooperatives.push(nc); logAudit(dbx, u, 'Added cooperative', 'cooperative', nc.id, nc.name); }
      else { const c = dbx.cooperatives.find((x) => x.id === modal.row.id); Object.assign(c, { name: form.name.trim(), commune: form.commune.trim(), members: Number(form.members) || 0, farmIds: form.farmIds }); logAudit(dbx, u, 'Updated cooperative', 'cooperative', c.id, c.name); }
    });
    pushToast('Cooperative saved.');
    setModal(null);
  };
  const toggleFarm = (id) => setForm((s) => ({ ...s, farmIds: s.farmIds.includes(id) ? s.farmIds.filter((x) => x !== id) : [...s.farmIds, id] }));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Cooperatives</h1><p>{db.cooperatives.length} cooperative records (fictional demonstration names).</p></div><div className="page-actions"><button className="btn btn-green" onClick={openAdd}><Plus size={15} /> Add cooperative</button></div></div>
      <Card pad={false}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Cooperative</th><th>Commune</th><th>Members</th><th>Linked farms</th><th>Total area</th><th>Created</th><th></th></tr></thead><tbody>{db.cooperatives.map((c) => { const fs = db.farms.filter((f) => (c.farmIds || []).includes(f.id)); return <tr key={c.id}><td><strong>{c.name}</strong><small className="block muted">{c.id}</small></td><td>{c.commune}</td><td>{c.members}</td><td>{fs.length ? fs.map((f) => f.name).join(', ') : <span className="muted">None</span>}</td><td>{fs.reduce((a, f) => a + Number(f.areaHa || 0), 0).toFixed(1)} ha</td><td>{fmtDate(c.createdAt)}</td><td><button className="btn btn-outline btn-sm" onClick={() => openEdit(c)}>Edit</button></td></tr>; })}</tbody></table></div>
      </Card>
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal ? (modal.mode === 'add' ? 'Add cooperative' : `Edit — ${modal.row.name}`) : ''} footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setModal(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save</button></div>}>
        <div className="form-row"><Field label="Name"><input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} /></Field><Field label="Commune"><input value={form.commune} onChange={(e) => setForm((s) => ({ ...s, commune: e.target.value }))} /></Field></div>
        <Field label="Members (count)"><input type="number" min="0" value={form.members} onChange={(e) => setForm((s) => ({ ...s, members: e.target.value }))} /></Field>
        <div className="field"><span className="field-label">Linked farms</span><div className="check-grid">{db.farms.map((f) => <label key={f.id} className="check-item"><input type="checkbox" checked={form.farmIds.includes(f.id)} onChange={() => toggleFarm(f.id)} /><span>{f.name}</span></label>)}</div></div>
      </Modal>
    </div>
  );
}

/* =================== Simulations =================== */
export function SimulationsAdmin() {
  const { db, pushToast } = useApp();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [openId, setOpenId] = useState(null);
  const all = [...(db.simulations || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const groups = { all: () => true, pending: (s) => ['pending_review', 'under_review'].includes(s.status), decided: (s) => ['validated', 'rejected', 'reviewed', 'additional_info_required'].includes(s.status), completed: (s) => s.status === 'completed' };
  const list = all.filter(groups[tab]).filter((s) => { const f = db.farms.find((x) => x.id === s.farmId) || {}; return `${s.id} ${s.name} ${s.createdBy} ${f.name} ${s.modelVersion}`.toLowerCase().includes(q.toLowerCase()); });
  const open = all.find((s) => s.id === openId);
  const dl = (s, kind) => { const farm = db.farms.find((f) => f.id === s.farmId); if (!farm) return; if (kind === 'csv') downloadCsv(s, farm, db); else downloadPdf(s, farm, db); pushToast(`${kind.toUpperCase()} report for ${s.id} downloaded.`); };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Simulation History</h1><p>All {all.length} simulations across farms. Each row stores inputs, results, model version and review status.</p></div><div className="page-actions"><label className="mini-search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search simulation, farm, scenario…" aria-label="Search simulations" /></label></div></div>
      <div className="list-toolbar"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'all', label: 'All', count: all.length }, { key: 'pending', label: 'Awaiting / under review', count: all.filter(groups.pending).length }, { key: 'decided', label: 'Decision made', count: all.filter(groups.decided).length }, { key: 'completed', label: 'Not submitted', count: all.filter(groups.completed).length }]} /></div>
      <Card pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Simulation</th><th>Farm</th><th>Scenario</th><th>Duration</th><th>Water</th><th>Projected saving</th><th>Cost difference</th><th>Model</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{list.slice(0, 60).map((s) => { const f = db.farms.find((x) => x.id === s.farmId) || {}; const rv = reviewBySim(db, s.id); return (
              <tr key={s.id}>
                <td><strong>{s.id}</strong><small className="block muted">{fmtDate(s.createdAt)} · {s.createdBy}</small></td>
                <td>{f.name}<small className="block muted">{f.commune}</small></td>
                <td><strong>{s.name}</strong><small className="block muted">{s.scenarioKey ? `key ${s.scenarioKey}` : ''}{s.origin === 'seed' ? ' · seed' : ''}</small></td>
                <td>{s.durationDays} days</td><td>{fmt(s.results.scenario.totalVolumeM3, 1)} m³</td>
                <td className={s.results.delta.waterSavedM3 > 0 ? 'pos' : s.results.delta.waterSavedM3 < 0 ? 'neg' : ''}>{s.results.delta.waterSavedM3 >= 0 ? '−' : '+'}{fmt(Math.abs(s.results.delta.waterSavedM3), 1)} m³</td>
                <td>{fmt(s.results.delta.totalCostDelta, 1)} MAD</td><td>{s.modelVersion}</td>
                <td><Badge tone={simTone(s.status)}>{statusLabel(s.status)}</Badge>{rv && <small className="block muted">{rv.id}</small>}</td>
                <td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => setOpenId(s.id)}><Eye size={13} /> View</button><button className="icon-btn" title="PDF" aria-label={`PDF for ${s.id}`} onClick={() => dl(s, 'pdf')}><FileDown size={15} /></button><button className="icon-btn" title="CSV" aria-label={`CSV for ${s.id}`} onClick={() => dl(s, 'csv')}><Download size={15} /></button></div></td>
              </tr>
            ); })}</tbody>
          </table>
        </div>
        {list.length === 0 && <EmptyState icon={FlaskConical} title="No simulation matches your filters" text="Change the tab or search text." />}
      </Card>
      <Modal open={!!open} onClose={() => setOpenId(null)} title={open ? open.name : ''} subtitle={open ? `${open.id} · ${(db.farms.find((f) => f.id === open.farmId) || {}).name} · ${fmtDateTime(open.createdAt)} · ${open.createdBy} · model ${open.modelVersion}` : ''} wide
        footer={open && (<div className="modal-actions">{open.reviewId && <button className="btn btn-green btn-sm" onClick={() => navigate(`/agronomist/reviews/${open.reviewId}`)}>Open review (agronomist view)</button>}<button className="btn btn-outline btn-sm" onClick={() => dl(open, 'pdf')}><FileDown size={14} /> PDF</button><button className="btn btn-outline btn-sm" onClick={() => dl(open, 'csv')}><Download size={14} /> CSV</button></div>)}>
        {open && (() => { const r = open.results; const rv = reviewBySim(db, open.id); return (
          <div className="history-detail">
            <div className="hd-grid">
              <div><span>Total water</span><strong>{fmt(r.scenario.totalVolumeM3, 2)} m³</strong><small>Baseline {fmt(r.baseline.totalVolumeM3, 2)} m³</small></div>
              <div><span>Water saved / added</span><strong>{r.delta.waterSavedM3 >= 0 ? '−' : '+'}{fmt(Math.abs(r.delta.waterSavedM3), 2)} m³</strong><small>{fmt(Math.abs(r.delta.waterSavedPct), 1)}%</small></div>
              <div><span>Energy</span><strong>{fmt(r.scenario.energyKwh, 2)} kWh</strong><small>Baseline {fmt(r.baseline.energyKwh, 2)} kWh</small></div>
              <div><span>Total variable cost</span><strong>{fmt(r.scenario.totalCost, 2)} MAD</strong><small>Baseline {fmt(r.baseline.totalCost, 2)} MAD</small></div>
              <div><span>Supply deficit</span><strong>{fmt(r.scenario.deficitM3, 2)} m³</strong><small>Coverage {r.scenario.coveragePct == null ? '—' : fmt(r.scenario.coveragePct, 1) + '%'}</small></div>
              <div><span>Status</span><strong>{statusLabel(open.status)}</strong><small>{rv ? `Review ${rv.id}` : 'No review record'}</small></div>
            </div>
            <h4 className="res-h">Input snapshot</h4>
            <div className="chip-row">
              <span className="kv">Baseline daily <strong>{fmt(open.input.baselineDailyM3, 1)} m³</strong></span><span className="kv">Irrigation change <strong>{open.input.irrigationPct || 0}%</strong></span><span className="kv">Availability reduction <strong>{open.input.availabilityReductionPct || 0}%</strong></span><span className="kv">Heatwave days <strong>{open.input.heatwaveDays || 0}</strong></span><span className="kv">Temp Δ <strong>{open.input.tempDeltaC || 0} °C</strong></span><span className="kv">Humidity Δ <strong>{open.input.humidityDeltaPct || 0}%</strong></span><span className="kv">Duration <strong>{open.input.durationDays} days</strong></span><span className="kv">Stage <strong>{open.input.growthStage}</strong></span><span className="kv">Kc <strong>{open.input.kc}</strong></span><span className="kv">Tariffs <strong>{open.input.electricityPrice} MAD/kWh · {open.input.waterPrice} MAD/m³</strong></span>
            </div>
            <h4 className="res-h">Risk indicators</h4>
            <ul className="risk-list">{(r.risks || []).map((rk) => <li key={rk.code}><Badge tone={rk.level === 'high' ? 'red' : rk.level === 'moderate' ? 'orange' : 'green'}>{rk.level === 'high' ? 'High' : rk.level === 'moderate' ? 'Review' : 'In range'}</Badge><div><strong>{rk.label}</strong><small>{rk.detail}</small></div></li>)}</ul>
            {rv && <><h4 className="res-h">Agronomic review · {rv.id}</h4><p className="review-comments"><strong>{(db.users.find((u) => u.id === rv.agronomistId) || {}).name || rv.agronomistId}</strong> · {statusLabel(rv.status)} · {rv.reviewDate ? fmtDate(rv.reviewDate) : 'pending'} · model {rv.modelVersion}</p>{rv.comments && <p className="review-comments"><strong>Comments:</strong> {rv.comments}</p>}</>}
            <Notice tone="orange">Projected values from synthetic data. Not scientifically validated advice.</Notice>
          </div>
        ); })()}
      </Modal>
    </div>
  );
}

/* =================== Validation records =================== */
export function ValidationRecordsAdmin() {
  const { db } = useApp();
  const vals = [...(db.validationRecords || [])].sort((a, b) => String(b.validatedAt).localeCompare(String(a.validatedAt)));
  const reviews = [...(db.agronomistReviews || [])].filter((r) => ['validated', 'rejected', 'reviewed', 'additional_info_required', 'pending_review', 'under_review'].includes(r.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Validation Records</h1><p>Every validation record stores scope, specified conditions, model version, reviewing agronomist and date. Validations are not certifications.</p></div></div>
      <Card title={`Validation records (${vals.length})`} pad={false}>
        {vals.length === 0 ? <EmptyState icon={CheckCircle2} title="No validation record" text="When an agronomist validates a scenario for specified conditions, the record appears here." /> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Record</th><th>Farm</th><th>Simulation</th><th>Scope</th><th>Conditions</th><th>Model version</th><th>Validated by</th><th>Date</th></tr></thead><tbody>{vals.map((v) => { const rv = db.agronomistReviews.find((r) => r.id === v.reviewId) || {}; return <tr key={v.id}><td><strong>{v.id}</strong><small className="block muted">review {v.reviewId}</small></td><td>{(db.farms.find((f) => f.id === v.farmId) || {}).name}</td><td>{v.simulationId}<small className="block muted">{(db.simulations.find((s) => s.id === v.simulationId) || {}).name}</small></td><td>{v.scope}</td><td className="cell-sum">{v.conditions}</td><td>{v.modelVersion}</td><td>{(db.users.find((u) => u.id === rv.agronomistId) || {}).name || '—'}</td><td>{fmtDate(v.validatedAt)}</td></tr>; })}</tbody></table></div>
        )}
      </Card>
      <Card title={`All review records (${reviews.length})`} pad={false}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Review</th><th>Farm</th><th>Simulation</th><th>Agronomist</th><th>Status</th><th>Comments</th><th>Review date</th><th>Model</th></tr></thead><tbody>{reviews.map((rv) => <tr key={rv.id}><td><Link to={`/agronomist/reviews/${rv.id}`} className="link-like">{rv.id}</Link></td><td>{(db.farms.find((f) => f.id === rv.farmId) || {}).name}</td><td>{rv.simulationId}</td><td>{(db.users.find((u) => u.id === rv.agronomistId) || {}).name || '—'}</td><td><Badge tone={simTone(rv.status)}>{statusLabel(rv.status)}</Badge></td><td className="cell-sum">{rv.comments || '—'}</td><td>{rv.reviewDate ? fmtDate(rv.reviewDate) : '—'}</td><td>{rv.modelVersion}</td></tr>)}</tbody></table></div>
      </Card>
    </div>
  );
}

/* =================== Roles =================== */
export function RolesAdmin() {
  const { db } = useApp();
  return (
    <div className="page">
      <div className="page-head"><div><h1>Roles and Permissions</h1><p>Role-based access control enforced in the application layer for every workspace.</p></div></div>
      <div className="cards-2">
        {db.roles.map((r) => (
          <Card key={r.id} title={r.name} subtitle={`${r.key} · ${db.users.filter((u) => u.role === r.key).length} user(s)`} right={<Badge tone={r.key === 'admin' ? 'dark' : r.key === 'agronomist' ? 'blue' : 'green'}>{r.key}</Badge>}>
            <ul className="perm-list">{r.permissions.map((p) => <li key={p}><ShieldCheck size={14} /><code>{p}</code></li>)}</ul>
          </Card>
        ))}
      </div>
      <Card title="Access rules as implemented">
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Data / action</th><th>Farmer</th><th>Agronomist</th><th>Administrator</th></tr></thead><tbody>
          <tr><td>Farms</td><td>Own farms only</td><td>Assigned farms only</td><td>All farms</td></tr>
          <tr><td>Run &amp; save simulations</td><td>Own farms</td><td>Not allowed (review only)</td><td>Read, export</td></tr>
          <tr><td>Submit scenario for review</td><td>Own farms</td><td>—</td><td>—</td></tr>
          <tr><td>Review decisions</td><td>View only</td><td>Assigned farms</td><td>View</td></tr>
          <tr><td>Anomaly resolution</td><td>View + ask agronomist</td><td>Assigned farms</td><td>All</td></tr>
          <tr><td>Agronomic parameters</td><td>—</td><td>Propose change</td><td>Edit</td></tr>
          <tr><td>Model versions</td><td>—</td><td>View</td><td>Create draft, approve, archive</td></tr>
          <tr><td>Users, plans, pilots, demo reset</td><td>—</td><td>—</td><td>Manage</td></tr>
          <tr><td>Real account data</td><td>Own only</td><td>—</td><td>—</td></tr>
        </tbody></table></div>
        <p className="muted small">Access is enforced in the service layer (canAccessFarm / visibleFarms helpers) before any record is read or changed in a page. In this browser-hosted prototype the database lives in the browser's local storage, so this is application-level access control, not server-side security.</p>
      </Card>
    </div>
  );
}

/* =================== Pilots =================== */
export function PilotsAdmin() {
  const { db, act, user, pushToast } = useApp();
  const [tab, setTab] = useState('all');
  const [open, setOpen] = useState(null);
  const all = [...(db.pilotApplications || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const list = all.filter((p) => tab === 'all' || p.status === tab);
  const setStatus = (p, status) => {
    act((dbx, u) => { const x = dbx.pilotApplications.find((q) => q.id === p.id); const old = x.status; x.status = status; logAudit(dbx, u, 'Updated pilot application status', 'pilotApplication', x.id, `${x.name}: ${old} → ${status}`); });
    pushToast(`Pilot application ${p.id} set to ${statusLabel(status)}.`);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Pilot Applications</h1><p>{all.length} request(s) from the landing page form and seeded demonstration records. No external email is sent by the prototype.</p></div></div>
      <div className="list-toolbar"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'all', label: 'All', count: all.length }, { key: 'new', label: 'New', count: all.filter((p) => p.status === 'new').length }, { key: 'contacted', label: 'Contacted', count: all.filter((p) => p.status === 'contacted').length }, { key: 'qualified', label: 'Qualified', count: all.filter((p) => p.status === 'qualified').length }, { key: 'declined', label: 'Declined', count: all.filter((p) => p.status === 'declined').length }]} /></div>
      <Card pad={false}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>ID</th><th>Applicant</th><th>Role</th><th>Region</th><th>Area</th><th>Contact</th><th>Status</th><th>Received</th><th>Actions</th></tr></thead><tbody>{list.map((p) => (
          <tr key={p.id}><td><strong>{p.id}</strong></td><td><strong>{p.name}</strong></td><td>{p.role}</td><td>{p.region}</td><td>{p.areaHa ? `${p.areaHa} ha` : '—'}</td><td>{p.email}<small className="block muted">{p.phone || '—'}</small></td><td><Badge tone={p.status === 'new' ? 'orange' : p.status === 'qualified' ? 'green' : p.status === 'declined' ? 'grey' : 'blue'}>{statusLabel(p.status)}</Badge></td><td>{fmtDate(p.createdAt)}</td><td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => setOpen(p)}>View</button><select value={p.status} onChange={(e) => setStatus(p, e.target.value)} aria-label={`Status for ${p.id}`} className="mini-select"><option value="new">New</option><option value="contacted">Contacted</option><option value="qualified">Qualified</option><option value="declined">Declined</option></select></div></td></tr>
        ))}</tbody></table></div>
      </Card>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.name} — ${open.role}` : ''} subtitle={open ? `${open.id} · received ${fmtDate(open.createdAt)} · status ${statusLabel(open.status)}` : ''}>
        {open && (<div className="pilot-view"><p className="pilot-msg">“{open.message}”</p><div className="fd-grid"><div><span>Region</span><strong>{open.region}</strong></div><div><span>Farm area</span><strong>{open.areaHa ? `${open.areaHa} ha` : 'Not given'}</strong></div><div><span>Email</span><strong>{open.email}</strong></div><div><span>Phone</span><strong>{open.phone || '—'}</strong></div></div></div>)}
      </Modal>
    </div>
  );
}

/* =================== Plans / Feedback / Support =================== */
export function PlansAdmin() {
  const { db, act, user, pushToast } = useApp();
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ priceMad: '', active: true });
  const start = (p) => { setOpen(p); setForm({ priceMad: p.priceMad == null ? '' : p.priceMad, active: p.active !== false }); };
  const save = () => {
    act((dbx, u) => {
      const p = dbx.subscriptionPlans.find((x) => x.id === open.id);
      p.priceMad = form.priceMad === '' ? null : Number(form.priceMad); p.active = form.active;
      logAudit(dbx, u, 'Updated subscription plan', 'subscriptionPlan', p.id, `${p.name}: price ${p.priceMad == null ? 'on request' : p.priceMad + ' MAD / ' + p.period}, active ${p.active}`);
    });
    pushToast('Subscription plan updated.');
    setOpen(null);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Subscription Plans</h1><p>Commercial structure for the pilot. Prices are proposals for discussion, not validated market prices.</p></div></div>
      <div className="plans-grid">
        {db.subscriptionPlans.map((p) => (
          <Card key={p.id} title={p.name} subtitle={p.limits} right={<Badge tone={p.active !== false ? 'green' : 'grey'}>{p.active !== false ? 'Active' : 'Hidden'}</Badge>}>
            <div className="plan-price">{p.priceMad == null ? 'On request' : <>{fmt(p.priceMad, 0)} <em>MAD / {p.period}</em></>}</div>
            <ul className="bullet-list">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <button className="btn btn-outline btn-sm" onClick={() => start(p)}>Edit plan</button>
          </Card>
        ))}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Edit — ${open.name}` : ''} subtitle={open ? `${open.limits} · ${open.features.length} included features` : ''} footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setOpen(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save plan</button></div>}>
        <Field label="Price (MAD)" hint="Leave empty for 'on request'."><input type="number" min="0" value={form.priceMad} onChange={(e) => setForm((s) => ({ ...s, priceMad: e.target.value }))} /></Field>
        <label className="switch-row"><input type="checkbox" checked={form.active} onChange={(e) => setForm((s) => ({ ...s, active: e.target.checked }))} /><span>Plan is active (shown as available)</span></label>
      </Modal>
    </div>
  );
}

export function FeedbackAdmin() {
  const { db, act, user, pushToast } = useApp();
  const list = [...(db.feedback || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const mark = (f) => { act((dbx, u) => { const x = dbx.feedback.find((q) => q.id === f.id); x.status = 'read'; logAudit(dbx, u, 'Marked feedback as read', 'feedback', x.id, f.message); }); pushToast('Feedback marked as read.'); };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Customer Feedback</h1><p>{list.length} feedback item(s) collected in the demonstration environment.</p></div></div>
      <div className="cards-2">
        {list.map((f) => (
          <Card key={f.id} title={`${f.user} · ${f.role}`} subtitle={`${fmtDate(f.createdAt)} · rating ${f.rating}/5`} right={<Badge tone={f.status === 'read' ? 'grey' : 'orange'}>{f.status === 'read' ? 'Read' : 'New'}</Badge>}>
            <p className="feedback-msg">“{f.message}”</p>
            {f.status !== 'read' && <button className="btn btn-outline btn-sm" onClick={() => mark(f)}>Mark as read</button>}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SupportAdmin() {
  const { db, act, user, pushToast } = useApp();
  const list = [...(db.supportRequests || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const change = (s, status) => { act((dbx, u) => { const x = dbx.supportRequests.find((q) => q.id === s.id); x.status = status; const owner = dbx.users.find((q) => q.id === x.userId); if (owner) notify(dbx, owner.id, owner.role, `Support request ${statusLabel(status)}`, `${x.subject}: ${status === 'resolved' ? 'This request was resolved.' : 'Your request status changed.'}`, 'support', ''); logAudit(dbx, u, 'Updated support request', 'supportRequest', x.id, `${x.subject}: → ${statusLabel(status)}`); }); pushToast(`Support request ${s.id} set to ${statusLabel(status)}.`); };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Support Requests</h1><p>{list.length} request(s) from farmers and farm managers. Status updates notify the requester.</p></div></div>
      <Card pad={false}>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>ID</th><th>Requester</th><th>Subject / message</th><th>Priority</th><th>Status</th><th>Received</th><th>Actions</th></tr></thead><tbody>{list.map((s) => { const u = db.users.find((x) => x.id === s.userId) || {}; return <tr key={s.id}><td><strong>{s.id}</strong></td><td>{u.name || s.userId}<small className="block muted">{u.email}</small></td><td><strong>{s.subject}</strong><small className="block muted">{s.message}</small></td><td><Badge tone={s.priority === 'high' ? 'red' : s.priority === 'medium' ? 'orange' : 'grey'}>{s.priority}</Badge></td><td><Badge tone={s.status === 'resolved' ? 'green' : s.status === 'in_progress' ? 'blue' : 'orange'}>{statusLabel(s.status)}</Badge></td><td>{fmtDate(s.createdAt)}</td><td><select value={s.status} onChange={(e) => change(s, e.target.value)} aria-label={`Status for ${s.id}`} className="mini-select"><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></td></tr>; })}</tbody></table></div>
      </Card>
    </div>
  );
}

/* =================== Audit / System reports =================== */
export function AuditLogsAdmin() {
  const { db } = useApp();
  const [q, setQ] = useState('');
  const logs = (db.auditLogs || []).filter((l) => `${l.actor} ${l.action} ${l.entity} ${l.entityId} ${l.detail}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const exportCsv = () => {
    const rows = [['ID', 'Timestamp', 'Actor', 'Action', 'Entity', 'Entity ID', 'Detail'], ...logs.map((l) => [l.id, l.createdAt, l.actor, l.action, l.entity, l.entityId, l.detail])];
    downloadBlob(new Blob([rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }), 'AgriSimu_audit_log.csv');
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Audit Logs</h1><p>{logs.length} entries. Every simulation, review, parameter change, anomaly action and profile change is recorded.</p></div><div className="page-actions"><label className="mini-search"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search actor, action, entity…" aria-label="Search audit logs" /></label><button className="btn btn-green" onClick={exportCsv}><Download size={15} /> Export CSV</button></div></div>
      <Card pad={false}>
        <div className="tbl-wrap tbl-scroll-lg"><table className="tbl"><thead><tr><th>Entry</th><th>Timestamp</th><th>Actor</th><th>Action</th><th>Entity</th><th>Detail</th></tr></thead><tbody>{logs.slice(0, 120).map((l) => <tr key={l.id}><td className="muted">{l.id}</td><td>{fmtDateTime(l.createdAt)}</td><td>{l.actor}</td><td><strong>{l.action}</strong></td><td><code>{l.entity}</code><small className="block muted">{l.entityId}</small></td><td className="cell-sum">{l.detail}</td></tr>)}</tbody></table></div>
      </Card>
    </div>
  );
}

export function SystemReportsAdmin() {
  const { db, pushToast } = useApp();
  const a = useAdminData();
  const csv = (name, rows) => { downloadBlob(new Blob([rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }), name); pushToast(`${name} downloaded.`); };
  const exportFarms = () => csv('AgriSimu_farms.csv', [['ID', 'Name', 'Commune', 'Region', 'AreaHa', 'Greenhouses', 'Zones', 'Crop', 'Stage', 'DailyIrrigationM3', 'AvailableWaterM3', 'Status', 'Agronomist', 'Farmer'], ...a.farms.map((f) => [f.id, f.name, f.commune, f.region, f.areaHa, f.greenhouseCount, db.productionZones.filter((z) => z.farmId === f.id).length, f.crop, f.growthStage, f.dailyIrrigationM3, f.availableWaterM3, f.status, (db.users.find((u) => u.id === f.agronomistId) || {}).name || '', f.farmerName])]);
  const exportSims = () => csv('AgriSimu_simulations.csv', [['ID', 'Farm', 'Scenario', 'DurationDays', 'Status', 'ModelVersion', 'CreatedAt', 'WaterBaselineM3', 'WaterScenarioM3', 'WaterSavedM3', 'EnergySavedKWh', 'CostDeltaMAD'], ...a.sims.map((s) => { const f = db.farms.find((x) => x.id === s.farmId) || {}; return [s.id, f.name || '', s.name, s.durationDays, s.status, s.modelVersion, s.createdAt, s.results.baseline.totalVolumeM3, s.results.scenario.totalVolumeM3, s.results.delta.waterSavedM3, s.results.delta.energySavedKwh, s.results.delta.totalCostDelta]; })]);
  const exportAnomalies = () => csv('AgriSimu_anomalies.csv', [['ID', 'Farm', 'Measurement', 'Issue', 'Severity', 'Status', 'DetectedAt', 'ResolvedAt', 'AssignedTo'], ...(db.anomalies || []).map((x) => [x.id, (db.farms.find((f) => f.id === x.farmId) || {}).name || x.farmId, x.measurement, x.issue, x.severity, x.status, x.detectedAt, x.resolvedAt || '', (db.users.find((u) => u.id === x.assignedTo) || {}).name || ''])]);
  return (
    <div className="page">
      <div className="page-head"><div><h1>System Reports</h1><p>Platform-level exports computed from the demonstration database. Projected savings are labelled as projections.</p></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Farms" value={a.farms.length} icon={Warehouse} hint={`${fmt(a.totalArea, 1)} ha · ${(db.productionZones || []).length} zones`} />
        <KPI label="Users" value={a.users.length} icon={Users} hint={`${a.farmers.length} farmers · ${db.users.filter((u) => u.role === 'agronomist').length} agronomists · ${db.users.filter((u) => u.role === 'admin').length} admins`} />
        <KPI label="Simulations" value={a.sims.length} icon={FlaskConical} hint={`${(db.reports || []).length} reports generated · ${(db.auditLogs || []).length} audit entries`} />
        <KPI label="Known issues" value={(db.anomalies || []).length} icon={ShieldAlert} hint={`${(db.anomalies || []).filter((x) => !['resolved', 'dismissed'].includes(x.status)).length} open or under investigation`} />
      </div>
      <div className="cards-2">
        <Card title="Data exports" subtitle="CSV files generated from the current database">
          <div className="export-list">
            <div><div><strong>Farm register</strong><small>Farms, locations, areas, zones, irrigation and assignments</small></div><button className="btn btn-green btn-sm" onClick={exportFarms}><Download size={14} /> farms.csv</button></div>
            <div><div><strong>Simulation register</strong><small>All simulations with water, energy and cost comparisons</small></div><button className="btn btn-green btn-sm" onClick={exportSims}><Download size={14} /> simulations.csv</button></div>
            <div><div><strong>Anomaly register</strong><small>Data-quality anomalies with severity, status and reviewer</small></div><button className="btn btn-green btn-sm" onClick={exportAnomalies}><Download size={14} /> anomalies.csv</button></div>
          </div>
        </Card>
        <Card title="Database tables" subtitle="Records per table in the active database">
          <div className="table-counts">{['users', 'farms', 'farmBoundaries', 'greenhouses', 'productionZones', 'crops', 'cropStages', 'growingConditions', 'irrigationSystems', 'irrigationRecords', 'waterBudgets', 'weatherRecords', 'sensorReadings', 'resourceTariffs', 'agronomicParameters', 'modelVersions', 'simulations', 'simulationScenarios', 'simulationResults', 'riskIndicators', 'agronomistReviews', 'farmObservations', 'validationRecords', 'anomalies', 'notifications', 'reports', 'pilotApplications', 'subscriptionPlans', 'auditLogs', 'feedback', 'supportRequests', 'cooperatives', 'regions', 'teamMembers'].map((t) => <div key={t}><code>{t}</code><strong>{(db[t] || []).length}</strong></div>)}</div>
        </Card>
      </div>
    </div>
  );
}

/* =================== Integrations / Languages =================== */
export function IntegrationsAdmin({ kind }) {
  const { db, act, user, pushToast } = useApp();
  const cfg = ((db.meta && db.meta.integrations) || {})[kind] || {};
  const weather = kind === 'weather';
  const [form, setForm] = useState(() => weather ? { provider: cfg.provider || 'Demonstration dataset (built-in)', apiUrl: cfg.apiUrl || '', region: cfg.region || 'Souss-Massa', enabled: false } : { gateway: cfg.gateway || 'DEMO-GW-01', protocol: cfg.protocol || 'Demo simulation', endpoint: cfg.endpoint || '', syncMinutes: cfg.syncMinutes || 15, enabled: false });
  const [testMsg, setTestMsg] = useState(null);
  const save = (e) => {
    e.preventDefault();
    act((dbx, u) => {
      dbx.meta.integrations = dbx.meta.integrations || {};
      dbx.meta.integrations[kind] = { ...form, enabled: false, apiKey: undefined, updatedAt: new Date().toISOString(), updatedBy: u.id };
      logAudit(dbx, u, `Updated ${kind} integration configuration`, 'integration', kind, `${weather ? form.provider : form.gateway} · enabled: false (prototype uses demonstration data)`);
    });
    pushToast('Configuration saved. The prototype keeps using demonstration data; no external service is called.');
  };
  const test = () => setTestMsg({ tone: 'orange', text: weather ? 'Not connected in this prototype. No external weather API is called and no API key is stored in the frontend. The synthetic demonstration dataset remains the active source.' : 'Not connected in this prototype. No sensor gateway or physical irrigation equipment is connected. Simulated sensor readings and manual entries remain the active sources.' });
  return (
    <div className="page">
      <div className="page-head"><div><h1>{weather ? 'Weather Integrations' : 'Sensor Integrations'}</h1><p>{weather ? 'Weather service integration layer. Ready for a future external API; currently using a clearly labelled demonstration dataset.' : 'Sensor gateway integration layer. Ready for a future LoRaWAN / MQTT / HTTP gateway; currently using demonstration readings and manual / CSV entries.'}</p></div></div>
      <div className="grid-2">
        <Card title="Current data source" right={<Badge tone="sand"><SourceTag kind="demo" /> Demonstration</Badge>}>
          <ul className="cond-list">
            {weather ? (<><li><span><CloudSun size={15} /> Active provider</span><strong>Built-in synthetic dataset</strong></li><li><span><MapPin size={15} /> Region</span><strong>Souss-Massa</strong></li><li><span><Clock size={15} /> Coverage</span><strong>30 observed days + 7 forecast days</strong></li><li><span><RefreshCw size={15} /> Last data update</span><strong>{fmtDateTime((db.weatherRecords[db.weatherRecords.length - 1] || {}).updatedAt)}</strong></li></>) : (<><li><span><Server size={15} /> Active source</span><strong>Demonstration sensor readings + manual / CSV entries</strong></li><li><span><Gauge size={15} /> Sensor readings stored</span><strong>{(db.sensorReadings || []).length}</strong></li><li><span><MapPin size={15} /> Farms with readings</span><strong>{new Set((db.sensorReadings || []).map((s) => s.farmId)).size} of {db.farms.length}</strong></li><li><span><Clock size={15} /> Oldest reading</span><strong>{fmtDateTime([...(db.sensorReadings || [])].map((s) => s.timestamp).sort()[0])}</strong></li></>)}
          </ul>
          <Notice tone="sand"><Info size={15} /> Integration layer contract: the UI reads data through a provider interface (<code>weatherFor</code> / <code>sensorReadings by farm</code>). An external provider can be added later behind that interface without changing the pages. API credentials must live on a server, never in frontend code.</Notice>
        </Card>
        <Card title="Configuration" subtitle="Saved settings apply to a future integration; they do not activate external calls">
          <form onSubmit={save}>
            {weather ? (
              <>
                <Field label="Provider"><select value={form.provider} onChange={(e) => setForm((s) => ({ ...s, provider: e.target.value }))}><option>Demonstration dataset (built-in)</option><option>Open-Meteo (requires server proxy)</option><option>Custom weather API (requires server proxy)</option></select></Field>
                <Field label="API base URL (future provider)"><input value={form.apiUrl} onChange={(e) => setForm((s) => ({ ...s, apiUrl: e.target.value }))} placeholder="https://api.example.com/weather (not called)" /></Field>
                <Field label="Region"><select value={form.region} onChange={(e) => setForm((s) => ({ ...s, region: e.target.value }))}>{['Souss-Massa', 'Casablanca-Settat', 'Marrakech-Safi', 'Fès-Meknès', 'Oriental'].map((r) => <option key={r}>{r}</option>)}</select></Field>
              </>
            ) : (
              <>
                <div className="form-row"><Field label="Gateway identifier"><input value={form.gateway} onChange={(e) => setForm((s) => ({ ...s, gateway: e.target.value }))} /></Field><Field label="Protocol"><select value={form.protocol} onChange={(e) => setForm((s) => ({ ...s, protocol: e.target.value }))}><option>Demo simulation</option><option>LoRaWAN (future)</option><option>MQTT (future)</option><option>HTTP webhook (future)</option></select></Field></div>
                <Field label="Endpoint URL (future gateway)"><input value={form.endpoint} onChange={(e) => setForm((s) => ({ ...s, endpoint: e.target.value }))} placeholder="mqtts://gateway.example.com (not called)" /></Field>
                <Field label="Sync interval (minutes)"><input type="number" min="1" value={form.syncMinutes} onChange={(e) => setForm((s) => ({ ...s, syncMinutes: e.target.value }))} /></Field>
              </>
            )}
            <label className="switch-row disabled"><input type="checkbox" checked={false} readOnly /><span>Enable live external connection — not available in this prototype</span></label>
            <div className="btn-row"><button type="submit" className="btn btn-green"><Save size={15} /> Save configuration</button><button type="button" className="btn btn-outline" onClick={test}><Play size={14} /> Test connection</button></div>
          </form>
          {testMsg && <Notice tone={testMsg.tone}>{testMsg.text}</Notice>}
          <p className="muted small">API keys are never requested or stored in the frontend. This prototype does not connect physical irrigation equipment and never operates pumps or valves.</p>
        </Card>
      </div>
    </div>
  );
}

export function LanguagesAdmin() {
  const { db, act, user, lang, setLang, pushToast } = useApp();
  const cfg = (db.meta && db.meta.languages) || { enabled: ['en', 'fr', 'ar'], default: 'en' };
  const [form, setForm] = useState(cfg);
  const save = () => {
    if (form.default && !form.enabled.includes(form.default)) { pushToast('The default language must be enabled.', 'info'); return; }
    act((dbx, u) => { dbx.meta.languages = form; logAudit(dbx, u, 'Updated language settings', 'platform', 'languages', `Enabled: ${form.enabled.join(', ')}; default: ${form.default}`); });
    pushToast('Language settings saved.');
  };
  const toggle = (code) => setForm((s) => ({ ...s, enabled: s.enabled.includes(code) ? s.enabled.filter((c) => c !== code) : [...s.enabled, code] }));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Language Settings</h1><p>Supported languages: English, Français and العربية with right-to-left layout. Default currency MAD and time zone Africa/Casablanca.</p></div></div>
      <div className="grid-2">
        <Card title="Languages">
          {LANGS.map((l) => (
            <div key={l.code} className="lang-admin-row">
              <label className="switch-row"><input type="checkbox" checked={form.enabled.includes(l.code)} onChange={() => toggle(l.code)} /><span><strong>{l.label}</strong> ({l.code.toUpperCase()}) · {l.dir === 'rtl' ? 'Right-to-left' : 'Left-to-right'}</span></label>
              <label className="radio-inline"><input type="radio" name="default-lang" checked={form.default === l.code} onChange={() => setForm((s) => ({ ...s, default: l.code }))} /> Default</label>
            </div>
          ))}
          <button className="btn btn-green" onClick={save}><Save size={15} /> Save language settings</button>
          <p className="muted small">Your own interface language: <strong>{lang.toUpperCase()}</strong>. <button className="link-btn" onClick={() => { setLang(lang === 'en' ? 'fr' : lang === 'fr' ? 'ar' : 'en'); }}>Switch now</button></p>
        </Card>
        <Card title="Translation coverage — honest status">
          <ul className="bullet-list">
            <li><strong>Translated:</strong> landing page headings, navigation in all three workspaces, common buttons, simulator presets and controls, digital twin modes, demo access page.</li>
            <li><strong>English only in this prototype:</strong> long tables, help texts, parameter descriptions, generated PDF/CSV reports and notification bodies.</li>
            <li>Arabic switches the whole interface to right-to-left layout; numbers remain Western digits for consistency with the data tables.</li>
            <li>Currency is shown as MAD everywhere; time zone Africa/Casablanca is used for the top-bar date and generated timestamps where supported.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

/* =================== Demo management =================== */
export function DemoAdmin() {
  const { db, resetDemo, isDemo, pushToast } = useApp();
  const [confirm, setConfirm] = useState(false);
  const realInfo = useMemo(() => { try { const r = JSON.parse(localStorage.getItem('agrisimu_db_real_v1') || 'null'); return r ? { users: (r.users || []).length, farms: (r.farms || []).length, simulations: (r.simulations || []).length } : { users: 0, farms: 0, simulations: 0 }; } catch { return { users: 0, farms: 0, simulations: 0 }; } }, [db, confirm]);
  return (
    <div className="page">
      <div className="page-head"><div><h1>Demo Management</h1><p>Demonstration data lives in its own isolated database. Real accounts and real farms are stored separately and are never mixed with demo data.</p></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Demo farms" value={db.farms.length} icon={Warehouse} hint={`${(db.productionZones || []).length} zones · ${(db.greenhouses || []).length} greenhouses`} />
        <KPI label="Demo users" value={db.users.length} icon={Users} hint={`${db.users.filter((u) => u.role === 'farmer').length} farmers · ${db.users.filter((u) => u.role === 'agronomist').length} agronomists · 1 admin`} />
        <KPI label="Demo simulations" value={db.simulations.length} icon={FlaskConical} hint={`${(db.agronomistReviews || []).filter((r) => ['pending_review', 'under_review'].includes(r.status)).length} reviews open · ${(db.anomalies || []).length} anomalies`} />
        <KPI label="Real database (separate)" value={realInfo.farms} icon={Database} tone="green" hint={`${realInfo.users} real account(s) · ${realInfo.simulations} real simulation(s)`} />
      </div>
      <div className="grid-2">
        <Card title="Seed content">
          <ul className="cond-list">
            <li><span>Greenhouse farms</span><strong>{db.farms.length} (10 seeded)</strong></li>
            <li><span>Production zones</span><strong>{(db.productionZones || []).length}</strong></li>
            <li><span>Farm managers / agronomists / admin</span><strong>{db.users.filter((u) => u.role === 'farmer').length} / {db.users.filter((u) => u.role === 'agronomist').length} / {db.users.filter((u) => u.role === 'admin').length}</strong></li>
            <li><span>Irrigation records</span><strong>{(db.irrigationRecords || []).length} (30 days per farm + seeded issues)</strong></li>
            <li><span>Weather records</span><strong>{(db.weatherRecords || []).length} (30 observed + 7 forecast)</strong></li>
            <li><span>Simulations</span><strong>{db.simulations.length} (25 seeded)</strong></li>
            <li><span>Pending agronomic reviews</span><strong>{(db.agronomistReviews || []).filter((r) => ['pending_review', 'under_review'].includes(r.status)).length}</strong></li>
            <li><span>Data-quality anomalies</span><strong>{(db.anomalies || []).length} (10 seeded)</strong></li>
            <li><span>Seeded at</span><strong>{fmtDateTime(db.meta.seededAt)}</strong></li>
          </ul>
        </Card>
        <Card title="Demo controls" subtitle="Administrator-only actions">
          <Notice tone="orange"><AlertTriangle size={15} /><strong>Reset Demo Data</strong> replaces the demonstration database with the original seed. Any changes made in the demo (new farms, simulations, reviews, roles) are lost. Real accounts and real farms are not touched.</Notice>
          <div className="btn-row"><button className="btn btn-danger-solid" onClick={() => setConfirm(true)}><RefreshCw size={15} /> Reset Demo Data</button><Link to="/demo" className="btn btn-outline">Open Demo Access Centre</Link></div>
          <p className="muted small">Isolation: demo data is stored under <code>agrisimu_db_demo_v1</code>; real accounts and real farms are stored under <code>agrisimu_db_real_v1</code>. Demo accounts have no access to the real database and the reverse is true. In this browser-hosted prototype the database is local to the browser.</p>
          {!isDemo && <Notice tone="sand">You are currently signed in to the real database. Resetting demo data will not affect your real data, and you will stay in your real account.</Notice>}
        </Card>
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Reset demonstration data?" subtitle="This cannot be undone for the demo database"
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn-danger-solid" onClick={() => { setConfirm(false); resetDemo(); pushToast('Demo data reset to the seed. Real data untouched.'); }}><RefreshCw size={14} /> Yes, reset demo data</button></div>}>
        <p>The demonstration space returns to the seed: 10 farms, 25 zones, 25 simulations, 8 pending reviews, 10 anomalies, 30 days of weather and irrigation records. Real accounts and real farms are kept.</p>
      </Modal>
    </div>
  );
}

/* =================== Platform settings =================== */
export function PlatformAdmin() {
  const { db, act, user, pushToast } = useApp();
  const cfg = (db.meta && db.meta.platform) || {};
  const [form, setForm] = useState({ platformName: cfg.platformName || 'AgriSimu', supportEmail: cfg.supportEmail || 'support@agrisimu.demo', currency: 'MAD', timezone: 'Africa/Casablanca', maintenanceMode: !!cfg.maintenanceMode, tagline: cfg.tagline || 'Simulate Before You Farm.' });
  const [team, setTeam] = useState(() => (db.teamMembers || []).map((m) => ({ ...m })));
  const [teamMsg, setTeamMsg] = useState('');
  const savePlatform = (e) => {
    e.preventDefault();
    act((dbx, u) => { dbx.meta.platform = { ...(dbx.meta.platform || {}), ...form, currency: 'MAD', timezone: 'Africa/Casablanca', updatedAt: new Date().toISOString() }; logAudit(dbx, u, 'Updated platform settings', 'platform', 'settings', `${form.platformName} · support ${form.supportEmail} · maintenance ${form.maintenanceMode}`); });
    pushToast('Platform settings saved.');
  };
  const setMember = (i, k, v) => setTeam((t) => t.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  const saveTeam = () => {
    if (team.some((m) => !m.name.trim() || !m.role.trim())) { setTeamMsg('Every team member needs a name and a role.'); return; }
    act((dbx, u) => { dbx.teamMembers = team.map((m, i) => ({ ...m, order: i + 1, name: m.name.trim(), role: m.role.trim(), bio: (m.bio || '').trim() })); logAudit(dbx, u, 'Updated team profiles', 'team', 'teamMembers', `${team.length} profile(s) on the landing page.`); });
    setTeamMsg(''); pushToast('Team profiles saved. The landing page About section now shows the new profiles.');
  };
  const addMember = () => setTeam((t) => [...t, { id: uid('TM'), name: '', role: '', bio: '', email: '', linkedin: '', order: t.length + 1, placeholder: false }]);
  const removeMember = (i) => setTeam((t) => t.filter((_, j) => j !== i));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Platform Settings</h1><p>General platform details and the configurable team profiles shown on the landing page.</p></div></div>
      <div className="grid-2">
        <Card title="General settings">
          <form onSubmit={savePlatform}>
            <div className="form-row"><Field label="Platform name"><input value={form.platformName} onChange={(e) => setForm((s) => ({ ...s, platformName: e.target.value }))} /></Field><Field label="Tagline"><input value={form.tagline} onChange={(e) => setForm((s) => ({ ...s, tagline: e.target.value }))} /></Field></div>
            <div className="form-row"><Field label="Support email"><input type="email" value={form.supportEmail} onChange={(e) => setForm((s) => ({ ...s, supportEmail: e.target.value }))} /></Field><Field label="Default currency / time zone"><input value="MAD · Africa/Casablanca" readOnly /></Field></div>
            <label className="switch-row"><input type="checkbox" checked={form.maintenanceMode} onChange={(e) => setForm((s) => ({ ...s, maintenanceMode: e.target.checked }))} /><span>Maintenance notice (shows a banner in the workspaces)</span></label>
            <button type="submit" className="btn btn-green"><Save size={15} /> Save platform settings</button>
          </form>
          <p className="muted small">The tagline and platform name on the public landing page are fixed text in this prototype; the values here are stored for workspace notices and reports.</p>
        </Card>
        <Card title="Account" subtitle="Current administrator">
          <ul className="cond-list"><li><span><UserCog size={15} /> Name</span><strong>{user.name}</strong></li><li><span>Email</span><strong>{user.email}</strong></li><li><span>Role</span><strong>Administrator</strong></li><li><span>Created</span><strong>{fmtDate(user.createdAt)}</strong></li></ul>
          <p className="muted small">Demo administrator credentials for normal sign-in: admin@agrisimu.demo / demo1234. Demo accounts are isolated from real accounts.</p>
        </Card>
      </div>
      <Card title="Team profiles on the landing page" subtitle="Founder profile and configurable placeholders. Do not invent credentials, partnerships or achievements." right={<button className="btn btn-outline btn-sm" onClick={addMember}><Plus size={14} /> Add member</button>}>
        {teamMsg && <Notice tone="red">{teamMsg}</Notice>}
        <div className="team-edit-list">
          {team.map((m, i) => (
            <div key={m.id} className="team-edit-row">
              <div className="form-row">
                <Field label="Name"><input value={m.name} onChange={(e) => setMember(i, 'name', e.target.value)} placeholder="Full name" /></Field>
                <Field label="Role"><input value={m.role} onChange={(e) => setMember(i, 'role', e.target.value)} placeholder="e.g. Agronomy Advisor" /></Field>
              </div>
              <Field label="Short bio (no invented achievements)"><textarea rows="2" value={m.bio || ''} onChange={(e) => setMember(i, 'bio', e.target.value)} /></Field>
              <div className="row-actions">
                <label className="switch-row compact"><input type="checkbox" checked={!!m.placeholder} onChange={(e) => setMember(i, 'placeholder', e.target.checked)} /><span>Show as "profile to be configured" placeholder</span></label>
                <button className="btn btn-outline btn-sm btn-danger" onClick={() => removeMember(i)}><Trash2 size={14} /> Remove</button>
              </div>
            </div>
          ))}
        </div>
        <button className="btn btn-green" onClick={saveTeam}><Save size={15} /> Save team profiles</button>
      </Card>
    </div>
  );
}
