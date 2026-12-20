import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Droplets, Waves, FlaskConical, Thermometer, Wind, Coins, ShieldAlert, Sprout, ArrowRight, Play, Eye, AlertTriangle, ClipboardList, Plus, History, Gauge,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Legend, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, KPI, Badge, SourceTag, EmptyState, Notice, Progress, Modal } from '../../components/UI.jsx';
import DigitalTwin, { computeZoneView } from '../../components/DigitalTwin.jsx';
import { P, stageInfo, r1, r2, MODEL_VERSION } from '../../lib/engine.js';
import { validIrrigation, weatherFor, todayISO, fmt, fmtDate, fmtDateTime, relTime, statusLabel, farmSimulations, farmZones } from '../../lib/api.js';

const chart = { grid: '#E7ECE9', axis: '#64746B', tooltip: { borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12, fontFamily: 'Manrope' } };

export default function Overview() {
  const { db, t, user } = useApp();
  const { farm, zones } = useFarm();
  const navigate = useNavigate();
  const [calcOpen, setCalcOpen] = useState(false);

  const data = useMemo(() => {
    if (!farm) return null;
    const p = (k) => P(db.agronomicParameters, k);
    const stage = stageInfo(db.cropStages, farm.growthStage);
    const w = weatherFor(db, todayISO());
    const et0 = (w && w.et0Mm) || 3.2;
    const kc = Number(stage.kc) || 1;
    const demandDay = et0 * kc * p('greenhouse_factor') * Number(farm.areaHa) * 10;
    const flow = Number(farm.pumpFlowM3h) || 1, kw = Number(farm.pumpPowerKw) || 0;
    const daily = Number(farm.dailyIrrigationM3) || 0;
    const pumpingCostDay = (daily / flow) * kw * Number(farm.electricityPriceMadKwh);
    const waterCostDay = daily * Number(farm.waterPriceMadM3);
    const daysLeft = daily > 0 ? Math.floor(Number(farm.availableWaterM3) / daily) : null;
    const avg = (fn) => (zones.length ? zones.reduce((a, z) => a + fn(z), 0) / zones.length : 0);
    const sm = zones.length ? avg((z) => z.soilMoisturePct) : farm.soilMoisturePct;
    const temp = zones.length ? avg((z) => z.tempC) : farm.greenhouseTemp;
    const hum = zones.length ? avg((z) => z.humidityPct) : farm.humidityPct;
    const records = validIrrigation(db, farm.id);
    const last7 = records.slice(-7);
    const waterPrev = last7.length >= 4 ? last7.slice(0, 3).reduce((a, r) => a + r.actualM3, 0) / 3 : 0;
    const waterLast = last7.length ? last7.slice(-1)[0].actualM3 : 0;
    const waterTrend = waterPrev ? ((waterLast - waterPrev) / waterPrev) * 100 : 0;
    const usage = last7.map((r) => {
      const wr = weatherFor(db, r.date);
      const d = ((wr && wr.et0Mm) || et0) * kc * p('greenhouse_factor') * Number(farm.areaHa) * 10;
      return { date: r.date.slice(5), label: new Date(r.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short' }), irrigation: r2(r.actualM3), planned: r2(r.plannedM3), demand: r2(d) };
    });
    const tempTrend = last7.map((r) => {
      const wr = weatherFor(db, r.date);
      return { label: new Date(r.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short' }), outdoorMax: wr ? wr.tmaxC : null, greenhouse: r1(temp + ((wr ? wr.tmaxC : 24) - 24) * 0.35) };
    });
    const monthRecs = records.slice(-30);
    const monthWater = monthRecs.reduce((a, r) => a + r.actualM3, 0);
    const hoursMonth = monthWater / flow;
    const costWater = monthWater * Number(farm.waterPriceMadM3);
    const costElec = hoursMonth * kw * Number(farm.electricityPriceMadKwh);
    const zoneViews = zones.map((z) => ({ z, v: computeZoneView({ zone: z, farm, params: db.agronomicParameters, db }) }));
    const worst = zoneViews.reduce((m, x) => (['low', 'moderate', 'high'].indexOf(x.v.risk) > ['low', 'moderate', 'high'].indexOf(m.v.risk) ? x : m), zoneViews[0] || { v: { risk: 'low' } });
    const sims = farmSimulations(db, farm.id);
    const anomalies = (db.anomalies || []).filter((a) => a.farmId === farm.id && ['open', 'investigating'].includes(a.status));
    const obs = (db.farmObservations || []).filter((o) => o.farmId === farm.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
    const last7Avg = last7.length ? last7.reduce((a, r) => a + r.actualM3, 0) / last7.length : daily;
    return { p, stage, w, et0, kc, demandDay, daily, pumpingCostDay, waterCostDay, daysLeft, sm, temp, hum, last7, waterTrend, usage, tempTrend, monthWater, costWater, costElec, hoursMonth, flux: flow, kw, zoneViews, worst: worst.v.risk, sims, anomalies, obs, last7Avg };
  }, [db, farm, zones]);

  if (!farm) {
    return (
      <div className="page">
        <div className="page-head"><div><h1>{t('Overview')}</h1><p>No farm is registered to this account yet.</p></div></div>
        <Card>
          <EmptyState icon={Sprout} title="Register your first farm" text="A real account starts empty. Register your farm to generate its digital twin and run simulations. This keeps real data separate from the demo." action={<Link to="/farmer/farms/new" className="btn btn-green"><Plus size={15} /> Register a farm</Link>} />
        </Card>
      </div>
    );
  }
  const d = data;
  const demandCoverage = d.demandDay > 0 ? (d.daily / d.demandDay) * 100 : null;
  const riskTone = d.worst === 'high' ? 'red' : d.worst === 'moderate' || (demandCoverage != null && demandCoverage < 90) ? 'orange' : 'green';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('Overview')}</h1>
          <p>{farm.name} · {farm.commune}, {farm.region} · {farm.areaHa} ha · {farm.greenhouseCount} greenhouses · {farm.crop} ({farm.growthStage})</p>
        </div>
        <div className="page-actions">
          <Badge tone="sand"><SourceTag kind="demo" /> Synthetic farm data</Badge>
          <Link to="/farmer/simulator" className="btn btn-green"><FlaskConical size={15} /> Run a Simulation</Link>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Daily Water Consumption" value={fmt(d.daily, 1)} unit="m³/day" icon={Droplets} tone="blue" badge={<SourceTag kind="entered" />} hint={`${d.waterTrend >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d.waterTrend), 1)}% vs earlier this week`} deltaTone={d.waterTrend > 5 ? 'up-bad' : ''} />
        <KPI label="Estimated Crop Water Demand" value={fmt(d.demandDay, 1)} unit="m³/day" icon={Sprout} badge={<SourceTag kind="estimated" />} hint={`ET0 ${d.et0} mm × Kc ${d.kc} × ${d.p('greenhouse_factor')} × ${farm.areaHa} ha`} />
        <KPI label="Available Water Budget" value={fmt(farm.availableWaterM3, 0)} unit="m³" icon={Waves} badge={<SourceTag kind="entered" />} hint={d.daysLeft != null ? `≈ ${d.daysLeft} days left at today's volume` : '—'} tone={d.daysLeft != null && d.daysLeft < d.p('water_alert_days') ? 'red' : 'default'} />
        <KPI label="Soil Moisture" value={fmt(d.sm, 1)} unit="%" icon={Gauge} badge={<SourceTag kind="measured" />} hint={`Zone average · configured range ${d.p('sm_low')}–${d.p('sm_high')}% (illustrative)`} />
        <KPI label="Greenhouse Temperature" value={fmt(d.temp, 1)} unit="°C" icon={Thermometer} badge={<SourceTag kind="measured" />} hint={`Outdoor max today ${d.w ? d.w.tmaxC : '—'} °C`} />
        <KPI label="Relative Humidity" value={Math.round(d.hum)} unit="%" icon={Wind} badge={<SourceTag kind="measured" />} hint="Zone average of greenhouse sensors" />
        <KPI label="Estimated Pumping Cost" value={fmt(d.pumpingCostDay + d.waterCostDay, 1)} unit="MAD/day" icon={Coins} badge={<SourceTag kind="estimated" />} hint={`Pumping ${fmt(d.pumpingCostDay, 1)} + water ${fmt(d.waterCostDay, 1)} MAD`} />
        <KPI label="Current Resource Risk" value={d.worst === 'high' ? 'High' : d.worst === 'moderate' ? 'Review' : 'In range'} icon={ShieldAlert} tone={riskTone === 'green' ? 'green' : riskTone === 'red' ? 'red' : 'orange'} badge={<SourceTag kind="estimated" />} hint={demandCoverage == null ? 'No demand estimate' : `Demand coverage ${Math.round(demandCoverage)}% · rule-based`} />
      </div>

      {/* CENTRAL DIGITAL TWIN */}
      <div className="overview-twin">
        <Card title="Greenhouse digital twin" subtitle="Live readings from the farm profile and zone sensors. Click a zone to inspect it." right={<button className="link-btn" onClick={() => setCalcOpen(true)}>How was this calculated?</button>} className="twin-card">
          <DigitalTwin farm={farm} zones={zones} params={db.agronomicParameters} db={db} height={420} />
        </Card>
        <div className="overview-side">
          <Card title="Farm conditions">
            <ul className="cond-list">
              <li><span><Droplets size={15} /> Water availability</span><strong>{fmt(farm.availableWaterM3, 0)} m³</strong></li>
              <li><span><Sprout size={15} /> Crop stage</span><strong>{d.stage.name} <em>Kc {d.kc}</em></strong></li>
              <li><span><Thermometer size={15} /> Indoor / outdoor</span><strong>{fmt(d.temp, 1)} °C / {d.w ? d.w.tmaxC : '—'} °C</strong></li>
              <li><span><Wind size={15} /> Humidity</span><strong>{Math.round(d.hum)} %</strong></li>
              <li><span><FlaskConical size={15} /> Demand coverage</span><strong>{demandCoverage == null ? '—' : Math.round(demandCoverage) + '%'}</strong></li>
            </ul>
            <div className="tank-block">
              <div className="tank-block-head"><span>Water allocation remaining</span><strong>{Math.round((Number(farm.availableWaterM3) / Math.max(1, (Number(farm.dailyIrrigationM3) || 1) * 18)) * 100)}%</strong></div>
              <Progress value={(Number(farm.availableWaterM3) / Math.max(1, (Number(farm.dailyIrrigationM3) || 1) * 18)) * 100} tone="blue" />
              <small>Visual tank: {fmt(farm.availableWaterM3, 0)} m³ available · demo budget</small>
            </div>
            <Link to="/farmer/simulator" className="btn btn-green btn-block btn-lg"><Play size={16} /> RUN A SIMULATION</Link>
          </Card>
          <Card title="Zones at a glance">
            <ul className="zone-list">
              {d.zoneViews.map(({ z, v }) => (
                <li key={z.id}>
                  <button onClick={() => navigate('/farmer/digital-twin')}>
                    <span className={`zrisk zrisk-${v.risk}`} />
                    <span className="zone-name">{z.code} · {z.greenhouseName}</span>
                    <span className="zone-vals">{v.sm}% · {v.temp} °C</span>
                    <Badge tone={v.risk === 'high' ? 'red' : v.risk === 'moderate' ? 'orange' : 'green'}>{v.risk === 'high' ? 'High' : v.risk === 'moderate' ? 'Review' : 'OK'}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      {/* LOWER DASHBOARD */}
      <div className="grid-2">
        <Card title="Seven-day water consumption" subtitle="Actual irrigation from records vs planned volume" right={<SourceTag kind="measured" />}>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={d.usage} margin={{ top: 6, right: 10, left: -16, bottom: 0 }}>
              <defs><linearGradient id="gw" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3298DB" stopOpacity={0.32} /><stop offset="100%" stopColor="#3298DB" stopOpacity={0.02} /></linearGradient></defs>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} unit=" m³" width={58} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${v} m³`, n === 'irrigation' ? 'Actual irrigation' : 'Planned']} />
              <Area type="monotone" dataKey="planned" stroke="#94A3B8" strokeDasharray="4 4" fill="none" />
              <Area type="monotone" dataKey="irrigation" stroke="#3298DB" strokeWidth={2.4} fill="url(#gw)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Estimated demand vs irrigation" subtitle="Daily demand = ET0 × Kc × greenhouse factor × area × 10 (illustrative)" right={<SourceTag kind="estimated" />}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={d.usage} margin={{ top: 6, right: 10, left: -16, bottom: 0 }} barGap={2}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} unit=" m³" width={58} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${v} m³`, n === 'irrigation' ? 'Irrigation (actual)' : 'Estimated demand']} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
              <Bar dataKey="demand" name="Estimated demand" fill="#F5B942" radius={[4, 4, 0, 0]} />
              <Bar dataKey="irrigation" name="Irrigation" fill="#347853" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Temperature trends" subtitle="Greenhouse estimate vs outdoor maximum (demonstration weather)" right={<SourceTag kind="demo" />}>
          <ResponsiveContainer width="100%" height={210}>
            <LineChart data={d.tempTrend} margin={{ top: 6, right: 10, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: chart.axis }} axisLine={false} tickLine={false} unit=" °C" width={52} domain={['auto', 'auto']} />
              <Tooltip contentStyle={chart.tooltip} formatter={(v, n) => [`${v} °C`, n === 'greenhouse' ? 'Greenhouse' : 'Outdoor max']} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
              <Line type="monotone" dataKey="outdoorMax" name="Outdoor max" stroke="#D97745" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="greenhouse" name="Greenhouse" stroke="#102F27" strokeWidth={2.4} dot={{ r: 2.5 }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Resource cost breakdown" subtitle={`Last ${d.last7.length >= 30 ? 30 : d.last7.length} recorded days · ${fmt(d.monthWater, 0)} m³ applied`} right={<SourceTag kind="estimated" />}>
          <div className="pie-wrap">
            <ResponsiveContainer width="55%" height={200}>
              <PieChart>
                <Pie data={[{ name: 'Water', value: r2(d.costWater) }, { name: 'Electricity', value: r2(d.costElec) }]} dataKey="value" innerRadius={48} outerRadius={74} paddingAngle={2} stroke="none">
                  <Cell fill="#3298DB" /><Cell fill="#D97745" />
                </Pie>
                <Tooltip contentStyle={chart.tooltip} formatter={(v) => [`${fmt(v, 1)} MAD`, '']} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="pie-legend">
              <li><i style={{ background: '#3298DB' }} /><span>Water tariff</span><strong>{fmt(d.costWater, 1)} MAD</strong></li>
              <li><i style={{ background: '#D97745' }} /><span>Electricity (pumping {fmt(d.hoursMonth, 1)} h)</span><strong>{fmt(d.costElec, 1)} MAD</strong></li>
              <li className="pie-total"><span>Total variable cost</span><strong>{fmt(d.costWater + d.costElec, 1)} MAD</strong></li>
            </ul>
          </div>
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Recent simulations" right={<Link to="/farmer/history" className="link-btn"><History size={13} /> View all</Link>}>
          {d.sims.length === 0 ? <EmptyState icon={FlaskConical} title="No simulations yet" text="Run your first scenario in the What-If Simulator." action={<Link to="/farmer/simulator" className="btn btn-green btn-sm">Open simulator</Link>} /> : (
            <ul className="sim-list">
              {d.sims.slice(0, 4).map((s) => (
                <li key={s.id}>
                  <div><strong>{s.name}</strong><small>{s.id} · {fmtDate(s.createdAt)} · {s.durationDays} days · model {s.modelVersion}</small></div>
                  <div className="sim-list-right">
                    <span className={s.results.delta.waterSavedM3 >= 0 ? 'pos' : 'neg'}>{s.results.delta.waterSavedM3 >= 0 ? '−' : '+'}{fmt(Math.abs(s.results.delta.waterSavedM3), 0)} m³</span>
                    <Badge tone={s.status === 'validated' ? 'green' : s.status === 'rejected' ? 'red' : s.status === 'pending_review' ? 'orange' : s.status === 'completed' ? 'grey' : 'blue'}>{statusLabel(s.status)}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Alerts and observations" right={<Badge tone={d.anomalies.length ? 'orange' : 'green'}>{d.anomalies.length} open alert{d.anomalies.length === 1 ? '' : 's'}</Badge>}>
          <ul className="alert-list">
            {d.anomalies.map((a) => (
              <li key={a.id}><span className={`al-ico al-${a.severity}`}><AlertTriangle size={14} /></span><div><strong>{a.issue}</strong><small>{a.id} · {a.measurement} · {statusLabel(a.status)}</small></div><Link to="/farmer/risk" className="link-btn">Risk page</Link></li>
            ))}
            {d.obs.map((o) => (
              <li key={o.id}><span className="al-ico al-note"><ClipboardList size={14} /></span><div><strong>Agronomist {o.type.toLowerCase()}:</strong> {o.note}<small>{fmtDate(o.date)}</small></div></li>
            ))}
            {d.anomalies.length === 0 && d.obs.length === 0 && <li className="muted">No open alerts or observations for this farm.</li>}
          </ul>
        </Card>
      </div>

      <p className="page-disclaimer">Model {MODEL_VERSION} · Demonstration calculations with synthetic data. Agronomic validation required before consequential irrigation decisions.</p>

      <Modal open={calcOpen} onClose={() => setCalcOpen(false)} title="How was this calculated?" subtitle="Overview indicators — transparent formulas with the current farm values" wide>
        <div className="calc-list">
          <div className="calc-row"><strong>Estimated crop water demand</strong><code>ETc = ET0 × Kc; demand = ETc × greenhouse factor × area (ha) × 10</code><span>{d.et0} mm × {d.kc} × {d.p('greenhouse_factor')} × {farm.areaHa} ha × 10 = <b>{fmt(d.demandDay, 2)} m³/day</b></span></div>
          <div className="calc-row"><strong>Daily water consumption</strong><code>From the farm irrigation system record</code><span>{farm.dailyIrrigationM3} m³/day · {farm.frequencyPerDay} cycles/day (entered in the farm profile)</span></div>
          <div className="calc-row"><strong>Pumping hours and electricity</strong><code>hours = volume ÷ pump flow; energy = pump power × hours; cost = energy × tariff</code><span>({d.daily} ÷ {d.flux}) = {fmt(d.daily / d.flux, 2)} h → × {d.kw} kW × {farm.electricityPriceMadKwh} MAD/kWh = <b>{fmt(d.pumpingCostDay, 2)} MAD/day</b></span></div>
          <div className="calc-row"><strong>Water cost</strong><code>cost = volume × water tariff</code><span>{d.daily} m³ × {farm.waterPriceMadM3} MAD/m³ = <b>{fmt(d.waterCostDay, 2)} MAD/day</b></span></div>
          <div className="calc-row"><strong>Days of water availability</strong><code>days = available allocation ÷ daily irrigation</code><span>{farm.availableWaterM3} ÷ {d.daily} = <b>{d.daysLeft} days</b></span></div>
          <div className="calc-row"><strong>Demand coverage</strong><code>coverage = applied irrigation ÷ estimated demand × 100</code><span>{d.daily} ÷ {fmt(d.demandDay, 2)} × 100 = <b>{demandCoverage == null ? '—' : fmt(demandCoverage, 1) + '%'}</b></span></div>
          <div className="calc-row"><strong>Resource risk</strong><code>Rule-based flags with illustrative thresholds (agronomicParameters)</code><span>Soil moisture &lt; {d.p('sm_low')}% review / &lt; {d.p('sm_critical')}% high; temperature &gt; {d.p('temp_high')} °C; coverage &lt; {Math.round(d.p('stress_ratio_threshold') * 100)}% review. <b>Agronomic validation required.</b></span></div>
        </div>
        <Notice tone="orange">Measured readings, manually entered profile values, estimates and simulated results are kept separate throughout AgriSimu. These indicators are not validated agronomic advice.</Notice>
      </Modal>
    </div>
  );
}
