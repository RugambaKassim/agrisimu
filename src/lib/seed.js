// AgriSimu demonstration database seed. Deterministic synthetic data only.
import { runSimulation, resolveInput, scenarioLabel, MODEL_VERSION, DEFAULT_PARAMS, STAGES, PRESET_SCENARIOS, r1, r2 } from './engine.js';

export function hashPass(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return 'h' + h.toString(36);
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d) => d.toISOString();
export const dayISO = (d) => d.toISOString().slice(0, 10);
function addDays(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }

export const TABLE_NAMES = ['users', 'roles', 'farms', 'farmBoundaries', 'greenhouses', 'productionZones', 'crops', 'cropStages', 'growingConditions', 'irrigationSystems', 'irrigationRecords', 'waterBudgets', 'weatherRecords', 'sensorReadings', 'resourceTariffs', 'agronomicParameters', 'modelVersions', 'simulations', 'simulationScenarios', 'simulationResults', 'riskIndicators', 'agronomistReviews', 'farmObservations', 'validationRecords', 'anomalies', 'notifications', 'reports', 'pilotApplications', 'subscriptionPlans', 'auditLogs', 'feedback', 'supportRequests', 'cooperatives', 'regions', 'teamMembers'];

export function emptyDB() {
  const db = { meta: { version: 1, createdAt: iso(new Date()) } };
  TABLE_NAMES.forEach((t) => { db[t] = []; });
  return db;
}

const FARM_DEFS = [
  { id: 'FARM-001', name: 'Atlas Green Farm', commune: 'Agadir', lat: 30.4202, lng: -9.5982, areaHa: 2, gh: 4, zones: 6, daily: 50, avail: 900, flow: 12, kw: 7.5, soil: 42, temp: 24, hum: 66, stage: 'Flowering / Mid-season', crop: 'Tomato', variety: 'Round tomato — determinate (demo)', density: 2.2, planted: '2026-09-20', harvest: '2027-02-15', substrate: 'Coco coir grow bags', rootZone: '15 cm', source: 'Shared borehole + 120 m³ storage tank', freq: 6, status: 'pilot', coord: 'Agadir–Inezgane', demo: true },
  { id: 'FARM-002', name: 'Souss Valley Green', commune: 'Chtouka Aït Baha', lat: 30.1005, lng: -9.483, areaHa: 3.2, gh: 3, zones: 3, daily: 78, avail: 1500, flow: 16, kw: 11, soil: 40, temp: 25, hum: 64, stage: 'Flowering / Mid-season', crop: 'Tomato', variety: 'Round tomato (demo)', density: 2.0, planted: '2026-09-10', harvest: '2027-02-05', substrate: 'Soil — sandy loam', rootZone: '35 cm', source: 'Collective borehole', freq: 5, status: 'pilot', coord: 'Chtouka plain' },
  { id: 'FARM-003', name: 'Argan Coast Tomatoes', commune: 'Biougra', lat: 30.2145, lng: -9.3665, areaHa: 1.6, gh: 2, zones: 2, daily: 38, avail: 620, flow: 10, kw: 5.5, soil: 38, temp: 23, hum: 68, stage: 'Development', crop: 'Tomato', variety: 'Round tomato (demo)', density: 2.1, planted: '2026-10-12', harvest: '2027-03-01', substrate: 'Soil — sandy loam', rootZone: '30 cm', source: 'Farm well', freq: 5, status: 'onboarding', coord: 'Biougra' },
  { id: 'FARM-004', name: 'Massa Verde', commune: 'Chtouka Aït Baha', lat: 30.062, lng: -9.552, areaHa: 2.4, gh: 2, zones: 2, daily: 58, avail: 700, flow: 14, kw: 9.2, soil: 36, temp: 26, hum: 61, stage: 'Harvest / Late season', crop: 'Tomato', variety: 'Cherry tomato (demo)', density: 2.4, planted: '2026-08-05', harvest: '2026-12-30', substrate: 'Coco coir grow bags', rootZone: '15 cm', source: 'Massa irrigation canal', freq: 6, status: 'pilot', coord: 'Massa valley' },
  { id: 'FARM-005', name: 'Taroudant Prime', commune: 'Taroudant', lat: 30.47, lng: -8.876, areaHa: 1.2, gh: 2, zones: 2, daily: 28, avail: 480, flow: 8, kw: 4, soil: 44, temp: 22, hum: 67, stage: 'Flowering / Mid-season', crop: 'Tomato', variety: 'Round tomato (demo)', density: 2.0, planted: '2026-09-25', harvest: '2027-02-20', substrate: 'Soil — clay loam', rootZone: '35 cm', source: 'Farm well', freq: 4, status: 'pilot', coord: 'Taroudant plain' },
  { id: 'FARM-006', name: 'Atlas Sun Greenhouses', commune: 'Taroudant', lat: 30.525, lng: -8.84, areaHa: 3.8, gh: 2, zones: 2, daily: 88, avail: 1600, flow: 18, kw: 13.5, soil: 41, temp: 25, hum: 63, stage: 'Flowering / Mid-season', crop: 'Pepper', variety: 'Capsicum annuum — blocky type (demo)', density: 2.5, planted: '2026-09-15', harvest: '2027-03-10', substrate: 'Coco coir grow bags', rootZone: '15 cm', source: 'Collective borehole', freq: 8, status: 'onboarding', coord: 'Taroudant plain' },
  { id: 'FARM-007', name: 'Oued Souss Farms', commune: 'Aït Melloul', lat: 30.334, lng: -9.498, areaHa: 2.8, gh: 2, zones: 2, daily: 66, avail: 1100, flow: 15, kw: 9.5, soil: 39, temp: 24, hum: 65, stage: 'Development', crop: 'Tomato', variety: 'Round tomato (demo)', density: 2.1, planted: '2026-10-05', harvest: '2027-02-25', substrate: 'Soil — sandy loam', rootZone: '30 cm', source: 'Oued Souss aquifer', freq: 5, status: 'pilot', coord: 'Aït Melloul' },
  { id: 'FARM-008', name: 'Aït Melloul Fresh', commune: 'Aït Melloul', lat: 30.352, lng: -9.512, areaHa: 1.5, gh: 2, zones: 2, daily: 36, avail: 540, flow: 9, kw: 5, soil: 37, temp: 23, hum: 68, stage: 'Harvest / Late season', crop: 'Tomato', variety: 'Cherry tomato (demo)', density: 2.4, planted: '2026-07-28', harvest: '2026-12-28', substrate: 'Coco coir grow bags', rootZone: '15 cm', source: 'Farm well', freq: 6, status: 'onboarding', coord: 'Aït Melloul' },
  { id: 'FARM-009', name: 'Drarga Harvest', commune: 'Drarga', lat: 30.372, lng: -9.451, areaHa: 1.8, gh: 2, zones: 2, daily: 42, avail: 760, flow: 11, kw: 6.5, soil: 43, temp: 24, hum: 66, stage: 'Flowering / Mid-season', crop: 'Tomato', variety: 'Round tomato (demo)', density: 2.0, planted: '2026-09-18', harvest: '2027-02-18', substrate: 'Soil — sandy loam', rootZone: '30 cm', source: 'Shared borehole', freq: 5, status: 'pilot', coord: 'Drarga' },
  { id: 'FARM-010', name: 'Temsia HortiFarm', commune: 'Temsia', lat: 30.285, lng: -9.424, areaHa: 2.2, gh: 2, zones: 2, daily: 52, avail: 820, flow: 12, kw: 7, soil: 40, temp: 25, hum: 64, stage: 'Development', crop: 'Tomato', variety: 'Round tomato (demo)', density: 2.1, planted: '2026-10-08', harvest: '2027-03-05', substrate: 'Coco coir grow bags', rootZone: '15 cm', source: 'Farm well', freq: 5, status: 'onboarding', coord: 'Temsia' },
];

