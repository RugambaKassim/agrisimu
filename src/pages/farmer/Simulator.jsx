import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Play, Save, GitCompareArrows, RotateCcw, FileDown, UserCheck, HelpCircle, FlaskConical, AlertTriangle, CheckCircle2, Info, ChevronDown, ChevronUp, Sparkles, Send, FileText,
} from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, Badge, SourceTag, Notice, Modal, SliderRow, Field, EmptyState, Tabs } from '../../components/UI.jsx';
import DigitalTwin from '../../components/DigitalTwin.jsx';
import { runSimulation, defaultInput, resolveInput, PRESET_SCENARIOS, scenarioLabel, stageInfo, buildInsight, r1, r2, MODEL_VERSION } from '../../lib/engine.js';
import { uid, logAudit, notify, todayISO, fmt, fmtDate, statusLabel } from '../../lib/api.js';
import { downloadPdf, downloadCsv } from '../../lib/reports.js';
import { addToTray, loadTray } from '../../lib/tray.js';

function buildInput(farm, key) {
  const base = defaultInput(farm);
  const p = PRESET_SCENARIOS.find((x) => x.key === key);
  const extra = p && key !== 'G' ? p.input : {};
  const inp = { ...base, ...extra, scenarioKey: key, scenarioName: p ? p.name : 'Custom Scenario', startDate: todayISO(), durationDays: 7 };
  inp.heatwaveDays = Math.min(Number(inp.heatwaveDays) || 0, inp.durationDays);
  return inp;
}

const INSIGHT_QUESTIONS = [
  ['reduce10', 'What happens if I reduce irrigation by 10%?'],
  ['why_demand', 'Why has my estimated water demand increased?'],
  ['least_energy', 'Which scenario consumes the least electricity?'],
  ['how_long', 'How long could my current water allocation last?'],
  ['missing_info', 'What information is missing from this simulation?'],
];

