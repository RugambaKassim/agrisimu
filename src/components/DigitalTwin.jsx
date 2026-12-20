import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ZoomIn, ZoomOut, RotateCcw, Radio, Play, MousePointerClick, Layers } from 'lucide-react';
import { P, stageInfo, r1, r2, weatherWindow } from '../lib/engine.js';
import { weatherFor, todayISO } from '../lib/api.js';
import { SourceTag, Badge, EmptyState } from './UI.jsx';

const VIEW_MODES = [
  { key: 'normal', label: 'Normal Farm View' },
  { key: 'water', label: 'Water Distribution' },
  { key: 'moisture', label: 'Soil Moisture' },
  { key: 'temperature', label: 'Temperature Distribution' },
  { key: 'irrigation', label: 'Irrigation Status' },
  { key: 'stress', label: 'Resource Stress' },
];

export const RISK_FILL = { low: '#347853', moderate: '#D97745', high: '#D64545', blue: '#3298DB', lime: '#B8E66B' };
export const RISK_TEXT = { low: 'Within configured range', moderate: 'Requires attention', high: 'High-risk — requires review' };

// Values shown for one zone. When a simulation is present the values are simulated, and labelled so.
export function computeZoneView({ zone, farm, params, db, simulation }) {
  const p = (k) => P(params, k);
  const stage = stageInfo(db.cropStages, zone.growthStage);
  const kc = Number(stage.kc) || 1;
  const w = weatherFor(db, todayISO());
  const et0 = (w && w.et0Mm) || 3.2;
  const gh = p('greenhouse_factor');
  const rain = Number(zone.areaHa) > 0 ? et0 * kc * gh * zone.areaHa * 10 : 0;
  let irr = zone.dailyIrrigationM3;
  let sm = zone.soilMoisturePct;
  let temp = zone.tempC;
  let hum = zone.humidityPct;
  let demand = rain;
  let simulated = false;
  if (simulation && simulation.results && simulation.results.series && simulation.results.series.length) {
    simulated = true;
    const s = simulation.results.series;
    const input = simulation.input || {};
    const pct = Number(input.irrigationPct) || 0;
    irr = zone.dailyIrrigationM3 * (1 + pct / 100);
    const endDelta = s[s.length - 1].soilMoisture - farm.soilMoisturePct;
    sm = Math.min(70, Math.max(12, zone.soilMoisturePct + endDelta));
    const maxTemp = Math.max(...s.map((x) => x.tempC));
    temp = maxTemp + (zone.tempC - farm.greenhouseTemp);
    const avgHum = s.reduce((a, x) => a + x.humidityPct, 0) / s.length;
    hum = Math.min(98, Math.max(20, avgHum + (zone.humidityPct - farm.humidityPct)));
    const farmDemandDay = s.reduce((a, x) => a + x.demandM3, 0) / s.length;
    demand = Number(farm.areaHa) > 0 ? farmDemandDay * (Number(zone.areaHa) / Number(farm.areaHa)) : rain;
  }
  const coverage = demand > 0 ? (irr / demand) * 100 : null;
  let risk = 'low';
  if (sm < p('sm_critical') || temp > p('temp_high') + 2 || (coverage != null && coverage < 75)) risk = 'high';
  else if (sm < p('sm_low') || sm > p('sm_high') || temp > p('temp_high') || (coverage != null && coverage < p('stress_ratio_threshold') * 100)) risk = 'moderate';
  const irrigating = zone.growthStage && Number(zone.dailyIrrigationM3) > 0 && (simulated ? (Number(simulation.input?.irrigationPct) || 0) >= 0 : (zone.code.charCodeAt(2) % 2 === 0 || true));
  return { irr: r2(irr), sm: r1(sm), temp: r1(temp), hum: Math.round(hum), demand: r2(demand), coverage: coverage == null ? null : r2(coverage), risk, kc, stageName: stage.name, rain: r2(rain), irrigating, simulated, et0 };
}

