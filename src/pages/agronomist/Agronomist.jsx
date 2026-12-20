import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Warehouse, ClipboardCheck, Sprout, SlidersHorizontal, Microscope, ShieldAlert, Handshake, BadgeCheck, ArrowRight, ArrowLeft, CheckCircle2, XCircle, AlertTriangle, MessageSquare, Send, Save, FlaskConical, Droplets, Info, MapPin, Clock, Plus,
} from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, KPI, Badge, SourceTag, Notice, EmptyState, Modal, Field, Tabs, SliderRow } from '../../components/UI.jsx';
import DigitalTwin, { computeZoneView, RISK_FILL } from '../../components/DigitalTwin.jsx';
import { P, stageInfo, STAGES, PRESET_SCENARIOS, runSimulation, r1, r2, MODEL_VERSION } from '../../lib/engine.js';
import { fmt, fmtDate, fmtDateTime, statusLabel, uid, logAudit, notify, todayISO, weatherFor, validIrrigation, canAccessFarm } from '../../lib/api.js';

const statusTone = (st) => (st === 'validated' ? 'green' : st === 'rejected' ? 'red' : st === 'pending_review' ? 'orange' : st === 'additional_info_required' ? 'orange' : st === 'under_review' ? 'blue' : st === 'reviewed' ? 'green' : 'grey');
const sevTone = { critical: 'red', high: 'orange', medium: 'orange', low: 'grey' };

function assignedFarms(db, user) { return (db.farms || []).filter((f) => canAccessFarm(user, f)); }
function assignedIds(db, user) { return assignedFarms(db, user).map((f) => f.id); }

