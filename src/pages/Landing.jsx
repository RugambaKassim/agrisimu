import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Droplets, Thermometer, Waves, Radio, Leaf, FlaskConical, LineChart, FileText, ShieldAlert, Sprout, MapPin, Users, Compass, Play, Check, CloudSun, Gauge, Layers, Target, Handshake,
} from 'lucide-react';
import Logo, { LogoMark } from '../components/Logo.jsx';
import DigitalTwin from '../components/DigitalTwin.jsx';
import { SourceTag, Badge, Field, Notice, Modal } from '../components/UI.jsx';
import { useApp } from '../store/AppContext.jsx';
import { runSimulation, resolveInput, PRESET_SCENARIOS, r2, r1 } from '../lib/engine.js';
import { uid, logAudit, fmt, todayISO, weatherFor } from '../lib/api.js';

function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll('[data-reveal]'));
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.04, rootMargin: '0px 0px -4% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

function HeroPreview() {
  const { t } = useApp();
  const [adj, setAdj] = useState(-10);
  const base = 50, flow = 12, kw = 7.5, ep = 1.45, wp = 2.3;
  const daily = Math.max(0, base * (1 + adj / 100));
  const weekly = daily * 7, baseWeekly = base * 7;
  const saved = baseWeekly - weekly;
  const hours = weekly / flow, energy = hours * kw, cost = energy * ep + weekly * wp;
  const baseCost = (baseWeekly / flow) * kw * ep + baseWeekly * wp;
  const costDelta = baseCost - cost;
  return (
    <div className="hero-preview glass" aria-label="Interactive simulation preview">
      <div className="hp-head">
        <div><span className="hp-kicker"><Play size={12} /> {t('Interactive preview')}</span><h4>{t('What if I change irrigation?')}</h4></div>
        <Badge tone="sand">{t('Illustrative')}</Badge>
      </div>
      <div className="hp-slider">
        <div className="hp-slider-top"><label htmlFor="hp-range">{t('Adjust irrigation')}</label><strong>{adj > 0 ? '+' : ''}{adj}%</strong></div>
        <input id="hp-range" type="range" min="-30" max="30" step="1" value={adj} onChange={(e) => setAdj(Number(e.target.value))} />
        <div className="hp-scale"><span>−30%</span><span>0% · today</span><span>+30%</span></div>
      </div>
      <div className="hp-grid">
        <div><span>{t('Daily water')}</span><strong>{fmt(daily, 1)} <em>m³</em></strong><SourceTag kind="simulated" /></div>
        <div><span>{t('Weekly water')}</span><strong>{fmt(weekly, 0)} <em>m³</em></strong><SourceTag kind="simulated" /></div>
        <div><span>{t('Water saved vs baseline')}</span><strong className={saved >= 0 ? 'pos' : 'neg'}>{saved >= 0 ? '−' : '+'}{fmt(Math.abs(saved), 0)} <em>m³</em></strong><SourceTag kind="estimated" /></div>
        <div><span>{t('Weekly variable cost')}</span><strong>{fmt(cost, 0)} <em>MAD</em></strong><small>{costDelta >= 0 ? '−' : '+'}{fmt(Math.abs(costDelta), 0)} MAD vs baseline</small></div>
      </div>
      <div className="hp-bars" aria-hidden="true">
        <div className="hp-bar-row"><span>Baseline</span><div className="hp-bar"><i style={{ width: '100%' }} /></div><em>{baseWeekly} m³</em></div>
        <div className="hp-bar-row"><span>Scenario</span><div className="hp-bar hp-bar-lime"><i style={{ width: `${Math.max(2, (weekly / baseWeekly) * 100)}%` }} /></div><em>{fmt(weekly, 0)} m³</em></div>
      </div>
      <p className="hp-note">Atlas Green Farm example: 2 ha, tomatoes, 50 m³/day baseline, pump 12 m³/h · 7.5 kW, tariff 1.45 MAD/kWh + 2.30 MAD/m³. <strong>{t('Illustrative preview — not a recommendation')}.</strong> Lower water use is not automatically better: crop demand and soil moisture must be checked.</p>
    </div>
  );
}