function zoneFill(viewMode, z) {
  if (viewMode === 'water') return { fill: '#3298DB', opacity: 0.28 + Math.min(0.5, (z.areaHa || 0.3) * 0.6) };
  if (viewMode === 'moisture') {
    if (z.risk === 'high') return { fill: RISK_FILL.high, opacity: 0.62 };
    if (z.sm < 35 || z.sm > 55 || z.risk === 'moderate') return { fill: RISK_FILL.moderate, opacity: 0.55 };
    return { fill: RISK_FILL.low, opacity: 0.5 };
  }
  if (viewMode === 'temperature') {
    if (z.risk === 'high' && z.temp > 30) return { fill: RISK_FILL.high, opacity: 0.6 };
    if (z.temp > 27) return { fill: RISK_FILL.moderate, opacity: 0.55 };
    return { fill: RISK_FILL.low, opacity: 0.5 };
  }
  if (viewMode === 'irrigation') return z.irrigating ? { fill: '#3298DB', opacity: 0.62 } : { fill: RISK_FILL.low, opacity: 0.42 };
  if (viewMode === 'stress') return { fill: RISK_FILL[z.risk] || RISK_FILL.low, opacity: z.risk === 'low' ? 0.45 : 0.66 };
  return { fill: RISK_FILL.low, opacity: 0.5 };
}