/* ---------------- Assigned Farms ---------------- */
export function AssignedFarms() {
  const { db, user } = useApp();
  const { setFarmId } = useFarm();
  const navigate = useNavigate();
  const farms = assignedFarms(db, user);
  const ids = farms.map((f) => f.id);
  const allReviews = (db.agronomistReviews || []).filter((r) => ids.includes(r.farmId));
  const pending = allReviews.filter((r) => ['pending_review', 'under_review'].includes(r.status));
  const anomalies = (db.anomalies || []).filter((a) => ids.includes(a.farmId) && ['open', 'investigating'].includes(a.status));
  const openFarm = (f, to) => { setFarmId(f.id); navigate(to); };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Assigned Farms</h1><p>You are the agronomic adviser for {farms.length} farm(s) in Souss-Massa. You only see farms assigned to your account.</p></div>
        <div className="page-actions"><Link to="/agronomist/reviews" className="btn btn-green"><ClipboardCheck size={15} /> Simulation Review ({pending.length} open)</Link></div>
      </div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Assigned farms" value={farms.length} icon={Warehouse} tone="green" hint="Role-based access: assigned farms only" />
        <KPI label="Scenarios pending / under review" value={pending.length} icon={ClipboardCheck} tone={pending.length ? 'orange' : 'default'} hint="Submitted by farmers" />
        <KPI label="Open data-quality anomalies" value={anomalies.length} icon={AlertTriangle} tone={anomalies.length ? 'orange' : 'default'} hint="In assigned farms" />
        <KPI label="Validated for specified conditions" value={(db.validationRecords || []).filter((v) => ids.includes(v.farmId)).length} icon={BadgeCheck} tone="blue" hint="Not a general approval" />
      </div>
      <Card title="Your farm portfolio" subtitle="Open a farm to monitor it, or go straight to its reviews" pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Farm</th><th>Location</th><th>Area / GHs</th><th>Crop / stage</th><th>Daily water</th><th>Open reviews</th><th>Zones needing attention</th><th>Anomalies</th><th>Actions</th></tr></thead>
            <tbody>
              {farms.map((f) => {
                const zones = db.productionZones.filter((z) => z.farmId === f.id);
                const views = zones.map((z) => computeZoneView({ zone: z, farm: f, params: db.agronomicParameters, db }));
                const att = views.filter((v) => v.risk !== 'low').length;
                const pend = allReviews.filter((r) => r.farmId === f.id && ['pending_review', 'under_review'].includes(r.status)).length;
                const an = anomalies.filter((a) => a.farmId === f.id).length;
                return (
                  <tr key={f.id}>
                    <td><strong>{f.name}</strong><small className="block muted">{f.id}</small></td>
                    <td><MapPin size={12} /> {f.commune}</td>
                    <td>{f.areaHa} ha · {f.greenhouseCount} GH</td>
                    <td>{f.crop} · {f.growthStage}</td>
                    <td>{fmt(f.dailyIrrigationM3, 1)} m³/day<small className="block muted">{fmt(f.availableWaterM3, 0)} m³ available</small></td>
                    <td>{pend > 0 ? <Badge tone="orange">{pend} open</Badge> : <Badge tone="grey">None</Badge>}</td>
                    <td>{att > 0 ? <Badge tone={views.some((v) => v.risk === 'high') ? 'red' : 'orange'}>{att} zone(s)</Badge> : <Badge tone="green">All in range</Badge>}</td>
                    <td>{an > 0 ? <Badge tone="orange">{an}</Badge> : <span className="muted">—</span>}</td>
                    <td><div className="row-actions"><button className="btn btn-outline btn-sm" onClick={() => openFarm(f, '/agronomist/monitoring')}>Monitor</button><button className="btn btn-green btn-sm" onClick={() => openFarm(f, '/agronomist/reviews')}>Reviews</button></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ---------------- Farm Monitoring ---------------- */
export function FarmMonitoring() {
  const { db } = useApp();
  const { farm, zones } = useFarm();
  if (!farm) return <div className="page"><Card><EmptyState icon={Warehouse} title="No farm selected" text="Ask an administrator to assign farms to your agronomist account." /></Card></div>;
  const p = (k) => P(db.agronomicParameters, k);
  const stage = stageInfo(db.cropStages, farm.growthStage);
  const w = weatherFor(db, todayISO());
  const views = zones.map((z) => ({ z, v: computeZoneView({ zone: z, farm, params: db.agronomicParameters, db }) }));
  const anomalies = (db.anomalies || []).filter((a) => a.farmId === farm.id);
  const obs = (db.farmObservations || []).filter((o) => o.farmId === farm.id).sort((a, b) => b.date.localeCompare(a.date));
  const sims = (db.simulations || []).filter((s) => s.farmId === farm.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = sims[0];
  const lookup = (key, val) => (db.farms.find((f) => f.id === key) || {}).name || val || '—';
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Farm Monitoring — {farm.name}</h1><p>{farm.commune}, {farm.region} · {farm.areaHa} ha · {farm.greenhouseCount} greenhouses · {farm.crop} ({farm.variety}) · farmer {farm.farmerName}</p></div>
        <div className="page-actions"><Badge tone="sand"><SourceTag kind="demo" /> Read-only monitoring view</Badge><Link to="/agronomist/observations" className="btn btn-outline"><Plus size={15} /> Add observation</Link></div>
      </div>
      <div className="grid-2">
        <Card title="Digital twin — current readings" subtitle="Measured and entered values. Open a review to see simulated overlays." className="twin-card"><DigitalTwin farm={farm} zones={zones} params={db.agronomicParameters} db={db} height={360} showControls /></Card>
        <div className="stack">
          <Card title="Farm profile">
            <div className="fd-grid">
              <div><span>Growth stage / Kc</span><strong>{farm.growthStage} · Kc {stage.kc}</strong></div>
              <div><span>Substrate / root zone</span><strong>{farm.substrate} · {farm.rootZone}</strong></div>
              <div><span>Moisture / temp / RH</span><strong>{farm.soilMoisturePct}% · {farm.greenhouseTemp} °C · {farm.humidityPct}%</strong></div>
              <div><span>Irrigation</span><strong>{farm.irrigationMethod} · {farm.frequencyPerDay} cycles/day · {fmt(farm.dailyIrrigationM3, 1)} m³/day</strong></div>
              <div><span>Water source / allocation</span><strong>{farm.waterSource} · {fmt(farm.availableWaterM3, 0)} m³</strong></div>
              <div><span>Pump / tariffs</span><strong>{farm.pumpFlowM3h} m³/h · {farm.pumpPowerKw} kW · {farm.electricityPriceMadKwh} MAD/kWh · {farm.waterPriceMadM3} MAD/m³</strong></div>
              <div><span>Outdoor today (demo)</span><strong>{w ? `${w.tminC}–${w.tmaxC} °C · ET0 ${w.et0Mm} mm · RH ${w.humidityPct}%` : '—'}</strong></div>
              <div><span>Assigned agronomist</span><strong>{(db.users.find((u) => u.id === farm.agronomistId) || {}).name || '—'}</strong></div>
            </div>
          </Card>
          <Card title="Latest simulation" subtitle={latest ? `${latest.id} · ${fmtDate(latest.createdAt)} · ${statusLabel(latest.status)}` : 'No simulation yet'}>
            {latest ? (
              <>
                <div className="mini-stats">
                  <div><span>Water saved</span><strong>{fmt(latest.results.delta.waterSavedM3, 2)} m³</strong></div>
                  <div><span>Cost difference</span><strong>{fmt(latest.results.delta.totalCostDelta, 2)} MAD</strong></div>
                  <div><span>Demand coverage</span><strong>{latest.results.scenario.coveragePct == null ? '—' : fmt(latest.results.scenario.coveragePct, 1) + '%'}</strong></div>
                </div>
                <Link to={latest.reviewId ? `/agronomist/reviews/${latest.reviewId}` : '/agronomist/reviews'} className="btn btn-green btn-sm">{latest.reviewId ? 'Open the review' : 'Go to Simulation Review'} <ArrowRight size={14} /></Link>
              </>
            ) : <p className="muted">The farmer has not run a simulation for this farm yet.</p>}
          </Card>
        </div>
      </div>
      <div className="grid-2">
        <Card title="Zone readings and missing data" subtitle="Values used by the twin and the illustrative risk flags" pad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Zone</th><th>Area</th><th>Stage</th><th>Irrigation</th><th>Moisture</th><th>Temp</th><th>RH</th><th>Status</th></tr></thead>
              <tbody>{views.map(({ z, v }) => <tr key={z.id}><td><strong>{z.code}</strong> {z.name}</td><td>{z.areaHa} ha</td><td>{z.growthStage}</td><td>{v.irr} m³/day</td><td>{v.sm}% <SourceTag kind="measured" /></td><td>{v.temp} °C</td><td>{v.hum}%</td><td><Badge tone={v.risk === 'high' ? 'red' : v.risk === 'moderate' ? 'orange' : 'green'}>{v.risk === 'high' ? 'High-risk' : v.risk === 'moderate' ? 'Review' : 'In range'}</Badge></td></tr>)}</tbody>
            </table>
          </div>
          <div className="card-body"><Notice tone="orange"><Info size={15} /><strong>Missing information:</strong> soil water tension is not recorded; the latest sensor gateway update is old for some farms; pump efficiency and real operating hours are not measured. Thresholds are illustrative (moisture {p('sm_low')}–{p('sm_high')}%, temperature ≤ {p('temp_high')} °C).</Notice></div>
        </Card>
        <Card title="Anomalies and observations for this farm">
          <h4 className="mini-h">Data-quality anomalies ({anomalies.length})</h4>
          {anomalies.length === 0 ? <p className="muted small">No anomalies recorded.</p> : <ul className="obs-list">{anomalies.map((a) => <li key={a.id}><div className="obs-head"><Badge tone={sevTone[a.severity]}>{a.severity}</Badge><strong>{a.id} · {a.measurement}</strong><Badge tone={a.status === 'resolved' ? 'green' : a.status === 'dismissed' ? 'grey' : 'orange'}>{statusLabel(a.status)}</Badge></div><p>{a.issue}{a.value != null ? ` — recorded value ${a.value} ${a.unit || ''}` : ''}</p></li>)}</ul>}
          <h4 className="mini-h">Recent observations ({obs.length})</h4>
          {obs.length === 0 ? <p className="muted small">No observations recorded for this farm.</p> : <ul className="obs-list">{obs.slice(0, 4).map((o) => <li key={o.id}><div className="obs-head"><Badge tone="blue">{o.type}</Badge><span className="muted small">{fmtDate(o.date)} · {(db.users.find((u) => u.id === o.agronomistId) || {}).name}</span></div><p>{o.note}</p></li>)}</ul>}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- Simulation Review list ---------------- */
export function ReviewList() {
  const { db, user } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState('open');
  const ids = assignedIds(db, user);
  const reviews = (db.agronomistReviews || []).filter((r) => ids.includes(r.farmId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const groups = { open: ['pending_review', 'under_review'], additional: ['additional_info_required'], done: ['reviewed', 'validated', 'rejected'] };
  const list = tab === 'all' ? reviews : reviews.filter((r) => groups[tab].includes(r.status));
  const farmOf = (id) => db.farms.find((f) => f.id === id) || {};
  const simOf = (id) => db.simulations.find((s) => s.id === id) || {};
  return (
    <div className="page">
      <div className="page-head"><div><h1>Simulation Review</h1><p>Scenarios submitted by farmers on your assigned farms. Review assumptions, runs and data before approving a status.</p></div></div>
      <div className="list-toolbar"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'open', label: 'Awaiting / under review', count: reviews.filter((r) => groups.open.includes(r.status)).length }, { key: 'additional', label: 'Information requested', count: reviews.filter((r) => r.status === 'additional_info_required').length }, { key: 'done', label: 'Decision made', count: reviews.filter((r) => groups.done.includes(r.status)).length }, { key: 'all', label: 'All', count: reviews.length }]} /></div>
      <Card pad={false}>
        {list.length === 0 ? <EmptyState icon={ClipboardCheck} title="No reviews in this view" text="New farmer submissions will appear here." /> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Review</th><th>Farm</th><th>Scenario</th><th>Submitted</th><th>Water saving</th><th>Status</th><th>Review date</th><th></th></tr></thead>
              <tbody>{list.map((rv) => {
                const s = simOf(rv.simulationId); const f = farmOf(rv.farmId);
                return (
                  <tr key={rv.id}>
                    <td><strong>{rv.id}</strong><small className="block muted">{rv.simulationId}</small></td>
                    <td>{f.name}<small className="block muted">{f.commune}</small></td>
                    <td>{s.name}<small className="block muted">{s.durationDays} days · model {rv.modelVersion}</small></td>
                    <td>{fmtDate(rv.createdAt)}</td>
                    <td className={s.results && s.results.delta.waterSavedM3 > 0 ? 'pos' : ''}>{s.results ? `${fmt(s.results.delta.waterSavedM3, 1)} m³` : '—'}</td>
                    <td><Badge tone={statusTone(rv.status)}>{statusLabel(rv.status)}</Badge></td>
                    <td>{rv.reviewDate ? fmtDate(rv.reviewDate) : <span className="muted">—</span>}</td>
                    <td><button className="btn btn-green btn-sm" onClick={() => navigate(`/agronomist/reviews/${rv.id}`)}>Open review</button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------------- Review Detail ---------------- */
export function ReviewDetail() {
  const { reviewId } = useParams();
  const { db, act, user, pushToast } = useApp();
  const navigate = useNavigate();
  const review = (db.agronomistReviews || []).find((r) => r.id === reviewId);
  const sim = review ? db.simulations.find((s) => s.id === review.simulationId) : null;
  const farm = review ? db.farms.find((f) => f.id === review.farmId) : null;
  const zones = farm ? db.productionZones.filter((z) => z.farmId === farm.id) : [];
  const [form, setForm] = useState(() => ({ status: review ? (['pending_review', 'under_review'].includes(review.status) ? 'under_review' : review.status) : 'reviewed', comments: review ? review.comments || '' : '', observations: review ? review.observations || '' : '', conditions: '' }));
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [simObs, setSimObs] = useState('');
  const preset = sim && sim.input ? PRESET_SCENARIOS.find((x) => x.key === sim.scenarioKey) : null;

  if (!review || !sim || !farm || !canAccessFarm(user, farm)) {
    return <div className="page"><Card><EmptyState icon={ClipboardCheck} title="Review not available" text="This review does not exist or belongs to a farm not assigned to you." action={<Link to="/agronomist/reviews" className="btn btn-green">Back to reviews</Link>} /></Card></div>;
  }
  const r = sim.results;
  const farmer = db.users.find((u) => u.id === sim.userId);
  const otherSims = db.simulations.filter((s) => s.farmId === farm.id && s.id !== sim.id).slice(0, 6);
  const fieldObs = (db.farmObservations || []).filter((o) => o.farmId === farm.id).slice(0, 5);

  const apply = (status) => {
    setErr('');
    if (status === 'validated' && !form.conditions.trim()) { setErr('To validate, describe the specified conditions (scope, model version, data basis) in the conditions field.'); return; }
    if (['rejected', 'additional_info_required'].includes(status) && !form.comments.trim()) { setErr('Explain the reason in the review comments before requesting more information or rejecting.'); return; }
    if (!['validated', 'rejected', 'additional_info_required'].includes(status) && !form.comments.trim() && status !== 'under_review') { setErr('Add review comments so the farmer understands the decision.'); return; }
    const now = new Date().toISOString(); const today = dayISO();
    act((dbx, u) => {
      const rv = dbx.agronomistReviews.find((x) => x.id === review.id);
      const s = dbx.simulations.find((x) => x.id === sim.id);
      const f = dbx.farms.find((x) => x.id === farm.id);
      rv.status = status; rv.comments = form.comments.trim(); rv.observations = form.observations.trim(); rv.reviewDate = status === 'under_review' ? null : today; rv.reviewedAt = status === 'under_review' ? null : now; rv.modelVersion = sim.modelVersion; rv.agronomistId = u.id;
      rv.history = [...(rv.history || []), { at: now, status, by: u.id, note: form.comments.trim() || 'Status updated' }];
      s.status = status; s.reviewedAt = rv.reviewedAt; s.reviewId = rv.id;
      if (status === 'validated' && !(dbx.validationRecords || []).some((v) => v.reviewId === rv.id)) {
        dbx.validationRecords.unshift({ id: uid('VAL'), reviewId: rv.id, farmId: farm.id, simulationId: sim.id, scope: `${sim.name} — ${sim.durationDays} days`, status: 'validated_for_conditions', conditions: form.conditions.trim(), validatedAt: now, modelVersion: sim.modelVersion });
      }
      const msg = status === 'under_review' ? 'Review started.' : status === 'additional_info_required' ? 'The agronomist requested additional information.' : status === 'validated' ? 'Validated for the specified conditions.' : status === 'rejected' ? 'The scenario assumptions were rejected.' : 'Review completed.';
      notify(dbx, s.userId, 'farmer', `Review update: ${sim.name}`, `${msg} ${form.comments.trim() ? 'Comment: ' + form.comments.trim() : ''}`, 'review', '/farmer/agronomist');
      logAudit(dbx, u, `Review decision: ${statusLabel(status)}`, 'agronomistReview', rv.id, `${sim.id} (${farm.name}) — ${sim.name}. Comments: ${form.comments.trim() || '—'}`);
      const fObs = { id: uid('OBS'), farmId: farm.id, agronomistId: u.id, zoneId: null, date: today, type: `Review ${statusLabel(status)}`, note: `Review ${rv.id} on simulation ${sim.id} (${sim.name}): ${form.comments.trim() || 'No comment'}${status === 'validated' ? ' | Conditions: ' + form.conditions.trim() : ''}`, createdAt: now };
      dbx.farmObservations.unshift(fObs);
    });
    pushToast(`Review ${review.id} saved: ${statusLabel(status)}. The farmer was notified.`);
    if (['validated', 'rejected', 'additional_info_required'].includes(status)) navigate('/agronomist/reviews');
  };
  const addSimObs = () => {
    if (!simObs.trim()) { pushToast('Write the observation first.', 'info'); return; }
    act((dbx, u) => { dbx.farmObservations.unshift({ id: uid('OBS'), farmId: farm.id, agronomistId: u.id, zoneId: null, date: dayISO(), type: 'Simulation observation', note: simObs.trim(), createdAt: new Date().toISOString() }); logAudit(dbx, u, 'Added observation on simulation', 'simulation', sim.id, simObs.trim()); });
    setSimObs(''); pushToast('Observation saved.');
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <Link to="/agronomist/reviews" className="link-btn"><ArrowLeft size={14} /> Back to Simulation Review</Link>
          <h1>{review.id} · {sim.name}</h1>
          <p>{farm.name} ({farm.commune}) · farmer {farmer ? farmer.name : sim.createdBy} · submitted {fmtDate(sim.createdAt)} · simulation {sim.id} · model {sim.modelVersion}</p>
        </div>
        <div className="page-actions"><Badge tone={statusTone(review.status)}>{statusLabel(review.status)}</Badge><Badge tone="sand"><SourceTag kind="simulated" /> Farmer-submitted scenario</Badge></div>
      </div>
      {err && <Notice tone="red">{err}</Notice>}

      <div className="review-layout">
        <div className="review-main">
          <Card title="Scenario and digital twin" subtitle={`Input snapshot: baseline ${fmt(sim.input.baselineDailyM3, 1)} m³/day · irrigation ${sim.input.irrigationPct || 0}% · ${sim.input.durationDays} days · availability −${sim.input.availabilityReductionPct || 0}%${sim.input.heatwaveDays ? ` · ${sim.input.heatwaveDays}-day heatwave` : ''} · stage ${sim.input.growthStage}`} className="twin-card">
            <DigitalTwin farm={farm} zones={zones} params={db.agronomicParameters} db={db} simulation={{ input: sim.input, results: r }} height={390} />
          </Card>
          <div className="grid-2">
            <Card title="Water, energy and cost comparison" pad={false}>
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead><tr><th>Indicator</th><th>Baseline</th><th>Scenario</th><th>Difference</th></tr></thead>
                  <tbody>
                    <tr><td>Total water</td><td>{fmt(r.baseline.totalVolumeM3, 2)} m³</td><td><strong>{fmt(r.scenario.totalVolumeM3, 2)} m³</strong></td><td className={r.delta.waterSavedM3 >= 0 ? 'pos' : 'neg'}>{r.delta.waterSavedM3 >= 0 ? '−' : '+'}{fmt(Math.abs(r.delta.waterSavedM3), 2)} m³ ({fmt(Math.abs(r.delta.waterSavedPct), 1)}%)</td></tr>
                    <tr><td>Estimated crop demand</td><td>{fmt(r.baseline.demandTotalM3, 2)} m³</td><td>{fmt(r.scenario.demandTotalM3, 2)} m³</td><td>{r.delta.demandDeltaM3 >= 0 ? '+' : ''}{fmt(r.delta.demandDeltaM3, 2)} m³</td></tr>
                    <tr><td>Demand coverage</td><td>—</td><td>{r.scenario.coveragePct == null ? '—' : fmt(r.scenario.coveragePct, 1) + '%'}</td><td>{r.scenario.coveragePct != null && r.scenario.coveragePct < 90 ? 'Below review level' : 'Within configured level'}</td></tr>
                    <tr><td>Pumping hours</td><td>{fmt(r.baseline.pumpHours, 2)} h</td><td>{fmt(r.scenario.pumpHours, 2)} h</td><td>{fmt(r.delta.pumpHoursDelta, 2)} h</td></tr>
                    <tr><td>Electricity</td><td>{fmt(r.baseline.energyKwh, 2)} kWh</td><td>{fmt(r.scenario.energyKwh, 2)} kWh</td><td>{fmt(r.delta.energySavedKwh, 2)} kWh</td></tr>
                    <tr><td>Water cost</td><td>{fmt(r.baseline.waterCost, 2)} MAD</td><td>{fmt(r.scenario.waterCost, 2)} MAD</td><td>{fmt(r.delta.waterCostDelta, 2)} MAD</td></tr>
                    <tr><td>Electricity cost</td><td>{fmt(r.baseline.electricityCost, 2)} MAD</td><td>{fmt(r.scenario.electricityCost, 2)} MAD</td><td>{fmt(r.delta.electricityCostDelta, 2)} MAD</td></tr>
                    <tr><td>Total variable cost</td><td>{fmt(r.baseline.totalCost, 2)} MAD</td><td><strong>{fmt(r.scenario.totalCost, 2)} MAD</strong></td><td>{fmt(r.delta.totalCostDelta, 2)} MAD</td></tr>
                    <tr><td>Supply deficit / allocation left</td><td>{fmt(r.baseline.soilMoistureEnd, 1)}% SM</td><td>{fmt(r.scenario.deficitM3, 2)} m³ / {fmt(r.scenario.remainingM3, 2)} m³</td><td>Soil moisture end {fmt(r.scenario.soilMoistureEnd, 1)}%</td></tr>
                  </tbody>
                </table>
              </div>
            </Card>
            <Card title="Assumptions, inputs and risks">
              <h4 className="mini-h">Model assumptions checked</h4>
              <ul className="assume-list">{r.assumptions.map((a) => <li key={a.label}><span>{a.label}</span><strong>{String(a.value)}</strong><small>{a.source}</small></li>)}</ul>
              <h4 className="mini-h">Risk indicators</h4>
              <ul className="risk-list">{(r.risks || []).map((rk) => <li key={rk.code}><Badge tone={rk.level === 'high' ? 'red' : rk.level === 'moderate' ? 'orange' : 'green'}>{rk.level === 'high' ? 'High' : rk.level === 'moderate' ? 'Review' : 'In range'}</Badge><div><strong>{rk.label}</strong><small>{rk.detail}</small></div></li>)}</ul>
              <Notice tone="orange"><AlertTriangle size={15} /><strong>Model limits:</strong> {r.uncertainties[0]} {r.uncertainties[3]}</Notice>
            </Card>
          </div>
          <Card title="Calculation trace — verify the method" pad={false}>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Step</th><th>Formula</th><th>Substitution</th><th>Result</th></tr></thead>
                <tbody>{r.trace.map((tr) => <tr key={tr.label}><td><strong>{tr.label}</strong></td><td><code>{tr.formula}</code></td><td className="muted">{tr.sub}</td><td><strong>{tr.result}</strong></td></tr>)}</tbody>
              </table>
            </div>
          </Card>
        </div>

        <aside className="review-aside">
          <Card title="Your review decision" subtitle={`${review.id} · model ${review.modelVersion}`}>
            <Field label="Decision status">
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                <option value="pending_review">Pending Review</option><option value="under_review">Under Review</option><option value="additional_info_required">Additional Information Required</option><option value="reviewed">Reviewed</option><option value="validated">Validated for Specified Conditions</option><option value="rejected">Rejected</option>
              </select>
            </Field>
            <Field label="Review comments" hint="Stored with the review and sent to the farmer."><textarea rows="4" value={form.comments} onChange={(e) => setForm((f) => ({ ...f, comments: e.target.value }))} placeholder="What did you check? What should the farmer know before acting?" /></Field>
            <Field label="Supporting observations" hint="Field notes or measurements that support your decision."><textarea rows="3" value={form.observations} onChange={(e) => setForm((f) => ({ ...f, observations: e.target.value }))} placeholder="Observations from field visits or farmer reports." /></Field>
            {form.status === 'validated' && <Field label="Specified conditions (required for validation)" hint="Scope, model version, weather data basis, crop stage, tariffs and any limits of the validation."><textarea rows="3" value={form.conditions} onChange={(e) => setForm((f) => ({ ...f, conditions: e.target.value }))} placeholder="e.g. Valid only for this input snapshot, model AS-WR-1.0.0, synthetic weather and flowering stage; no yield claim." /></Field>}
            <div className="review-btns">
              <button className="btn btn-green btn-block" onClick={() => apply(form.status)}><Save size={15} /> Save decision as “{statusLabel(form.status)}”</button>
              <div className="btn-row">
                <button className="btn btn-outline btn-sm" onClick={() => apply('additional_info_required')}><MessageSquare size={14} /> Request information</button>
                <button className="btn btn-outline btn-sm btn-danger" onClick={() => setConfirm('rejected')}><XCircle size={14} /> Reject</button>
              </div>
              <button className="btn btn-dark btn-block" onClick={() => setConfirm(form.status === 'validated' ? 'validated' : 'reviewed')}><CheckCircle2 size={15} /> {form.status === 'validated' ? 'Validate for specified conditions' : 'Complete review'}</button>
            </div>
          </Card>
          <Card title="Review history">
            <ul className="rv-history">
              {(review.history || []).map((h, i) => <li key={i}><Badge tone={statusTone(h.status)}>{statusLabel(h.status)}</Badge><div><strong>{fmtDateTime(h.at)}</strong><small>{(db.users.find((u) => u.id === h.by) || {}).name || h.by}{h.note ? ` — ${h.note}` : ''}</small></div></li>)}
            </ul>
            {review.reviewDate && <p className="muted small">Last review date: {fmtDate(review.reviewDate)} · reviewer {(db.users.find((u) => u.id === review.agronomistId) || {}).name || '—'} · model {review.modelVersion}</p>}
          </Card>
          <Card title="Field observations and records">
            <h4 className="mini-h">Add an observation to this farm</h4>
            <textarea rows="2" value={simObs} onChange={(e) => setSimObs(e.target.value)} placeholder="What did you observe in the field?" aria-label="New observation" />
            <button className="btn btn-outline btn-sm" onClick={addSimObs}><Plus size={14} /> Save observation</button>
            <h4 className="mini-h">Existing observations</h4>
            {fieldObs.length === 0 ? <p className="muted small">None recorded yet.</p> : <ul className="obs-list">{fieldObs.map((o) => <li key={o.id}><strong>{fmtDate(o.date)} · {o.type}</strong><p>{o.note}</p></li>)}</ul>}
            <h4 className="mini-h">Other scenarios for this farm</h4>
            {otherSims.length === 0 ? <p className="muted small">No other simulation.</p> : <ul className="mini-sim-list">{otherSims.map((s) => <li key={s.id}><span>{s.name}<small>{s.id} · {fmtDate(s.createdAt)}</small></span><Badge tone={statusTone(s.status)}>{statusLabel(s.status)}</Badge></li>)}</ul>}
          </Card>
        </aside>
      </div>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'rejected' ? 'Reject this scenario?' : confirm === 'validated' ? 'Validate for specified conditions?' : 'Complete this review?'}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setConfirm(null)}>Cancel</button><button className="btn btn-green" onClick={() => { const st = confirm; setConfirm(null); apply(st); }}>Confirm {statusLabel(confirm)}</button></div>}>
        <p>{confirm === 'rejected' ? 'The farmer will see the review as Rejected with your comments. Explain the reason clearly. The scenario is kept in history.' : confirm === 'validated' ? 'Validation applies only to the saved input snapshot and the specified conditions. It is not a general approval of the practice or a yield prediction.' : 'The review will be marked Reviewed and the farmer will be notified. This does not validate the practice.'}</p>
        {confirm === 'validated' && form.status !== 'validated' && <Notice tone="orange">Select “Validated for Specified Conditions” and fill the conditions field first so the validation record is complete.</Notice>}
      </Modal>
    </div>
  );
}
const dayISO = () => new Date().toISOString().slice(0, 10);

/* ---------------- Observations ---------------- */
export function Observations() {
  const { db, act, user, pushToast } = useApp();
  const { setFarmId } = useFarm();
  const farms = assignedFarms(db, user);
  const ids = farms.map((f) => f.id);
  const all = (db.farmObservations || []).filter((o) => ids.includes(o.farmId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [form, setForm] = useState(() => ({ farmId: farms[0] ? farms[0].id : '', zoneId: '', type: 'Crop observation', date: todayISO(), note: '' }));
  const [err, setErr] = useState('');
  const zones = db.productionZones.filter((z) => z.farmId === form.farmId);
  const save = (e) => {
    e.preventDefault(); setErr('');
    if (!form.farmId) { setErr('Choose a farm.'); return; }
    if (!form.note.trim()) { setErr('Write the observation.'); return; }
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === form.farmId);
      dbx.farmObservations.unshift({ id: uid('OBS'), farmId: form.farmId, agronomistId: u.id, zoneId: form.zoneId || null, date: form.date, type: form.type, note: form.note.trim(), createdAt: new Date().toISOString() });
      notify(dbx, f.ownerId, 'farmer', `New agronomist observation — ${f.name}`, `${u.name} (${form.type}): ${form.note.trim()}`, 'observation', '/farmer/agronomist');
      logAudit(dbx, u, 'Added farm observation', 'farmObservation', form.farmId, `${form.type}: ${form.note.trim()}`);
    });
    pushToast('Observation saved and the farmer was notified.');
    setForm((f) => ({ ...f, note: '', zoneId: '' }));
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Crop Observations</h1><p>Professional notes for assigned farms. Observations are shared with the farmer and stored with the farm record.</p></div></div>
      <div className="grid-2">
        <Card title="Add an observation">
          <form onSubmit={save}>
            <div className="form-row">
              <Field label="Farm"><select value={form.farmId} onChange={(e) => setForm((f) => ({ ...f, farmId: e.target.value, zoneId: '' }))}>{farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
              <Field label="Zone (optional)"><select value={form.zoneId} onChange={(e) => setForm((f) => ({ ...f, zoneId: e.target.value }))}><option value="">Whole farm</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.code} — {z.name}</option>)}</select></Field>
            </div>
            <div className="form-row">
              <Field label="Type"><select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}><option>Crop observation</option><option>Field note</option><option>Recommendation</option><option>Request</option><option>Model note</option></select></Field>
              <Field label="Date"><input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></Field>
            </div>
            <Field label="Observation"><textarea rows="3" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="What did you observe? Include zone, crop stage and any measurement." /></Field>
            {err && <Notice tone="red">{err}</Notice>}
            <button type="submit" className="btn btn-green"><Save size={15} /> Save observation</button>
          </form>
        </Card>
        <Card title="Observation guidance">
          <ul className="bullet-list">
            <li>Describe what you saw, where and when. Keep measurements with their unit.</li>
            <li>Do not write yield predictions or guaranteed savings. The model does not predict yield.</li>
            <li>If a measurement is missing (for example substrate moisture), ask for it with the “Request” type.</li>
            <li>Observations are visible to the farmer and stored in the audit trail.</li>
          </ul>
        </Card>
      </div>
      <Card title={`All observations on your farms (${all.length})`} pad={false}>
        {all.length === 0 ? <EmptyState icon={Sprout} title="No observations yet" text="Add the first observation using the form above." /> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Farm</th><th>Zone</th><th>Type</th><th>Agronomist</th><th>Observation</th></tr></thead>
              <tbody>{all.map((o) => <tr key={o.id}><td>{fmtDate(o.date)}</td><td>{(db.farms.find((f) => f.id === o.farmId) || {}).name}<button className="link-like block" onClick={() => { setFarmId(o.farmId); }}>set active</button></td><td>{(db.productionZones.find((z) => z.id === o.zoneId) || {}).name || 'Whole farm'}</td><td><Badge tone={o.type === 'Recommendation' ? 'green' : o.type === 'Request' ? 'orange' : 'blue'}>{o.type}</Badge></td><td>{(db.users.find((u) => u.id === o.agronomistId) || {}).name || '—'}</td><td>{o.note}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ---------------- Parameters ---------------- */
export function Parameters() {
  const { db, act, user, pushToast } = useApp();
  const [propose, setPropose] = useState(null);
  const [newVal, setNewVal] = useState('');
  const [reason, setReason] = useState('');
  const send = () => {
    if (!(newVal !== '' && Number.isFinite(Number(newVal))) || !reason.trim()) { pushToast('Enter a numeric value and a reason.', 'info'); return; }
    act((dbx, u) => {
      const p = dbx.agronomicParameters.find((x) => x.key === propose.key);
      const admins = dbx.users.filter((x) => x.role === 'admin');
      admins.forEach((a) => notify(dbx, a.id, 'admin', 'Parameter change proposed', `${u.name} proposes ${p.label}: ${p.value} → ${newVal} ${p.unit}. Reason: ${reason.trim()}`, 'model', '/admin/parameters'));
      logAudit(dbx, u, 'Proposed agronomic parameter change', 'agronomicParameter', p.id, `${p.key}: ${p.value} → ${newVal}. Reason: ${reason.trim()}`);
    });
    pushToast('Proposal sent to the administrators. Parameters are applied by an administrator.');
    setPropose(null); setNewVal(''); setReason('');
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Agronomic Parameters</h1><p>Parameters used by the illustrative demand model and rule-based risk flags. Agronomists can review and propose changes; administrators apply them.</p></div></div>
      <Notice tone="orange"><Info size={15} /><strong>Agronomic validation required.</strong> These parameters are illustrative defaults. They are not validated for Souss-Massa greenhouse tomatoes. Propose changes only with an agronomic justification.</Notice>
      <Card pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Parameter</th><th>Key</th><th>Value</th><th>Unit</th><th>Description</th><th>Version</th><th>Updated</th><th></th></tr></thead>
            <tbody>{db.agronomicParameters.map((p) => (
              <tr key={p.id}><td><strong>{p.label}</strong></td><td><code>{p.key}</code></td><td><strong>{p.value}</strong></td><td>{p.unit}</td><td className="cell-sum">{p.description}</td><td>{p.version}</td><td>{fmtDate(p.updatedAt)}<small className="block muted">{(db.users.find((u) => u.id === p.updatedBy) || {}).name || '—'}</small></td><td><button className="btn btn-outline btn-sm" onClick={() => { setPropose(p); setNewVal(p.value); setReason(''); }}>Propose change</button></td></tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      <Modal open={!!propose} onClose={() => setPropose(null)} title={propose ? `Propose change — ${propose.label}` : ''} subtitle={propose ? `Current value ${propose.value} ${propose.unit} · key ${propose.key}` : ''}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setPropose(null)}>Cancel</button><button className="btn btn-green" onClick={send}><Send size={14} /> Send proposal to administrator</button></div>}>
        <Field label={`Proposed value (${propose ? propose.unit : ''})`}><input type="number" step="any" value={newVal} onChange={(e) => setNewVal(e.target.value)} /></Field>
        <Field label="Agronomic justification"><textarea rows="3" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why should this value change? Which data supports it?" /></Field>
        <Notice tone="sand">The proposal is sent as a notification and an audit entry. It does not change the value by itself.</Notice>
      </Modal>
    </div>
  );
}

/* ---------------- Models ---------------- */
export function Models() {
  const { db, user } = useApp();
  const farms = assignedFarms(db, user);
  const [calc, setCalc] = useState(() => ({ farmId: farms[0] ? farms[0].id : '', et0: 3.2, kc: 1.15, gh: 0.85 }));
  const farm = farms.find((f) => f.id === calc.farmId);
  const demand = farm ? Number(calc.et0) * Number(calc.kc) * Number(calc.gh) * Number(farm.areaHa) * 10 : 0;
  const models = db.modelVersions || [];
  return (
    <div className="page">
      <div className="page-head"><div><h1>Water Demand Models</h1><p>Transparent agronomic model interfaces. No trained machine-learning model exists in this prototype.</p></div></div>
      <div className="grid-3">
        {models.map((m) => (
          <Card key={m.id} title={m.version} subtitle={m.name} right={<Badge tone={m.status === 'active' ? 'green' : m.status === 'draft' ? 'orange' : 'grey'}>{m.status}</Badge>}>
            <p className="small">{m.description}</p>
            <ul className="eq-list">{m.equations.map((e) => <li key={e}><code>{e}</code></li>)}</ul>
            <small className="muted">Created {fmtDate(m.createdAt)} · approved by {m.approvedBy ? (db.users.find((u) => u.id === m.approvedBy) || {}).name || m.approvedBy : 'no one (not validated)'}</small>
            {m.status === 'draft' && <Notice tone="orange">Draft — not used by simulations. Agronomic validation required.</Notice>}
          </Card>
        ))}
      </div>
      <div className="grid-2">
        <Card title="Demand model interface — dry run" subtitle="ETc = ET0 × Kc; demand = ETc × greenhouse factor × area (ha) × 10">
          <div className="form-row">
            <Field label="Assigned farm"><select value={calc.farmId} onChange={(e) => setCalc((c) => ({ ...c, farmId: e.target.value }))}>{farms.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.areaHa} ha)</option>)}</select></Field>
            <Field label="Crop stage (Kc from table)" hint="Illustrative coefficients. Local calibration is a draft model (AS-WR-1.1.0-agronomy-review)."><select value={calc.kc} onChange={(e) => setCalc((c) => ({ ...c, kc: Number(e.target.value) }))}>{(db.cropStages || []).map((s) => <option key={s.key} value={s.kc}>{s.name} — Kc {s.kc}</option>)}</select></Field>
          </div>
          <SliderRow label="Reference evapotranspiration ET0" value={calc.et0} min={1.5} max={7} step={0.1} unit=" mm/day" onChange={(v) => setCalc((c) => ({ ...c, et0: v }))} />
          <SliderRow label="Greenhouse microclimate factor" value={calc.gh} min={0.5} max={1.2} step={0.05} unit="" onChange={(v) => setCalc((c) => ({ ...c, gh: v }))} />
          <div className="demand-calc">
            <div><span>Substitution</span><code>{calc.et0} mm × {calc.kc} × {calc.gh} × {farm ? farm.areaHa : '—'} ha × 10</code></div>
            <div><span>Estimated daily crop water demand</span><strong>{fmt(demand, 1)} m³/day</strong></div>
            {farm && <small>Current baseline irrigation for {farm.name}: {fmt(farm.dailyIrrigationM3, 1)} m³/day → coverage {fmt((farm.dailyIrrigationM3 / Math.max(0.01, demand)) * 100, 1)}%.</small>}
          </div>
          <Notice tone="orange">Agronomic validation required. The greenhouse factor and the heatwave multipliers are explicit illustrative assumptions, not measured local coefficients.</Notice>
        </Card>
        <Card title="Model validation workflow">
          <ol className="flow-list">
            <li><strong>Draft</strong> — a proposed model version (for example local Kc calibration) is recorded and is not used by simulations.</li>
            <li><strong>Agronomic review</strong> — the agronomist checks equations, coefficients, units and data basis against field observations.</li>
            <li><strong>Approval for specified conditions</strong> — validation records state the conditions, model version and scope.</li>
            <li><strong>Active model</strong> — only the active version is used for new simulations; each simulation stores its model version and input snapshot.</li>
          </ol>
          <p className="muted small">No model version has been validated by an external agronomist in this demonstration. The active model is an illustrative prototype engine.</p>
        </Card>
      </div>
    </div>
  );
}

/* ---------------- Risk flags ---------------- */
export function RiskFlags() {
  const { db, act, user, pushToast } = useApp();
  const farms = assignedFarms(db, user);
  const ids = farms.map((f) => f.id);
  const [action, setAction] = useState(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('investigating');
  const flags = [];
  farms.forEach((f) => {
    db.productionZones.filter((z) => z.farmId === f.id).forEach((z) => {
      const v = computeZoneView({ zone: z, farm: f, params: db.agronomicParameters, db });
      if (v.risk !== 'low') flags.push({ farm: f, zone: z, v });
    });
  });
  const anomalies = (db.anomalies || []).filter((a) => ids.includes(a.farmId)).sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  const applyAction = () => {
    if (!note.trim()) { pushToast('Add a note for the audit history.', 'info'); return; }
    const now = new Date().toISOString();
    act((dbx, u) => {
      const a = dbx.anomalies.find((x) => x.id === action.anomaly.id);
      a.status = status; a.assignedTo = a.assignedTo || u.id;
      if (status === 'resolved' || status === 'dismissed') a.resolvedAt = now;
      a.auditHistory = [...(a.auditHistory || []), { at: now, action: `${statusLabel(status)}: ${note.trim()}`, by: u.id }];
      const f = dbx.farms.find((x) => x.id === a.farmId);
      notify(dbx, f.ownerId, 'farmer', `Anomaly ${statusLabel(status)} — ${f.name}`, `${a.id}: ${a.issue}. Reviewer note: ${note.trim()}`, 'alert', '/farmer/risk');
      logAudit(dbx, u, `Anomaly ${statusLabel(status)}`, 'anomaly', a.id, `${a.issue} — ${note.trim()}`);
    });
    pushToast(`Anomaly ${action.anomaly.id} set to ${statusLabel(status)}. The farmer was notified.`);
    setAction(null); setNote('');
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Risk Flags</h1><p>Zone-level review flags, current rule-based anomalies and their investigation status for your assigned farms.</p></div></div>
      <div className="grid-2">
        <Card title={`Zone flags needing attention (${flags.length})`} subtitle="Rule-based, illustrative thresholds. Not validated crop-stress thresholds." pad={false}>
          {flags.length === 0 ? <EmptyState icon={ShieldAlert} title="No zone flag" text="All zones on your assigned farms are inside the configured ranges." /> : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Farm</th><th>Zone</th><th>Moisture</th><th>Temp</th><th>Coverage</th><th>Flag</th></tr></thead>
                <tbody>{flags.map(({ farm, zone, v }) => (
                  <tr key={zone.id}><td>{farm.name}</td><td><strong>{zone.code}</strong> {zone.name}</td><td>{v.sm}%</td><td>{v.temp} °C</td><td>{v.coverage == null ? '—' : Math.round(v.coverage) + '%'}</td><td><Badge tone={v.risk === 'high' ? 'red' : 'orange'}>{v.risk === 'high' ? 'High-risk — review' : 'Requires attention'}</Badge></td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Data quality assessment" subtitle="Rule-based checks over farm records, irrigation records and sensor readings">
          <ul className="bullet-list">
            <li><strong>Negative irrigation volume</strong> — flagged critical (see FARM-003 seed case).</li>
            <li><strong>Invalid area, zero pump flow, impossible readings</strong> — flagged critical or high.</li>
            <li><strong>Duplicate sensor records</strong> — flagged low; excluded from charts and totals.</li>
            <li><strong>Missing or outdated sensor readings</strong> — flagged medium after 24 h (Atlas Green Farm gateway).</li>
            <li><strong>Unexpected consumption change</strong> — flagged when a day differs by more than 25% from the 30-day average.</li>
            <li><strong>Irrigation exceeding allocation</strong> — flagged high; resolved cases keep their audit history.</li>
          </ul>
          <p className="muted small">Detection is deterministic and rule-based. No machine-learning anomaly detection is used.</p>
        </Card>
      </div>
      <Card title={`Anomalies on your farms (${anomalies.length})`} subtitle="Investigate, correct, dismiss or resolve. Every action is written to the audit history and notifies the farmer." pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Anomaly ID</th><th>Farm</th><th>Measurement / issue</th><th>Value</th><th>Time</th><th>Severity</th><th>Status</th><th>Reviewer</th><th>Actions</th></tr></thead>
            <tbody>{anomalies.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.id}</strong></td>
                <td>{(db.farms.find((f) => f.id === a.farmId) || {}).name}</td>
                <td><strong>{a.measurement}</strong><small className="block muted">{a.issue}</small>{(a.auditHistory || []).length > 1 && <details className="audit-det"><summary>Audit history ({a.auditHistory.length})</summary><ul>{a.auditHistory.map((h, i) => <li key={i}>{fmtDateTime(h.at)} · {(db.users.find((u) => u.id === h.by) || {}).name || h.by}: {h.action}</li>)}</ul></details>}</td>
                <td>{a.value != null ? `${a.value} ${a.unit || ''}` : '—'}</td>
                <td>{fmtDateTime(a.detectedAt)}</td>
                <td><Badge tone={sevTone[a.severity]}>{a.severity}</Badge></td>
                <td><Badge tone={a.status === 'resolved' ? 'green' : a.status === 'dismissed' ? 'grey' : a.status === 'investigating' ? 'blue' : 'orange'}>{statusLabel(a.status)}</Badge></td>
                <td>{(db.users.find((u) => u.id === a.assignedTo) || {}).name || '—'}</td>
                <td>{['resolved', 'dismissed'].includes(a.status) ? <span className="muted small">Closed</span> : <button className="btn btn-outline btn-sm" onClick={() => { setAction({ anomaly: a }); setStatus(a.status === 'open' ? 'investigating' : 'resolved'); setNote(''); }}>Update</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      <Modal open={!!action} onClose={() => setAction(null)} title={action ? `${action.anomaly.id} — ${action.anomaly.measurement}` : ''} subtitle={action ? action.anomaly.issue : ''}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setAction(null)}>Cancel</button><button className="btn btn-green" onClick={applyAction}>Save action</button></div>}>
        <Field label="Set status"><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="investigating">Investigating</option><option value="resolved">Resolved (corrected)</option><option value="dismissed">Dismissed (not an issue)</option></select></Field>
        <Field label="Investigation note"><textarea rows="3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you check? What correction was made, or why is this not an issue?" /></Field>
      </Modal>
    </div>
  );
}

/* ---------------- Recommendations ---------------- */
export function Recommendations() {
  const { db, act, user, pushToast } = useApp();
  const farms = assignedFarms(db, user);
  const ids = farms.map((f) => f.id);
  const [form, setForm] = useState(() => ({ farmId: farms[0] ? farms[0].id : '', simId: '', note: '', request: '' }));
  const farm = farms.find((f) => f.id === form.farmId);
  const submitted = (db.simulations || []).filter((s) => ids.includes(s.farmId) && ['pending_review', 'under_review', 'reviewed', 'validated', 'additional_info_required'].includes(s.status)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const recs = (db.farmObservations || []).filter((o) => ids.includes(o.farmId) && ['Recommendation', 'Request'].includes(o.type)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const send = (e) => {
    e.preventDefault();
    if (!form.note.trim()) { pushToast('Write the recommendation first.', 'info'); return; }
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === form.farmId);
      const sim = form.simId ? dbx.simulations.find((s) => s.id === form.simId) : null;
      dbx.farmObservations.unshift({ id: uid('OBS'), farmId: form.farmId, agronomistId: u.id, zoneId: null, date: dayISO(), type: 'Recommendation', note: form.note.trim(), createdAt: new Date().toISOString() });
      notify(dbx, f.ownerId, 'farmer', `Agronomist recommendation — ${f.name}`, `${u.name}${sim ? ` (about ${sim.name})` : ''}: ${form.note.trim()} This is professional guidance, not a validated model output.`, 'observation', '/farmer/agronomist');
      logAudit(dbx, u, 'Sent recommendation to farmer', 'farm', f.id, form.note.trim());
    });
    pushToast('Recommendation sent to the farmer.');
    setForm((s) => ({ ...s, note: '', simId: '' }));
  };
  const askInfo = (e) => {
    e.preventDefault();
    if (!form.request.trim() || !form.simId) { pushToast('Choose a scenario and describe the information needed.', 'info'); return; }
    const sim = db.simulations.find((s) => s.id === form.simId);
    const rv = (db.agronomistReviews || []).find((r) => r.simulationId === form.simId);
    act((dbx, u) => {
      const f = dbx.farms.find((x) => x.id === form.farmId);
      if (rv) {
        const r = dbx.agronomistReviews.find((x) => x.id === rv.id);
        if (r && ['pending_review', 'under_review'].includes(r.status)) {
          r.status = 'additional_info_required'; r.comments = form.request.trim(); r.reviewDate = dayISO(); r.history = [...(r.history || []), { at: new Date().toISOString(), status: 'additional_info_required', by: u.id, note: form.request.trim() }];
          const s = dbx.simulations.find((x) => x.id === r.simulationId); if (s) s.status = 'additional_info_required';
        }
      }
      dbx.farmObservations.unshift({ id: uid('OBS'), farmId: form.farmId, agronomistId: u.id, zoneId: null, date: dayISO(), type: 'Request', note: form.request.trim(), createdAt: new Date().toISOString() });
      notify(dbx, f.ownerId, 'farmer', `Additional information requested — ${sim.name}`, `${u.name}: ${form.request.trim()}`, 'review', '/farmer/agronomist');
      logAudit(dbx, u, 'Requested additional information', 'simulation', form.simId, form.request.trim());
    });
    pushToast('Information request sent.');
    setForm((s) => ({ ...s, request: '' }));
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Farmer Recommendations</h1><p>Professional guidance and information requests linked to scenarios you reviewed.</p></div></div>
      <div className="grid-2">
        <Card title="Send a recommendation">
          <form onSubmit={send}>
            <div className="form-row">
              <Field label="Farm"><select value={form.farmId} onChange={(e) => setForm((s) => ({ ...s, farmId: e.target.value, simId: '' }))}>{farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
              <Field label="Related scenario (optional)"><select value={form.simId} onChange={(e) => setForm((s) => ({ ...s, simId: e.target.value }))}><option value="">None</option>{submitted.filter((s) => s.farmId === form.farmId).map((s) => <option key={s.id} value={s.id}>{s.id} — {s.name}</option>)}</select></Field>
            </div>
            <Field label="Recommendation" hint="Plain language. Do not promise yield or savings; state what is uncertain."><textarea rows="3" value={form.note} onChange={(e) => setForm((s) => ({ ...s, note: e.target.value }))} placeholder="What should the farmer check or do next?" /></Field>
            <button type="submit" className="btn btn-green"><Send size={15} /> Send recommendation</button>
          </form>
          <section className="panel-sec">
            <h4>Request additional information on a scenario</h4>
            <form onSubmit={askInfo}>
              <Field label="Scenario"><select value={form.simId} onChange={(e) => setForm((s) => ({ ...s, simId: e.target.value }))}><option value="">Choose a scenario…</option>{submitted.filter((s) => s.farmId === form.farmId && ['pending_review', 'under_review'].includes(s.status)).map((s) => <option key={s.id} value={s.id}>{s.id} — {s.name}</option>)}</select></Field>
              <Field label="Information needed"><textarea rows="2" value={form.request} onChange={(e) => setForm((s) => ({ ...s, request: e.target.value }))} placeholder="e.g. Add three recent substrate moisture readings and confirm pump flow." /></Field>
              <button type="submit" className="btn btn-dark"><MessageSquare size={15} /> Request information</button>
            </form>
          </section>
        </Card>
        <Card title={`Sent recommendations and requests (${recs.length})`}>
          {recs.length === 0 ? <p className="muted">Nothing sent yet.</p> : <ul className="obs-list">{recs.slice(0, 20).map((o) => <li key={o.id}><div className="obs-head"><Badge tone={o.type === 'Recommendation' ? 'green' : 'orange'}>{o.type}</Badge><strong>{(db.farms.find((f) => f.id === o.farmId) || {}).name}</strong><span className="muted small">{fmtDate(o.date)}</span></div><p>{o.note}</p></li>)}</ul>}
        </Card>
      </div>
    </div>
  );
}

/* ---------------- Validation reports ---------------- */
export function Validation() {
  const { db, user } = useApp();
  const ids = assignedIds(db, user);
  const vals = (db.validationRecords || []).filter((v) => ids.includes(v.farmId)).sort((a, b) => String(b.validatedAt).localeCompare(String(a.validatedAt)));
  const reviews = (db.agronomistReviews || []).filter((r) => ids.includes(r.farmId) && ['validated', 'rejected', 'reviewed', 'additional_info_required'].includes(r.status)).sort((a, b) => String(b.reviewedAt || b.createdAt).localeCompare(String(a.reviewedAt || a.createdAt)));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Validation Reports</h1><p>Validation records store scope, conditions, model version and date. A validation only covers the specified conditions and the saved input snapshot.</p></div></div>
      <Notice tone="orange"><AlertTriangle size={15} /> No validation in this prototype is a scientific certification, a yield prediction or a general approval of an irrigation practice. <strong>Agronomic validation required</strong> before consequential decisions.</Notice>
      <Card title={`Validation records (${vals.length})`} pad={false}>
        {vals.length === 0 ? <EmptyState icon={BadgeCheck} title="No validation record yet" text="Validate a scenario for specified conditions in Simulation Review to create a record." /> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Record</th><th>Farm</th><th>Simulation</th><th>Scope</th><th>Status</th><th>Conditions</th><th>Model</th><th>Date</th><th>Agronomist</th></tr></thead>
              <tbody>{vals.map((v) => {
                const rv = db.agronomistReviews.find((r) => r.id === v.reviewId) || {};
                const sim = db.simulations.find((s) => s.id === v.simulationId) || {};
                return <tr key={v.id}><td><strong>{v.id}</strong><small className="block muted">review {v.reviewId}</small></td><td>{(db.farms.find((f) => f.id === v.farmId) || {}).name}</td><td>{v.simulationId}<small className="block muted">{sim.name}</small></td><td>{v.scope}</td><td><Badge tone="green">Validated for specified conditions</Badge></td><td className="cell-sum">{v.conditions}</td><td>{v.modelVersion}</td><td>{fmtDate(v.validatedAt)}</td><td>{(db.users.find((u) => u.id === rv.agronomistId) || {}).name || '—'}</td></tr>;
              })}</tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title={`Review outcomes (${reviews.length})`} pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Review</th><th>Farm</th><th>Scenario</th><th>Outcome</th><th>Review date</th><th>Comments</th></tr></thead>
            <tbody>{reviews.map((rv) => { const s = db.simulations.find((x) => x.id === rv.simulationId) || {}; return <tr key={rv.id}><td>{rv.id}</td><td>{(db.farms.find((f) => f.id === rv.farmId) || {}).name}</td><td>{rv.simulationId}<small className="block muted">{s.name}</small></td><td><Badge tone={statusTone(rv.status)}>{statusLabel(rv.status)}</Badge></td><td>{rv.reviewDate ? fmtDate(rv.reviewDate) : '—'}</td><td className="cell-sum">{rv.comments || '—'}</td></tr>; })}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