function HeroArt() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => { const m = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)'); setReduced(!!(m && m.matches)); }, []);
  return (
    <div className={`hero-art ${reduced ? 'reduced' : ''}`} aria-hidden="true">
      <img src="/images/hero.jpg" alt="" className="hero-img" />
      <div className="hero-shade" />
      {/* digital overlay */}
      <svg className="hero-overlay" viewBox="0 0 800 520" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="scanG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#B8E66B" stopOpacity="0" /><stop offset="0.5" stopColor="#B8E66B" stopOpacity="0.5" /><stop offset="1" stopColor="#B8E66B" stopOpacity="0" /></linearGradient>
        </defs>
        {/* greenhouse zone outlines */}
        <g stroke="#B8E66B" strokeOpacity="0.55" fill="none" strokeDasharray="4 4" className="zone-outline">
          <polygon points="420,220 610,190 690,250 500,285" />
          <polygon points="520,320 700,290 770,340 590,372" stroke="#3298DB" strokeOpacity="0.6" />
        </g>
        {/* data connections */}
        <g stroke="#B8E66B" strokeOpacity="0.5" strokeWidth="1">
          <path d="M 470 250 L 400 120 L 330 150" fill="none" className="data-link" />
          <path d="M 610 300 L 690 140" fill="none" className="data-link" />
          <path d="M 470 250 L 560 400" fill="none" stroke="#3298DB" />
        </g>
        <circle cx="400" cy="120" r="3.5" fill="#B8E66B" /><circle cx="330" cy="150" r="3.5" fill="#B8E66B" /><circle cx="690" cy="140" r="3.5" fill="#B8E66B" /><circle cx="560" cy="400" r="3.5" fill="#3298DB" /><circle cx="470" cy="250" r="4.5" fill="#FFFFFF" />
        {/* water flow lines */}
        <g fill="none" stroke="#3298DB" strokeWidth="2" className="flow-lines">
          <path d="M 60 470 C 220 430 300 470 420 420 S 640 430 760 380" className="flowline" />
          <path d="M 40 490 C 200 460 320 490 460 445 S 660 455 780 410" className="flowline flowline-2" />
        </g>
        {!reduced && (
          <g>
            {[0, 1, 2, 3, 4].map((i) => <circle key={i} r="3" fill="#7CC4F2" opacity="0.9"><animateMotion dur="5s" begin={`${i * 1.05}s`} repeatCount="indefinite" path="M 60 470 C 220 430 300 470 420 420 S 640 430 760 380" /></circle>)}
          </g>
        )}
        <rect x="0" y="0" width="150" height="520" fill="url(#scanG)" className="hero-scan" />
      </svg>
      {/* sensor chips */}
      <div className="hero-chip chip-1"><span className="chip-ico"><Thermometer size={14} /></span><div><small>GH temperature</small><strong>24.6 °C</strong></div><SourceTag kind="measured" /></div>
      <div className="hero-chip chip-2"><span className="chip-ico blue"><Droplets size={14} /></span><div><small>Soil moisture · GH1</small><strong>42 %</strong></div><SourceTag kind="measured" /></div>
      <div className="hero-chip chip-3"><span className="chip-ico lime"><Waves size={14} /></span><div><small>Tank available</small><strong>900 m³</strong></div><SourceTag kind="demo" /></div>
      <div className="hero-chip chip-4"><span className="chip-ico"><CloudSun size={14} /></span><div><small>Humidity</small><strong>66 %</strong></div><SourceTag kind="measured" /></div>
    </div>
  );
}

