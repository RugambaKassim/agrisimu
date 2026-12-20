import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, FlaskConical, Layers, Info, Sprout, Thermometer, Droplets, Wind } from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, Badge, SourceTag, EmptyState, Notice } from '../../components/UI.jsx';
import DigitalTwin, { computeZoneView, RISK_FILL } from '../../components/DigitalTwin.jsx';
import { stageInfo, P, r1, r2 } from '../../lib/engine.js';
import { fmt, todayISO, weatherFor } from '../../lib/api.js';

export default function TwinPage() {
  const { db, t } = useApp();
  const { farm, zones } = useFarm();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState(null);

  const stats = useMemo(() => {
    if (!farm) return null;
    const p = (k) => P(db.agronomicParameters, k);
    const stage = stageInfo(db.cropStages, farm.growthStage);
    const w = weatherFor(db, todayISO());
    const views = zones.map((z) => ({ z, v: computeZoneView({ zone: z, farm, params: db.agronomicParameters, db }) }));
    const riskCount = { low: 0, moderate: 0, high: 0 };
    views.forEach(({ v }) => { riskCount[v.risk] += 1; });
    return { p, stage, w, views, riskCount, et0: (w && w.et0Mm) || 3.2 };
  }, [db, farm, zones]);

  if (!farm) return <div className="page"><Card><EmptyState title="No farm yet" text="Register a farm to generate its digital twin." action={<Link to="/farmer/farms/new" className="btn btn-green">Register a farm</Link>} /></Card></div>;
  const s = stats;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('Digital Twin')}</h1>
          <p>Interactive digital representation of {farm.name}: greenhouses, crop rows, drip lines, storage tank, pump, main pipelines, sensors and production zones.</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-outline" onClick={() => navigate('/farmer/simulator')}><FlaskConical size={15} /> Open What-If Simulator</button>
          <button className="btn btn-green" onClick={() => navigate('/farmer/simulator')}><Play size={15} /> Run Scenario</button>
        </div>
      </div>

      <Card className="twin-card">
        <DigitalTwin farm={farm} zones={zones} params={db.agronomicParameters} db={db} height={500} selectedZoneId={selectedId} onSelectZone={setSelectedId} onRun={() => navigate('/farmer/simulator')} />
      </Card>

      <div className="grid-3">
        <Card title="Twin summary" subtitle="Generated from the farm record">
          <ul className="cond-list">
            <li><span><Layers size={15} /> Greenhouses / zones</span><strong>{farm.greenhouseCount} / {zones.length}</strong></li>
            <li><span><Sprout size={15} /> Crop</span><strong>{farm.crop} · {s.stage.name}</strong></li>
            <li><span><Droplets size={15} /> Water allocation</span><strong>{fmt(farm.availableWaterM3, 0)} m³ <SourceTag kind="entered" /></strong></li>
            <li><span><Droplets size={15} /> Daily irrigation</span><strong>{fmt(farm.dailyIrrigationM3, 1)} m³/day <SourceTag kind="entered" /></strong></li>
            <li><span><Thermometer size={15} /> Outdoor max today</span><strong>{s.w ? s.w.tmaxC : '—'} °C <SourceTag kind="demo" /></strong></li>
            <li><span><Wind size={15} /> ET0 today</span><strong>{s.et0} mm <SourceTag kind="demo" /></strong></li>
          </ul>
        </Card>
        <Card title="Risk distribution" subtitle="Rule-based zone flags (illustrative thresholds)">
          <div className="risk-dist">
            {['low', 'moderate', 'high'].map((k) => (
              <div key={k} className="rd-row">
                <span><i style={{ background: RISK_FILL[k] }} /> {k === 'low' ? 'Within configured range' : k === 'moderate' ? 'Requires attention' : 'High-risk — review'}</span>
                <div className="rd-bar"><i style={{ width: `${(s.riskCount[k] / Math.max(1, zones.length)) * 100}%`, background: RISK_FILL[k] }} /></div>
                <strong>{s.riskCount[k]}</strong>
              </div>
            ))}
          </div>
          <Notice tone="orange">Zone flags compare live readings with configurable, illustrative thresholds. <strong>Agronomic validation required.</strong></Notice>
        </Card>
        <Card title="Data origin and modes" subtitle="What the colours mean">
          <ul className="legend-list">
            <li><i style={{ background: '#3298DB' }} /><span><strong>Blue</strong> — water distribution and active irrigation flow.</span></li>
            <li><i style={{ background: '#347853' }} /><span><strong>Green</strong> — conditions within the configured ranges.</span></li>
            <li><i style={{ background: '#D97745' }} /><span><strong>Orange</strong> — conditions requiring attention.</span></li>
            <li><i style={{ background: '#D64545' }} /><span><strong>Red</strong> — high-risk conditions requiring review.</span></li>
          </ul>
          <div className="origin-tags"><SourceTag kind="measured" /><SourceTag kind="entered" /><SourceTag kind="estimated" /><SourceTag kind="simulated" /></div>
          <p className="muted small"><Info size={12} /> The twin reacts to the What-If Simulator: run a scenario and the zones show simulated moisture, temperature and irrigation values with a "Simulated" tag.</p>
        </Card>
      </div>

      <Card title="Zones in the twin" subtitle="Click a row to select the zone on the twin above" pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Zone</th><th>Greenhouse</th><th>Area</th><th>Crop / stage</th><th>Daily irrigation</th><th>Soil moisture</th><th>Temperature</th><th>Humidity</th><th>Estimated demand</th><th>Risk status</th></tr></thead>
            <tbody>
              {s.views.map(({ z, v }) => (
                <tr key={z.id} className={selectedId === z.id ? 'row-sel' : 'row-click'} onClick={() => setSelectedId(z.id)}>
                  <td><strong>{z.code}</strong> {z.name}</td><td>{z.greenhouseName}</td><td>{z.areaHa} ha</td><td>{z.crop} · {z.growthStage}</td><td>{v.irr} m³</td><td>{v.sm}%</td><td>{v.temp} °C</td><td>{v.hum}%</td><td>{v.demand} m³/day</td>
                  <td><Badge tone={v.risk === 'high' ? 'red' : v.risk === 'moderate' ? 'orange' : 'green'}>{v.risk === 'high' ? 'High-risk — review' : v.risk === 'moderate' ? 'Requires attention' : 'In range'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
