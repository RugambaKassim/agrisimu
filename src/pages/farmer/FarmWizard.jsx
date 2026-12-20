import React, { useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPin, Check, Plus, Trash2, PenLine, MousePointerClick, Layers, Sprout, Droplets, ClipboardCheck, Home } from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { useFarm } from '../../components/AppShell.jsx';
import { Card, Field, Notice, SourceTag } from '../../components/UI.jsx';
import { STAGES, runSimulation, resolveInput, stageInfo, r1, r2, MODEL_VERSION } from '../../lib/engine.js';
import { uid, logAudit, notify, todayISO, weatherFor } from '../../lib/api.js';

const REGION_CENTERS = { 'Souss-Massa': { lat: 30.42, lng: -9.598 }, 'Casablanca-Settat': { lat: 33.5731, lng: -7.59 }, 'Marrakech-Safi': { lat: 31.6295, lng: -7.981 }, 'Fès-Meknès': { lat: 34.033, lng: -5.0 }, 'Oriental': { lat: 34.68, lng: -1.9 } };
const STEPS = ['Farm Information', 'Map Your Farm', 'Crop Information', 'Growing Conditions', 'Irrigation System', 'Review & Create Digital Twin'];

export default function FarmWizard() {
  const { db, act, user, t, pushToast, isDemo } = useApp();
  const { setFarmId } = useFarm();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [err, setErr] = useState('');
  const [mapMode, setMapMode] = useState('pin');
  const [f, setF] = useState({
    name: '', farmerName: user?.name || '', country: 'Morocco', region: 'Souss-Massa', commune: '', locationLabel: '',
    lat: 30.42, lng: -9.598, areaHa: '', greenhouseCount: 2,
    boundary: [], zones: [],
    crop: 'Tomato', variety: '', plantingDate: todayISO(), growthStage: 'Development', plantDensity: 2.1, expectedHarvest: '',
    substrate: 'Coco coir grow bags', rootZone: '15 cm', soilMoisturePct: 40, greenhouseTemp: 24, humidityPct: 65,
    irrigationMethod: 'Drip irrigation', dailyIrrigationM3: '', frequencyPerDay: 5, waterSource: 'Farm well', availableWaterM3: '', pumpFlowM3h: 12, pumpPowerKw: 7.5, electricityPriceMadKwh: 1.45, waterPriceMadM3: 2.3,
  });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const crops = db.crops && db.crops.length ? db.crops : [{ name: 'Tomato' }];
  const center = REGION_CENTERS[f.region] || REGION_CENTERS['Souss-Massa'];

  const autoZones = (ghCount, areaHa) => {
    const n = Math.max(1, Math.min(8, Math.round(Number(ghCount) || 1)));
    const a = Number(areaHa) || 0;
    return Array.from({ length: n }, (_, i) => ({ name: `Zone ${i + 1} — Greenhouse ${i + 1}`, areaHa: r2(a / n), gh: i }));
  };

  const validate = (s) => {
    if (s === 1) {
      if (!f.name.trim()) return 'Enter a farm name.';
      if (!f.farmerName.trim()) return 'Enter the farmer name.';
      if (!f.commune.trim()) return 'Enter the commune or location.';
      if (!(Number(f.areaHa) > 0)) return 'Farm area must be greater than 0 ha.';
      if (!(Number(f.greenhouseCount) >= 1)) return 'Number of greenhouses must be at least 1.';
    }
    if (s === 2) {
      if (!Number.isFinite(Number(f.lat)) || !Number.isFinite(Number(f.lng))) return 'Enter valid latitude and longitude.';
      if (f.zones.length === 0) return 'Add at least one production zone (or use "Generate zones").';
      if (f.zones.some((z) => !z.name.trim() || !(Number(z.areaHa) > 0))) return 'Every zone needs a name and an area greater than 0.';
      const zs = r2(f.zones.reduce((a, z) => a + Number(z.areaHa), 0));
      if (Math.abs(zs - Number(f.areaHa)) > 0.05) return `Zone areas add up to ${zs} ha but the farm area is ${f.areaHa} ha. Adjust the areas or use "Generate zones".`;
    }
    if (s === 3) {
      if (!f.crop) return 'Select a crop.';
      if (!f.variety.trim()) return 'Enter the variety.';
      if (!f.plantingDate) return 'Enter the planting date.';
      if (!(Number(f.plantDensity) > 0)) return 'Plant density must be greater than 0.';
      if (!f.expectedHarvest) return 'Enter the expected harvest date.';
    }
    if (s === 4) {
      if (!(Number(f.soilMoisturePct) >= 0 && Number(f.soilMoisturePct) <= 100)) return 'Soil moisture must be between 0 and 100%.';
      if (!(Number(f.greenhouseTemp) > -5 && Number(f.greenhouseTemp) < 60)) return 'Greenhouse temperature looks invalid.';
      if (!(Number(f.humidityPct) >= 0 && Number(f.humidityPct) <= 100)) return 'Relative humidity must be between 0 and 100%.';
    }
    if (s === 5) {
      if (!(Number(f.dailyIrrigationM3) > 0)) return 'Daily irrigation volume must be greater than 0 m³.';
      if (!(Number(f.frequencyPerDay) >= 1)) return 'Irrigation frequency must be at least 1 cycle per day.';
      if (!(Number(f.availableWaterM3) >= 0)) return 'Available water must be 0 or more.';
      if (!(Number(f.pumpFlowM3h) > 0)) return 'Pump flow rate must be greater than 0 m³/h.';
      if (!(Number(f.pumpPowerKw) > 0)) return 'Pump power must be greater than 0 kW.';
      if (!(Number(f.electricityPriceMadKwh) >= 0) || !(Number(f.waterPriceMadM3) >= 0)) return 'Tariffs cannot be negative.';
    }
    return '';
  };

  const next = () => {
    const e = validate(step);
    if (e) { setErr(e); return; }
    setErr('');
    if (step === 2 && f.zones.length === 0) set('zones', autoZones(f.greenhouseCount, f.areaHa));
    setStep((s) => Math.min(6, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const back = () => { setErr(''); setStep((s) => Math.max(1, s - 1)); };

  const onMapClick = (e) => {
    const svg = e.currentTarget; const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100, y = ((e.clientY - rect.top) / rect.height) * 100;
    const lng = +(center.lng + (x - 50) * 0.004).toFixed(4), lat = +(center.lat - (y - 50) * 0.0028).toFixed(4);
    if (mapMode === 'pin') { set('lat', lat); set('lng', lng); }
    else if (mapMode === 'boundary') { set('boundary', [...f.boundary, { x: +x.toFixed(1), y: +y.toFixed(1) }]); }
    else if (mapMode === 'zone') {
      const z = { name: `Zone ${f.zones.length + 1} — ${f.commune || 'Block'}`, areaHa: r2((Number(f.areaHa) || 0) / Math.max(1, f.zones.length + 1)), gh: 0, x: +x.toFixed(1), y: +y.toFixed(1) };
      set('zones', [...f.zones, z]);
    }
  };

  const toXY = (lat, lng) => ({ x: 50 + (lng - center.lng) / 0.004, y: 50 - (lat - center.lat) / 0.0028 });

  const submit = () => {
    for (let s = 1; s <= 5; s++) { const e = validate(s); if (e) { setErr(`Step ${s}: ${e}`); setStep(s); return; } }
    const now = new Date().toISOString();
    const farmId = uid('FARM');
    const areaTotal = Number(f.areaHa);
    const zList = f.zones.map((z, i) => ({ ...z, areaHa: Number(z.areaHa), gh: Math.min(Math.round(Number(z.gh) || 0), Math.round(Number(f.greenhouseCount)) - 1) }));
    act((d, u) => {
      const agronomistId = isDemo ? 'AGRO-01' : null;
      const farm = {
        id: farmId, name: f.name.trim(), ownerId: u.id, farmerName: f.farmerName.trim(), agronomistId, country: f.country, region: f.region, commune: f.commune.trim(), locationLabel: f.locationLabel.trim() || f.commune.trim(),
        lat: Number(f.lat), lng: Number(f.lng), areaHa: areaTotal, greenhouseCount: Math.round(Number(f.greenhouseCount)), crop: f.crop, variety: f.variety.trim(), plantingDate: f.plantingDate, growthStage: f.growthStage,
        plantDensity: Number(f.plantDensity), expectedHarvest: f.expectedHarvest, substrate: f.substrate, rootZone: f.rootZone, soilMoisturePct: Number(f.soilMoisturePct), greenhouseTemp: Number(f.greenhouseTemp), humidityPct: Number(f.humidityPct),
        irrigationMethod: f.irrigationMethod, dailyIrrigationM3: Number(f.dailyIrrigationM3), frequencyPerDay: Number(f.frequencyPerDay), waterSource: f.waterSource.trim(), availableWaterM3: Number(f.availableWaterM3),
        pumpFlowM3h: Number(f.pumpFlowM3h), pumpPowerKw: Number(f.pumpPowerKw), electricityPriceMadKwh: Number(f.electricityPriceMadKwh), waterPriceMadM3: Number(f.waterPriceMadM3), currency: 'MAD',
        status: 'onboarding', isDemo: isDemo, createdAt: now, updatedAt: now,
      };
      d.farms.push(farm);
      // boundary: drawn points or a default synthetic rectangle around the pin
      const pts = f.boundary.length >= 3
        ? f.boundary.map((p) => ({ lat: +(center.lat - (p.y - 50) * 0.0028).toFixed(4), lng: +(center.lng + (p.x - 50) * 0.004).toFixed(4) }))
        : [{ lat: r2(Number(f.lat) + 0.008), lng: r2(Number(f.lng) - 0.01) }, { lat: r2(Number(f.lat) + 0.008), lng: r2(Number(f.lng) + 0.01) }, { lat: r2(Number(f.lat) - 0.008), lng: r2(Number(f.lng) + 0.01) }, { lat: r2(Number(f.lat) - 0.008), lng: r2(Number(f.lng) - 0.01) }];
      d.farmBoundaries.push({ id: uid('BND'), farmId, points: pts, notes: f.boundary.length >= 3 ? 'Boundary drawn by the farmer on the registration map (synthetic coordinates).' : 'Default rectangle around the farm pin. Replace by drawing the real boundary.', createdAt: now });
      const ghCount = Math.round(Number(f.greenhouseCount));
      const ghAreas = Array.from({ length: ghCount }, () => 0);
      zList.forEach((z) => { ghAreas[z.gh] = r2(ghAreas[z.gh] + z.areaHa); });
      for (let g = 0; g < ghCount; g++) {
        d.greenhouses.push({ id: `${farmId}-GH${g + 1}`, farmId, name: `Greenhouse ${g + 1}`, code: `GH-${String(g + 1).padStart(2, '0')}`, areaHa: ghAreas[g] || r2(areaTotal / ghCount), crop: f.crop, growthStage: f.growthStage, cover: 'Polyethylene multi-span', createdAt: now });
      }
      zList.forEach((z, i) => {
        const share = z.areaHa / areaTotal;
        const zone = {
          id: `${farmId}-Z${i + 1}`, farmId, greenhouseId: `${farmId}-GH${z.gh + 1}`, greenhouseName: `Greenhouse ${z.gh + 1}`, name: z.name.trim(), code: `Z-${String(i + 1).padStart(2, '0')}`,
          areaHa: r2(z.areaHa), crop: f.crop, variety: f.variety.trim(), growthStage: f.growthStage, dailyIrrigationM3: r2(Number(f.dailyIrrigationM3) * share), soilMoisturePct: Number(f.soilMoisturePct), tempC: Number(f.greenhouseTemp), humidityPct: Number(f.humidityPct),
          plants: Math.round(z.areaHa * 10000 * Number(f.plantDensity)), plantingDate: f.plantingDate, expectedHarvest: f.expectedHarvest, sensorIds: [], createdAt: now,
        };
        d.productionZones.push(zone);
        d.growingConditions.push({ id: uid('GC'), farmId, zoneId: zone.id, substrate: f.substrate, rootZone: f.rootZone, soilMoisturePct: zone.soilMoisturePct, tempC: zone.tempC, humidityPct: zone.humidityPct, ecDsM: null, ph: null, source: 'entered', recordedAt: now });
      });
      d.irrigationSystems.push({ id: uid('IRS'), farmId, method: f.irrigationMethod, dailyVolumeM3: Number(f.dailyIrrigationM3), frequencyPerDay: Number(f.frequencyPerDay), waterSource: f.waterSource.trim(), availableWaterM3: Number(f.availableWaterM3), pumpFlowM3h: Number(f.pumpFlowM3h), pumpPowerKw: Number(f.pumpPowerKw), emitterFlowLh: 2.0, createdAt: now });
      d.waterBudgets.push({ id: uid('WB'), farmId, period: todayISO().slice(0, 7), allocationM3: Number(f.availableWaterM3), usedM3: 0, remainingM3: Number(f.availableWaterM3), updatedAt: now });
      logAudit(d, u, 'Registered farm and generated digital twin', 'farm', farmId, `${farm.name} — ${areaTotal} ha, ${ghCount} greenhouses, ${zList.length} zones. Model ${MODEL_VERSION}.`);
      notify(d, u.id, 'farmer', 'Farm registered', `Digital twin generated for ${farm.name}: ${zList.length} zones, ${ghCount} greenhouses.`, 'farm', '/farmer/digital-twin');
      if (agronomistId) notify(d, agronomistId, 'agronomist', 'New farm in the demo', `${farm.name} (${farm.commune}) is available for monitoring.`, 'farm', '/agronomist');
    });
    setFarmId(farmId);
    pushToast('Farm saved. Your digital twin is ready.');
    navigate('/farmer/digital-twin');
  };

  const review = useMemo(() => {
    const fakeFarm = { id: 'preview', areaHa: Number(f.areaHa) || 1, dailyIrrigationM3: Number(f.dailyIrrigationM3) || 0, availableWaterM3: Number(f.availableWaterM3) || 0, pumpFlowM3h: Number(f.pumpFlowM3h) || 1, pumpPowerKw: Number(f.pumpPowerKw) || 0, growthStage: f.growthStage, electricityPriceMadKwh: Number(f.electricityPriceMadKwh), waterPriceMadM3: Number(f.waterPriceMadM3), greenhouseTemp: Number(f.greenhouseTemp), soilMoisturePct: Number(f.soilMoisturePct), humidityPct: Number(f.humidityPct) };
    const input = resolveInput(fakeFarm, {}, 'A'); input.startDate = todayISO();
    return runSimulation({ farm: fakeFarm, input, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
  }, [f, db]);

  return (
    <div className="page wizard-page">
      <div className="page-head">
        <div><Link to="/farmer/farms" className="link-btn"><ArrowLeft size={14} /> Back to My Farms</Link><h1>Register a farm</h1><p>Six steps. At the end, AgriSimu saves the farm and generates its digital twin.</p></div>
      </div>

      <ol className="wizard-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={`${step === i + 1 ? 'active' : ''} ${step > i + 1 ? 'done' : ''}`}>
            <button onClick={() => { if (i + 1 < step) { setStep(i + 1); setErr(''); } }} disabled={i + 1 >= step} aria-label={`Step ${i + 1}: ${s}`}>
              <span className="ws-num">{step > i + 1 ? <Check size={13} /> : i + 1}</span><span className="ws-label">{s}</span>
            </button>
          </li>
        ))}
      </ol>

      {err && <Notice tone="red">{err}</Notice>}

      <Card className="wizard-card">
        {step === 1 && (
          <div className="wizard-body">
            <h2>Step 1 — Farm Information</h2>
            <div className="form-grid">
              <Field label="Farm name *"><input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Atlas Green Farm" /></Field>
              <Field label="Farmer name *"><input value={f.farmerName} onChange={(e) => set('farmerName', e.target.value)} /></Field>
              <Field label="Country"><select value={f.country} onChange={(e) => set('country', e.target.value)}><option>Morocco</option></select></Field>
              <Field label="Region" hint="The architecture supports other regions; the pilot focuses on Souss-Massa."><select value={f.region} onChange={(e) => { const r = e.target.value; setF((s) => ({ ...s, region: r, lat: REGION_CENTERS[r].lat, lng: REGION_CENTERS[r].lng })); }}>{Object.keys(REGION_CENTERS).map((r) => <option key={r}>{r}</option>)}</select></Field>
              <Field label="Commune / location *"><input value={f.commune} onChange={(e) => set('commune', e.target.value)} placeholder="e.g. Chtouka Aït Baha" /></Field>
              <Field label="Location label"><input value={f.locationLabel} onChange={(e) => set('locationLabel', e.target.value)} placeholder="e.g. Douar Aït Mimoun" /></Field>
              <Field label="Farm area (ha) *"><input type="number" min="0.1" step="0.1" value={f.areaHa} onChange={(e) => set('areaHa', e.target.value)} placeholder="2" /></Field>
              <Field label="Number of greenhouses *"><input type="number" min="1" max="12" step="1" value={f.greenhouseCount} onChange={(e) => set('greenhouseCount', e.target.value)} /></Field>
            </div>
            <Notice tone="sand">Values you enter here are <SourceTag kind="entered" /> manually entered farm-profile values. They are labelled as entered throughout the platform.</Notice>
          </div>
        )}

        {step === 2 && (
          <div className="wizard-body">
            <h2>Step 2 — Map Your Farm</h2>
            <div className="wizard-map-grid">
              <div>
                <div className="map-tools">
                  <button className={`chip ${mapMode === 'pin' ? 'active' : ''}`} onClick={() => setMapMode('pin')}><MapPin size={13} /> Pin location</button>
                  <button className={`chip ${mapMode === 'boundary' ? 'active' : ''}`} onClick={() => setMapMode('boundary')}><PenLine size={13} /> Draw boundary ({f.boundary.length})</button>
                  <button className={`chip ${mapMode === 'zone' ? 'active' : ''}`} onClick={() => setMapMode('zone')}><Layers size={13} /> Place a zone</button>
                  <button className="chip" onClick={() => { set('boundary', []); setMapMode('boundary'); }}>Clear boundary</button>
                </div>
                <svg className="wizard-map" viewBox="0 0 100 62" preserveAspectRatio="none" onClick={onMapClick} role="img" aria-label="Interactive farm map: click to place the farm pin, draw boundary points or place zones">
                  <rect width="100" height="62" fill="#F5F2E9" />
                  {Array.from({ length: 19 }, (_, i) => <line key={'v' + i} x1={(i + 1) * 5} y1="0" x2={(i + 1) * 5} y2="62" stroke="#347853" strokeOpacity="0.1" strokeWidth="0.15" />)}
                  {Array.from({ length: 11 }, (_, i) => <line key={'h' + i} x1="0" y1={(i + 1) * 5.166} x2="100" y2={(i + 1) * 5.166} stroke="#347853" strokeOpacity="0.1" strokeWidth="0.15" />)}
                  <path d="M 0 12 C 18 18 30 34 26 62 L 0 62 Z" fill="#CFE6F3" opacity="0.7" />
                  <text x="1.5" y="54" fontSize="2.2" fill="#3298DB" fontWeight="700" transform="rotate(-65 1.5 54)">ATLANTIC OCEAN (stylised)</text>
                  <path d="M 88 20 C 70 24 55 34 40 38 C 25 41 18 38 14 33" fill="none" stroke="#3298DB" strokeWidth="0.6" opacity="0.6" />
                  <text x="58" y="31" fontSize="2.1" fill="#64746B">Oued Souss (stylised)</text>
                  {f.boundary.length >= 3 && <polygon points={f.boundary.map((p) => `${p.x / 100 * 100},${p.y / 100 * 62}`).join(' ')} fill="#B8E66B" fillOpacity="0.35" stroke="#347853" strokeWidth="0.4" />}
                  {f.boundary.map((p, i) => <circle key={i} cx={p.x} cy={p.y / 100 * 62} r="0.9" fill="#347853" />)}
                  {f.zones.filter((z) => z.x != null).map((z, i) => (
                    <g key={'z' + i}>
                      <rect x={z.x - 3} y={z.y / 100 * 62 - 2} width="6" height="4" rx="0.6" fill="#347853" fillOpacity="0.8" />
                      <text x={z.x} y={z.y / 100 * 62 + 0.7} textAnchor="middle" fontSize="1.9" fill="#fff" fontWeight="700">Z{i + 1}</text>
                    </g>
                  ))}
                  {(() => { const p = toXY(Number(f.lat), Number(f.lng)); return <g><circle cx={Math.max(2, Math.min(98, p.x))} cy={Math.max(2, Math.min(60, p.y / 100 * 62))} r="1.6" fill="#D64545" stroke="#fff" strokeWidth="0.35" /><circle cx={Math.max(2, Math.min(98, p.x))} cy={Math.max(2, Math.min(60, p.y / 100 * 62))} r="3.2" fill="none" stroke="#D64545" strokeWidth="0.25" opacity="0.5" /></g>; })()}
                </svg>
                <p className="map-help"><MousePointerClick size={13} /> {mapMode === 'pin' ? 'Click the map to move the red farm pin.' : mapMode === 'boundary' ? 'Click around your farm to draw the boundary. Add at least 3 points.' : 'Click inside the farm to place each production zone.'} Map is a stylised demo grid, not a satellite image.</p>
              </div>
              <div className="wizard-map-side">
                <div className="form-row">
                  <Field label="Latitude"><input type="number" step="0.0001" value={f.lat} onChange={(e) => set('lat', e.target.value)} /></Field>
                  <Field label="Longitude"><input type="number" step="0.0001" value={f.lng} onChange={(e) => set('lng', e.target.value)} /></Field>
                </div>
                <div className="zones-editor">
                  <div className="zones-editor-head">
                    <h4>Production zones ({f.zones.length})</h4>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => set('zones', autoZones(f.greenhouseCount, f.areaHa))}>Generate zones</button>
                  </div>
                  {f.zones.length === 0 && <p className="muted small">No zones yet. Click "Generate zones" to create one per greenhouse, or place them on the map.</p>}
                  {f.zones.map((z, i) => (
                    <div key={i} className="zone-row-edit">
                      <input aria-label={`Zone ${i + 1} name`} value={z.name} onChange={(e) => set('zones', f.zones.map((q, j) => (j === i ? { ...q, name: e.target.value } : q)))} placeholder="Zone name" />
                      <input aria-label={`Zone ${i + 1} area in hectares`} type="number" step="0.01" min="0.01" value={z.areaHa} onChange={(e) => set('zones', f.zones.map((q, j) => (j === i ? { ...q, areaHa: e.target.value } : q)))} />
                      <select aria-label={`Zone ${i + 1} greenhouse`} value={z.gh || 0} onChange={(e) => set('zones', f.zones.map((q, j) => (j === i ? { ...q, gh: Number(e.target.value) } : q)))}>
                        {Array.from({ length: Math.max(1, Math.round(Number(f.greenhouseCount))) }, (_, g) => <option key={g} value={g}>GH{g + 1}</option>)}
                      </select>
                      <button type="button" className="icon-btn" onClick={() => set('zones', f.zones.filter((_, j) => j !== i))} aria-label={`Remove zone ${i + 1}`}><Trash2 size={14} /></button>
                    </div>
                  ))}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('zones', [...f.zones, { name: `Zone ${f.zones.length + 1}`, areaHa: 0.1, gh: 0 }])}><Plus size={14} /> Add zone</button>
                  <p className="muted small">Total zone area: {r2(f.zones.reduce((a, z) => a + (Number(z.areaHa) || 0), 0))} ha of {f.areaHa || 0} ha.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="wizard-body">
            <h2>Step 3 — Crop Information</h2>
            <div className="form-grid">
              <Field label="Crop type *"><select value={f.crop} onChange={(e) => set('crop', e.target.value)}>{crops.map((c) => <option key={c.name}>{c.name}</option>)}</select></Field>
              <Field label="Variety *"><input value={f.variety} onChange={(e) => set('variety', e.target.value)} placeholder="e.g. Round tomato — determinate" /></Field>
              <Field label="Planting date *"><input type="date" value={f.plantingDate} onChange={(e) => set('plantingDate', e.target.value)} /></Field>
              <Field label="Growth stage *" hint="Kc is taken from the crop stage table (illustrative)."><select value={f.growthStage} onChange={(e) => set('growthStage', e.target.value)}>{(db.cropStages && db.cropStages.length ? db.cropStages : STAGES).map((s) => <option key={s.key} value={s.name}>{s.name} — Kc {s.kc}</option>)}</select></Field>
              <Field label="Plant density (plants/m²) *"><input type="number" step="0.1" min="0.1" value={f.plantDensity} onChange={(e) => set('plantDensity', e.target.value)} /></Field>
              <Field label="Expected harvest date *"><input type="date" value={f.expectedHarvest} onChange={(e) => set('expectedHarvest', e.target.value)} /></Field>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="wizard-body">
            <h2>Step 4 — Growing Conditions</h2>
            <div className="form-grid">
              <Field label="Soil or growing substrate"><select value={f.substrate} onChange={(e) => set('substrate', e.target.value)}><option>Coco coir grow bags</option><option>Rockwool slabs</option><option>Soil — sandy loam</option><option>Soil — clay loam</option><option>Peat mix</option><option>Hydroponic NFT</option></select></Field>
              <Field label="Root zone"><select value={f.rootZone} onChange={(e) => set('rootZone', e.target.value)}><option>15 cm</option><option>20 cm</option><option>30 cm</option><option>35 cm</option><option>50 cm</option></select></Field>
              <Field label="Soil / substrate moisture (%)" hint="Latest measured or entered reading"><input type="number" step="0.1" min="0" max="100" value={f.soilMoisturePct} onChange={(e) => set('soilMoisturePct', e.target.value)} /></Field>
              <Field label="Greenhouse temperature (°C)"><input type="number" step="0.1" value={f.greenhouseTemp} onChange={(e) => set('greenhouseTemp', e.target.value)} /></Field>
              <Field label="Relative humidity (%)"><input type="number" step="1" min="0" max="100" value={f.humidityPct} onChange={(e) => set('humidityPct', e.target.value)} /></Field>
            </div>
            <Notice tone="sand">Demo weather for you is synthetic. Do not connect physical sensors or irrigation equipment in this prototype.</Notice>
          </div>
        )}

        {step === 5 && (
          <div className="wizard-body">
            <h2>Step 5 — Irrigation System</h2>
            <div className="form-grid">
              <Field label="Irrigation method"><select value={f.irrigationMethod} onChange={(e) => set('irrigationMethod', e.target.value)}><option>Drip irrigation</option><option>Subsurface drip irrigation</option><option>Micro-sprinkler</option><option>Sprinkler</option><option>Furrow</option></select></Field>
              <Field label="Daily irrigation volume (m³/day) *" hint="Total for the farm. The simulator uses this as its baseline."><input type="number" step="0.1" min="0.1" value={f.dailyIrrigationM3} onChange={(e) => set('dailyIrrigationM3', e.target.value)} placeholder="e.g. 50" /></Field>
              <Field label="Irrigation frequency (cycles/day) *"><input type="number" step="1" min="1" value={f.frequencyPerDay} onChange={(e) => set('frequencyPerDay', e.target.value)} /></Field>
              <Field label="Water source"><input value={f.waterSource} onChange={(e) => set('waterSource', e.target.value)} placeholder="e.g. Farm well, collective borehole, canal" /></Field>
              <Field label="Available water (m³) *" hint="Current allocation in your water budget"><input type="number" step="1" min="0" value={f.availableWaterM3} onChange={(e) => set('availableWaterM3', e.target.value)} placeholder="e.g. 900" /></Field>
              <Field label="Pump flow rate (m³/h) *"><input type="number" step="0.1" min="0.1" value={f.pumpFlowM3h} onChange={(e) => set('pumpFlowM3h', e.target.value)} /></Field>
              <Field label="Pump power (kW) *"><input type="number" step="0.1" min="0.1" value={f.pumpPowerKw} onChange={(e) => set('pumpPowerKw', e.target.value)} /></Field>
              <Field label="Electricity price (MAD/kWh) *"><input type="number" step="0.01" min="0" value={f.electricityPriceMadKwh} onChange={(e) => set('electricityPriceMadKwh', e.target.value)} /></Field>
              <Field label="Water price (MAD/m³) *"><input type="number" step="0.01" min="0" value={f.waterPriceMadM3} onChange={(e) => set('waterPriceMadM3', e.target.value)} /></Field>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="wizard-body">
            <h2>Step 6 — Review & Create Digital Twin</h2>
            <div className="review-grid">
              <div className="review-block"><h4><Home size={15} /> Farm</h4><p><strong>{f.name || '—'}</strong><br />{f.commune || '—'}, {f.region}, {f.country} · {f.lat}, {f.lng}<br />{f.areaHa || '—'} ha · {f.greenhouseCount} greenhouses · {f.zones.length} zones</p></div>
              <div className="review-block"><h4><Sprout size={15} /> Crop</h4><p><strong>{f.crop} — {f.variety || '—'}</strong><br />Planted {f.plantingDate} · harvest {f.expectedHarvest || '—'}<br />{f.growthStage} · {f.plantDensity} plants/m²</p></div>
              <div className="review-block"><h4><Droplets size={15} /> Conditions</h4><p>{f.substrate} · root zone {f.rootZone}<br />{f.soilMoisturePct}% moisture · {f.greenhouseTemp} °C · {f.humidityPct}% RH</p></div>
              <div className="review-block"><h4><Droplets size={15} /> Irrigation</h4><p><strong>{f.dailyIrrigationM3 || '—'} m³/day</strong> · {f.frequencyPerDay} cycles/day · {f.irrigationMethod}<br />Source: {f.waterSource || '—'} · allocation {f.availableWaterM3 || '—'} m³<br />Pump {f.pumpFlowM3h} m³/h · {f.pumpPowerKw} kW · tariffs {f.electricityPriceMadKwh} MAD/kWh + {f.waterPriceMadM3} MAD/m³</p></div>
              <div className="review-block review-zones"><h4><Layers size={15} /> Zones</h4>
                <ul>{f.zones.map((z, i) => <li key={i}>{z.name} · GH{z.gh + 1} · {z.areaHa} ha</li>)}</ul>
              </div>
            </div>
            <Notice tone="sand"><ClipboardCheck size={16} /><strong>Baseline preview (Current Irrigation Practice, {review.input.durationDays} days — or your chosen default 7):</strong> daily {r2(review.scenario.dailyVolumeM3)} m³ · total {r2(review.scenario.totalVolumeM3)} m³ · estimated demand {r2(review.scenario.demandTotalM3)} m³ · pumping {r2(review.scenario.pumpHours)} h · cost {r2(review.scenario.totalCost)} MAD. <em>Illustrative calculation.</em></Notice>
            <p className="muted small">After creation: the farm, boundary, greenhouses, zones, growing conditions, irrigation system, water budget and the digital twin are saved to the active database ({isDemo ? 'isolated demo data' : 'your real account data'}).</p>
          </div>
        )}

        <div className="wizard-foot">
          {step > 1 ? <button className="btn btn-outline" onClick={back}><ArrowLeft size={15} /> Back</button> : <span />}
          <div className="wizard-foot-right">
            <span className="muted small">Step {step} of 6</span>
            {step < 6 ? <button className="btn btn-green" onClick={next}>Continue <ArrowRight size={15} /></button> : <button className="btn btn-lime-dark btn-lg" onClick={submit}><Check size={16} /> Create My Digital Twin</button>}
          </div>
        </div>
      </Card>
    </div>
  );
}