function MarketMap({ db }) {
  const farms = db.farms || [];
  const byCommune = {};
  farms.forEach((f) => { byCommune[f.commune] = (byCommune[f.commune] || 0) + 1; });
  const places = [
    { name: 'Agadir', x: 118, y: 178 }, { name: 'Aït Melloul', x: 150, y: 210 }, { name: 'Drarga', x: 176, y: 178 }, { name: 'Temsia', x: 196, y: 214 },
    { name: 'Biougra', x: 196, y: 262 }, { name: 'Chtouka Aït Baha', x: 140, y: 318 }, { name: 'Taroudant', x: 372, y: 272 },
  ];
  return (
    <div className="map-wrap">
      <svg viewBox="0 0 520 420" className="souss-map" role="img" aria-label="Stylised map of the Souss-Massa region showing demonstration farm locations">
        <defs>
          <linearGradient id="seaG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E3F0F7" /><stop offset="1" stopColor="#F5F2E9" /></linearGradient>
        </defs>
        <rect width="520" height="420" rx="18" fill="url(#seaG)" />
        {/* sea */}
        <path d="M 0 0 L 118 0 C 78 70 62 130 92 200 C 110 250 84 330 44 420 L 0 420 Z" fill="#CFE6F3" opacity="0.8" />
        <text x="34" y="330" fontSize="11" fill="#3298DB" fontWeight="700" transform="rotate(-72 34 330)">ATLANTIC OCEAN</text>
        {/* region shape */}
        <path d="M 118 0 C 190 26 300 18 390 46 C 438 62 470 96 452 146 C 438 190 470 240 448 300 C 430 350 380 392 320 420 L 44 420 C 84 330 110 250 92 200 C 62 130 78 70 118 0 Z" fill="#F5F2E9" stroke="#347853" strokeOpacity="0.4" strokeWidth="2" />
        {/* Souss river */}
        <path d="M 430 168 C 360 190 300 240 250 250 C 210 256 180 240 156 214" fill="none" stroke="#3298DB" strokeWidth="3" strokeLinecap="round" opacity="0.7" strokeDasharray="1 0" />
        <text x="300" y="226" fontSize="9.5" fill="#3298DB" fontWeight="600">Oued Souss</text>
        {/* mountains */}
        {[[360, 110], [392, 128], [420, 108], [330, 92]].map(([x, y], i) => (
          <path key={i} d={`M ${x - 16} ${y + 14} L ${x} ${y - 10} L ${x + 16} ${y + 14} Z`} fill="none" stroke="#D97745" strokeWidth="2" strokeLinejoin="round" opacity="0.7" />
        ))}
        <text x="374" y="74" fontSize="9.5" fill="#D97745" fontWeight="700">HAUT ATLAS</text>
        {/* farm markers */}
        {places.map((p) => {
          const n = byCommune[p.name] || 0;
          return (
            <g key={p.name} className="map-marker">
              {n > 0 && <circle cx={p.x} cy={p.y} r={11 + n * 3} fill="#B8E66B" opacity="0.35" className="map-ping" />}
              <circle cx={p.x} cy={p.y} r={n > 0 ? 5.5 : 3.5} fill={n > 0 ? '#102F27' : '#64746B'} stroke="#FFFFFF" strokeWidth="1.5" />
              <text x={p.x + 10} y={p.y + 4} fontSize="11" fontWeight="700" fill="#182722">{p.name}</text>
              {n > 0 && <text x={p.x + 10} y={p.y + 16} fontSize="9" fill="#64746B">{n} demo farm{n > 1 ? 's' : ''}</text>}
            </g>
          );
        })}
        <text x="334" y="346" fontSize="10" fontWeight="700" fill="#347853">SOUSS-MASSA · MOROCCO</text>
      </svg>
      <div className="map-side">
        <div className="map-stat"><MapPin size={16} /><div><strong>{farms.length}</strong><span>demonstration farms</span></div></div>
        <div className="map-stat"><Layers size={16} /><div><strong>{(db.productionZones || []).length}</strong><span>production zones</span></div></div>
        <div className="map-stat"><Sprout size={16} /><div><strong>{r1(farms.reduce((a, f) => a + (Number(f.areaHa) || 0), 0))}</strong><span>hectares under greenhouse (demo)</span></div></div>
        <div className="map-stat"><Users size={16} /><div><strong>{farms.filter((f) => f.status === 'pilot').length}</strong><span>pilot farms in the demo</span></div></div>
        <Notice tone="sand"><strong>First market:</strong> greenhouse tomato production in Souss-Massa, starting with commercial farms around Agadir, Chtouka Aït Baha and Taroudant. The demo dataset is synthetic; it does not describe real operating farms.</Notice>
        <p className="map-note">Architecture supports more crops, regions and countries later (see the region, crop and language tables in the administrator workspace).</p>
      </div>
    </div>
  );
}