const FARMER_NAMES = ['Youssef El Amrani', 'Fatima Ait Baha', 'Mohamed Larbi', 'Khadija Amzil', 'Rachid Ouhammou', 'Samira Id Ali', 'Hicham Bouhaddou', 'Naima El Mansouri', 'Abdellah Ait Taleb', 'Zineb Rachidi'];
const AGRO_NAMES = ['Dr. Salma Bennani', 'Hassan Oubaha', 'Imane Tazi'];
const COMMUNES = ['Agadir', 'Chtouka Aït Baha', 'Taroudant', 'Biougra', 'Aït Melloul', 'Drarga', 'Temsia', 'Oulad Teïma'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function seedDemoDB() {
  const db = emptyDB();
  const now = new Date();
  const today = dayISO(now);
  const rnd = mulberry32(20261219);
  const mk = (prefix, n) => `${prefix}-${String(n).padStart(4, '0')}`;
  db.meta.mode = 'demo';
  db.meta.seededAt = iso(now);
  db.meta.today = today;

  // Roles & permissions
  db.roles = [
    { id: 'ROLE-farmer', key: 'farmer', name: 'Farm Manager', permissions: ['farm:read:own', 'farm:write:own', 'simulation:run:own', 'simulation:submit:own', 'report:generate:own', 'observation:read:own'] },
    { id: 'ROLE-agronomist', key: 'agronomist', name: 'Agronomist', permissions: ['farm:read:assigned', 'simulation:read:assigned', 'review:write', 'validation:write', 'observation:write', 'parameter:read', 'parameter:propose'] },
    { id: 'ROLE-admin', key: 'admin', name: 'Administrator', permissions: ['*:manage', 'user:manage', 'farm:manage', 'parameter:write', 'model:manage', 'audit:read', 'demo:reset'] },
  ];

  // Users
  const pass = hashPass('demo1234');
  let u = 0;
  db.users.push({ id: 'USR-DEMO-FARMER', role: 'farmer', name: 'Youssef El Amrani', email: 'farmer@agrisimu.demo', phone: '+212 600000001', commune: 'Agadir', passwordHash: pass, active: true, demo: true, createdAt: iso(addDays(now, -100)) });
  u = 1;
  FARM_DEFS.forEach((f, i) => {
    if (i === 0) return;
    db.users.push({ id: mk('USR', ++u), role: 'farmer', name: FARMER_NAMES[i], email: `farmer${i + 1}@agrisimu.demo`, phone: `+212 6${String(10000000 + Math.floor(rnd() * 8999999))}`, commune: f.commune, passwordHash: pass, active: true, demo: true, createdAt: iso(addDays(now, -90 + i * 6)) });
  });
  AGRO_NAMES.forEach((n, i) => db.users.push({ id: `AGRO-0${i + 1}`, role: 'agronomist', name: n, email: `agronomist${i + 1}@agrisimu.demo`, phone: `+212 6${String(20000000 + i * 111111)}`, commune: 'Agadir', passwordHash: pass, active: true, demo: true, createdAt: iso(addDays(now, -80 + i * 4)) }));
  db.users.push({ id: 'USR-ADMIN-01', role: 'admin', name: 'Nadia El Fassi', email: 'admin@agrisimu.demo', phone: '+212 600000000', commune: 'Agadir', passwordHash: pass, active: true, demo: true, createdAt: iso(addDays(now, -100)) });

  // Crops & stages
  const cropList = [
    ['Tomato', 'Solanum lycopersicum', 0.6, 0.9, 1.15, 0.8, 120, 'Greenhouse — soilless or soil'],
    ['Cucumber', 'Cucumis sativus', 0.6, 0.85, 1.05, 0.75, 90, 'Greenhouse'],
    ['Pepper', 'Capsicum annuum', 0.6, 0.85, 1.05, 0.9, 140, 'Greenhouse'],
    ['Strawberry', 'Fragaria × ananassa', 0.45, 0.7, 0.85, 0.75, 150, 'Greenhouse — substrate'],
    ['Melon', 'Cucumis melo', 0.5, 0.8, 1.0, 0.75, 95, 'Greenhouse'],
    ['Green Bean', 'Phaseolus vulgaris', 0.4, 0.7, 1.05, 0.9, 70, 'Greenhouse'],
    ['Eggplant', 'Solanum melongena', 0.6, 0.85, 1.1, 0.9, 130, 'Greenhouse'],
    ['Zucchini', 'Cucurbita pepo', 0.5, 0.75, 0.95, 0.75, 65, 'Greenhouse'],
    ['Lettuce', 'Lactuca sativa', 0.7, 0.85, 1.0, 0.95, 55, 'Greenhouse'],
    ['Watermelon', 'Citrullus lanatus', 0.4, 0.75, 1.0, 0.75, 90, 'Greenhouse'],
  ];
  db.crops = cropList.map((c, i) => ({ id: mk('CROP', i + 1), name: c[0], scientificName: c[1], kc: { initial: c[2], development: c[3], flowering: c[4], harvest: c[5] }, cycleDays: c[6], system: c[7], regions: ['Souss-Massa'], status: 'demo', createdAt: iso(addDays(now, -60)) }));
  db.cropStages = STAGES.map((s, i) => ({ id: mk('STG', i + 1), crop: 'Tomato', key: s.key, name: s.name, kc: s.kc, order: s.order, note: 'Illustrative literature-style coefficient. Requires local agronomic validation.' }));

  // Regions, cooperatives
  db.regions = [
    { id: 'REG-01', name: 'Souss-Massa', country: 'Morocco', status: 'pilot region', note: 'First market: greenhouse tomato, Chtouka–Agadir–Taroudant axis.' },
    { id: 'REG-02', name: 'Casablanca-Settat', country: 'Morocco', status: 'planned', note: 'Architecture supports future expansion.' },
    { id: 'REG-03', name: 'Marrakech-Safi', country: 'Morocco', status: 'planned', note: 'Architecture supports future expansion.' },
    { id: 'REG-04', name: 'Fès-Meknès', country: 'Morocco', status: 'planned', note: 'Architecture supports future expansion.' },
    { id: 'REG-05', name: 'Oriental', country: 'Morocco', status: 'planned', note: 'Architecture supports future expansion.' },
  ];
  db.cooperatives = [
    { id: 'COOP-01', name: 'Coopérative Al Baraka (demo)', commune: 'Chtouka Aït Baha', members: 18, farmIds: ['FARM-002', 'FARM-004'], createdAt: iso(addDays(now, -60)) },
    { id: 'COOP-02', name: 'Coopérative Souss Primeurs (demo)', commune: 'Taroudant', members: 24, farmIds: ['FARM-005', 'FARM-006'], createdAt: iso(addDays(now, -50)) },
    { id: 'COOP-03', name: 'Coopérative Aït Melloul Verte (demo)', commune: 'Aït Melloul', members: 12, farmIds: ['FARM-007', 'FARM-008'], createdAt: iso(addDays(now, -40)) },
    { id: 'COOP-04', name: 'Coopérative Agadir Sud (demo)', commune: 'Agadir', members: 15, farmIds: ['FARM-001', 'FARM-009', 'FARM-010'], createdAt: iso(addDays(now, -35)) },
  ];

  // Agronomic parameters
  const paramDefs = [
    ['greenhouse_factor', 'Greenhouse microclimate adjustment', 0.85, 'factor', 'Illustrative multiplier applied to ETc inside greenhouses (ETc = ET0 × Kc × factor).'],
    ['heatwave_et0_factor', 'Heatwave ET0 multiplier', 1.25, 'factor', 'Illustrative increase of reference evapotranspiration during heatwave days.'],
    ['heatwave_temp_delta', 'Heatwave temperature increase', 6, '°C', 'Illustrative greenhouse temperature increase during heatwave days.'],
    ['moisture_response', 'Root-zone moisture response', 3.0, '% per mm', 'Illustrative change in root-zone moisture percentage points per mm of water imbalance.'],
    ['sm_low', 'Soil moisture — review level', 35, '%', 'Below this projected root-zone moisture a review flag is raised. Illustrative, not validated.'],
    ['sm_critical', 'Soil moisture — critical review level', 28, '%', 'Below this level a high-priority review flag is raised. Illustrative, not validated.'],
    ['sm_high', 'Soil moisture — high review level', 55, '%', 'Above this level drainage and leaching should be checked. Illustrative, not validated.'],
    ['temp_high', 'Greenhouse temperature — review level', 32, '°C', 'Above this level a heat review flag is raised. Illustrative.'],
    ['stress_ratio_threshold', 'Demand coverage review level', 0.9, 'ratio', 'Applied irrigation below this share of estimated crop demand raises a review flag. Illustrative.'],
    ['pump_max_hours_per_day', 'Pump operating limit', 10, 'h/day', 'Maximum daily pump operating time before a capacity flag is raised.'],
    ['water_alert_days', 'Water allocation alert', 7, 'days', 'Alert when estimated days of water availability fall below this value.'],
  ];
  db.agronomicParameters = paramDefs.map((p, i) => ({ id: mk('PARAM', i + 1), key: p[0], label: p[1], value: p[2], unit: p[3], description: p[4], configurable: true, version: MODEL_VERSION, updatedAt: iso(addDays(now, -15)), updatedBy: 'USR-ADMIN-01' }));

  db.modelVersions = [
    { id: 'MV-001', version: MODEL_VERSION, name: 'Water & Resource Twin — demo engine', status: 'active', description: 'Deterministic water, pumping, energy and cost formulas with illustrative agronomic parameters.', equations: ['V = irrigation depth (mm) × area (ha) × 10', 'Scenario volume = baseline × (1 + change / 100)', 'Saved = baseline − scenario', 'Pumping hours = volume / pump flow', 'Energy = pump power × hours', 'Cost = volume × water tariff + energy × electricity tariff', 'ETc = ET0 × Kc ; demand = ETc × greenhouse factor × area × 10'], createdAt: iso(addDays(now, -30)), approvedBy: null },
    { id: 'MV-002', version: 'AS-WR-0.9.0', name: 'Water & Resource Twin — prototype', status: 'archived', description: 'Earlier prototype used in internal testing. Kept for traceability only.', equations: ['Same core volume and cost equations; earlier default parameters.'], createdAt: iso(addDays(now, -75)), approvedBy: null },
    { id: 'MV-003', version: 'AS-WR-1.1.0-agronomy-review', name: 'Local Kc calibration (draft)', status: 'draft', description: 'Pending agronomic review. Not used by simulations until validated for specified conditions.', equations: ['Proposed local Kc per growth stage and greenhouse microclimate factor.'], createdAt: iso(addDays(now, -4)), approvedBy: null },
  ];

  // Weather: 30 observed days + 7 forecast days for Souss-Massa
  const weather = [];
  const heatOffsets = [3, 4, 5];
  for (let off = -29; off <= 7; off++) {
    const date = dayISO(addDays(now, off));
    const idx = off + 29;
    const heat = heatOffsets.includes(off);
    let tmax = 22.5 + 4.2 * Math.sin(idx * 0.33 + 0.4) + rnd() * 2.6;
    let tmin = 9.8 + 3.1 * Math.sin(idx * 0.31 + 1.2) + rnd() * 1.6;
    let hum = 60 + 11 * Math.sin(idx * 0.42 + 0.5) + rnd() * 6;
    let rain = rnd() < 0.1 ? Math.round(rnd() * 60) / 10 : 0;
    if (heat) { tmax = 35.2 + rnd() * 1.6; tmin = 17.5 + rnd(); hum = 44 + rnd() * 6; rain = 0; }
    tmax = r1(tmax); tmin = r1(tmin);
    const solar = r1(11 + rnd() * 5 - rain * 0.6);
    const et0 = heat ? r1(4.7 + rnd() * 0.5) : r1(Math.max(1.6, 1.9 + (tmax - 22) * 0.16 + (solar - 13) * 0.12 + rnd() * 0.3 - rain * 0.15));
    weather.push({ id: mk('WX', idx + 1), region: 'Souss-Massa', date, tminC: tmin, tmaxC: tmax, humidityPct: Math.round(hum), rainfallMm: r1(rain), windKmh: Math.round(7 + rnd() * 16), solarMj: solar, et0Mm: et0, kind: off > 0 ? 'forecast' : 'observed', source: 'Synthetic demonstration weather dataset (not a real forecast)', updatedAt: iso(now) });
  }
  db.weatherRecords = weather;

  db.resourceTariffs = [{ id: 'TAR-001', region: 'Souss-Massa', electricityMadKwh: 1.45, waterMadM3: 2.3, note: 'Illustrative demonstration tariffs. Replace with real contract values.', updatedAt: iso(addDays(now, -20)) }];

  // Farms, boundaries, greenhouses, zones, conditions, irrigation systems
  const stageForZone = (f, i) => (i % 5 === 4 ? (f.stage.startsWith('Flowering') ? 'Development' : f.stage) : f.stage);
  FARM_DEFS.forEach((f, fi) => {
    const ownerId = fi === 0 ? 'USR-DEMO-FARMER' : mk('USR', fi + 1);
    const agronomistId = `AGRO-0${(fi % 3) + 1}`;
    db.farms.push({
      id: f.id, name: f.name, ownerId, farmerName: fi === 0 ? 'Youssef El Amrani' : FARMER_NAMES[fi], agronomistId,
      country: 'Morocco', region: 'Souss-Massa', commune: f.commune, locationLabel: f.coord, lat: f.lat, lng: f.lng,
      areaHa: f.areaHa, greenhouseCount: f.gh, crop: f.crop, variety: f.variety, plantingDate: f.planted, growthStage: f.stage,
      plantDensity: f.density, expectedHarvest: f.harvest, substrate: f.substrate, rootZone: f.rootZone,
      soilMoisturePct: f.soil, greenhouseTemp: f.temp, humidityPct: f.hum, irrigationMethod: 'Drip irrigation',
      dailyIrrigationM3: f.daily, frequencyPerDay: f.freq, waterSource: f.source, availableWaterM3: f.avail,
      pumpFlowM3h: f.flow, pumpPowerKw: f.kw, electricityPriceMadKwh: 1.45, waterPriceMadM3: 2.3, currency: 'MAD',
      status: f.status, isDemo: !!f.demo, createdAt: iso(addDays(now, -85 + fi * 5)), updatedAt: iso(addDays(now, -1)),
    });
    const latDelta = 0.012, lngDelta = 0.014;
    db.farmBoundaries.push({ id: mk('BND', fi + 1), farmId: f.id, points: [{ lat: r1(f.lat + latDelta), lng: r2(f.lng - lngDelta) }, { lat: r1(f.lat + latDelta), lng: r2(f.lng + lngDelta) }, { lat: r1(f.lat - latDelta), lng: r2(f.lng + lngDelta) }, { lat: r1(f.lat - latDelta), lng: r2(f.lng - lngDelta) }], notes: 'Synthetic boundary drawn in the demo (does not represent a legal parcel).', createdAt: iso(addDays(now, -80 + fi)) });

    // Greenhouses: distribute area
    const ghAreas = [];
    let left = f.areaHa;
    for (let g = 0; g < f.gh; g++) { const a = g === f.gh - 1 ? r2(left) : r2(f.areaHa / f.gh); ghAreas.push(a); left = r2(left - a); }
    for (let g = 0; g < f.gh; g++) {
      db.greenhouses.push({ id: `${f.id}-GH${g + 1}`, farmId: f.id, name: `Greenhouse ${g + 1}`, code: `GH-${String(g + 1).padStart(2, '0')}`, areaHa: ghAreas[g], crop: f.crop, growthStage: f.stage, cover: 'Polyethylene multi-span', createdAt: iso(addDays(now, -70 + fi)) });
    }

    // Zones: Atlas has 6 zones over 4 greenhouses (GH1: 2, GH2: 1, GH3: 2, GH4: 1); others one zone per greenhouse except farm 2 has 3 zones/3 GH.
    let zAssign;
    if (f.id === 'FARM-001') zAssign = [0, 0, 1, 2, 2, 3];
    else { zAssign = []; for (let z = 0; z < f.zones; z++) zAssign.push(z % f.gh); }
    const zoneShares = f.id === 'FARM-001' ? [0.2, 0.15, 0.175, 0.15, 0.175, 0.15] : zAssign.map(() => 1 / f.zones);
    const zoneLabels = ['North block', 'South block', 'East row', 'West row', 'Central block', 'Headhouse row'];
    const perGhCount = {};
    zAssign.forEach((gh, zi) => {
      perGhCount[gh] = (perGhCount[gh] || 0) + 1;
      const share = zoneShares[zi];
      const area = r2(f.areaHa * share);
      const ghArea = ghAreas[gh];
      const daily = r2(f.daily * share);
      const zone = {
        id: `${f.id}-Z${zi + 1}`, farmId: f.id, greenhouseId: `${f.id}-GH${gh + 1}`, greenhouseName: `Greenhouse ${gh + 1}`,
        name: `Zone ${zi + 1} — GH${gh + 1} ${f.id === 'FARM-001' ? zoneLabels[zi] : ''}`.trim(), code: `Z-${String(zi + 1).padStart(2, '0')}`,
        areaHa: area, crop: f.crop, variety: f.variety, growthStage: stageForZone(f, zi), dailyIrrigationM3: daily,
        soilMoisturePct: r1(Math.min(58, Math.max(26, f.soil + (rnd() * 12 - 6)))), tempC: r1(f.temp + (rnd() * 3 - 1.5)), humidityPct: Math.round(f.hum + (rnd() * 8 - 4)),
        plants: Math.round(area * 10000 * f.density), plantingDate: f.planted, expectedHarvest: f.harvest,
        sensorIds: [`S-${f.id.slice(-3)}${gh + 1}A`, `S-${f.id.slice(-3)}${gh + 1}B`], createdAt: iso(addDays(now, -70 + fi)),
      };
      db.productionZones.push(zone);
      db.growingConditions.push({ id: mk('GC', db.growingConditions.length + 1), farmId: f.id, zoneId: zone.id, substrate: f.substrate, rootZone: f.rootZone, soilMoisturePct: zone.soilMoisturePct, tempC: zone.tempC, humidityPct: zone.humidityPct, ecDsM: r2(1.8 + rnd() * 1.2), ph: r2(5.8 + rnd() * 0.8), source: 'measured', recordedAt: iso(addDays(now, -0.2)) });
    });
    db.irrigationSystems.push({ id: mk('IRS', fi + 1), farmId: f.id, method: 'Drip irrigation', dailyVolumeM3: f.daily, frequencyPerDay: f.freq, waterSource: f.source, availableWaterM3: f.avail, pumpFlowM3h: f.flow, pumpPowerKw: f.kw, emitterFlowLh: 2.0, createdAt: iso(addDays(now, -80 + fi)) });
  });

  // Irrigation records: 30 days per farm
  let irN = 0;
  const farmDaily = {};
  FARM_DEFS.forEach((f, fi) => {
    const zonesOfFarm = db.productionZones.filter((z) => z.farmId === f.id);
    for (let off = -29; off <= 0; off++) {
      const date = dayISO(addDays(now, off));
      let actual = r2(f.daily * (0.9 + rnd() * 0.2));
      if (f.id === 'FARM-004' && off >= -2) actual = r2(f.daily * 0.72);
      if (f.id === 'FARM-002' && off === -4) actual = r2(f.daily * 1.42);
      if (f.id === 'FARM-008' && off === -6) actual = r2(Math.min(actual, f.avail * 0.6));
      if (off === 0) actual = r2(f.daily);
      const zone = zonesOfFarm[Math.abs(off) % zonesOfFarm.length];
      db.irrigationRecords.push({ id: mk('IRR', ++irN), farmId: f.id, zoneId: zone.id, date, plannedM3: r2(f.daily), actualM3: actual, method: 'Drip irrigation', source: off === 0 ? 'manual' : 'sensor', createdAt: iso(addDays(now, off)) });
    }
  });
  // Seeded data-issue records referenced by anomalies
  db.irrigationRecords.push({ id: mk('IRR', ++irN), farmId: 'FARM-003', zoneId: 'FARM-003-Z1', date: dayISO(addDays(now, -2)), plannedM3: 38, actualM3: -12, method: 'Drip irrigation', source: 'sensor', note: 'Seeded anomaly: negative volume', createdAt: iso(addDays(now, -2)) });
  db.irrigationRecords.push({ id: mk('IRR', ++irN), farmId: 'FARM-008', zoneId: 'FARM-008-Z1', date: dayISO(addDays(now, -6)), plannedM3: 36, actualM3: 18, method: 'Drip irrigation', source: 'sensor', note: 'Seeded anomaly: duplicate record', createdAt: iso(addDays(now, -6)) });

  // Water budgets (current month)
  FARM_DEFS.forEach((f, fi) => {
    const recs = db.irrigationRecords.filter((r) => r.farmId === f.id && r.actualM3 > 0);
    const used = r2(recs.reduce((s, r) => s + r.actualM3, 0));
    db.waterBudgets.push({ id: mk('WB', fi + 1), farmId: f.id, period: today.slice(0, 7), allocationM3: f.avail, usedM3: used, remainingM3: r2(Math.max(0, f.avail - used)), updatedAt: iso(now) });
  });

  // Sensor readings (latest)
  FARM_DEFS.forEach((f, fi) => {
    const zonesOfFarm = db.productionZones.filter((z) => z.farmId === f.id);
    const z = zonesOfFarm[0];
    const stale = f.id === 'FARM-001' ? 52 : f.id === 'FARM-010' ? 26 : 0.2 + rnd();
    const base = addDays(now, -stale / 24);
    const rows = [
      ['temperature', r1(f.temp + rnd()), '°C'],
      ['humidity', Math.round(f.hum + rnd() * 4 - 2), '%'],
      ['soil_moisture', r1(f.soil + rnd() * 4 - 2), '%'],
    ];
    rows.forEach((row, ri) => {
      if (f.id === 'FARM-010' && row[0] === 'temperature') return; // missing measurement, referenced by anomaly
      db.sensorReadings.push({ id: mk('SR', db.sensorReadings.length + 1), farmId: f.id, zoneId: z.id, sensorId: `S-${f.id.slice(-3)}1${ri === 0 ? 'A' : 'B'}`, metric: row[0], value: row[1], unit: row[2], timestamp: iso(new Date(base.getTime() - ri * 600000)), source: 'sensor', quality: 'ok' });
    });
  });

  // ---- Simulations ----
  const simDefs = [
    ['FARM-001', 'B', -1], ['FARM-001', 'A', -2], ['FARM-001', 'E', -4], ['FARM-002', 'C', -1], ['FARM-002', 'B', -3],
    ['FARM-003', 'A', -2], ['FARM-004', 'F', -2], ['FARM-004', 'B', -5], ['FARM-005', 'C', -3], ['FARM-005', 'A', -6],
    ['FARM-006', 'E', -1], ['FARM-006', 'B', -4], ['FARM-007', 'D', -2], ['FARM-007', 'A', -5], ['FARM-008', 'C', -2],
    ['FARM-009', 'B', -3], ['FARM-010', 'F', -1],
  ];
  // 25 simulations; the last 8 are pending review. Statuses for first 17 in order:
  const firstStatuses = ['validated', 'completed', 'reviewed', 'validated', 'reviewed', 'completed', 'additional_info_required', 'validated', 'rejected', 'completed', 'validated', 'under_review', 'reviewed', 'completed', 'under_review', 'additional_info_required', 'rejected'];
  const commentFor = (st, key) => {
    if (st === 'validated') return `Reviewed against the recorded farm profile. Calculation chain is consistent with model ${MODEL_VERSION}. Validated only for the stated conditions; local Kc calibration still pending.`;
    if (st === 'reviewed') return 'Calculations reviewed. Water savings are plausible for the prototype. Field observations are needed before any change is applied.';
    if (st === 'rejected') return 'Insufficient supporting measurements for this assumption set. Re-run after adding substrate moisture and pump readings.';
    if (st === 'additional_info_required') return 'Please add recent soil moisture readings and confirm the pump flow rate before this scenario can be validated.';
    if (st === 'under_review') return 'Review started. Checking crop stage, Kc assumption and recent irrigation records.';
    return '';
  };
  const dayPool = [-1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14, -15, -16, -17];
  const latestByFarm = {};
  let revN = 0, valN = 0;
  const allSims = [];
  simDefs.forEach((d, i) => {
    const farm = db.farms.find((f) => f.id === d[0]);
    const start = dayISO(addDays(now, d[2]));
    const input = resolveInput(farm, {}, d[1]);
    input.startDate = start;
    input.durationDays = d[1] === 'E' ? 7 : d[1] === 'F' ? 7 : 7;
    const res = runSimulation({ farm, input, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
    const st = firstStatuses[i] || 'completed';
    allSims.push({ farmId: farm.id, userId: farm.ownerId, scenarioKey: d[1], input, res, status: st, createdOffset: d[2], seedKey: d[1] });
    latestByFarm[farm.id] = latestByFarm[farm.id] || d[1];
  });
  for (let i = 0; i < 8; i++) {
    const fi = [1, 2, 3, 4, 5, 6, 7, 8][i];
    const farm = db.farms[fi];
    const key = ['B', 'C', 'F', 'E', 'B', 'C', 'F', 'B'][i];
    const start = dayISO(addDays(now, -(i % 3)));
    const input = resolveInput(farm, {}, key);
    input.startDate = start;
    const res = runSimulation({ farm, input, weather: db.weatherRecords, params: db.agronomicParameters, stages: db.cropStages });
    allSims.push({ farmId: farm.id, userId: farm.ownerId, scenarioKey: key, input, res, status: 'pending_review', createdOffset: -(i % 3) - 0.2, seedKey: key });
  }
  // Order: completed first, pending last; IDs chronological by createdOffset.
  allSims.sort((a, b) => a.createdOffset - b.createdOffset);
  allSims.forEach((s, i) => {
    const simId = mk('SIM', i + 1);
    const farm = db.farms.find((f) => f.id === s.farmId);
    const created = new Date(addDays(now, 0).getTime() + s.createdOffset * 86400000);
    const status = s.status;
    const sim = {
      id: simId, farmId: s.farmId, userId: s.userId, name: scenarioLabel(s.input, s.res), scenarioKey: s.scenarioKey,
      durationDays: s.input.durationDays, input: { ...s.input }, results: s.res, modelVersion: MODEL_VERSION,
      status, origin: 'seed', createdBy: farm.farmerName, createdAt: iso(created), reviewedAt: null, reviewId: null, notes: '',
    };
    let review = null;
    if (status !== 'completed') {
      const rvStatus = status === 'validated' ? 'validated' : status;
      const done = ['validated', 'reviewed', 'rejected', 'additional_info_required'].includes(status);
      const rvDate = new Date(created.getTime() + (done ? 1.4 : 0.4) * 86400000);
      review = {
        id: mk('REV', ++revN), simulationId: simId, farmId: s.farmId, agronomistId: farm.agronomistId, status: rvStatus,
        comments: commentFor(status, s.scenarioKey), modelVersion: MODEL_VERSION, reviewDate: done ? dayISO(rvDate) : null,
        createdAt: iso(new Date(created.getTime() + 0.3 * 86400000)), reviewedAt: done ? iso(rvDate) : null,
        observations: status === 'validated' ? 'Calculation chain and input snapshot checked. Supporting field observations are still limited.' : status === 'pending_review' ? '' : 'See comments.',
        history: [{ at: iso(new Date(created.getTime() + 0.3 * 86400000)), status: rvStatus, by: farm.agronomistId, note: 'Review opened' }],
      };
      db.agronomistReviews.push(review);
      sim.reviewId = review.id;
      sim.reviewedAt = review.reviewedAt;
      if (status === 'validated') {
        db.validationRecords.push({ id: mk('VAL', ++valN), reviewId: review.id, farmId: s.farmId, simulationId: simId, scope: `${s.input.scenarioName || 'Scenario'} — ${s.input.durationDays} days`, status: 'validated_for_conditions', conditions: `Model ${MODEL_VERSION}; input snapshot stored with simulation; weather = synthetic demonstration data; crop stage = ${s.input.growthStage}; tariffs = ${s.input.electricityPrice} MAD/kWh, ${s.input.waterPrice} MAD/m³.`, validatedAt: review.reviewedAt, modelVersion: MODEL_VERSION });
      }
    }
    db.simulations.push(sim);
    // Normalised scenario / result / risk tables
    const scenId = mk('SCN', i + 1);
    db.simulationScenarios.push({ id: scenId, simulationId: simId, scenarioKey: s.scenarioKey, label: sim.name, parameters: { ...s.input } });
    db.simulationResults.push({ id: mk('RES', i + 1), simulationId: simId, scenarioId: scenId, baseline: s.res.baseline, scenario: s.res.scenario, delta: s.res.delta, series: s.res.series, assumptions: s.res.assumptions, trace: s.res.trace });
    (s.res.risks || []).forEach((rk, ri) => db.riskIndicators.push({ id: mk('RSK', db.riskIndicators.length + 1), simulationId: simId, farmId: s.farmId, code: rk.code, label: rk.label, level: rk.level, detail: rk.detail }));
  });

  // ---- Anomalies (10 seeded) ----
  const anomDefs = [
    ['FARM-004', 'Daily water consumption', 'Unexpected consumption drop: −28% for 3 consecutive days', 'high', 41.8, 'm³/day', 'open', 'AGRO-01', -0.5],
    ['FARM-003', 'Daily irrigation record', 'Negative irrigation volume recorded (−12 m³)', 'critical', -12, 'm³', 'investigating', 'AGRO-02', -2],
    ['FARM-008', 'Daily irrigation record', 'Duplicate sensor record for the same zone, date and volume', 'low', 18, 'm³', 'open', 'AGRO-03', -6],
    ['FARM-006', 'Pump flow rate', 'Zero or invalid pump flow rate in the irrigation record', 'critical', 0, 'm³/h', 'investigating', 'AGRO-01', -1.2],
    ['FARM-010', 'Greenhouse temperature', 'Missing environmental measurement for 26 hours', 'medium', null, '°C', 'open', 'AGRO-03', -1.1],
    ['FARM-002', 'Daily water consumption', 'Unexpected consumption increase: +42% in one day', 'high', 110.8, 'm³/day', 'open', 'AGRO-01', -4],
    ['FARM-005', 'Greenhouse area', 'Invalid greenhouse area recorded as 0 ha in a profile update', 'critical', 0, 'ha', 'resolved', 'AGRO-02', -7, 'Corrected to 1.2 ha from the farm boundary. Resolved by agronomist.'],
    ['FARM-009', 'Soil moisture sensor', 'Impossible measurement value (118%)', 'high', 118, '%', 'resolved', 'AGRO-03', -3, 'Sensor re-seated and reading replaced by manual measurement (43%). Resolved.'],
    ['FARM-001', 'Sensor gateway', 'Outdated sensor readings (52 hours since last update)', 'medium', 52, 'hours', 'investigating', 'AGRO-01', -0.1],
    ['FARM-007', 'Irrigation water allocation', 'Irrigation volume exceeds available daily allocation', 'medium', 66, 'm³', 'dismissed', 'AGRO-02', -5, 'Dismissed: the allocation is weekly. Volume is within the weekly allocation.'],
  ];
  anomDefs.forEach((a, i) => {
    const created = iso(addDays(now, a[8]));
    const hist = [{ at: created, action: 'Detected by rule scan', by: 'system' }];
    if (a[6] === 'investigating') hist.push({ at: iso(addDays(now, a[8] + 0.2)), action: 'Assigned for investigation', by: 'USR-ADMIN-01' });
    if (a[9]) hist.push({ at: iso(addDays(now, a[8] + 0.8)), action: a[9], by: a[7] });
    db.anomalies.push({ id: mk('ANM', i + 1), farmId: a[0], measurement: a[1], issue: a[2], severity: a[3], value: a[4], unit: a[5], status: a[6], assignedTo: a[7], detectedAt: created, resolvedAt: a[6] === 'resolved' || a[6] === 'dismissed' ? iso(addDays(now, a[8] + 0.9)) : null, auditHistory: hist });
  });

  // ---- Farm observations ----
  const obsDefs = [
    ['FARM-001', 'AGRO-01', 'Fruit set looks uniform in GH1 and GH2. Check drip emitters in GH3 North block where moisture reads slightly lower.', 'Crop observation', -2],
    ['FARM-001', 'AGRO-01', 'Asked farmer to record substrate moisture twice daily for one week before changing irrigation.', 'Request', -1],
    ['FARM-004', 'AGRO-01', 'Lower fruit truss shows uneven colour. Review late-season Kc assumption before reducing water.', 'Crop observation', -3],
    ['FARM-002', 'AGRO-02', 'Confirmed meter reset on the collective borehole for the +42% consumption day.', 'Field note', -4],
    ['FARM-003', 'AGRO-02', 'Negative irrigation record investigated with the farm manager, sensor gateway replaced.', 'Field note', -1],
    ['FARM-005', 'AGRO-02', 'Greenhouse 2 area confirmed at 0.6 ha from the boundary drawing.', 'Validation note', -6],
    ['FARM-006', 'AGRO-01', 'Pepper crop is outside the tomato Kc calibration. Use results for water accounting only.', 'Crop observation', -2],
    ['FARM-008', 'AGRO-03', 'Late-season cherry tomato: farmer reports lower demand after de-leafing. Needs measurement.', 'Crop observation', -2],
    ['FARM-009', 'AGRO-03', 'Soil moisture sensor replaced, manual reading 43% entered.', 'Field note', -3],
    ['FARM-010', 'AGRO-03', 'Temperature sensor offline, replacement scheduled with the local supplier.', 'Request', -1],
    ['FARM-007', 'AGRO-02', 'Confirmed allocation is billed weekly, not daily.', 'Field note', -5],
    ['FARM-001', 'AGRO-01', 'Model assumption review: greenhouse factor 0.85 is plausible but not locally measured.', 'Model note', -4],
  ];
  obsDefs.forEach((o, i) => db.farmObservations.push({ id: mk('OBS', i + 1), farmId: o[0], agronomistId: o[1], zoneId: null, date: dayISO(addDays(now, o[4])), type: o[3], note: o[2], createdAt: iso(addDays(now, o[4])) }));

  // ---- Notifications ----
  const notif = [
    ['USR-DEMO-FARMER', 'farmer', 'Simulation saved', 'Your 10% irrigation reduction scenario for Atlas Green Farm is saved in Simulation History.', 'simulation', false, -1, '/farmer/simulator'],
    ['USR-DEMO-FARMER', 'farmer', 'Review requested', 'Agronomist Dr. Salma Bennani received your scenario for review.', 'review', false, -2, '/farmer/agronomist'],
    ['USR-DEMO-FARMER', 'farmer', 'Heatwave in forecast', 'Three forecast days exceed 34 °C in Souss-Massa. Consider running the heatwave scenario.', 'weather', false, -0.2, '/farmer/weather'],
    ['USR-DEMO-FARMER', 'farmer', 'Sensor gateway delayed', 'Atlas Green Farm sensor readings are 52 hours old. An anomaly was opened for review.', 'alert', true, -0.5, '/farmer/risk'],
    ['USR-DEMO-FARMER', 'farmer', 'Water allocation low', 'Current allocation covers about 18 days at today\'s irrigation volume.', 'water', true, -3, '/farmer/water'],
    ['USR-DEMO-FARMER', 'farmer', 'Agronomist comment added', 'Dr. Salma Bennani asked for substrate moisture readings before validating a reduction.', 'review', true, -1.5, '/farmer/agronomist'],
    ['AGRO-01', 'agronomist', '8 scenarios await review', 'Pending farmer submissions are listed under Simulation Review.', 'review', false, -0.4, '/agronomist/reviews'],
    ['AGRO-01', 'agronomist', 'Atlas Green Farm submission', 'A 10% irrigation reduction scenario was submitted for your review.', 'review', false, -1, '/agronomist/reviews'],
    ['AGRO-01', 'agronomist', 'Anomaly assigned', 'Sensor gateway outdated readings at Atlas Green Farm are assigned to you.', 'alert', false, -0.6, '/agronomist/risks'],
    ['AGRO-01', 'agronomist', 'Observation requested', 'Farmer requested advice on GH3 North block soil moisture.', 'observation', true, -2, '/agronomist/farms'],
    ['USR-ADMIN-01', 'admin', '8 scenarios awaiting review', 'Agronomists have 8 pending scenario reviews across 8 farms.', 'review', false, -0.3, '/admin/simulations'],
    ['USR-ADMIN-01', 'admin', 'New pilot applications', 'Pilot participation requests are waiting for triage.', 'pilot', false, -1, '/admin/pilots'],
    ['USR-ADMIN-01', 'admin', 'Data quality anomalies open', 'Several data-quality anomalies are open or under investigation.', 'alert', false, -0.5, '/admin/anomalies'],
    ['USR-ADMIN-01', 'admin', 'Draft model version', 'AS-WR-1.1.0-agronomy-review is a draft and is not used by simulations.', 'model', true, -4, '/admin/model-versions'],
    ['USR-ADMIN-01', 'admin', 'Support request received', 'A farmer asked how to import CSV sensor records.', 'support', true, -2, '/admin/support'],
  ];
  notif.forEach((n, i) => db.notifications.push({ id: mk('NTF', i + 1), userId: n[0], role: n[1], title: n[2], body: n[3], type: n[4], read: n[5], createdAt: iso(addDays(now, n[6])), link: n[7] }));

  // ---- Reports registry ----
  const repSims = db.simulations.filter((s) => ['validated', 'reviewed', 'pending_review'].includes(s.status)).slice(0, 5);
  repSims.forEach((s, i) => {
    const farm = db.farms.find((f) => f.id === s.farmId);
    db.reports.push({ id: mk('REP', i + 1), farmId: s.farmId, simulationId: s.id, title: `${s.name} — ${farm.name}`, type: i === 0 ? 'PDF' : i === 1 ? 'CSV' : 'PDF', createdBy: farm.farmerName, createdAt: iso(addDays(now, -i - 0.2)), summary: `${s.durationDays}-day scenario: baseline ${s.results.baseline.totalVolumeM3} m³, scenario ${s.results.scenario.totalVolumeM3} m³, potential saving ${s.results.delta.waterSavedM3} m³.` });
  });

  // ---- Business records ----
  db.subscriptionPlans = [
    { id: 'PLAN-01', name: 'Pilot Farm', priceMad: 0, period: 'pilot programme', limits: '1 farm · up to 4 greenhouses · 1 user', features: ['Digital twin', 'What-if simulator', 'Water & resource module', 'PDF/CSV reports'], active: true },
    { id: 'PLAN-02', name: 'Starter', priceMad: 490, period: 'month', limits: '1 farm · up to 6 greenhouses · 2 users', features: ['All pilot features', 'Agronomist review requests', 'CSV sensor import', 'Weather module'], active: true },
    { id: 'PLAN-03', name: 'Cooperative', priceMad: 2900, period: 'month', limits: 'Up to 10 farms · unlimited zones · 15 users', features: ['Multi-farm dashboard', 'Agronomist workspace', 'Priority reviews', 'Audit exports'], active: true },
    { id: 'PLAN-04', name: 'Enterprise / Research', priceMad: null, period: 'contact', limits: 'Custom', features: ['Model calibration projects', 'API integration layer', 'Local data residency options'], active: true },
  ];
  db.pilotApplications = [
    { id: 'PIL-01', name: 'Abdellah Ait Taleb', role: 'Farm manager', region: 'Chtouka Aït Baha', areaHa: 2.4, email: 'a.aittaleb@example.demo', phone: '+212 600000010', message: 'Interested in a pilot for a 2.4 ha tomato greenhouses unit using well water.', status: 'new', createdAt: iso(addDays(now, -1)) },
    { id: 'PIL-02', name: 'Coopérative Souss Primeurs (demo)', role: 'Cooperative', region: 'Taroudant', areaHa: 5.0, email: 'contact@soussprimeurs.example.demo', phone: '+212 600000011', message: 'We would like to test water budgeting across two member farms.', status: 'contacted', createdAt: iso(addDays(now, -3)) },
    { id: 'PIL-03', name: 'Imane Bouzid', role: 'Agronomist', region: 'Agadir', areaHa: 0, email: 'i.bouzid@example.demo', phone: '+212 600000012', message: 'I advise six greenhouse farms and would like to review simulation assumptions.', status: 'qualified', createdAt: iso(addDays(now, -5)) },
    { id: 'PIL-04', name: 'Rachid Ouhammou', role: 'Farm manager', region: 'Biougra', areaHa: 1.6, email: 'r.ouhammou@example.demo', phone: '+212 600000013', message: 'Interested in reducing pumping cost during peak electricity hours.', status: 'new', createdAt: iso(addDays(now, -0.5)) },
    { id: 'PIL-05', name: 'Hassan Id Bella', role: 'Farm manager', region: 'Temsia', areaHa: 2.2, email: 'h.idbella@example.demo', phone: '+212 600000014', message: 'Curious about the pilot for a 2.2 ha farm.', status: 'declined', createdAt: iso(addDays(now, -8)) },
    { id: 'PIL-06', name: 'Laila Amrani', role: 'Farm manager', region: 'Taroudant', areaHa: 3.8, email: 'l.amrani@example.demo', phone: '+212 600000015', message: 'Requested a later pilot slot after the harvest peak.', status: 'new', createdAt: iso(addDays(now, -0.1)) },
  ];
  db.feedback = [
    { id: 'FB-01', user: 'Farmer — Aït Melloul', role: 'farmer', rating: 4, message: 'The water budget page is clear. I would like the alerts in French by default.', status: 'read', createdAt: iso(addDays(now, -4)) },
    { id: 'FB-02', user: 'Agronomist — Agadir', role: 'agronomist', rating: 4, message: 'Good that Kc is visible. Add a field to record substrate moisture readings directly.', status: 'read', createdAt: iso(addDays(now, -6)) },
    { id: 'FB-03', user: 'Farmer — Chtouka', role: 'farmer', rating: 3, message: 'Mobile digital twin works well; would like larger labels on the phone.', status: 'new', createdAt: iso(addDays(now, -1)) },
    { id: 'FB-04', user: 'Cooperative manager', role: 'farmer', rating: 5, message: 'Comparison table is useful for the board meeting.', status: 'new', createdAt: iso(addDays(now, -0.3)) },
  ];
  db.supportRequests = [
    { id: 'SUP-01', userId: 'USR-02', subject: 'How to import CSV sensor records?', message: 'Where do I upload the daily readings from our logger?', status: 'open', priority: 'medium', createdAt: iso(addDays(now, -2)) },
    { id: 'SUP-02', userId: 'USR-03', subject: 'Pump flow value missing', message: 'The pump flow rate was not on my invoice.', status: 'resolved', priority: 'low', createdAt: iso(addDays(now, -4)) },
    { id: 'SUP-03', userId: 'USR-05', subject: 'Scenario cannot be submitted', message: 'The submit button asks for a review request first.', status: 'open', priority: 'medium', createdAt: iso(addDays(now, -1)) },
    { id: 'SUP-04', userId: 'USR-08', subject: 'Arabic layout', message: 'Some table columns are off-screen in Arabic on my phone.', status: 'in_progress', priority: 'high', createdAt: iso(addDays(now, -0.6)) },
  ];

  // Audit logs
  const audit = [
    ['system', 'Seed demo data', 'database', 'demo', 'Demonstration dataset created with 10 farms, 25 zones and 25 simulations.', -0.1],
    ['USR-ADMIN-01', 'Approved model version', 'modelVersion', 'MV-001', 'Set AS-WR-1.0.0 as active demonstration model.', -15],
    ['USR-ADMIN-01', 'Updated agronomic parameter', 'agronomicParameter', 'PARAM-01', 'greenhouse_factor = 0.85 (illustrative).', -15],
    ['AGRO-02', 'Resolved anomaly', 'anomaly', 'ANM-2026-0007', 'Greenhouse area corrected to 1.2 ha.', -6.1],
    ['AGRO-03', 'Resolved anomaly', 'anomaly', 'ANM-2026-0008', 'Soil moisture reading replaced by manual measurement.', -2.1],
    ['AGRO-01', 'Reviewed simulation', 'simulation', 'SIM-0003', 'Status set to reviewed with comments.', -1.6],
  ];
  audit.forEach((a, i) => db.auditLogs.push({ id: mk('AUD', i + 1), actorId: a[0], actor: a[0] === 'system' ? 'System' : db.users.find((x) => x.id === a[0])?.name || a[0], action: a[1], entity: a[2], entityId: a[3], detail: a[4], createdAt: iso(addDays(now, a[5])) }));

  // Team (configurable)
  db.teamMembers = [
    { id: 'TM-01', name: 'Rugamba Kassim', role: 'Founder & Project Lead', bio: 'Leads product design, the digital twin concept and the simulation logic of AgriSimu.', email: '', linkedin: '', order: 1, placeholder: false },
    { id: 'TM-02', name: 'Agronomy Advisor', role: 'Agronomic review — profile to be configured', bio: 'Position reserved for a licensed agronomist who will review crop coefficients and water-stress assumptions.', email: '', linkedin: '', order: 2, placeholder: true },
    { id: 'TM-03', name: 'Pilot Farm Partner', role: 'Field validation — profile to be configured', bio: 'Position reserved for the first pilot farm manager who will compare simulated outcomes with field observations.', email: '', linkedin: '', order: 3, placeholder: true },
  ];

  return db;
}