export default function Simulator() {
  const { db, act, user, t, pushToast } = useApp();
  const { farm, zones } = useFarm();
  const navigate = useNavigate();
  const [presetKey, setPresetKey] = useState('B');
  const [input, setInput] = useState(() => (farm ? buildInput(farm, 'B') : null));
  const [ranAt, setRanAt] = useState(null);
  const [savedId, setSavedId] = useState(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [openQ, setOpenQ] = useState('');
  const [showUnc, setShowUnc] = useState(false);
  const [trayCount, setTrayCount] = useState(() => (user ? loadTray(user.id).length : 0));

  useEffect(() => {
    if (farm) { setPresetKey('B'); setInput(buildInput(farm, 'B')); setRanAt(null); setSavedId(null); setOpenQ(''); }
  }, [farm ? farm.id : null]);

  const res = useMemo(() => {
    if (!farm || !input) return null;
    return runSimulation({ farm, input: { ...input, startDate: input.startDate || todayISO() }, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
  }, [farm, input, db]);

  const presetResults = useMemo(() => {
    if (!farm) return [];
    return PRESET_SCENARIOS.filter((p) => p.key !== 'G').map((p) => {
      const inp = buildInput(farm, p.key);
      return { key: p.key, label: p.name, input: inp, res: runSimulation({ farm, input: inp, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages }) };
    });
  }, [farm, db]);

  const insight = useMemo(() => {
    if (!farm || !res || !openQ) return null;
    if (openQ === 'reduce10') {
      const inp = buildInput(farm, 'B');
      return buildInsight('reduce10', { farm, input: inp, res: runSimulation({ farm, input: inp, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages }) });
    }
    if (openQ === 'least_energy') return buildInsight('least_energy', { farm, input, res, scenarios: presetResults.map((p) => ({ label: p.label, res: p.res })) });
    return buildInsight(openQ, { farm, input, res });
  }, [openQ, farm, input, res, presetResults, db]);

  if (!farm || !input || !res) {
    return <div className="page"><div className="page-head"><div><h1>{t('What-If Simulator')}</h1></div></div><Card><EmptyState icon={FlaskConical} title="Register a farm first" text="The simulator needs a farm profile and its digital twin." action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>;
  }

  const s = res.scenario, b = res.baseline, d = res.delta;
  const label = scenarioLabel(input, res);
  const preset = PRESET_SCENARIOS.find((p) => p.key === presetKey) || PRESET_SCENARIOS[PRESET_SCENARIOS.length - 1];
  const upd = (patch) => {
    setInput((prev) => {
      const next = { ...prev, ...patch, scenarioKey: 'G', scenarioName: 'Custom Scenario' };
      if (next.durationDays) next.heatwaveDays = Math.min(Number(next.heatwaveDays) || 0, Number(next.durationDays));
      return next;
    });
    setPresetKey('G'); setSavedId(null);
  };
  const applyPreset = (key) => {
    setPresetKey(key); setSavedId(null);
    if (key === 'G') setInput((prev) => ({ ...prev, scenarioKey: 'G', scenarioName: 'Custom Scenario' }));
    else setInput(buildInput(farm, key));
  };

  const runNow = () => { setRanAt(new Date()); pushToast(`Simulation complete: ${label}. Water saved: ${fmt(d.waterSavedM3, 1)} m³ (${fmt(d.waterSavedPct, 1)}%).`); };

  const persist = (status) => {
    const now = new Date().toISOString();
    const simId = uid('SIM');
    let sim = null;
    act((dbx, u) => {
      const dFarm = dbx.farms.find((f) => f.id === farm.id);
      let agroId = dFarm.agronomistId;
      if (status === 'pending_review' && !agroId) { const a = dbx.users.find((x) => x.role === 'agronomist'); if (a) { agroId = a.id; dFarm.agronomistId = a.id; } }
      sim = { id: simId, farmId: farm.id, userId: u.id, name: label, scenarioKey: input.scenarioKey, durationDays: Number(input.durationDays), input: { ...input, startDate: input.startDate || todayISO() }, results: res, modelVersion: MODEL_VERSION, status, origin: 'simulator', createdBy: u.name, createdAt: now, reviewedAt: null, reviewId: null, notes: '' };
      dbx.simulations.unshift(sim);
      const scenId = uid('SCN');
      dbx.simulationScenarios.push({ id: scenId, simulationId: simId, scenarioKey: input.scenarioKey, label, parameters: { ...input } });
      dbx.simulationResults.push({ id: uid('RES'), simulationId: simId, scenarioId: scenId, baseline: b, scenario: s, delta: d, series: res.series, assumptions: res.assumptions, trace: res.trace });
      res.risks.forEach((rk) => dbx.riskIndicators.push({ id: uid('RSK'), simulationId: simId, farmId: farm.id, code: rk.code, label: rk.label, level: rk.level, detail: rk.detail }));
      if (status === 'pending_review') {
        const rv = { id: uid('REV'), simulationId: simId, farmId: farm.id, agronomistId: agroId, status: 'pending_review', comments: '', modelVersion: MODEL_VERSION, reviewDate: null, createdAt: now, reviewedAt: null, observations: '', history: [{ at: now, status: 'pending_review', by: u.id, note: 'Submitted by farmer' }] };
        dbx.agronomistReviews.unshift(rv);
        sim.reviewId = rv.id;
        if (agroId) notify(dbx, agroId, 'agronomist', 'New scenario awaiting review', `${u.name} submitted "${label}" for ${farm.name} (${simId}).`, 'review', '/agronomist/reviews');
        notify(dbx, u.id, 'farmer', 'Review requested', `Your scenario "${label}" (${simId}) was sent for agronomic review.`, 'review', '/farmer/agronomist');
        logAudit(dbx, u, 'Requested agronomist review', 'simulation', simId, `${label} — ${farm.name}. Input snapshot and model ${MODEL_VERSION} stored.`);
      } else {
        logAudit(dbx, u, 'Saved simulation scenario', 'simulation', simId, `${label} — ${farm.name}. Water saved ${r2(d.waterSavedM3)} m³ over ${input.durationDays} days.`);
      }
    });
    return sim;
  };

  const saveScenario = () => { const sim = persist('completed'); setSavedId(sim.id); pushToast(`Scenario saved as ${sim.id}. It is in Simulation History.`); };
  const requestReview = () => { const sim = persist('pending_review'); setSavedId(sim.id); pushToast(`Review requested (${sim.id}). The agronomist was notified.`); };
  const addCompare = () => {
    const cur = loadTray(user.id);
    if (cur.length >= 4) { pushToast('The comparison tray already has 4 scenarios. Remove one on the comparison page first.', 'info'); navigate('/farmer/compare'); return; }
    const next = addToTray(user.id, { key: uid('CMP'), label, farmId: farm.id, farmName: farm.name, input: { ...input }, results: res, createdAt: new Date().toISOString() });
    setTrayCount(next.length);
    pushToast(`Added to comparison (${next.length}/4).`);
    navigate('/farmer/compare');
  };
  const download = (kind) => {
    const now = new Date().toISOString();
    const tmp = { id: savedId || 'PREVIEW', farmId: farm.id, userId: user.id, name: label, scenarioKey: input.scenarioKey, durationDays: Number(input.durationDays), input, results: res, modelVersion: MODEL_VERSION, status: 'completed', createdBy: user.name, createdAt: ranAt ? ranAt.toISOString() : now, notes: '' };
    if (kind === 'csv') downloadCsv(tmp, farm, db); else downloadPdf(tmp, farm, db);
    act((dbx, u) => {
      dbx.reports.unshift({ id: uid('REP'), farmId: farm.id, simulationId: tmp.id, title: `${label} — ${farm.name}`, type: kind === 'csv' ? 'CSV' : 'PDF', createdBy: u.name, createdAt: now, summary: `${input.durationDays}-day scenario: baseline ${b.totalVolumeM3} m³, scenario ${s.totalVolumeM3} m³, potential saving ${d.waterSavedM3} m³.` });
      logAudit(dbx, u, `Downloaded ${kind.toUpperCase()} report`, 'report', tmp.id, `${label} — ${farm.name}.`);
    });
    pushToast(`${kind === 'csv' ? 'CSV' : 'PDF'} report downloaded. It is also listed under Reports.`);
  };

  const riskTone = (lv) => (lv === 'high' ? 'red' : lv === 'moderate' ? 'orange' : 'green');

  return (
    <div className="page sim-page">
      <div className="page-head">
        <div>
          <h1>{t('What-If Simulator')}</h1>
          <p>Test an irrigation decision on the digital twin of {farm.name} without changing the real farm. Every input change recalculates the result.</p>
        </div>
        <div className="page-actions">
          <Badge tone="sand"><SourceTag kind="demo" /> Synthetic weather · model {MODEL_VERSION}</Badge>
          <button className="btn btn-outline" onClick={() => setCalcOpen(true)}><HelpCircle size={15} /> How was this calculated?</button>
        </div>
      </div>

      {/* preset scenarios */}
      <div className="sim-presets" role="tablist" aria-label="Predefined scenarios">
        {PRESET_SCENARIOS.map((p) => (
          <button key={p.key} role="tab" aria-selected={presetKey === p.key} className={`preset-chip ${presetKey === p.key ? 'active' : ''}`} onClick={() => applyPreset(p.key)}>
            <span className="preset-key">{p.key}</span><span>{p.name}</span>
          </button>
        ))}
      </div>
      <p className="sim-preset-desc"><strong>Scenario {preset.key} — {preset.name}.</strong> {preset.desc}</p>

      <div className="sim-layout">
        {/* LEFT — inputs */}
        <Card title="Input parameters" subtitle="Change a value to recalculate" className="sim-left">
          <Field label="Scenario name">
            <input value={label} readOnly aria-label="Current scenario name" />
          </Field>
          <SliderRow label="Irrigation volume change" value={input.irrigationPct} min={-40} max={40} step={1} unit="%" onChange={(v) => upd({ irrigationPct: v })} hint={`Applied daily volume: ${fmt(s.dailyVolumeM3, 2)} m³ vs baseline ${fmt(b.dailyVolumeM3, 2)} m³.`} />
          <SliderRow label="Baseline daily irrigation" value={input.baselineDailyM3} min={10} max={150} step={1} unit=" m³" onChange={(v) => upd({ baselineDailyM3: v })} hint="Taken from the farm profile; change it only to test a different baseline." />
          <div className="field">
            <span className="field-label">Simulation duration</span>
            <div className="seg-control" role="group" aria-label="Simulation duration">
              {[1, 7, 14, 30].map((n) => <button key={n} className={Number(input.durationDays) === n ? 'active' : ''} onClick={() => upd({ durationDays: n })}>{n} day{n > 1 ? 's' : ''}</button>)}
            </div>
          </div>
          <SliderRow label="Irrigation frequency" value={input.frequencyPerDay} min={1} max={10} step={1} unit=" cycles/day" onChange={(v) => upd({ frequencyPerDay: v })} hint="Schedule input saved with the scenario. In this module, daily volume drives the water calculation." />
          <SliderRow label="Water availability reduction" value={input.availabilityReductionPct} min={0} max={60} step={5} unit="%" onChange={(v) => upd({ availabilityReductionPct: v })} hint={`Scenario allocation: ${fmt(s.availableAllocationM3, 1)} m³ (farm allocation ${fmt(farm.availableWaterM3, 0)} m³).`} />
          <SliderRow label="Greenhouse temperature change" value={input.tempDeltaC} min={-5} max={8} step={1} unit=" °C" onChange={(v) => upd({ tempDeltaC: v })} hint="Changes heat exposure flags and growing conditions; it does not change ET0 demand directly." />
          <SliderRow label="Relative humidity change" value={input.humidityDeltaPct} min={-25} max={25} step={5} unit="%" onChange={(v) => upd({ humidityDeltaPct: v })} hint="Saved with the scenario and shown in the twin. Humidity is not part of the illustrative demand formula." />
          <SliderRow label="Heatwave days" value={input.heatwaveDays} min={0} max={Math.min(7, Number(input.durationDays))} step={1} unit=" days" onChange={(v) => upd({ heatwaveDays: v })} hint={`Uses illustrative multipliers: ET0 × ${res.assumptions.find((a) => a.label === 'Heatwave assumption') ? '' : ''} heatwave factor and +heatwave temperature from Agronomic Parameters.`} />
          <SliderRow label="Pump operating limit" value={input.pumpHoursPerDay || 10} min={1} max={24} step={1} unit=" h/day" onChange={(v) => upd({ pumpHoursPerDay: v })} hint={`Daily pumping time needed: ${fmt(s.dailyVolumeM3 / Math.max(0.1, farm.pumpFlowM3h), 2)} h.`} />
          <div className="form-row">
            <Field label="Electricity price (MAD/kWh)"><input type="number" min="0" step="0.01" value={input.electricityPrice} onChange={(e) => upd({ electricityPrice: Number(e.target.value) })} /></Field>
            <Field label="Water price (MAD/m³)"><input type="number" min="0" step="0.01" value={input.waterPrice} onChange={(e) => upd({ waterPrice: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Crop growth stage" hint="Kc comes from the crop stage table (illustrative).">
            <select value={input.growthStage} onChange={(e) => upd({ growthStage: e.target.value })}>{(db.cropStages || []).map((st) => <option key={st.key} value={st.name}>{st.name} — Kc {st.kc}</option>)}</select>
          </Field>
          <p className="muted small">The complete input snapshot is stored with each saved simulation so the result stays reproducible.</p>
        </Card>

        {/* CENTER — digital twin */}
        <div className="sim-center">
          <Card title="Digital twin — scenario view" subtitle="Live overlay of the simulated scenario. Measured values are replaced by simulated values (tagged)." className="twin-card">
            <DigitalTwin farm={farm} zones={zones} params={db.agronomicParameters} db={db} simulation={{ input, results: res }} height={400} onRun={runNow} />
          </Card>
          <div className="sim-strip">
            <div><span>Baseline</span><strong>{fmt(b.dailyVolumeM3, 1)} → {fmt(s.dailyVolumeM3, 1)} <em>m³/day</em></strong></div>
            <div><span>Over {input.durationDays} day{input.durationDays > 1 ? 's' : ''}</span><strong>{fmt(b.totalVolumeM3, 1)} → {fmt(s.totalVolumeM3, 1)} <em>m³</em></strong></div>
            <div><span>Potential saving</span><strong className={d.waterSavedM3 >= 0 ? 'pos' : 'neg'}>{fmt(d.waterSavedM3, 2)} m³ ({fmt(d.waterSavedPct, 1)}%)</strong></div>
            <div><span>Estimated demand coverage</span><strong>{s.coveragePct == null ? '—' : fmt(s.coveragePct, 1) + '%'}</strong></div>
            <div><span>Soil moisture (end)</span><strong>{fmt(s.soilMoistureEnd, 1)}% <em>vs {fmt(b.soilMoistureEnd, 1)}%</em></strong></div>
          </div>
        </div>

        {/* RIGHT — results */}
        <div className="sim-right">
          <Card title="Projected results" subtitle={`${input.durationDays}-day scenario · ${label}`} right={<SourceTag kind="simulated" />}>
            <div className="res-big">
              <span>Total water consumption (scenario)</span>
              <strong>{fmt(s.totalVolumeM3, 2)} <em>m³</em></strong>
              <small>Baseline {fmt(b.totalVolumeM3, 2)} m³ · {fmt(s.pumpHours, 2)} pump hours</small>
            </div>
            <div className="res-grid">
              <div className={d.waterSavedM3 >= 0 ? 'res-pos' : 'res-neg'}><span>{d.waterSavedM3 >= 0 ? 'Potential water saved' : 'Additional water needed'}</span><strong>{fmt(Math.abs(d.waterSavedM3), 2)} m³</strong><small>{fmt(Math.abs(d.waterSavedPct), 1)}% vs baseline</small></div>
              <div><span>Estimated irrigation demand</span><strong>{fmt(s.demandTotalM3, 2)} m³</strong><small>Baseline demand {fmt(b.demandTotalM3, 2)} m³</small></div>
              <div className={s.deficitM3 > 0 ? 'res-neg' : ''}><span>Water supply deficit</span><strong>{fmt(s.deficitM3, 2)} m³</strong><small>Allocation left {fmt(s.remainingM3, 2)} m³</small></div>
              <div><span>Pumping hours</span><strong>{fmt(s.pumpHours, 2)} h</strong><small>{d.pumpHoursDelta >= 0 ? '−' : '+'}{fmt(Math.abs(d.pumpHoursDelta), 2)} h vs baseline</small></div>
              <div><span>Electricity consumption</span><strong>{fmt(s.energyKwh, 2)} kWh</strong><small>{d.energySavedKwh >= 0 ? '−' : '+'}{fmt(Math.abs(d.energySavedKwh), 2)} kWh vs baseline</small></div>
              <div><span>Operating cost (water + electricity)</span><strong>{fmt(s.totalCost, 2)} MAD</strong><small>Water {fmt(s.waterCost, 2)} + electricity {fmt(s.electricityCost, 2)}</small></div>
            </div>
            <div className="res-cost-line"><span>Cost difference vs baseline</span><strong className={d.totalCostDelta >= 0 ? 'pos' : 'neg'}>{d.totalCostDelta >= 0 ? '−' : '+'}{fmt(Math.abs(d.totalCostDelta), 2)} MAD</strong></div>

            <h4 className="res-h">Potential water stress indicators</h4>
            <ul className="risk-list">
              {res.risks.map((rk) => (
                <li key={rk.code}><Badge tone={riskTone(rk.level)}>{rk.level === 'low' ? 'In range' : rk.level === 'moderate' ? 'Review' : 'High'}</Badge><div><strong>{rk.label}</strong><small>{rk.detail}</small></div></li>
              ))}
            </ul>

            <button className="link-btn unc-toggle" onClick={() => setShowUnc((v) => !v)}>{showUnc ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Uncertainty and missing information ({res.uncertainties.length})</button>
            {showUnc && (
              <div className="unc-box">
                <ul>{res.uncertainties.map((u) => <li key={u}>{u}</li>)}</ul>
                <p><strong>Missing data:</strong> soil water tension, locally calibrated Kc, yield observations, real pump efficiency.</p>
                <p className="warnline"><AlertTriangle size={13} /> Agronomic validation required. Reducing irrigation is not automatically an improvement.</p>
              </div>
            )}

            <div className="sim-actions">
              <button className="btn btn-green btn-block btn-lg" onClick={runNow}><Play size={16} /> Run Simulation</button>
              <div className="sim-actions-grid">
                <button className="btn btn-dark btn-sm" onClick={saveScenario}><Save size={14} /> Save Scenario</button>
                <button className="btn btn-outline btn-sm" onClick={addCompare}><GitCompareArrows size={14} /> Compare Scenarios{trayCount ? ` (${trayCount}/4)` : ''}</button>
                <button className="btn btn-outline btn-sm" onClick={() => { applyPreset('A'); pushToast('Parameters reset to the farm baseline.'); }}><RotateCcw size={14} /> Reset Parameters</button>
                <button className="btn btn-outline btn-sm" onClick={() => download('pdf')}><FileDown size={14} /> Download Report</button>
                <button className="btn btn-outline btn-sm" onClick={requestReview}><UserCheck size={14} /> Request Agronomist Review</button>
                <button className="btn btn-outline btn-sm" onClick={() => download('csv')}><FileText size={14} /> CSV export</button>
              </div>
              {ranAt && <span className="run-stamp"><CheckCircle2 size={13} /> Last run {ranAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · {savedId ? `saved as ${savedId}` : 'not saved yet'}</span>}
            </div>
          </Card>
        </div>
      </div>

      {/* INSIGHTS */}
      <Card className="insights-card" title={<span className="ins-title"><Sparkles size={17} /> AgriSimu Insights</span>} subtitle="Plain-language explanations built from the calculated results. Rule-based decision support in this prototype — no trained machine-learning model is used." right={<Badge tone="blue">Rule-based · explainable</Badge>}>
        <div className="insight-qs">
          {INSIGHT_QUESTIONS.map(([key, q]) => (
            <button key={key} className={`insight-q ${openQ === key ? 'active' : ''}`} onClick={() => setOpenQ(openQ === key ? '' : key)}>{q}</button>
          ))}
        </div>
        {insight && (
          <div className="insight-answer">
            <h4>{insight.title}</h4>
            {insight.blocks.map((bl, i) => {
              if (bl.type === 'calc') return <div key={i} className="insight-calc"><FlaskConical size={14} /><span>{bl.text}</span></div>;
              if (bl.type === 'warn') return <div key={i} className="insight-warn"><AlertTriangle size={14} /><span>{bl.text}</span></div>;
              if (bl.type === 'list') return <ul key={i} className="insight-list">{bl.items.map((it) => <li key={it}>{it}</li>)}</ul>;
              return <p key={i}>{bl.text}</p>;
            })}
          </div>
        )}
        {!insight && <p className="muted">Select a question above. Insights explain only the results calculated by the engine for the current scenario and the preset comparison set.</p>}
        <div className="insight-foot">
          <span><Info size={13} /> Optional AI integration layer: <strong>not configured</strong> in this prototype. No external AI service is called, and generated text can never override the calculations.</span>
          <span><strong>Human review:</strong> consequential irrigation decisions require agronomic review. This prototype does not control pumps or valves.</span>
        </div>
      </Card>

      <Modal open={calcOpen} onClose={() => setCalcOpen(false)} title="How was this calculated?" subtitle={`${label} · ${input.durationDays} days · model ${MODEL_VERSION}`} wide>
        <div className="trace-table">
          {res.trace.map((tr) => (
            <div key={tr.label} className="trace-row">
              <div><strong>{tr.label}</strong><code>{tr.formula}</code></div>
              <div className="trace-sub">{tr.sub}</div>
              <div className="trace-res">{tr.result}</div>
            </div>
          ))}
        </div>
        <h4 className="res-h">Inputs, assumptions and units</h4>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Item</th><th>Value</th><th>Source</th></tr></thead>
            <tbody>{res.assumptions.map((a) => <tr key={a.label}><td>{a.label}</td><td><strong>{String(a.value)}</strong></td><td>{a.source}</td></tr>)}</tbody>
          </table>
        </div>
        <Notice tone="orange"><AlertTriangle size={15} /><strong>Limits of this calculation:</strong> weather is synthetic, Kc and greenhouse factors are illustrative, the root-zone moisture response is illustrative, and there is no yield model. Agronomic validation required before acting.</Notice>
      </Modal>
    </div>
  );
}
