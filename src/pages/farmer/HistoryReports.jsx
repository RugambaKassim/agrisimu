import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, FileText, FileDown, GitCompareArrows, UserCheck, Eye, FlaskConical, Send, MessageSquare, CheckCircle2, Clock, Download, BadgeCheck } from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, Badge, SourceTag, EmptyState, Notice, Modal, Field, Tabs } from '../../components/UI.jsx';
import { fmt, fmtDate, fmtDateTime, statusLabel, farmSimulations, uid, logAudit, notify, todayISO, reviewBySim } from '../../lib/api.js';
import { downloadPdf, downloadCsv } from '../../lib/reports.js';
import { addToTray, loadTray } from '../../lib/tray.js';
import { MODEL_VERSION } from '../../lib/engine.js';
import { useNavigate } from 'react-router-dom';

const statusTone = (st) => (st === 'validated' ? 'green' : st === 'rejected' ? 'red' : st === 'pending_review' ? 'orange' : st === 'additional_info_required' ? 'orange' : st === 'completed' ? 'grey' : 'blue');

export function HistoryPage() {
  const { db, user, t, act, pushToast } = useApp();
  const { farm } = useFarm();
  const navigate = useNavigate();
  const [openId, setOpenId] = useState(null);
  const [filter, setFilter] = useState('all');
  const simsAll = useMemo(() => (db.simulations || []).filter((s) => s.farmId === farm?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [db.simulations, farm]);
  if (!farm) return <div className="page"><Card><EmptyState icon={History} title="No farm selected" text="Register a farm and run a simulation." action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>;
  const sims = simsAll.filter((s) => filter === 'all' || (filter === 'pending' ? ['pending_review', 'under_review'].includes(s.status) : filter === 'validated' ? s.status === 'validated' : filter === 'closed' ? ['reviewed', 'rejected', 'additional_info_required', 'completed'].includes(s.status) : s.status === filter));
  const open = simsAll.find((s) => s.id === openId);
  const totalSaved = simsAll.reduce((a, s) => a + Math.max(0, Number(s.results?.delta?.waterSavedM3) || 0), 0);
  const pending = simsAll.filter((s) => ['pending_review', 'under_review'].includes(s.status)).length;
  const validated = simsAll.filter((s) => s.status === 'validated').length;

  const addCompare = (s) => {
    const cur = loadTray(user.id);
    if (cur.some((x) => x.key === 'sim-' + s.id)) { pushToast('Already in the comparison tray.', 'info'); return; }
    if (cur.length >= 4) { pushToast('Comparison tray is full (4). Remove one on the comparison page.', 'info'); navigate('/farmer/compare'); return; }
    addToTray(user.id, { key: 'sim-' + s.id, label: s.name, farmId: s.farmId, farmName: farm.name, input: s.input, results: s.results, createdAt: s.createdAt });
    pushToast('Added to comparison.');
    navigate('/farmer/compare');
  };
  const download = (s, kind) => {
    if (kind === 'csv') downloadCsv(s, farm, db); else downloadPdf(s, farm, db);
    act((dbx, u) => {
      dbx.reports.unshift({ id: uid('REP'), farmId: farm.id, simulationId: s.id, title: `${s.name} — ${farm.name}`, type: kind === 'csv' ? 'CSV' : 'PDF', createdBy: u.name, createdAt: new Date().toISOString(), summary: `${s.durationDays}-day scenario: baseline ${s.results.baseline.totalVolumeM3} m³, scenario ${s.results.scenario.totalVolumeM3} m³, potential saving ${s.results.delta.waterSavedM3} m³.` });
      logAudit(dbx, u, `Downloaded ${kind.toUpperCase()} report`, 'simulation', s.id, s.name);
    });
    pushToast(`${kind === 'csv' ? 'CSV' : 'PDF'} report downloaded.`);
  };
  const submitReview = (s) => {
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === farm.id);
      let ag = f.agronomistId; if (!ag) { const a = dbx.users.find((x) => x.role === 'agronomist'); if (a) { ag = a.id; f.agronomistId = a.id; } }
      const now = new Date().toISOString();
      const sim = dbx.simulations.find((x) => x.id === s.id);
      if (sim.status !== 'completed') return;
      sim.status = 'pending_review';
      const rv = { id: uid('REV'), simulationId: sim.id, farmId: farm.id, agronomistId: ag, status: 'pending_review', comments: '', modelVersion: sim.modelVersion, reviewDate: null, createdAt: now, reviewedAt: null, observations: '', history: [{ at: now, status: 'pending_review', by: u.id, note: 'Submitted by farmer' }] };
      dbx.agronomistReviews.unshift(rv); sim.reviewId = rv.id;
      if (ag) notify(dbx, ag, 'agronomist', 'Scenario resubmitted for review', `${s.name} (${s.id}) for ${farm.name}.`, 'review', '/agronomist/reviews');
      notify(dbx, u.id, 'farmer', 'Review requested', `${s.name} (${s.id}) was sent for agronomic review.`, 'review', '/farmer/agronomist');
      logAudit(dbx, u, 'Requested agronomist review', 'simulation', s.id, s.name);
    });
    pushToast(`Review requested for ${s.id}.`);
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>Simulation History</h1><p>Every saved scenario for {farm.name}. Saved results persist after refresh and keep their input snapshot and model version ({MODEL_VERSION}).</p></div><div className="page-actions"><Link to="/farmer/simulator" className="btn btn-green"><FlaskConical size={15} /> New simulation</Link></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Saved simulations" value={simsAll.length} icon={History} badge={<SourceTag kind="simulated" />} hint="Stored in the platform database" />
        <KPI label="Awaiting or under review" value={pending} icon={Clock} tone={pending ? 'orange' : 'default'} hint="Submitted to the agronomist" />
        <KPI label="Validated for specified conditions" value={validated} icon={BadgeCheck} tone="green" hint="Not a general approval" />
        <KPI label="Potential water savings (sum)" value={fmt(totalSaved, 1)} unit="m³" tone="blue" hint="Sum of positive scenario savings — potential, not measured" />
      </div>
      <div className="list-toolbar">
        <Tabs active={filter} onChange={setFilter} tabs={[{ key: 'all', label: 'All', count: simsAll.length }, { key: 'pending', label: 'Pending review', count: pending }, { key: 'validated', label: 'Validated', count: validated }, { key: 'completed', label: 'Not submitted', count: simsAll.filter((s) => s.status === 'completed').length }, { key: 'closed', label: 'Other decisions' }]} />
      </div>
      <Card pad={false}>
        {sims.length === 0 ? <EmptyState icon={FlaskConical} title="No simulations in this view" text="Run a scenario in the What-If Simulator and save it." action={<Link to="/farmer/simulator" className="btn btn-green">Open simulator</Link>} /> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>ID / date</th><th>Scenario</th><th>Duration</th><th>Water</th><th>Potential saving</th><th>Cost difference</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {sims.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.id}</strong><small className="block muted">{fmtDate(s.createdAt)}</small></td>
                    <td><strong>{s.name}</strong><small className="block muted">{s.createdBy} · model {s.modelVersion}{s.origin === 'seed' ? ' · seed scenario' : ''}</small></td>
                    <td>{s.durationDays} days</td>
                    <td>{fmt(s.results.scenario.totalVolumeM3, 1)} m³<small className="block muted">baseline {fmt(s.results.baseline.totalVolumeM3, 1)} m³</small></td>
                    <td className={s.results.delta.waterSavedM3 > 0 ? 'pos' : s.results.delta.waterSavedM3 < 0 ? 'neg' : ''}>{s.results.delta.waterSavedM3 > 0 ? '−' : s.results.delta.waterSavedM3 < 0 ? '+' : ''}{fmt(Math.abs(s.results.delta.waterSavedM3), 1)} m³</td>
                    <td>{fmt(s.results.delta.totalCostDelta, 1)} MAD</td>
                    <td><Badge tone={statusTone(s.status)}>{statusLabel(s.status)}</Badge></td>
                    <td><div className="row-actions"><button className="btn btn-outline btn-xs" onClick={() => setOpenId(s.id)}><Eye size={13} /> View</button><button className="icon-btn" title="Download PDF" aria-label={`Download PDF for ${s.id}`} onClick={() => download(s, 'pdf')}><FileDown size={15} /></button><button className="icon-btn" title="Download CSV" aria-label={`Download CSV for ${s.id}`} onClick={() => download(s, 'csv')}><Download size={15} /></button><button className="icon-btn" title="Add to comparison" aria-label={`Add ${s.id} to comparison`} onClick={() => addCompare(s)}><GitCompareArrows size={15} /></button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={!!open} onClose={() => setOpenId(null)} title={open ? `${open.name}` : ''} subtitle={open ? `${open.id} · ${fmtDateTime(open.createdAt)} · ${open.durationDays} days · model ${open.modelVersion} · ${statusLabel(open.status)}` : ''} wide
        footer={open && (<div className="modal-actions"><button className="btn btn-outline btn-sm" onClick={() => download(open, 'pdf')}><FileDown size={14} /> PDF report</button><button className="btn btn-outline btn-sm" onClick={() => download(open, 'csv')}><Download size={14} /> CSV</button>{open.status === 'completed' && <button className="btn btn-green btn-sm" onClick={() => { submitReview(open); setOpenId(null); }}><UserCheck size={14} /> Submit for agronomic review</button>}</div>)}
      >
        {open && (() => {
          const rv = reviewBySim(db, open.id);
          const r = open.results;
          return (
            <div className="history-detail">
              <div className="hd-grid">
                <div><span>Total water</span><strong>{fmt(r.scenario.totalVolumeM3, 2)} m³</strong><small>Baseline {fmt(r.baseline.totalVolumeM3, 2)} m³</small></div>
                <div><span>Water saved / added</span><strong>{r.delta.waterSavedM3 >= 0 ? '−' : '+'}{fmt(Math.abs(r.delta.waterSavedM3), 2)} m³</strong><small>{fmt(Math.abs(r.delta.waterSavedPct), 1)}%</small></div>
                <div><span>Energy</span><strong>{fmt(r.scenario.energyKwh, 2)} kWh</strong><small>Baseline {fmt(r.baseline.energyKwh, 2)} kWh</small></div>
                <div><span>Total variable cost</span><strong>{fmt(r.scenario.totalCost, 2)} MAD</strong><small>Baseline {fmt(r.baseline.totalCost, 2)} MAD</small></div>
                <div><span>Supply deficit</span><strong>{fmt(r.scenario.deficitM3, 2)} m³</strong><small>Allocation left {fmt(r.scenario.remainingM3, 2)} m³</small></div>
                <div><span>Soil moisture end</span><strong>{fmt(r.scenario.soilMoistureEnd, 1)}%</strong><small>Baseline {fmt(r.baseline.soilMoistureEnd, 1)}%</small></div>
              </div>
              <h4 className="res-h">Input snapshot</h4>
              <div className="chip-row">
                <span className="kv">Baseline daily <strong>{fmt(open.input.baselineDailyM3, 1)} m³</strong></span>
                <span className="kv">Irrigation change <strong>{open.input.irrigationPct || 0}%</strong></span>
                <span className="kv">Duration <strong>{open.input.durationDays} days</strong></span>
                <span className="kv">Availability reduction <strong>{open.input.availabilityReductionPct || 0}%</strong></span>
                <span className="kv">Heatwave days <strong>{open.input.heatwaveDays || 0}</strong></span>
                <span className="kv">Temp Δ <strong>{open.input.tempDeltaC || 0} °C</strong></span>
                <span className="kv">Humidity Δ <strong>{open.input.humidityDeltaPct || 0}%</strong></span>
                <span className="kv">Growth stage <strong>{open.input.growthStage}</strong></span>
                <span className="kv">Tariffs <strong>{open.input.electricityPrice} MAD/kWh · {open.input.waterPrice} MAD/m³</strong></span>
                <span className="kv">Kc <strong>{open.input.kc}</strong></span>
              </div>
              <h4 className="res-h">Risk indicators</h4>
              <ul className="risk-list">
                {(r.risks || []).map((rk) => <li key={rk.code}><Badge tone={rk.level === 'high' ? 'red' : rk.level === 'moderate' ? 'orange' : 'green'}>{rk.level === 'high' ? 'High' : rk.level === 'moderate' ? 'Review' : 'In range'}</Badge><div><strong>{rk.label}</strong><small>{rk.detail}</small></div></li>)}
              </ul>
              {rv && (
                <>
                  <h4 className="res-h">Agronomic review · {rv.id}</h4>
                  <div className="review-box">
                    <div><span>Status</span><strong>{statusLabel(rv.status)}</strong></div>
                    <div><span>Agronomist</span><strong>{(db.users.find((u) => u.id === rv.agronomistId) || {}).name || rv.agronomistId}</strong></div>
                    <div><span>Review date</span><strong>{rv.reviewDate ? fmtDate(rv.reviewDate) : 'Pending'}</strong></div>
                    <div><span>Model reviewed</span><strong>{rv.modelVersion}</strong></div>
                  </div>
                  {rv.comments && <p className="review-comments"><strong>Comments:</strong> {rv.comments}</p>}
                  {rv.observations && <p className="review-comments"><strong>Supporting observations:</strong> {rv.observations}</p>}
                </>
              )}
              <Notice tone="orange">Simulated and estimated values. Agronomic validation required; this is not a recommendation to change irrigation.</Notice>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

function KPI({ label, value, unit, icon: Icon, hint, tone }) {
  return (
    <div className={`kpi kpi-${tone || 'default'}`}>
      <div className="kpi-top"><span className="kpi-label">{label}</span>{Icon && <span className="kpi-icon"><Icon size={17} /></span>}</div>
      <div className="kpi-value">{value}{unit && <span className="kpi-unit">{unit}</span>}</div>
      <div className="kpi-foot"><span className="kpi-hint">{hint}</span></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function ReportsPage() {
  const { db, user, act, pushToast } = useApp();
  const { farm } = useFarm();
  const [pick, setPick] = useState('');
  const [kind, setKind] = useState('pdf');
  if (!farm) return <div className="page"><Card><EmptyState icon={FileText} title="No farm selected" text="Register a farm and run a simulation." action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>;
  const reports = (db.reports || []).filter((r) => r.farmId === farm.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sims = farmSimulations(db, farm.id);
  const getSim = (id) => db.simulations.find((s) => s.id === id);
  const generate = () => {
    const sim = getSim(pick);
    if (!sim) { pushToast('Choose a saved simulation first.', 'info'); return; }
    if (kind === 'csv') downloadCsv(sim, farm, db); else downloadPdf(sim, farm, db);
    act((dbx, u) => {
      dbx.reports.unshift({ id: uid('REP'), farmId: farm.id, simulationId: sim.id, title: `${sim.name} — ${farm.name}`, type: kind === 'csv' ? 'CSV' : 'PDF', createdBy: u.name, createdAt: new Date().toISOString(), summary: `${sim.durationDays}-day scenario: baseline ${sim.results.baseline.totalVolumeM3} m³, scenario ${sim.results.scenario.totalVolumeM3} m³, potential saving ${sim.results.delta.waterSavedM3} m³.` });
      logAudit(dbx, u, `Generated ${kind.toUpperCase()} report`, 'report', sim.id, `${sim.name} — ${farm.name}`);
    });
    pushToast(`${kind.toUpperCase()} report generated and downloaded.`);
  };
  const redownload = (rep) => {
    const sim = getSim(rep.simulationId);
    if (!sim) { pushToast('The source simulation is not available in this database. Run it again from the simulator.', 'info'); return; }
    if (rep.type === 'CSV') downloadCsv(sim, farm, db); else downloadPdf(sim, farm, db);
    pushToast(`${rep.type} report downloaded.`);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Reports</h1><p>Downloadable branded PDF and CSV reports for {farm.name}. Each report includes assumptions, comparisons, risk indicators, data quality, review status and limitations.</p></div><div className="page-actions"><Link to="/farmer/simulator" className="btn btn-green"><FlaskConical size={15} /> New simulation</Link></div></div>
      <Card title="Generate a report" subtitle="Pick a saved simulation and a format">
        <div className="report-gen">
          <Field label="Saved simulation" className="grow"><select value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose a simulation…</option>{sims.map((s) => <option key={s.id} value={s.id}>{s.id} — {s.name} ({fmtDate(s.createdAt)})</option>)}</select></Field>
          <Field label="Format"><select value={kind} onChange={(e) => setKind(e.target.value)}><option value="pdf">PDF (branded report)</option><option value="csv">CSV (data export)</option></select></Field>
          <button className="btn btn-green btn-lg" onClick={generate}><FileDown size={16} /> Generate & download</button>
        </div>
        <p className="muted small">The PDF includes a branded cover, farm profile, baseline and modified conditions, water/energy/cost comparison, risk indicators, data quality, agronomic review, limitations, decision notes and the calculation method. CSV includes the same data as rows. No report is shared automatically; only you can download it.</p>
      </Card>
      <Card title="Report history" subtitle={`${reports.length} report(s) generated for this farm`} pad={false}>
        {reports.length === 0 ? <EmptyState icon={FileText} title="No reports yet" text="Generate your first report from a saved simulation." /> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Report</th><th>Simulation</th><th>Type</th><th>Created by</th><th>Date</th><th>Summary</th><th></th></tr></thead>
              <tbody>{reports.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.id}</strong><small className="block muted">{r.title}</small></td>
                  <td>{r.simulationId}</td>
                  <td><Badge tone={r.type === 'PDF' ? 'dark' : 'blue'}>{r.type}</Badge></td>
                  <td>{r.createdBy}</td>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td className="cell-sum">{r.summary}</td>
                  <td><button className="btn btn-outline btn-sm" onClick={() => redownload(r)}><Download size={14} /> Download {r.type}</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export function AgronomistSupportPage() {
  const { db, act, user, pushToast } = useApp();
  const { farm } = useFarm();
  const [msg, setMsg] = useState({ simId: '', simNote: '', note: '', topic: 'General question' });
  if (!farm) return <div className="page"><Card><EmptyState icon={UserCheck} title="No farm selected" text="Register a farm first." action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>;
  const agro = db.users.find((u) => u.id === farm.agronomistId);
  const reviews = (db.agronomistReviews || []).filter((r) => r.farmId === farm.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const obs = (db.farmObservations || []).filter((o) => o.farmId === farm.id).sort((a, b) => b.date.localeCompare(a.date));
  const sims = farmSimulations(db, farm.id).filter((s) => s.status === 'completed');
  const sendNote = (e) => {
    e.preventDefault();
    if (!msg.note.trim()) { pushToast('Write a message first.', 'info'); return; }
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === farm.id);
      let ag = f.agronomistId; if (!ag) { const a = dbx.users.find((x) => x.role === 'agronomist'); if (a) { ag = a.id; f.agronomistId = a.id; } }
      if (ag) notify(dbx, ag, 'agronomist', `Message from ${u.name} (${farm.name})`, `[${msg.topic}] ${msg.note.trim()}`, 'support', '/agronomist/recommendations');
      logAudit(dbx, u, 'Sent message to agronomist', 'farm', farm.id, `[${msg.topic}] ${msg.note.trim()}`);
    });
    pushToast(agro ? `Message sent to ${agro.name}.` : 'Message saved. An agronomist will be assigned to your farm.');
    setMsg((m) => ({ ...m, note: '' }));
  };
  const submitSim = (e) => {
    e.preventDefault();
    if (!msg.simId) { pushToast('Choose a saved scenario first.', 'info'); return; }
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === farm.id);
      let ag = f.agronomistId; if (!ag) { const a = dbx.users.find((x) => x.role === 'agronomist'); if (a) { ag = a.id; f.agronomistId = a.id; } }
      const sim = dbx.simulations.find((s) => s.id === msg.simId);
      if (!sim || sim.status !== 'completed') return;
      const now = new Date().toISOString();
      sim.status = 'pending_review';
      const rv = { id: uid('REV'), simulationId: sim.id, farmId: farm.id, agronomistId: ag, status: 'pending_review', comments: '', modelVersion: sim.modelVersion, reviewDate: null, createdAt: now, reviewedAt: null, observations: msg.simNote.trim(), history: [{ at: now, status: 'pending_review', by: u.id, note: msg.simNote.trim() || 'Submitted by farmer' }] };
      dbx.agronomistReviews.unshift(rv); sim.reviewId = rv.id;
      if (ag) notify(dbx, ag, 'agronomist', 'Scenario sent for review', `${sim.name} (${sim.id}) for ${farm.name}. Farmer note: ${msg.simNote.trim() || '—'}`, 'review', '/agronomist/reviews');
      notify(dbx, u.id, 'farmer', 'Review requested', `${sim.name} (${sim.id}) was sent to your agronomist.`, 'review', '/farmer/agronomist');
      logAudit(dbx, u, 'Submitted scenario for agronomic review', 'simulation', sim.id, `${sim.name} — note: ${msg.simNote.trim() || '—'}`);
    });
    pushToast('Scenario submitted. The agronomist was notified.');
    setMsg((m) => ({ ...m, simId: '', simNote: '' }));
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Agronomist Support</h1><p>Review status, observations and messages between {farm.name} and its agronomic adviser.</p></div></div>
      <div className="grid-2">
        <Card title="Your agronomist">
          {agro ? (
            <div className="agro-card">
              <span className="avatar avatar-lg">{agro.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
              <div><strong>{agro.name}</strong><span>Agronomic adviser · assigned to {farm.name}</span><small>{agro.email} · {agro.phone}</small></div>
              <Badge tone="green">Assigned</Badge>
            </div>
          ) : <Notice tone="orange">No agronomist is assigned to this farm yet. Send a review request or a message; the platform assigns an available adviser.</Notice>}
          <p className="muted small">Agronomists can view your farm, the saved simulations and their assumptions. They can approve, reject or request more information. A "validated" status only covers the specified conditions and input snapshot.</p>
          <section className="panel-sec">
            <h4>Send a message</h4>
            <form onSubmit={sendNote} className="message-form">
              <Field label="Topic"><select value={msg.topic} onChange={(e) => setMsg((m) => ({ ...m, topic: e.target.value }))}><option>General question</option><option>Irrigation assumption</option><option>Crop observation</option><option>Missing data</option><option>Sensor or record issue</option></select></Field>
              <Field label="Message"><textarea rows="3" value={msg.note} onChange={(e) => setMsg((m) => ({ ...m, note: e.target.value }))} placeholder="Write your question or observation for the agronomist." /></Field>
              <button type="submit" className="btn btn-green"><Send size={15} /> Send message</button>
            </form>
          </section>
        </Card>
        <Card title="Request a scenario review" subtitle="Submit a saved simulation with a note for the agronomist">
          {sims.length === 0 ? <Notice tone="sand">No submitted-ready scenario yet. Save a scenario in the simulator (status "Completed, not submitted") to submit it here. You can also use "Request Agronomist Review" directly in the simulator.</Notice> : (
            <form onSubmit={submitSim} className="message-form">
              <Field label="Saved scenario"><select value={msg.simId} onChange={(e) => setMsg((m) => ({ ...m, simId: e.target.value }))}><option value="">Choose a scenario…</option>{sims.map((s) => <option key={s.id} value={s.id}>{s.id} — {s.name} ({fmtDate(s.createdAt)})</option>)}</select></Field>
              <Field label="Note for the agronomist"><textarea rows="3" value={msg.simNote} onChange={(e) => setMsg((m) => ({ ...m, simNote: e.target.value }))} placeholder="What do you want the agronomist to check?" /></Field>
              <button type="submit" className="btn btn-green"><UserCheck size={15} /> Submit for review</button>
            </form>
          )}
          <section className="panel-sec">
            <h4>Your review requests and decisions ({reviews.length})</h4>
            {reviews.length === 0 ? <p className="muted">No review has been requested for this farm yet.</p> : (
              <ul className="review-list">
                {reviews.map((rv) => (
                  <li key={rv.id}>
                    <div className="rv-head"><div><strong>{rv.simulationId} · {(db.simulations.find((s) => s.id === rv.simulationId) || {}).name || 'Scenario'}</strong><small>{(db.users.find((u) => u.id === rv.agronomistId) || {}).name || 'Agronomist'} · requested {fmtDate(rv.createdAt)}{rv.reviewDate ? ` · reviewed ${fmtDate(rv.reviewDate)}` : ''}</small></div><Badge tone={statusTone(rv.status)}>{statusLabel(rv.status)}</Badge></div>
                    {rv.comments && <p className="rv-comment"><MessageSquare size={14} /> {rv.comments}</p>}
                    {rv.observations && <p className="rv-comment muted"><CheckCircle2 size={13} /> {rv.observations}</p>}
                    <span className="muted small">Model {rv.modelVersion} · review {rv.id}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Card>
      </div>
      <Card title="Observations from your agronomist" subtitle={`${obs.length} note(s) recorded for ${farm.name}`}>
        {obs.length === 0 ? <p className="muted">No observation yet.</p> : <ul className="obs-list">{obs.map((o) => <li key={o.id}><div className="obs-head"><Badge tone="blue">{o.type}</Badge><strong>{(db.users.find((u) => u.id === o.agronomistId) || {}).name || 'Agronomist'}</strong><span className="muted small">{fmtDate(o.date)}</span></div><p>{o.note}</p></li>)}</ul>}
      </Card>
    </div>
  );
}
