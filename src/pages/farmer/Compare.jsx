import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GitCompareArrows, Trash2, Plus, FlaskConical, ArrowRight, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, LineChart, Line, Cell } from 'recharts';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, Badge, SourceTag, EmptyState, Notice, Modal } from '../../components/UI.jsx';
import { fmt, fmtDate, statusLabel } from '../../lib/api.js';
import { loadTray, saveTray, removeFromTray, clearTray, addToTray } from '../../lib/tray.js';
import { PRESET_SCENARIOS, runSimulation, scenarioLabel, MODEL_VERSION, r2 } from '../../lib/engine.js';

const chart = { grid: '#E7ECE9', axis: '#64746B', tooltip: { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12, fontFamily: 'Manrope' } };
const COLORS = ['#102F27', '#3298DB', '#D97745', '#B8E66B'];

export default function Compare() {
  const { db, user, t, pushToast } = useApp();
  const { farm, farms } = useFarm();
  const navigate = useNavigate();
  const [tray, setTray] = useState(() => (user ? loadTray(user.id) : []));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [fromHistory, setFromHistory] = useState(false);

  const mine = useMemo(() => tray.filter((x) => !farm || x.farmId === farm.id), [tray, farm]);
  const highest = (r) => {
    const levels = r.risks.map((x) => x.level);
    return levels.includes('high') ? 'high' : levels.includes('moderate') ? 'moderate' : 'low';
  };

  if (!farm) return <div className="page"><Card><EmptyState icon={GitCompareArrows} title="No farm selected" text="Register a farm and run scenarios to compare them." action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>;

  const rows = mine.map((item) => {
    const r = item.results;
    return { ...item, r, daily: r.scenario.dailyVolumeM3, total: r.scenario.totalVolumeM3, saved: r.delta.waterSavedM3, savedPct: r.delta.waterSavedPct, avail: r.scenario.availableAllocationM3, remaining: r.scenario.remainingM3, deficit: r.scenario.deficitM3, hours: r.scenario.pumpHours, energy: r.scenario.energyKwh, waterCost: r.scenario.waterCost, elecCost: r.scenario.electricityCost, cost: r.scenario.totalCost, coverage: r.scenario.coveragePct, risk: highest(r), review: r.reviewRequired, sm: r.scenario.soilMoistureEnd };
  });
  const cur = rows.find((x) => x.input.scenarioKey === 'A') || rows[0];
  const minWater = rows.length ? rows.reduce((m, x) => (x.total < m.total ? x : m), rows[0]) : null;
  const minCost = rows.length ? rows.reduce((m, x) => (x.cost < m.cost ? x : m), rows[0]) : null;
  const maxDeficit = rows.length ? rows.reduce((m, x) => (x.deficit > m.deficit ? x : m), rows[0]) : null;
  const reviewList = rows.filter((x) => x.review);

  const reload = (next) => setTray(next);

  const removeItem = (key) => reload(removeFromTray(user.id, key));

  const addSimulation = (sim) => {
    if (tray.length >= 4) { pushToast('Maximum 4 scenarios. Remove one first.', 'info'); return; }
    if (tray.some((x) => x.key === 'sim-' + sim.id)) { pushToast('This simulation is already in the comparison.', 'info'); return; }
    reload(addToTray(user.id, { key: 'sim-' + sim.id, label: sim.name, farmId: sim.farmId, farmName: (farms.find((f) => f.id === sim.farmId) || {}).name || '', input: sim.input, results: sim.results, createdAt: sim.createdAt }));
  };
  const addPreset = (p) => {
    if (tray.length >= 4) { pushToast('Maximum 4 scenarios. Remove one first.', 'info'); return; }
    const base = PRESET_SCENARIOS.find((x) => x.key === 'A');
    const input = { baselineDailyM3: farm.dailyIrrigationM3, durationDays: 7, irrigationPct: 0, availabilityReductionPct: 0, tempDeltaC: 0, humidityDeltaPct: 0, heatwaveDays: 0, electricityPrice: farm.electricityPriceMadKwh, waterPrice: farm.waterPriceMadM3, growthStage: farm.growthStage, frequencyPerDay: farm.frequencyPerDay, pumpHoursPerDay: null, ...p.input, scenarioKey: p.key, scenarioName: p.name, startDate: new Date().toISOString().slice(0, 10) };
    const res = runSimulation({ farm, input, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
    reload(addToTray(user.id, { key: `preset-${p.key}-${Date.now()}`, label: p.name, farmId: farm.id, farmName: farm.name, input, results: res, createdAt: new Date().toISOString() }));
  };

  // chart data
  const waterData = rows.map((x, i) => ({ name: `${String.fromCharCode(65 + i)} · ${x.label}`, water: x.total, fill: COLORS[i % 4] }));
  const costData = rows.map((x, i) => ({ name: `${String.fromCharCode(65 + i)} · ${x.label}`, Water: x.waterCost, Electricity: x.elecCost }));
  const maxDays = Math.max(1, ...rows.map((x) => x.r.series.length));
  const dailyLine = Array.from({ length: maxDays }, (_, i) => {
    const row = { day: `Day ${i + 1}` };
    rows.forEach((x, si) => {
      let cum = 0;
      for (let k = 0; k <= i && k < x.r.series.length; k++) cum += x.r.series[k].scenarioM3;
      row[`S${si + 1}`] = r2(cum);
    });
    return row;
  });
  const balanceData = rows.map((x, i) => ({ name: `S${i + 1}`, Used: r2(Math.min(x.total, x.avail)), Remaining: r2(x.remaining), Deficit: r2(x.deficit) }));

  const tradeoffs = () => {
    if (rows.length < 2) return null;
    const out = [];
    if (cur && minWater && minWater.key !== cur.key) out.push(`${minWater.label} uses the least water (${fmt(minWater.total, 1)} m³ over ${minWater.r.input.durationDays} days, a potential ${fmt(minWater.saved, 1)} m³ saving vs current practice). Its applied water covers about ${minWater.coverage == null ? '—' : Math.round(minWater.coverage) + '%'} of estimated demand and projected soil moisture ends near ${fmt(minWater.sm, 1)}%.`);
    if (cur && minCost && minCost.key !== cur.key) out.push(`${minCost.label} has the lowest estimated variable cost (${fmt(minCost.cost, 1)} MAD vs ${fmt(cur.cost, 1)} MAD). The difference comes from ${fmt(cur.hours - minCost.hours, 1)} fewer pumping hours and ${fmt(cur.total - minCost.total, 1)} m³ less water — not from a change in tariffs.`);
    if (cur && maxDeficit && maxDeficit.deficit > 0) out.push(`${maxDeficit.label} has the largest potential supply deficit (${fmt(maxDeficit.deficit, 1)} m³). It cannot be fully covered by the available allocation.`);
    out.push(`Cheapest is not automatically safest: ${reviewList.length} of ${rows.length} scenario${rows.length > 1 ? 's' : ''} carry${reviewList.length === 1 ? 's' : ''} a review flag (${reviewList.map((x) => x.label).join('; ')}). Agronomic validation is required before any change is applied.`);
    return out;
  };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Scenario comparison</h1><p>Compare up to four scenarios for {farm.name}. Scenarios stay in the tray until you remove them.</p></div>
        <div className="page-actions">
          <button className="btn btn-outline" onClick={() => setPickerOpen(true)}><Plus size={15} /> Add scenario</button>
          <button className="btn btn-outline" onClick={() => { reload(clearTray(user.id)); pushToast('Comparison tray cleared.'); }}><RotateCcw size={15} /> Clear tray</button>
          <Link to="/farmer/simulator" className="btn btn-green"><FlaskConical size={15} /> Open simulator</Link>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={GitCompareArrows} title="No scenarios in the comparison tray" text="Run scenarios in the What-If Simulator and press 'Compare Scenarios', or add a preset or saved simulation here." action={<div className="empty-actions"><Link to="/farmer/simulator" className="btn btn-green"><FlaskConical size={15} /> Open simulator</Link><button className="btn btn-outline" onClick={() => setPickerOpen(true)}><Plus size={15} /> Add from presets or history</button></div>} />
        </Card>
      ) : (
        <>
          <div className="cmp-topline">
            <Badge tone="sand"><SourceTag kind="simulated" /> {rows.length} / 4 scenarios · {farm.name}</Badge>
            <span className="muted small">All values come from saved or current engine results with their own input snapshot. Model {MODEL_VERSION}.</span>
          </div>

          <Card title="Comparison table" subtitle="Key indicators side by side. Highlights show the best and worst value in each row." pad={false} className="cmp-table-card">
            <div className="tbl-wrap">
              <table className="tbl cmp-table">
                <thead>
                  <tr>
                    <th>Indicator</th>
                    {rows.map((x, i) => (
                      <th key={x.key}>
                        <div className="cmp-head"><span className="cmp-badge" style={{ background: COLORS[i % 4] }}>S{i + 1}</span><span><strong>{x.label}</strong><small>{x.r.input.durationDays} days · {x.farmName || farm.name}</small></span><button className="icon-btn" onClick={() => removeItem(x.key)} aria-label={`Remove ${x.label}`}><Trash2 size={13} /></button></div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Daily irrigation</td>{rows.map((x) => <td key={x.key}>{fmt(x.daily, 2)} m³/day</td>)}</tr>
                  <tr className="cmp-hl"><td>Total irrigation volume</td>{rows.map((x) => <td key={x.key} className={x.key === minWater.key ? 'cell-best' : ''}>{fmt(x.total, 2)} m³{x.key === minWater.key && <em className="cell-tag">Lowest water</em>}</td>)}</tr>
                  <tr><td>Water saved vs current practice</td>{rows.map((x) => <td key={x.key} className={x.saved > 0 ? 'pos' : x.saved < 0 ? 'neg' : ''}>{x.saved > 0 ? '−' : x.saved < 0 ? '+' : ''}{fmt(Math.abs(x.saved), 2)} m³ ({fmt(Math.abs(x.savedPct), 1)}%)</td>)}</tr>
                  <tr><td>Water availability (allocation)</td>{rows.map((x) => <td key={x.key}>{fmt(x.avail, 1)} m³</td>)}</tr>
                  <tr><td>Remaining allocation at end</td>{rows.map((x) => <td key={x.key}>{fmt(x.remaining, 2)} m³</td>)}</tr>
                  <tr className="cmp-hl"><td>Estimated water deficit</td>{rows.map((x) => <td key={x.key} className={x.deficit > 0 ? (x.key === maxDeficit.key ? 'cell-worst' : 'neg') : ''}>{fmt(x.deficit, 2)} m³{x.key === maxDeficit.key && x.deficit > 0 && <em className="cell-tag">Largest deficit</em>}</td>)}</tr>
                  <tr><td>Pumping duration</td>{rows.map((x) => <td key={x.key}>{fmt(x.hours, 2)} h</td>)}</tr>
                  <tr><td>Electricity consumption</td>{rows.map((x) => <td key={x.key}>{fmt(x.energy, 2)} kWh</td>)}</tr>
                  <tr><td>Water cost</td>{rows.map((x) => <td key={x.key}>{fmt(x.waterCost, 2)} MAD</td>)}</tr>
                  <tr><td>Electricity cost</td>{rows.map((x) => <td key={x.key}>{fmt(x.elecCost, 2)} MAD</td>)}</tr>
                  <tr className="cmp-hl"><td>Total operating cost</td>{rows.map((x) => <td key={x.key} className={x.key === minCost.key ? 'cell-best' : ''}>{fmt(x.cost, 2)} MAD{x.key === minCost.key && <em className="cell-tag">Lowest cost</em>}</td>)}</tr>
                  <tr><td>Estimated demand coverage</td>{rows.map((x) => <td key={x.key}>{x.coverage == null ? '—' : fmt(x.coverage, 1) + '%'}</td>)}</tr>
                  <tr><td>Projected soil moisture (end, illustrative)</td>{rows.map((x) => <td key={x.key}>{fmt(x.sm, 1)}%</td>)}</tr>
                  <tr><td>Risk indicators</td>{rows.map((x) => <td key={x.key}><Badge tone={x.risk === 'high' ? 'red' : x.risk === 'moderate' ? 'orange' : 'green'}>{x.risk === 'high' ? 'High-risk flag' : x.risk === 'moderate' ? 'Review flag' : 'In range'}</Badge></td>)}</tr>
                  <tr><td>Required agronomic review</td>{rows.map((x) => <td key={x.key}>{x.review ? <Badge tone="orange">Review required</Badge> : <Badge tone="green">Not flagged</Badge>}</td>)}</tr>
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid-2">
            <Card title="Water consumption by scenario" subtitle="Total irrigation volume over the scenario duration" right={<SourceTag kind="simulated" />}>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={waterData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.axis }} interval={0} tickFormatter={(v) => v.split(' · ')[0]} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" m³" axisLine={false} tickLine={false} width={62} />
                  <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${fmt(v, 2)} m³`, 'Total water']} labelFormatter={(l, p) => (p && p[0] ? p[0].payload.name : l)} />
                  <Bar dataKey="water" radius={[6, 6, 0, 0]}>{waterData.map((d, i) => <Cell key={i} fill={COLORS[i % 4]} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card title="Cost comparison" subtitle="Water and electricity operating cost (MAD)" right={<SourceTag kind="estimated" />}>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={costData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.axis }} interval={0} tickFormatter={(v) => v.split(' · ')[0]} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" MAD" axisLine={false} tickLine={false} width={62} />
                  <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${fmt(v, 2)} MAD`, n]} />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
                  <Bar dataKey="Water" stackId="c" fill="#3298DB" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Electricity" stackId="c" fill="#D97745" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card title="Cumulative water use per day" subtitle="Scenario volume accumulated over the simulated days" right={<SourceTag kind="simulated" />}>
              <ResponsiveContainer width="100%" height={230}>
                <LineChart data={dailyLine} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" m³" axisLine={false} tickLine={false} width={62} />
                  <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${fmt(v, 1)} m³`, rows[Number(String(n).slice(1)) - 1] ? rows[Number(String(n).slice(1)) - 1].label : n]} />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} formatter={(v) => (rows[Number(v.slice(1)) - 1] ? `S${v.slice(1)} · ${rows[Number(v.slice(1)) - 1].label}` : v)} />
                  {rows.map((x, i) => <Line key={x.key} type="monotone" dataKey={`S${i + 1}`} stroke={COLORS[i % 4]} strokeWidth={2.4} dot={false} />)}
                </LineChart>
              </ResponsiveContainer>
            </Card>
            <Card title="Water balance" subtitle="Allocation used, remaining and deficit (m³)" right={<SourceTag kind="simulated" />}>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={balanceData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: chart.axis }} unit=" m³" axisLine={false} tickLine={false} width={62} />
                  <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${fmt(v, 1)} m³`, n]} />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
                  <Bar dataKey="Used" stackId="b" fill="#3298DB" />
                  <Bar dataKey="Remaining" stackId="b" fill="#347853" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="Deficit" stackId="b" fill="#D64545" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              <div className="risk-cards">
                {rows.map((x, i) => (
                  <div key={x.key} className={`rcard rcard-${x.risk}`}>
                    <span>Scenario S{i + 1}</span>
                    <strong>{x.risk === 'high' ? 'High-risk flag' : x.risk === 'moderate' ? 'Review flag' : 'In range'}</strong>
                    <small>{x.r.risks.filter((k) => k.level !== 'low').length} indicator(s) need attention</small>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card title="Trade-offs in plain language" right={<Badge tone="orange">Agronomic validation required</Badge>}>
            <ul className="tradeoff-list">
              {(tradeoffs() || []).map((line, i) => <li key={i}>{line}</li>)}
              {rows.length === 1 && <li>You are viewing one scenario. Add at least one more scenario to compare trade-offs.</li>}
            </ul>
            <Notice tone="orange"><AlertTriangle size={16} /><strong>Reminder:</strong> the cheapest scenario is not automatically the safest agricultural decision. Check estimated demand coverage, projected soil moisture, the crop stage and the farm conditions with an agronomist before changing real irrigation.</Notice>
          </Card>
        </>
      )}

      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title="Add scenarios to compare" subtitle={`Tray: ${tray.length} / 4. Add from a preset or from saved simulations for ${farm.name}.`} wide>
        <div className="picker-tabs">
          <button className={`chip ${!fromHistory ? 'active' : ''}`} onClick={() => setFromHistory(false)}>Preset scenarios</button>
          <button className={`chip ${fromHistory ? 'active' : ''}`} onClick={() => setFromHistory(true)}>Saved simulations</button>
        </div>
        {!fromHistory ? (
          <div className="picker-list">
            {PRESET_SCENARIOS.filter((p) => p.key !== 'G').map((p) => (
              <div key={p.key} className="picker-row"><div><strong>{p.key} — {p.name}</strong><small>{p.desc}</small></div><button className="btn btn-green btn-sm" disabled={tray.length >= 4} onClick={() => addPreset(p)}><Plus size={14} /> Add</button></div>
            ))}
          </div>
        ) : (
          <div className="picker-list">
            {db.simulations.filter((x) => x.farmId === farm.id).length === 0 && <p className="muted">No saved simulations for this farm yet. Save one in the simulator first.</p>}
            {db.simulations.filter((x) => x.farmId === farm.id).slice(0, 30).map((sim) => (
              <div key={sim.id} className="picker-row">
                <div><strong>{sim.name} <span className="muted">· {sim.id}</span></strong><small>{fmtDate(sim.createdAt)} · {sim.durationDays} days · {fmt(sim.results.delta.waterSavedM3, 1)} m³ saved · {statusLabel(sim.status)}</small></div>
                <button className="btn btn-green btn-sm" disabled={tray.length >= 4 || tray.some((x) => x.key === 'sim-' + sim.id)} onClick={() => addSimulation(sim)}><Plus size={14} /> Add</button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