function useSmall() {
  const [small, setSmall] = useState(typeof window !== 'undefined' ? window.innerWidth < 760 : false);
  useEffect(() => {
    const on = () => setSmall(window.innerWidth < 760);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return small;
}

const S = 3.3;
const iso = (x, y, z = 0) => [(x - y) * 0.866 * S + 310, (x + y) * 0.5 * S - z * S + 54];
const pts = (arr) => arr.map(([x, y, z]) => iso(x, y, z).map((n) => n.toFixed(1)).join(',')).join(' ');

// Layout of the greenhouses on the farm plate and the zones inside each greenhouse.
export function twinLayout(farm, zones) {
  const n = Math.max(1, Number(farm.greenhouseCount) || 1);
  const cols = n <= 2 ? Number(n) || 1 : 2;
  const W = 100, D = n <= 2 ? 44 : Math.ceil(n / 2) * 34 + 6;
  const ghW = 36, ghD = 22;
  const ghs = [];
  for (let g = 0; g < n; g++) {
    const col = g % cols, row = Math.floor(g / cols);
    const x0 = 8 + col * (ghW + 10), y0 = 10 + row * (ghD + 10);
    const zs = (zones || []).filter((z) => z.greenhouseId === farm.id + '-GH' + (g + 1));
    const share = zs.length || 1;
    const parts = zs.map((z, i) => ({
      zone: z,
      x: x0 + 1.5 + (ghW - 3) * (i / share), y: y0 + 1.5,
      w: (ghW - 3) / share - 0.8, d: ghD - 3,
    }));
    ghs.push({ g, x0, y0, w: ghW, d: ghD, h: 7, parts });
  }
  const tank = { x: 88, y: D - 9, r: 6.5, h: 12 };
  const pump = { x: 80, y: D - 7, w: 7, d: 5, h: 4.5 };
  return { W, D, ghs, tank, pump };
}

function GreenhouseShape({ gh, fill, op, index }) {
  const { x0, y0, w, d, h } = gh;
  const base = [[x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0 + d, 0], [x0, y0 + d, 0]];
  const top = [[x0, y0, h], [x0 + w, y0, h], [x0 + w, y0 + d, h], [x0, y0 + d, h]];
  const ridgeA = iso(x0 + w / 2, y0 + 1.5, h + 2.6), ridgeB = iso(x0 + w / 2, y0 + d - 1.5, h + 2.6);
  return (
    <g className="gh" style={{ animationDelay: `${index * 0.18}s` }}>
      {/* glass walls */}
      <polygon points={pts([[x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0, h], [x0, y0, h]])} fill="#DCEBE4" opacity="0.5" />
      <polygon points={pts([[x0, y0, 0], [x0, y0 + d, 0], [x0, y0 + d, h], [x0, y0, h]])} fill="#CFE3DA" opacity="0.62" />
      <polygon points={pts([[x0 + w, y0, 0], [x0 + w, y0 + d, 0], [x0 + w, y0 + d, h], [x0 + w, y0, h]])} fill="#E7F2EC" opacity="0.4" />
      {/* frame */}
      {base.map((b, i) => (
        <line key={i} x1={iso(...b)[0]} y1={iso(...b)[1]} x2={iso(...top[i])[0]} y2={iso(...top[i])[1]} stroke="#347853" strokeWidth="0.8" opacity="0.45" />
      ))}
      {/* roof */}
      <polygon points={pts(top)} fill="#EAF4EE" opacity="0.72" stroke="#347853" strokeOpacity="0.45" strokeWidth="0.8" />
      <polyline points={`${ridgeA[0]},${ridgeA[1]} ${ridgeB[0]},${ridgeB[1]}`} stroke="#347853" strokeOpacity="0.55" strokeWidth="0.9" />
      <line x1={iso(x0, y0, h)[0]} y1={iso(x0, y0, h)[1]} x2={ridgeA[0]} y2={ridgeA[1]} stroke="#347853" strokeOpacity="0.3" strokeWidth="0.6" />
      <line x1={iso(x0 + w, y0, h)[0]} y1={iso(x0 + w, y0, h)[1]} x2={ridgeA[0]} y2={ridgeA[1]} stroke="#347853" strokeOpacity="0.3" strokeWidth="0.6" />
      <line x1={iso(x0, y0 + d, h)[0]} y1={iso(x0, y0 + d, h)[1]} x2={ridgeB[0]} y2={ridgeB[1]} stroke="#347853" strokeOpacity="0.3" strokeWidth="0.6" />
      <line x1={iso(x0 + w, y0 + d, h)[0]} y1={iso(x0 + w, y0 + d, h)[1]} x2={ridgeB[0]} y2={ridgeB[1]} stroke="#347853" strokeOpacity="0.3" strokeWidth="0.6" />
      {/* crop rows + drip lines */}
      {[1, 2, 3].map((r) => {
        const yy = y0 + (d * r) / 4;
        return (
          <g key={r}>
            <line x1={iso(x0 + 2, yy, 0.3)[0]} y1={iso(x0 + 2, yy, 0.3)[1]} x2={iso(x0 + w - 2, yy, 0.3)[0]} y2={iso(x0 + w - 2, yy, 0.3)[1]} stroke="#347853" strokeWidth="1.6" strokeLinecap="round" opacity="0.75" />
            <line className="drip-line" x1={iso(x0 + 2, yy + 0.9, 0.6)[0]} y1={iso(x0 + 2, yy + 0.9, 0.6)[1]} x2={iso(x0 + w - 2, yy + 0.9, 0.6)[0]} y2={iso(x0 + w - 2, yy + 0.9, 0.6)[1]} stroke="#3298DB" strokeWidth="1.1" strokeDasharray="2 3" opacity="0.9" />
          </g>
        );
      })}
      {/* roof label */}
      <text x={iso(x0 + w / 2, y0 + d / 2, h + 3.6)[0]} y={iso(x0 + w / 2, y0 + d / 2, h + 3.6)[1]} textAnchor="middle" fontSize="9" fontWeight="700" fill="#102F27" opacity="0.8">GH{gh.g + 1}</text>
    </g>
  );
}

function Tank({ tank, level }) {
  const [cx, cy] = iso(tank.x, tank.y, 0);
  const [tx, ty] = iso(tank.x, tank.y, tank.h);
  const rx = 17, ry = 6.5;
  const bodyH = ty - cy;
  const lvl = Math.max(0.06, Math.min(1, level));
  return (
    <g className="twin-tank">
      <path d={`M ${cx - rx} ${ty} L ${cx - rx} ${cy} A ${rx} ${ry} 0 0 0 ${cx + rx} ${cy} L ${cx + rx} ${ty} Z`} fill="#E9EFEC" stroke="#64746B" strokeWidth="1" />
      <path d={`M ${cx - rx + 2} ${ty} L ${cx - rx + 2} ${ty + (bodyH - 2) * (1 - lvl)} A ${rx - 2} ${ry - 1} 0 0 0 ${cx + rx - 2} ${ty + (bodyH - 2) * (1 - lvl)} L ${cx + rx - 2} ${ty} Z`} fill="#3298DB" opacity="0.85" className="tank-water" />
      <ellipse cx={cx} cy={ty} rx={rx} ry={ry} fill="#F5F2E9" stroke="#64746B" strokeWidth="1" />
      <ellipse cx={cx} cy={ty} rx={rx - 4} ry={ry - 2} fill="#3298DB" opacity="0.25" />
      <text x={cx} y={cy + ry + 11} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#102F27">WATER TANK</text>
      <text x={cx} y={cy + ry + 20} textAnchor="middle" fontSize="8" fill="#64746B">{Math.round(level * 100)}% available</text>
    </g>
  );
}

export default function DigitalTwin({
  farm, zones, params, db, simulation = null, viewMode, onViewMode, height = 430, showControls = true, selectedZoneId = null, onSelectZone = null, runHref = null, onRun = null,
}) {
  const navigate = useNavigate();
  const small = useSmall();
  const simRef = useRef(simulation); simRef.current = simulation;
  const [mode, setMode] = useState(viewMode || 'normal');
  const [showSensors, setShowSensors] = useState(true);
  const [selected, setSelected] = useState(selectedZoneId || null);
  const [tf, setTf] = useState({ scale: 1, x: 0, y: 0 });
  const drag = useRef(null);
  const svgRef = useRef(null);
  const [reduced, setReduced] = useState(false);
  useEffect(() => { const m = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)'); setReduced(!!(m && m.matches)); }, []);
  useEffect(() => { if (viewMode) setMode(viewMode); }, [viewMode]);
  useEffect(() => { if (selectedZoneId) setSelected(selectedZoneId); }, [selectedZoneId]);

  const effMode = viewMode || mode;
  const setModeAll = (m) => { setMode(m); if (onViewMode) onViewMode(m); };

  const layout = useMemo(() => twinLayout(farm, zones), [farm, zones]);
  const views = useMemo(() => {
    const map = {};
    (zones || []).forEach((z) => { map[z.id] = computeZoneView({ zone: z, farm, params, db, simulation }); });
    return map;
  }, [zones, farm, params, db, simulation]);

  const layoutKey = JSON.stringify(layout.W + '|' + layout.D + '|' + (zones || []).map((z) => z.id + z.areaHa).join(','));
  const sel = zones.find((z) => z.id === selected) || null;
  const selView = sel ? views[sel.id] : null;
  const simTag = simulation ? 'simulated' : 'measured';

  const onPointerDown = (e) => {
    if (!svgRef.current) return;
    drag.current = { x: e.clientX, y: e.clientY, tx: tf.x, ty: tf.y };
    try { svgRef.current.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const k = 320 / Math.max(220, (svgRef.current?.clientWidth || 700));
    setTf((t) => ({ ...t, x: drag.current.tx + (e.clientX - drag.current.x) * k * 1.4, y: drag.current.ty + (e.clientY - drag.current.y) * k * 1.4 }));
  };
  const onPointerUp = () => { drag.current = null; };
  const reset = () => setTf({ scale: 1, x: 0, y: 0 });
  const zoom = (dir) => setTf((t) => ({ ...t, scale: Math.min(3, Math.max(0.6, +(t.scale + dir * 0.2).toFixed(2))) }));
  const doRun = () => { if (runHref) navigate(runHref); else if (onRun) onRun(); };

  if (!farm || !zones) return <EmptyState title="No digital twin yet" text="Register a farm to generate its digital twin." />;

  const modeChips = (
    <div className="twin-modes" role="tablist" aria-label="Digital twin visualisation mode">
      {VIEW_MODES.map((m) => (
        <button key={m.key} role="tab" aria-selected={effMode === m.key} className={`chip ${effMode === m.key ? 'active' : ''}`} onClick={() => setModeAll(m.key)}>{m.label}</button>
      ))}
    </div>
  );

  const legend = (
    <div className="twin-legend">
      {effMode === 'water' || effMode === 'irrigation' ? <span><i style={{ background: RISK_FILL.blue }} />Water flow / irrigating</span> : null}
      {effMode !== 'water' && effMode !== 'irrigation' ? <span><i style={{ background: RISK_FILL.low }} />Within configured range</span> : null}
      <span><i style={{ background: RISK_FILL.moderate }} />Requires attention</span>
      <span><i style={{ background: RISK_FILL.high }} />High-risk — review</span>
      {simulation && <span className="legend-sim"><SourceTag kind="simulated" /> overlay responds to the scenario</span>}
    </div>
  );

  const detailPanel = sel ? (
    <div className="twin-detail">
      <div className="twin-detail-head">
        <div>
          <h4>{sel.name}</h4>
          <p>{sel.crop} · {sel.growthStage} · {sel.areaHa} ha · {sel.greenhouseName}</p>
        </div>
        <Badge tone={selView.risk === 'high' ? 'red' : selView.risk === 'moderate' ? 'orange' : 'green'}>{selView.risk === 'high' ? 'High risk' : selView.risk === 'moderate' ? 'Review' : 'In range'}</Badge>
      </div>
      <div className="twin-metrics">
        <div><span>Daily irrigation</span><strong>{selView.irr} <em>m³</em></strong><SourceTag kind={selView.simulated ? 'simulated' : 'entered'} /></div>
        <div><span>Soil moisture</span><strong>{selView.sm} <em>%</em></strong><SourceTag kind={simTag} /></div>
        <div><span>Temperature</span><strong>{selView.temp} <em>°C</em></strong><SourceTag kind={simTag} /></div>
        <div><span>Humidity</span><strong>{selView.hum} <em>%</em></strong><SourceTag kind={simTag} /></div>
        <div><span>Estimated water demand</span><strong>{selView.demand} <em>m³/day</em></strong><SourceTag kind="estimated" /></div>
        <div><span>Demand coverage</span><strong>{selView.coverage == null ? '—' : selView.coverage + ' '}<em>{selView.coverage == null ? '' : '%'}</em></strong><SourceTag kind="estimated" /></div>
      </div>
      <p className="twin-riskline"><strong>Resource risk:</strong> {RISK_TEXT[selView.risk]} — illustrative thresholds. Agronomic validation required for decisions.</p>
      <div className="twin-detail-foot">
        <span className="muted">Kc {selView.kc} · {selView.stageName}</span>
        <button className="btn btn-sm btn-ghost" onClick={() => { setSelected(null); if (onSelectZone) onSelectZone(null); }}>Close zone</button>
      </div>
    </div>
  ) : (
    <div className="twin-detail twin-detail-empty">
      <MousePointerClick size={18} />
      <p>Select a greenhouse zone on the digital twin to see its readings, estimated demand and risk status.</p>
    </div>
  );

  // ---------- 2D fallback for mobile ----------
  const fallback2D = (
    <div className="twin-2d">
      <p className="twin-2d-note"><Layers size={14} /> 2D plan view (low-bandwidth / mobile fallback)</p>
      {layout.ghs.map((gh) => (
        <div key={gh.g} className="twin-2d-gh">
          <div className="twin-2d-gh-head"><strong>Greenhouse {gh.g + 1}</strong><span>{gh.parts.length} zone{gh.parts.length > 1 ? 's' : ''}</span></div>
          <div className="twin-2d-zones">
            {gh.parts.map((pt) => {
              const z = pt.zone; const v = views[z.id]; const fill = zoneFill(effMode, v);
              return (
                <button key={z.id} className={`twin-2d-zone ${selected === z.id ? 'sel' : ''}`} style={{ borderColor: fill.fill, background: `${fill.fill}${Math.round(fill.opacity * 255).toString(16).padStart(2, '0')}` }} onClick={() => { setSelected(z.id); if (onSelectZone) onSelectZone(z.id); }}>
                  <strong>{z.name}</strong>
                  <span>{v.simulated ? 'sim' : 'live'} · {v.sm}% SM · {v.temp} °C</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="twin-wrap">
      {showControls && (
        <div className="twin-toolbar">
          {modeChips}
          <div className="twin-actions">
            {!small && (
              <>
                <button className="tbtn" onClick={() => zoom(1)} aria-label="Zoom in" title="Zoom in"><ZoomIn size={15} /></button>
                <button className="tbtn" onClick={() => zoom(-1)} aria-label="Zoom out" title="Zoom out"><ZoomOut size={15} /></button>
                <button className="tbtn" onClick={reset} aria-label="Reset view" title="Reset view"><RotateCcw size={15} /></button>
                <button className={`tbtn tbtn-wide ${showSensors ? 'on' : ''}`} onClick={() => setShowSensors((s) => !s)} title="Show or hide sensors"><Radio size={15} />{showSensors ? 'Hide Sensors' : 'Show Sensors'}</button>
              </>
            )}
            {(runHref || onRun) && (
              <button className="btn btn-dark btn-sm" onClick={doRun}><Play size={14} /> Run Scenario</button>
            )}
          </div>
        </div>
      )}

      {!small ? (
        <div className="twin-stage" style={{ height }}>
          <svg
            ref={svgRef}
            viewBox="0 0 640 400"
            className={`twin-svg ${reduced ? 'reduced' : ''}`}
            role="img"
            aria-label={`Digital twin of ${farm.name}: ${layout.ghs.length} greenhouses, water tank and drip irrigation network`}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp}
            onDoubleClick={reset}
          >
            <defs>
              <linearGradient id="twinSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F5F2E9" />
                <stop offset="100%" stopColor="#E6EEE9" />
              </linearGradient>
              <radialGradient id="twinGlow" cx="50%" cy="45%" r="60%">
                <stop offset="0%" stopColor="#B8E66B" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#B8E66B" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect x="0" y="0" width="640" height="400" fill="url(#twinSky)" rx="16" />
            <rect x="0" y="0" width="640" height="400" fill="url(#twinGlow)" rx="16" />
            {/* distant field lines */}
            {[0, 1, 2, 3].map((i) => (
              <path key={i} d={`M 20 ${330 + i * 14} Q 200 ${318 + i * 14} 420 ${332 + i * 14} T 630 ${326 + i * 14}`} stroke="#347853" strokeOpacity={0.1} strokeWidth="2" fill="none" />
            ))}
            <g transform={`translate(${tf.x} ${tf.y}) translate(310 200) scale(${tf.scale}) translate(-310 -200)`} key={layoutKey}>
              {/* farm plate */}
              <polygon points={pts([[0, 0, 0], [layout.W, 0, 0], [layout.W, layout.D, 0], [0, layout.D, 0]])} fill="#E4E9DF" stroke="#347853" strokeOpacity="0.35" strokeWidth="1.2" />
              <polygon points={pts([[2, 2, 0.03], [layout.W - 2, 2, 0.03], [layout.W - 2, layout.D - 2, 0.03], [2, layout.D - 2, 0.03]])} fill="#F5F2E9" opacity="0.65" />
              {/* field strips on the plate */}
              {[0.8, 0.9].map((f, i) => (
                <polygon key={i} points={pts([[layout.W - 4, 2, 0.05], [layout.W - 1, 2, 0.05], [layout.W - 1, layout.D - 18, 0.05], [layout.W - 4, layout.D - 18, 0.05]])} fill="#347853" opacity="0.14" />
              ))}
              {/* pipelines: tank -> pump -> greenhouses */}
              {(() => {
                const [tx0, ty0] = iso(layout.tank.x, layout.tank.y, 0.4);
                const [px0, py0] = iso(layout.pump.x + 3.5, layout.pump.y + 2.5, 1.2);
                const lines = layout.ghs.map((gh, i) => {
                  const zone = gh.parts[0];
                  const [ex, ey] = iso(zone.x + 1, zone.y + zone.d + 2.5, 0.5);
                  const [mx, my] = iso(gh.x0 + gh.w + 4.5, gh.y0 + gh.d + 2.5, 0.5);
                  return <polyline key={i} points={`${tx0},${ty0} ${px0},${py0} ${mx},${my} ${ex},${ey}`} fill="none" stroke="#3298DB" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="pipe-flow" />;
                });
                return (
                  <g>
                    {lines}
                    <polyline points={`${tx0},${ty0} ${px0},${py0}`} fill="none" stroke="#3298DB" strokeWidth="2.4" className="pipe-flow" />
                    {!reduced && (
                      <g className="water-dots">
                        {[0, 1, 2].map((k) => (
                          <circle key={k} r="2.6" fill="#3298DB">
                            <animateMotion dur={`${3.2 + k * 0.5}s`} repeatCount="indefinite" path={`M ${tx0} ${ty0} L ${px0} ${py0} L ${iso(layout.ghs[0].x0 + layout.ghs[0].w + 4.5, layout.ghs[0].y0 + layout.ghs[0].d + 2.5, 0.5)[0]} ${iso(layout.ghs[0].x0 + layout.ghs[0].w + 4.5, layout.ghs[0].y0 + layout.ghs[0].d + 2.5, 0.5)[1]}`} begin={`${k * 1.1}s`} />
                          </circle>
                        ))}
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* greenhouse zones (colored overlays) */}
              {layout.ghs.map((gh) =>
                gh.parts.map((pt) => {
                  const z = pt.zone; const v = views[z.id]; const fill = zoneFill(effMode, v);
                  const isSel = selected === z.id;
                  return (
                    <polygon
                      key={z.id}
                      points={pts([[pt.x, pt.y, 0.35], [pt.x + pt.w, pt.y, 0.35], [pt.x + pt.w, pt.y + pt.d, 0.35], [pt.x, pt.y + pt.d, 0.35]])}
                      fill={fill.fill}
                      opacity={fill.opacity}
                      stroke={isSel ? '#B8E66B' : 'transparent'}
                      strokeWidth={isSel ? 3 : 0}
                      className="zone-poly"
                      onClick={(e) => { e.stopPropagation(); setSelected(z.id); if (onSelectZone) onSelectZone(z.id); }}
                      onPointerDown={(e) => e.stopPropagation()}
                      role="button"
                      tabIndex={0}
                      aria-label={`Select ${z.name}`}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(z.id); if (onSelectZone) onSelectZone(z.id); } }}
                    >
                      <title>{`${z.name} — ${z.areaHa} ha — soil moisture ${v.sm}%, ${v.temp} °C`}</title>
                    </polygon>
                  );
                })
              )}

              {/* greenhouses sorted back-to-front */}
              {[...layout.ghs].sort((a, b) => (a.x0 + a.y0) - (b.x0 + b.y0)).map((gh) => (
                <GreenhouseShape key={gh.g} gh={gh} index={gh.g} />
              ))}

              {/* zone labels on selected or hovered positions */}
              {layout.ghs.map((gh) =>
                gh.parts.map((pt) => {
                  const z = pt.zone;
                  const [lx, ly] = iso(pt.x + pt.w / 2, pt.y + pt.d + 0.2, 0.5);
                  return <text key={'lbl' + z.id} x={lx} y={ly + 7} textAnchor="middle" fontSize="7.6" fontWeight={selected === z.id ? 800 : 600} fill={selected === z.id ? '#102F27' : '#64746B'} pointerEvents="none">{z.code}</text>;
                })
              )}

              {/* sensors */}
              {showSensors && layout.ghs.map((gh) =>
                gh.parts.map((pt) => {
                  const z = pt.zone;
                  const [sx, sy] = iso(pt.x + pt.w / 2, pt.y + pt.d / 2, 6.4);
                  return (
                    <g key={'s' + z.id} className="sensor-node" pointerEvents="none">
                      <circle cx={sx} cy={sy} r="6" fill="#3298DB" opacity="0.16" className="sensor-ping" />
                      <circle cx={sx} cy={sy} r="2.7" fill="#FFFFFF" stroke="#3298DB" strokeWidth="1.6" />
                      <circle cx={sx} cy={sy} r="1" fill="#3298DB" />
                    </g>
                  );
                })
              )}

              {/* tank + pump */}
              <Tank tank={layout.tank} level={Math.min(1, Math.max(0, (Number(farm.availableWaterM3) || 0) / Math.max(1, (Number(farm.dailyIrrigationM3) || 1) * 18)))} />
              {(() => {
                const p = layout.pump; const { x, y, w, d, h } = p;
                return (
                  <g>
                    <polygon points={pts([[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]])} fill="#D97745" opacity="0.85" />
                    <polygon points={pts([[x, y, 0], [x + w, y, 0], [x + w, y, h], [x, y, h]])} fill="#C4683B" />
                    <polygon points={pts([[x, y, 0], [x, y + d, 0], [x, y + d, h], [x, y, h]])} fill="#A9582F" />
                    <polygon points={pts([[x, y, h], [x + w, y, h], [x + w, y + d, h], [x, y + d, h]])} fill="#E89365" />
                    <text x={iso(x + w / 2, y + d + 0.5, 0)[0] - 10} y={iso(x + w / 2, y + d + 0.5, 0)[1] + 7} textAnchor="end" fontSize="8" fontWeight="700" fill="#102F27">PUMP</text>
                  </g>
                );
              })()}
            </g>
            {/* scanning line */}
            {!reduced && (
              <g className="scan">
                <rect x="0" y="0" width="2" height="400" fill="#B8E66B" opacity="0.55" />
                <rect x="-26" y="0" width="26" height="400" fill="#B8E66B" opacity="0.08" />
              </g>
            )}
            <text x="20" y="26" fontSize="10.5" fontWeight="800" fill="#102F27" letterSpacing="0.06em">DIGITAL TWIN · {farm.name.toUpperCase()}</text>
            <text x="20" y="41" fontSize="9" fill="#64746B">{farm.commune}, {farm.region} · {farm.areaHa} ha · {layout.ghs.length} greenhouse{layout.ghs.length > 1 ? 's' : ''} · Cursor: drag to pan, double-click to reset</text>
          </svg>
          <div className="twin-hint-line"><span><MousePointerClick size={13} /> Click a zone to inspect it</span><span>{simulation ? <><SourceTag kind="simulated" /> Simulated scenario values</> : <><SourceTag kind="measured" /> Live farm readings</>}</span></div>
        </div>
      ) : (
        fallback2D
      )}

      {legend}
      <div className="twin-lower">
        {detailPanel}
        {!small && sel && (
          <div className="twin-side">
            <div className="twin-side-card">
              <span>Selected zone</span>
              <strong>{sel.code}</strong>
              <em>{sel.name}</em>
            </div>
            <div className="twin-side-card">
              <span>Risk status</span>
              <strong style={{ color: RISK_FILL[selView.risk] }}>{RISK_TEXT[selView.risk]}</strong>
              <em>Rule-based flag · illustrative thresholds</em>
            </div>
            <div className="twin-side-card">
              <span>Data origin</span>
              <strong style={{ fontSize: 13 }}>{selView.simulated ? 'Simulated values' : 'Measured & entered values'}</strong>
              <em>Weather: synthetic demo data</em>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