export default function Landing() {
  const { t, demoDb, lang, setLang, act, pushToast } = useApp();
  const db = demoDb;
  const [scrolled, setScrolled] = useState(false);
  const [pilot, setPilot] = useState({ name: '', role: 'Farm manager', region: 'Souss-Massa', area: '', email: '', phone: '', message: '' });
  const [pilotMsg, setPilotMsg] = useState(null);
  const [showAllPresets, setShowAllPresets] = useState(false);
  useReveal();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  const farm = useMemo(() => (db.farms || []).find((f) => f.id === 'FARM-001') || db.farms[0], [db]);
  const zones = useMemo(() => (db.productionZones || []).filter((z) => farm && z.farmId === farm.id), [db, farm]);
  const wx = weatherFor(db, todayISO());

  const scenarioRows = useMemo(() => {
    if (!farm) return [];
    return PRESET_SCENARIOS.filter((p) => p.key !== 'G').map((p) => {
      const input = resolveInput(farm, {}, p.key);
      input.startDate = todayISO();
      const res = runSimulation({ farm, input, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
      return { key: p.key, name: p.name, res };
    });
  }, [farm, db]);
  const maxWater = Math.max(...scenarioRows.map((r) => r.res.scenario.totalVolumeM3), 1);
  const maxCost = Math.max(...scenarioRows.map((r) => r.res.scenario.totalCost), 1);

  const setP = (k, v) => setPilot((p) => ({ ...p, [k]: v }));
  const submitPilot = (e) => {
    if (e) e.preventDefault();
    if (!pilot.name.trim() || !pilot.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pilot.email) || !pilot.message.trim()) {
      setPilotMsg({ tone: 'red', text: 'Please enter your name, a valid email address and a short message.' });
      return;
    }
    act((d, u) => {
      const item = { id: uid('PIL'), name: pilot.name.trim(), role: pilot.role, region: pilot.region.trim() || 'Souss-Massa', areaHa: Number(pilot.area) || 0, email: pilot.email.trim(), phone: pilot.phone.trim(), message: pilot.message.trim(), status: 'new', createdAt: new Date().toISOString() };
      d.pilotApplications.unshift(item);
      logAudit(d, u, 'Pilot application submitted', 'pilotApplication', item.id, `From the landing page: ${item.name} (${item.role}, ${item.region}).`);
    });
    pushToast('Thank you. Your pilot request was saved and is visible in the administrator workspace.');
    setPilotMsg({ tone: 'green', text: 'Your request was saved. Reference: see Pilot Applications in the administrator demo.' });
    setPilot({ name: '', role: 'Farm manager', region: 'Souss-Massa', area: '', email: '', phone: '', message: '' });
  };

  const steps = [
    ['Register your farm.', 'Enter your greenhouses, crop, growing conditions, irrigation system and water allocation.', '01'],
    ['Create your digital twin.', 'AgriSimu turns your farm record into a digital farm with zones, sensors, tanks, pumps and pipes.', '02'],
    ['Simulate agricultural scenarios.', 'Change irrigation, water availability, weather or prices and run a scenario without touching the real farm.', '03'],
    ['Compare possible outcomes.', 'See water, energy, cost, demand coverage and risk indicators side by side for up to four scenarios.', '04'],
    ['Make informed decisions.', 'Download a branded report and send the scenario to an agronomist for review before acting.', '05'],
  ];

  const features = [
    [Layers, 'Interactive digital twin', 'Isometric greenhouse farm with clickable zones, water network, tank, pump and sensor points. Six overlay modes.'],
    [FlaskConical, 'What-if simulation engine', 'Transparent formulas for water volume, pumping hours, energy and cost. Every result can be reproduced.'],
    [Droplets, 'Water and resource management', 'Water budget, manual readings, CSV sensor import, alerts and a visual tank that follows the remaining allocation.'],
    [CloudSun, 'Weather and climate module', 'Observed and forecast weather kept separate from greenhouse readings, with heatwave simulation.'],
    [LineChart, 'Scenario comparison', 'Up to four scenarios side by side with trade-offs explained in plain language.'],
    [FileText, 'Branded PDF and CSV reports', 'Cover page, assumptions, comparisons, risks, data quality, review status and limitations.'],
    [ShieldAlert, 'Data quality and anomalies', 'Rule-based checks for impossible values, duplicates, missing readings and unusual consumption.'],
    [Users, 'Three connected workspaces', 'Farmer, agronomist and administrator each get a dedicated workspace on one shared database.'],
  ];

  const sdgs = [
    ['2', 'Zero Hunger', 'Support decisions that protect crop water supply and help farmers plan irrigation with more confidence.', '#D9A441'],
    ['6', 'Clean Water and Sanitation', 'Make water use visible per farm, greenhouse and zone, and test savings before applying them.', '#3298DB'],
    ['13', 'Climate Action', 'Explore heatwave and water-scarcity scenarios and the energy linked to pumping.', '#347853'],
  ];

  return (
    <div className="landing" id="top">
      <header className={`land-header ${scrolled ? 'solid' : ''}`}>
        <div className="land-wrap land-nav">
          <Link to="/" aria-label="AgriSimu home"><Logo light={!scrolled} /></Link>
          <nav className="land-links">
            <a href="#how">{t('How It Works')}</a>
            <a href="#twin">{t('Digital Twin')}</a>
            <a href="#simulation">{t('Simulation')}</a>
            <a href="#features">{t('Solutions')}</a>
            <a href="#about">{t('About Us')}</a>
          </nav>
          <div className="land-cta">
            <select className="land-lang" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
              <option value="en">EN</option><option value="fr">FR</option><option value="ar">AR</option>
            </select>
            <Link to="/login" className="btn btn-ghost-light">{t('Sign In')}</Link>
            <Link to="/demo" className="btn btn-lime">{t('Try Interactive Demo')} <ArrowRight size={15} /></Link>
          </div>
        </div>
      </header>

      {/* SECTION 1 — HERO */}
      <section className="hero">
        <HeroArt />
        <div className="land-wrap hero-inner">
          <div className="hero-copy">
            <span className="hero-kicker"><span className="kicker-dot" />{t('AGRICULTURAL DIGITAL INTELLIGENCE')}</span>
            <h1>Simulate Before<br /><span>You Farm.</span></h1>
            <p>{t('Explore irrigation decisions, understand potential risks and manage agricultural resources through a digital representation of your farm.')}</p>
            <div className="hero-btns">
              <Link to="/demo" className="btn btn-lime btn-lg">{t('Try Interactive Demo')} <ArrowRight size={17} /></Link>
              <a href="#twin" className="btn btn-glass btn-lg">{t('Explore Digital Twin')}</a>
            </div>
            <div className="hero-meta">
              <span><MapPin size={14} /> Souss-Massa, Morocco</span><span><Sprout size={14} /> Greenhouse tomatoes</span><span><ShieldAlert size={14} /> Prototype · synthetic demo data</span>
            </div>
          </div>
          <div className="hero-right">
            <HeroPreview />
          </div>
        </div>
        <div className="hero-fade" />
      </section>

      {/* SECTION 2 — DECISION PROBLEM */}
      <section className="land-sec problem" id="problem">
        <div className="land-wrap">
          <div className="sec-head" data-reveal>
            <span className="eyebrow">The decision problem</span>
            <h2>Every irrigation decision is made <em>before</em> the result is known.</h2>
          </div>
          <div className="problem-grid">
            <div className="problem-copy" data-reveal>
              <p className="lead">Water scarcity, climate uncertainty and rising input costs make each irrigation choice harder. A decision that looks safe today can cost water, energy and crop performance — and the effects appear weeks later.</p>
              <div className="problem-cards">
                <div className="pcard"><span className="pico blue"><Waves size={18} /></span><h4>Water scarcity</h4><p>Allocations are limited and sometimes reduced. Farmers need to know how long the available water can last and what a cut would cover.</p></div>
                <div className="pcard"><span className="pico terracotta"><CloudSun size={18} /></span><h4>Climate uncertainty</h4><p>Heatwaves raise crop water demand quickly. The forecast changes what a safe irrigation plan looks like.</p></div>
                <div className="pcard"><span className="pico green"><Droplets size={18} /></span><h4>Unnecessary consumption</h4><p>Without a water balance, over-irrigation can waste water, energy and nutrients — and under-irrigation can stress the crop.</p></div>
                <div className="pcard"><span className="pico lime"><LineChart size={18} /></span><h4>Financial consequences</h4><p>Pumping energy and water tariffs add up. A change of 10% in daily irrigation changes both the water bill and the electricity bill.</p></div>
              </div>
            </div>
            <figure className="problem-visual" data-reveal>
              <img src="/images/valley.jpg" alt="Aerial view of the Souss-Massa plain with greenhouse farms and the Atlas mountains" loading="lazy" />
              <figcaption><strong>Why Souss-Massa first?</strong> It is one of Morocco's most important greenhouse vegetable regions, with intense competition for water between farms, cities and the aquifer. Decisions there are high-stakes.</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* PIPELINE */}
      <section className="pipeline-sec">
        <div className="land-wrap">
          <div className="pipeline" data-reveal>
            {[['Physical Farm', 'Greenhouses, crop, irrigation, tank, pump'], ['Data Collection', 'Sensors, manual readings, weather, tariffs'], ['Digital Twin', 'Zones, pipes and readings in one live model'], ['Scenario Simulation', 'Change one decision, recalculate everything'], ['Informed Decision', 'Compare, discuss, review and save the report']].map(([title, sub], i) => (
              <React.Fragment key={title}>
                <div className="pipe-step" style={{ animationDelay: `${i * 0.5}s` }}>
                  <span className="pipe-num">{i + 1}</span>
                  <strong>{title}</strong><small>{sub}</small>
                </div>
                {i < 4 && <div className="pipe-link" aria-hidden="true"><span /></div>}
              </React.Fragment>
            ))}
          </div>
          <p className="pipeline-note">All results in this prototype are deterministic calculations from synthetic data. No machine-learning prediction is used.</p>
        </div>
      </section>

      {/* SECTION 3 — HOW IT WORKS */}
      <section className="land-sec how" id="how">
        <div className="land-wrap">
          <div className="sec-head center" data-reveal><span className="eyebrow">How AgriSimu works</span><h2>Five steps from field to decision.</h2></div>
          <div className="steps-grid">
            {steps.map(([title, text, n], i) => (
              <div key={n} className="step-card" data-reveal style={{ transitionDelay: `${i * 70}ms` }}>
                <span className="step-num">{n}</span>
                <h3>{title}</h3><p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4 — DIGITAL TWIN PREVIEW */}
      <section className="land-sec twin-sec" id="twin">
        <div className="land-wrap">
          <div className="sec-head" data-reveal>
            <span className="eyebrow">Digital twin preview · Atlas Green Farm (demonstration)</span>
            <h2>Click a greenhouse. See the water, the sensors and the risk.</h2>
            <p>This is the live twin from the demonstration farm: 2 hectares, 4 greenhouses, 6 production zones, a water tank and a drip network. Switch the overlay mode to see water distribution, soil moisture, temperature, irrigation status or resource stress.</p>
          </div>
          <div className="twin-frame" data-reveal>
            <DigitalTwin farm={farm} zones={zones} params={db.agronomicParameters} db={db} height={470} runHref="/demo" />
          </div>
          <div className="twin-cta"><Link to="/demo" className="btn btn-green">Open the Digital Twin in the demo <ArrowRight size={15} /></Link><span>Measured, entered, estimated and simulated values are labelled separately throughout the platform.</span></div>
        </div>
      </section>

      {/* SECTION 5 — WHAT-IF COMPARISON */}
      <section className="land-sec compare-sec" id="simulation">
        <div className="land-wrap">
          <div className="sec-head" data-reveal><span className="eyebrow">What-if scenario comparison</span><h2>One farm. Six questions. Clear trade-offs.</h2><p>These rows are calculated live from the same engine as the simulator, for Atlas Green Farm over 7 days. Lower cost is never presented as the safest choice by default.</p></div>
          <div className="land-compare" data-reveal>
            <div className="lc-table-wrap">
              <table className="tbl lc-table">
                <thead><tr><th>Scenario (7 days)</th><th>Water</th><th>Saved</th><th>Energy</th><th>Variable cost</th><th>Coverage</th><th>Review flags</th></tr></thead>
                <tbody>
                  {scenarioRows.map(({ key, name, res }) => {
                    const high = res.risks.filter((r) => r.level === 'high').length;
                    return (
                      <tr key={key}>
                        <td><span className="lc-key">{key}</span>{name.replace(/ by /, ' · ')}</td>
                        <td>
                          <div className="lc-cell"><strong>{fmt(res.scenario.totalVolumeM3, 0)} m³</strong><div className="lc-bar"><i style={{ width: `${(res.scenario.totalVolumeM3 / maxWater) * 100}%` }} /></div></div>
                        </td>
                        <td className={res.delta.waterSavedM3 > 0 ? 'pos' : res.delta.waterSavedM3 < 0 ? 'neg' : ''}>{res.delta.waterSavedM3 > 0 ? '−' : res.delta.waterSavedM3 < 0 ? '+' : ''}{fmt(Math.abs(res.delta.waterSavedM3), 0)} m³</td>
                        <td>{fmt(res.scenario.energyKwh, 0)} kWh</td>
                        <td><div className="lc-cell"><strong>{fmt(res.scenario.totalCost, 0)} MAD</strong><div className="lc-bar lc-bar-cost"><i style={{ width: `${(res.scenario.totalCost / maxCost) * 100}%` }} /></div></div></td>
                        <td>{res.scenario.coveragePct == null ? '—' : `${Math.round(res.scenario.coveragePct)}%`}</td>
                        <td><Badge tone={high ? 'red' : res.risks.some((r) => r.level === 'moderate') ? 'orange' : 'green'}>{high ? `${high} high` : res.risks.some((r) => r.level === 'moderate') ? 'Review' : 'In range'}</Badge></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="lc-note">
              <Notice tone="orange"><strong>Read this first.</strong> Energy and cost are estimates from the farm tariffs. Coverage compares applied water with an illustrative crop demand. A −10% or −20% scenario saves water and money, but it can lower demand coverage and projected soil moisture. <strong>Agronomic validation required.</strong></Notice>
              <Link to="/demo" className="btn btn-green">Run your own scenario in the demo <ArrowRight size={15} /></Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6 — FEATURES */}
      <section className="land-sec features-sec" id="features">
        <div className="land-wrap">
          <div className="sec-head center" data-reveal><span className="eyebrow">Core product features</span><h2>Built for real irrigation decisions, not for show.</h2></div>
          <div className="features-grid">
            {features.map(([Icon, title, text], i) => (
              <div key={title} className="feature-card" data-reveal style={{ transitionDelay: `${i * 50}ms` }}>
                <span className="feature-ico"><Icon size={19} /></span><h3>{title}</h3><p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 7 — MARKET MAP */}
      <section className="land-sec market-sec" id="market">
        <div className="land-wrap">
          <div className="sec-head" data-reveal><span className="eyebrow">Our first agricultural market</span><h2>Souss-Massa, Morocco. Greenhouse tomatoes first.</h2></div>
          <div data-reveal><MarketMap db={db} /></div>
        </div>
      </section>

      {/* SECTION 8 — SDGs */}
      <section className="land-sec sdg-sec">
        <div className="land-wrap">
          <div className="sec-head center" data-reveal><span className="eyebrow">Sustainability objectives</span><h2>Designed around three Sustainable Development Goals.</h2><p>These are objectives for the product. The prototype does not claim verified impact.</p></div>
          <div className="sdg-grid">
            {sdgs.map(([n, name, text, color]) => (
              <div key={n} className="sdg-card" data-reveal style={{ borderTopColor: color }}>
                <span className="sdg-num" style={{ background: color }}>{n}</span>
                <h3>SDG {n} — {name}</h3>
                <p>{text}</p>
                <span className="sdg-note">Product objective · not a verified impact</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 9 — TEAM */}
      <section className="land-sec team-sec" id="about">
        <div className="land-wrap">
          <div className="sec-head" data-reveal><span className="eyebrow">About the team</span><h2>Small team, clear responsibilities.</h2></div>
          <div className="team-grid">
            {(db.teamMembers || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0)).map((m) => (
              <div key={m.id} className={`team-card ${m.placeholder ? 'placeholder' : ''}`} data-reveal>
                <span className="team-avatar">{m.placeholder ? <Users size={22} /> : m.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
                <h3>{m.name}</h3>
                <span className="team-role">{m.role}</span>
                <p>{m.bio}</p>
                {m.placeholder && <span className="team-open">Profile to be configured by the project team</span>}
              </div>
            ))}
          </div>
          <Notice tone="sand"><strong>Honest note:</strong> the team profiles are configurable placeholders except the founder. No partners, customers, testimonials, operating farms or validated savings are invented.</Notice>
        </div>
      </section>

      {/* SECTION 10 — PILOT */}
      <section className="land-sec pilot-sec" id="pilot">
        <div className="land-wrap pilot-wrap">
          <div className="pilot-copy" data-reveal>
            <span className="eyebrow">Request Pilot Participation</span>
            <h2>Bring AgriSimu to your farm or advisory work.</h2>
            <p>We are preparing a first pilot with a small group of greenhouse farms in Souss-Massa. Leave your details and our team will contact you to discuss your farm, your water questions and how to prepare a digital twin.</p>
            <ul className="pilot-list">
              <li><Check size={16} /> Free pilot participation for the first group of farms</li>
              <li><Check size={16} /> Your farm data stays separate from demonstration data</li>
              <li><Check size={16} /> Simulation results are reviewed with an agronomist before any change</li>
            </ul>
            <div className="pilot-ctx"><img src="/images/greenhouse.jpg" alt="Tomato vines and drip irrigation pipes inside a greenhouse" loading="lazy" /></div>
          </div>
          <form className="pilot-form" onSubmit={submitPilot} data-reveal noValidate>
            <h3>Pilot interest form</h3>
            <div className="form-row">
              <Field label={t('Full name') + ' *'}><input value={pilot.name} onChange={(e) => setP('name', e.target.value)} placeholder="Your name" required /></Field>
              <Field label={t('Role')}><select value={pilot.role} onChange={(e) => setP('role', e.target.value)}><option>Farm manager</option><option>Farm owner</option><option>Agronomist / adviser</option><option>Cooperative</option><option>Researcher</option><option>Other</option></select></Field>
            </div>
            <div className="form-row">
              <Field label={t('Region')}><input value={pilot.region} onChange={(e) => setP('region', e.target.value)} placeholder="e.g. Chtouka Aït Baha" /></Field>
              <Field label={t('Farm area (ha)')}><input type="number" min="0" step="0.1" value={pilot.area} onChange={(e) => setP('area', e.target.value)} placeholder="e.g. 2.4" /></Field>
            </div>
            <div className="form-row">
              <Field label={t('Email') + ' *'}><input type="email" value={pilot.email} onChange={(e) => setP('email', e.target.value)} placeholder="name@example.com" required /></Field>
              <Field label={t('Phone')}><input value={pilot.phone} onChange={(e) => setP('phone', e.target.value)} placeholder="+212 ..." /></Field>
            </div>
            <Field label={t('Message') + ' *'}><textarea rows="3" value={pilot.message} onChange={(e) => setP('message', e.target.value)} placeholder="Tell us about your farm, crop and water question." required /></Field>
            {pilotMsg && <Notice tone={pilotMsg.tone}>{pilotMsg.text}</Notice>}
            <div className="pilot-form-foot"><button type="submit" className="btn btn-green btn-lg">{t('Send request')} <ArrowRight size={16} /></button><small>Saved in the platform database as a pilot application. Demo prototype: no external email is sent.</small></div>
          </form>
        </div>
        <div className="land-wrap">
          <Notice tone="sand"><Handshake size={16} /><strong>What we do not claim:</strong> no commercial partnership, no operating customer farm, no validated water saving and no scientific achievement is presented on this site. The numbers come from a transparent demonstration engine with synthetic data.</Notice>
        </div>
      </section>

      <footer className="land-foot">
        <div className="land-wrap foot-grid">
          <div>
            <Logo light size={36} />
            <p>Agricultural digital twin and decision-support prototype for climate-smart greenhouse farming. First market: Souss-Massa, Morocco.</p>
          </div>
          <div>
            <h5>Platform</h5>
            <Link to="/demo">Demo Access Centre</Link>
            <a href="#twin">Digital Twin</a>
            <a href="#simulation">Simulation</a>
            <a href="#features">Features</a>
            <Link to="/login">Sign In</Link>
          </div>
          <div>
            <h5>Workspaces</h5>
            <Link to="/demo">Farmer demo</Link>
            <Link to="/demo">Agronomist demo</Link>
            <Link to="/demo">Administrator demo</Link>
            <Link to="/login">Create a real account</Link>
          </div>
          <div>
            <h5>Status</h5>
            <span className="foot-status"><i /> Prototype · v1.0 · model AS-WR-1.0.0</span>
            <span>Synthetic demonstration data</span>
            <span>Currency: MAD · Time zone: Africa/Casablanca</span>
            <span>English · Français · العربية</span>
          </div>
        </div>
        <div className="land-wrap foot-bottom">
          <span>© 2026 AgriSimu — Simulate Before You Farm.</span>
          <span>Simulated results are not scientifically validated agricultural advice. Agronomic validation required.</span>
        </div>
      </footer>
    </div>
  );
}
