import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, MapPin, Warehouse, Droplets, Sprout, CheckCircle2, Eye, Layers } from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, Badge, Modal, EmptyState, SourceTag, Notice } from '../../components/UI.jsx';
import { fmt, fmtDate, statusLabel } from '../../lib/api.js';

export default function Farms() {
  const { db, t } = useApp();
  const { farmId, setFarmId, farms } = useFarm();
  const [open, setOpen] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const detail = open ? db.farms.find((f) => f.id === open) : null;
  const zones = detail ? db.productionZones.filter((z) => z.farmId === detail.id) : [];
  const ghs = detail ? db.greenhouses.filter((g) => g.farmId === detail.id) : [];
  const bnd = detail ? db.farmBoundaries.find((b) => b.farmId === detail.id) : null;
  const budget = detail ? (db.waterBudgets || []).find((b) => b.farmId === detail.id) : null;

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{t('My Farms')}</h1><p>Farms your account is allowed to see. {farms.length} farm{farms.length === 1 ? '' : 's'} visible under your role permissions.</p></div>
        <div className="page-actions"><Link to="/farmer/farms/new" className="btn btn-green"><Plus size={15} /> Register a farm</Link></div>
      </div>

      {toastMsg && <Notice tone="green">{toastMsg}</Notice>}

      {farms.length === 0 ? (
        <Card><EmptyState icon={Warehouse} title="No farms registered" text="Register your farm with the 6-step wizard to generate its digital twin." action={<Link to="/farmer/farms/new" className="btn btn-green"><Plus size={15} /> Start farm registration</Link>} /></Card>
      ) : (
        <div className="farm-grid">
          {farms.map((f) => {
            const zc = db.productionZones.filter((z) => z.farmId === f.id).length;
            const active = f.id === farmId;
            return (
              <Card key={f.id} className={`farm-card ${active ? 'active' : ''}`}>
                <div className="farm-card-head">
                  <span className="farm-ico"><Warehouse size={20} /></span>
                  <div><h3>{f.name}</h3><p><MapPin size={13} /> {f.commune}, {f.region}, {f.country}</p></div>
                  {active && <Badge tone="green">Active farm</Badge>}
                </div>
                <div className="farm-meta">
                  <div><span>Area</span><strong>{f.areaHa} ha</strong></div>
                  <div><span>Greenhouses</span><strong>{f.greenhouseCount}</strong></div>
                  <div><span>Production zones</span><strong>{zc}</strong></div>
                  <div><span>Crop</span><strong>{f.crop}</strong></div>
                </div>
                <div className="farm-extra">
                  <span><Droplets size={14} /> {fmt(f.dailyIrrigationM3, 1)} m³/day · {fmt(f.availableWaterM3, 0)} m³ available</span>
                  <span><Sprout size={14} /> {f.growthStage}</span>
                </div>
                <div className="farm-foot">
                  <Badge tone={f.status === 'pilot' ? 'green' : 'grey'}>{statusLabel(f.status)}</Badge>
                  <div className="farm-btns">
                    <button className="btn btn-outline btn-sm" onClick={() => setOpen(f.id)}><Eye size={14} /> View details</button>
                    {!active && <button className="btn btn-green btn-sm" onClick={() => { setFarmId(f.id); setToastMsg(`${f.name} is now the active farm.`); }}><CheckCircle2 size={14} /> Set active</button>}
                  </div>
                </div>
                <small className="farm-created">Registered {fmtDate(f.createdAt)} · {f.irrigationMethod}</small>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!detail} onClose={() => setOpen(null)} title={detail ? detail.name : ''} subtitle={detail ? `${detail.commune}, ${detail.region} · ${detail.areaHa} ha · ${detail.greenhouseCount} greenhouses` : ''} wide>
        {detail && (
          <div className="farm-detail">
            <div className="fd-map">
              <h4><MapPin size={15} /> Farm location and boundary</h4>
              <svg viewBox="0 0 420 220" className="fd-map-svg" role="img" aria-label={`Boundary map for ${detail.name}`}>
                <rect width="420" height="220" rx="14" fill="#F5F2E9" />
                {[1, 2, 3, 4, 5, 6, 7].map((i) => <line key={'v' + i} x1={i * 52.5} y1="0" x2={i * 52.5} y2="220" stroke="#347853" strokeOpacity="0.12" />)}
                {[1, 2, 3].map((i) => <line key={'h' + i} x1="0" y1={i * 55} x2="420" y2={i * 55} stroke="#347853" strokeOpacity="0.12" />)}
                {bnd && (
                  <polygon
                    fill="#B8E66B" fillOpacity="0.3" stroke="#347853" strokeWidth="2"
                    points={bnd.points.map((p) => `${210 + (p.lng - detail.lng) * 1600},${110 - (p.lat - detail.lat) * 1600}`).join(' ')}
                  />
                )}
                <circle cx="210" cy="110" r="6" fill="#102F27" stroke="#fff" strokeWidth="2" />
                <text x="220" y="114" fontSize="12" fontWeight="700" fill="#102F27">{detail.name}</text>
                <text x="12" y="208" fontSize="10" fill="#64746B">Synthetic boundary · lat {detail.lat}, lng {detail.lng} · not a legal parcel</text>
              </svg>
              <p className="fd-note"><SourceTag kind="entered" /> Boundary points: {bnd ? bnd.points.length : 0} · {bnd ? bnd.notes : ''}</p>
            </div>
            <div className="fd-grid">
              <div><span>Farm manager</span><strong>{detail.farmerName}</strong></div>
              <div><span>Crop / variety</span><strong>{detail.crop} — {detail.variety}</strong></div>
              <div><span>Planting / harvest</span><strong>{detail.plantingDate} → {detail.expectedHarvest}</strong></div>
              <div><span>Growth stage</span><strong>{detail.growthStage}</strong></div>
              <div><span>Substrate / root zone</span><strong>{detail.substrate} · {detail.rootZone}</strong></div>
              <div><span>Conditions</span><strong>{detail.soilMoisturePct}% SM · {detail.greenhouseTemp} °C · {detail.humidityPct}% RH</strong></div>
              <div><span>Irrigation</span><strong>{detail.irrigationMethod} · {detail.frequencyPerDay} cycles/day · {detail.dailyIrrigationM3} m³/day</strong></div>
              <div><span>Water source</span><strong>{detail.waterSource}</strong></div>
              <div><span>Pump</span><strong>{detail.pumpFlowM3h} m³/h · {detail.pumpPowerKw} kW</strong></div>
              <div><span>Tariffs</span><strong>{detail.electricityPriceMadKwh} MAD/kWh · {detail.waterPriceMadM3} MAD/m³</strong></div>
              {budget && <div><span>Water budget ({budget.period})</span><strong>{fmt(budget.usedM3, 0)} used of {fmt(budget.allocationM3, 0)} m³ · {fmt(budget.remainingM3, 0)} left</strong></div>}
              <div><span>Agronomist</span><strong>{(db.users.find((u) => u.id === detail.agronomistId) || {}).name || 'Not assigned'}</strong></div>
            </div>
            <h4 className="fd-h"><Layers size={15} /> Greenhouses and production zones</h4>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Zone</th><th>Greenhouse</th><th>Area</th><th>Crop / stage</th><th>Daily irrigation</th><th>Soil moisture</th><th>Temp</th><th>Humidity</th></tr></thead>
                <tbody>
                  {zones.map((z) => (
                    <tr key={z.id}><td><strong>{z.code}</strong> {z.name}</td><td>{z.greenhouseName}</td><td>{z.areaHa} ha</td><td>{z.crop} · {z.growthStage}</td><td>{z.dailyIrrigationM3} m³</td><td>{z.soilMoisturePct}%</td><td>{z.tempC} °C</td><td>{z.humidityPct}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="fd-note"><Warehouse size={13} /> Greenhouses: {ghs.map((g) => `${g.name} (${g.areaHa} ha)`).join(' · ')}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
