// AgriSimu — transparent demonstration calculation engine.
// All formulas are illustrative, reproducible and stored with each simulation.
export const MODEL_VERSION = 'AS-WR-1.0.0';

export const DEFAULT_PARAMS = {
  greenhouse_factor: 0.85,
  heatwave_et0_factor: 1.25,
  heatwave_temp_delta: 6,
  moisture_response: 3.0,
  sm_low: 35,
  sm_critical: 28,
  temp_high: 32,
  humidity_low: 50,
  stress_ratio_threshold: 0.9,
  pump_max_hours_per_day: 10,
  water_alert_days: 7,
};

export function P(paramRows, key) {
  if (Array.isArray(paramRows)) {
    const r = paramRows.find((x) => x.key === key);
    if (r && Number.isFinite(Number(r.value))) return Number(r.value);
  } else if (paramRows && Number.isFinite(Number(paramRows[key]))) {
    return Number(paramRows[key]);
  }
  return DEFAULT_PARAMS[key];
}

export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const r1 = (n) => Math.round((Number(n) + Number.EPSILON) * 10) / 10;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const STAGES = [
  { key: 'initial', name: 'Initial (transplant)', kc: 0.6, order: 1 },
  { key: 'development', name: 'Development', kc: 0.9, order: 2 },
  { key: 'flowering', name: 'Flowering / Mid-season', kc: 1.15, order: 3 },
  { key: 'harvest', name: 'Harvest / Late season', kc: 0.8, order: 4 },
];

export function stageInfo(stages, stageName) {
  const list = stages && stages.length ? stages : STAGES;
  return list.find((s) => s.name === stageName) || list.find((s) => s.key === 'flowering') || list[0];
}

// Scenario presets. Changing an input always re-runs the same formulas.
export const PRESET_SCENARIOS = [
  { key: 'A', name: 'Current Irrigation Practice', short: 'Current practice', desc: 'Keep today\'s irrigation volume and schedule. This is the reference case.', input: {} },
  { key: 'B', name: 'Reduce Irrigation by 10%', short: 'Irrigation −10%', desc: 'Apply 10% less water per day. Water savings are shown together with possible trade-offs.', input: { irrigationPct: -10 } },
  { key: 'C', name: 'Reduce Irrigation by 20%', short: 'Irrigation −20%', desc: 'Apply 20% less water per day. Review the water-stress indicators and demand coverage.', input: { irrigationPct: -20 } },
  { key: 'D', name: 'Increase Irrigation by 10%', short: 'Irrigation +10%', desc: 'Apply 10% more water per day. Review the extra water, energy and cost.', input: { irrigationPct: 10 } },
  { key: 'E', name: 'Three-Day Heatwave', short: '3-day heatwave', desc: 'A 3-day heatwave raises reference evapotranspiration and greenhouse temperature (illustrative assumptions).', input: { heatwaveDays: 3, tempDeltaC: 2 } },
  { key: 'F', name: 'Water Availability Reduced by 20%', short: 'Water −20%', desc: 'The water allocation drops by 20%. Irrigation volume stays the same unless you change it.', input: { availabilityReductionPct: 20 } },
  { key: 'G', name: 'Custom Scenario', short: 'Custom', desc: 'Set every parameter yourself.', input: {} },
];

export function defaultInput(farm) {
  return {
    baselineDailyM3: farm.dailyIrrigationM3,
    durationDays: 7,
    irrigationPct: 0,
    availabilityReductionPct: 0,
    tempDeltaC: 0,
    humidityDeltaPct: 0,
    heatwaveDays: 0,
    electricityPrice: farm.electricityPriceMadKwh,
    waterPrice: farm.waterPriceMadM3,
    growthStage: farm.growthStage,
    frequencyPerDay: farm.frequencyPerDay,
    pumpHoursPerDay: null,
  };
}

// Weather window starting today: observed records for today and forecast days after.
export function weatherWindow(weather, startISO, days) {
  const rows = (weather || []).filter((w) => w.date >= startISO).sort((a, b) => a.date.localeCompare(b.date));
  const out = [];
  for (let i = 0; i < days; i++) {
    const row = rows[Math.min(i, rows.length - 1)] || rows[0];
    if (!row) break;
    out.push(row);
  }
  return out;
}

// Core simulation.
// farm: farm record, input: parameter snapshot, weather: weather rows, params: agronomicParameters rows, stages: cropStages rows.
export function runSimulation({ farm, input, weather, params, stages }) {
  const p = (k) => P(params, k);
  const d = Math.max(1, Math.round(Number(input.durationDays) || 7));
  const areaHa = Number(farm.areaHa) || 1;
  const flow = Math.max(0.1, Number(farm.pumpFlowM3h) || 1);
  const kw = Math.max(0, Number(farm.pumpPowerKw) || 0);
  const baseDaily = Math.max(0, Number(input.baselineDailyM3 ?? farm.dailyIrrigationM3) || 0);
  const irrPct = Number(input.irrigationPct) || 0;
  const availPct = clamp(Number(input.availabilityReductionPct) || 0, 0, 100);
  const tempDelta = Number(input.tempDeltaC) || 0;
  const humDelta = Number(input.humidityDeltaPct) || 0;
  const heatDays = clamp(Math.round(Number(input.heatwaveDays) || 0), 0, d);
  const elecPrice = Math.max(0, Number(input.electricityPrice ?? farm.electricityPriceMadKwh) || 0);
  const waterPrice = Math.max(0, Number(input.waterPrice ?? farm.waterPriceMadM3) || 0);
  const stage = stageInfo(stages, input.growthStage || farm.growthStage);
  const kc = Number(stage.kc) || 1;
  const ghFactor = p('greenhouse_factor');
  const heatFactor = p('heatwave_et0_factor');
  const heatTemp = p('heatwave_temp_delta');
  const smResp = p('moisture_response');
  const maxPumpH = p('pump_max_hours_per_day');
  const limitH = Math.min(maxPumpH, Number(input.pumpHoursPerDay) > 0 ? Number(input.pumpHoursPerDay) : maxPumpH);

  const scenDaily = clamp(baseDaily * (1 + irrPct / 100), 0, 100000);
  const availStart = Math.max(0, Number(farm.availableWaterM3) || 0);
  const avail = availStart * (1 - availPct / 100);

  const start = input.startDate || new Date().toISOString().slice(0, 10);
  const wx = weatherWindow(weather, start, d);
  const firstTmax = wx.length ? wx[0].tmaxC : 24;

  const series = [];
  let smBase = Number(farm.soilMoisturePct) || 40;
  let smScen = smBase;
  let cumBase = 0;
  let cumScen = 0;
  let demandTotal = 0;
  let demandBaseTotal = 0;
  let hoursOverLimit = 0;

  for (let i = 0; i < d; i++) {
    const w = wx[i] || { date: start, tminC: 12, tmaxC: 24, humidityPct: 65, et0Mm: 3.2 };
    const heat = i < heatDays;
    const et0 = (Number(w.et0Mm) || 3) * (heat ? heatFactor : 1);
    const et0Base = Number(w.et0Mm) || 3;
    const demandDay = et0 * kc * ghFactor * areaHa * 10;
    const demandBaseDay = et0Base * kc * ghFactor * areaHa * 10;
    demandTotal += demandDay;
    demandBaseTotal += demandBaseDay;
    cumBase += baseDaily;
    cumScen += scenDaily;
    const dayH = scenDaily / flow;
    if (dayH > limitH + 1e-9) hoursOverLimit += 1;
    // Illustrative root-zone moisture response (percentage points per mm imbalance).
    smBase = clamp(smBase + ((baseDaily - demandBaseDay) / (areaHa * 10)) * smResp, 12, 70);
    smScen = clamp(smScen + ((scenDaily - demandDay) / (areaHa * 10)) * smResp, 12, 70);
    const temp = r1((Number(farm.greenhouseTemp) || 24) + ((Number(w.tmaxC) || 24) - firstTmax) * 0.5 + tempDelta + (heat ? heatTemp : 0));
    const hum = Math.round(clamp((Number(farm.humidityPct) || 65) + humDelta + (Number(w.humidityPct) || 65) * 0.15 - 10, 20, 98));
    series.push({
      day: i + 1,
      date: w.date,
      baselineM3: r2(baseDaily),
      scenarioM3: r2(scenDaily),
      demandM3: r2(demandDay),
      demandBaseM3: r2(demandBaseDay),
      soilMoisture: r1(smScen),
      baselineSoilMoisture: r1(smBase),
      remainingM3: r2(Math.max(0, avail - cumScen)),
      baselineRemainingM3: r2(Math.max(0, avail - cumBase)),
      tempC: temp,
      humidityPct: hum,
      et0Mm: r1(et0),
      heat: heat ? 1 : 0,
    });
  }

  const baseTotal = baseDaily * d;
  const scenTotal = scenDaily * d;
  const waterSaved = baseTotal - scenTotal;
  const waterSavedPct = baseTotal > 0 ? (waterSaved / baseTotal) * 100 : 0;
  const hoursBase = baseTotal / flow;
  const hoursScen = scenTotal / flow;
  const energyBase = kw * hoursBase;
  const energyScen = kw * hoursScen;
  const elecBase = energyBase * elecPrice;
  const elecScen = energyScen * elecPrice;
  const waterBase = baseTotal * waterPrice;
  const waterScen = scenTotal * waterPrice;
  const costBase = elecBase + waterBase;
  const costScen = elecScen + waterScen;
  const deficit = Math.max(0, scenTotal - avail);
  const remainingEnd = Math.max(0, avail - scenTotal);
  const coverage = demandTotal > 0 ? (scenTotal / demandTotal) * 100 : null;
  const daysLeft = scenDaily > 0 ? availStart / scenDaily : null;

  // Risk indicators: illustrative review flags, not validated agronomic thresholds.
  const risks = [];
  if (deficit > 0.001) {
    risks.push({ code: 'WATER_DEFICIT', label: 'Water supply deficit', level: 'high', detail: `Planned irrigation exceeds the available allocation by ${r2(deficit)} m³ over ${d} days.` });
  } else if (avail > 0 && remainingEnd / avail < 0.15) {
    risks.push({ code: 'LOW_RESERVE', label: 'Low remaining allocation', level: 'moderate', detail: `Only ${r2(remainingEnd)} m³ (${Math.round((remainingEnd / avail) * 100)}%) of the scenario allocation remains at day ${d}.` });
  } else {
    risks.push({ code: 'WATER_BALANCE', label: 'Water balance', level: 'low', detail: `${r2(remainingEnd)} m³ of the scenario allocation remains at day ${d}.` });
  }
  if (coverage != null && coverage < p('stress_ratio_threshold') * 100) {
    risks.push({ code: 'DEMAND_COVERAGE', label: 'Estimated demand coverage', level: coverage < 75 ? 'high' : 'moderate', detail: `Applied irrigation covers about ${Math.round(coverage)}% of estimated crop water demand (illustrative ETc model). Agronomic validation required.` });
  } else if (coverage != null) {
    risks.push({ code: 'DEMAND_COVERAGE', label: 'Estimated demand coverage', level: 'low', detail: `Applied irrigation covers about ${Math.round(coverage)}% of estimated crop water demand (illustrative ETc model).` });
  }
  const smEnd = smScen;
  if (smEnd < p('sm_critical')) {
    risks.push({ code: 'SOIL_MOISTURE', label: 'Projected soil moisture', level: 'high', detail: `Projected root-zone moisture ends near ${r1(smEnd)}%, below the critical review level of ${p('sm_critical')}%. Threshold is illustrative. Agronomic validation required.` });
  } else if (smEnd < p('sm_low')) {
    risks.push({ code: 'SOIL_MOISTURE', label: 'Projected soil moisture', level: 'moderate', detail: `Projected root-zone moisture ends near ${r1(smEnd)}%, below the review level of ${p('sm_low')}%. Threshold is illustrative. Agronomic validation required.` });
  } else if (smEnd > p('sm_high')) {
    risks.push({ code: 'SOIL_MOISTURE', label: 'Projected soil moisture', level: 'low', detail: `Projected root-zone moisture ends near ${r1(smEnd)}% (above the configured range of ${p('sm_low')}–${p('sm_high')}%). Check drainage and leaching with an agronomist.` });
  } else {
    risks.push({ code: 'SOIL_MOISTURE', label: 'Projected soil moisture', level: 'low', detail: `Projected root-zone moisture ends near ${r1(smEnd)}%, inside the configured range of ${p('sm_low')}–${p('sm_high')}% (illustrative).` });
  }
  const maxTemp = Math.max(...series.map((s) => s.tempC));
  if (heatDays > 0 || maxTemp > p('temp_high')) {
    risks.push({ code: 'HEAT', label: 'Heat exposure', level: heatDays > 0 && tempDelta >= 0 ? 'moderate' : maxTemp > p('temp_high') ? 'moderate' : 'low', detail: `Projected greenhouse temperature reaches ${r1(maxTemp)} °C${heatDays ? ` during the ${heatDays}-day heatwave window` : ''}. Review ventilation and irrigation timing with an agronomist.` });
  }
  if (hoursOverLimit > 0) {
    risks.push({ code: 'PUMP_CAPACITY', label: 'Pump operating limit', level: 'moderate', detail: `Daily pumping time (${r2(scenDaily / flow)} h) exceeds the configured limit of ${limitH} h on ${hoursOverLimit} day(s).` });
  }
  if (irrPct < 0) {
    risks.push({ code: 'TRADEOFF', label: 'Reduced-irrigation trade-off', level: 'moderate', detail: 'Lower irrigation reduces water and energy use, but it is not automatically an improvement. Check projected soil moisture and demand coverage before acting.' });
  }
  const reviewRequired = risks.some((x) => x.level === 'high' || x.level === 'moderate') || irrPct !== 0 || heatDays > 0 || availPct > 0;

  const uncertainties = [
    'Weather input is synthetic demonstration data for Souss-Massa, not a calibrated forecast.',
    'ET0 and crop coefficients are illustrative literature-style values and are not locally validated.',
    'Greenhouse microclimate adjustment, heatwave multipliers and root-zone moisture response are explicit illustrative assumptions.',
    'No yield, quality or disease model is implemented, so production effects are not predicted.',
    'Tariffs and pump characteristics come from the farm profile and may not match current contracts.',
  ];

  const assumptions = [
    { label: 'Baseline daily irrigation', value: `${r2(baseDaily)} m³/day`, source: 'Farm profile / input' },
    { label: 'Scenario daily irrigation', value: `${r2(scenDaily)} m³/day`, source: `Baseline × (1 ${irrPct >= 0 ? '+' : '−'} ${Math.abs(irrPct)}%)` },
    { label: 'Duration', value: `${d} days`, source: 'Input' },
    { label: 'Crop coefficient Kc', value: `${kc} (${stage.name})`, source: 'Crop stage table (illustrative)' },
    { label: 'Greenhouse adjustment', value: `${ghFactor}`, source: 'Agronomic parameter (illustrative)' },
    { label: 'Pump flow / power', value: `${flow} m³/h / ${kw} kW`, source: 'Farm profile' },
    { label: 'Tariffs', value: `${elecPrice} MAD/kWh, ${waterPrice} MAD/m³`, source: 'Resource tariffs' },
    { label: 'Available water', value: `${r2(availStart)} m³${availPct ? ` × (1 − ${availPct}%) = ${r2(avail)} m³` : ''}`, source: 'Farm water budget' },
    { label: 'Heatwave assumption', value: heatDays ? `${heatDays} day(s), ET0 × ${heatFactor}, +${heatTemp} °C (illustrative)` : 'None', source: 'Agronomic parameter (illustrative)' },
    { label: 'Model version', value: MODEL_VERSION, source: 'Model registry' },
  ];

  const trace = [
    { label: 'Baseline volume', formula: 'Volume = irrigation per day × days', sub: `${r2(baseDaily)} m³/day × ${d} days`, result: `${r2(baseTotal)} m³` },
    { label: 'Scenario volume', formula: 'Volume = baseline × (1 + change / 100)', sub: `${r2(baseDaily)} × (1 ${irrPct >= 0 ? '+' : '−'} ${Math.abs(irrPct)} / 100) × ${d} days`, result: `${r2(scenTotal)} m³` },
    { label: 'Water saved', formula: 'Saved = baseline − scenario', sub: `${r2(baseTotal)} − ${r2(scenTotal)}`, result: `${r2(waterSaved)} m³ (${r2(waterSavedPct)}%)` },
    { label: 'Estimated crop water demand', formula: 'ETc = ET0 × Kc; demand = ETc × greenhouse factor × area (ha) × 10', sub: `Σ over ${d} days of ET0 × ${kc} × ${ghFactor} × ${areaHa} ha × 10`, result: `${r2(demandTotal)} m³` },
    { label: 'Pumping hours', formula: 'Hours = volume / pump flow rate', sub: `${r2(scenTotal)} ÷ ${flow} m³/h`, result: `${r2(hoursScen)} h` },
    { label: 'Electricity consumption', formula: 'Energy = pump power × operating hours', sub: `${kw} kW × ${r2(hoursScen)} h`, result: `${r2(energyScen)} kWh` },
    { label: 'Electricity cost', formula: 'Cost = energy × tariff', sub: `${r2(energyScen)} kWh × ${elecPrice} MAD/kWh`, result: `${r2(elecScen)} MAD` },
    { label: 'Water cost', formula: 'Cost = volume × tariff', sub: `${r2(scenTotal)} m³ × ${waterPrice} MAD/m³`, result: `${r2(waterScen)} MAD` },
    { label: 'Total variable operating cost', formula: 'Total = water cost + electricity cost', sub: `${r2(waterScen)} + ${r2(elecScen)}`, result: `${r2(costScen)} MAD` },
    { label: 'Water supply deficit', formula: 'Deficit = max(0, scenario volume − available allocation)', sub: `max(0, ${r2(scenTotal)} − ${r2(avail)})`, result: `${r2(deficit)} m³` },
  ];

  return {
    modelVersion: MODEL_VERSION,
    generatedAt: new Date().toISOString(),
    input: { ...input, durationDays: d, kc, stageName: stage.name },
    baseline: {
      dailyVolumeM3: r2(baseDaily),
      totalVolumeM3: r2(baseTotal),
      pumpHours: r2(hoursBase),
      energyKwh: r2(energyBase),
      electricityCost: r2(elecBase),
      waterCost: r2(waterBase),
      totalCost: r2(costBase),
      demandTotalM3: r2(demandBaseTotal),
      soilMoistureEnd: r1(smBase),
    },
    scenario: {
      dailyVolumeM3: r2(scenDaily),
      totalVolumeM3: r2(scenTotal),
      pumpHours: r2(hoursScen),
      energyKwh: r2(energyScen),
      electricityCost: r2(elecScen),
      waterCost: r2(waterScen),
      totalCost: r2(costScen),
      demandTotalM3: r2(demandTotal),
      soilMoistureEnd: r1(smEnd),
      availableAllocationM3: r2(avail),
      remainingM3: r2(remainingEnd),
      deficitM3: r2(deficit),
      coveragePct: coverage == null ? null : r2(coverage),
      daysOfWaterLeft: daysLeft == null ? null : r1(daysLeft),
    },
    delta: {
      waterSavedM3: r2(waterSaved),
      waterSavedPct: r2(waterSavedPct),
      energySavedKwh: r2(energyBase - energyScen),
      pumpHoursDelta: r2(hoursBase - hoursScen),
      waterCostDelta: r2(waterBase - waterScen),
      electricityCostDelta: r2(elecBase - elecScen),
      totalCostDelta: r2(costBase - costScen),
      demandDeltaM3: r2(demandTotal - demandBaseTotal),
      demandDeltaPct: demandBaseTotal > 0 ? r2(((demandTotal - demandBaseTotal) / demandBaseTotal) * 100) : 0,
      soilMoistureDelta: r1(smScen - smBase),
    },
    series,
    risks,
    uncertainties,
    assumptions,
    trace,
    reviewRequired,
    hoursOverLimit,
  };
}

// Resolve preset + user overrides into a complete input snapshot.
export function resolveInput(farm, overrides = {}, presetKey = 'G') {
  const preset = PRESET_SCENARIOS.find((s) => s.key === presetKey);
  const base = defaultInput(farm);
  const p = preset && preset.key !== 'G' ? preset.input : {};
  return { ...base, ...p, ...overrides, scenarioKey: presetKey, scenarioName: preset ? preset.name : 'Custom Scenario' };
}

export function scenarioLabel(input, res) {
  if (input.scenarioKey && input.scenarioKey !== 'G') {
    const p = PRESET_SCENARIOS.find((s) => s.key === input.scenarioKey);
    if (p) return p.name;
  }
  const parts = [];
  if (input.irrigationPct) parts.push(`Irrigation ${input.irrigationPct > 0 ? '+' : ''}${input.irrigationPct}%`);
  if (input.availabilityReductionPct) parts.push(`Water −${input.availabilityReductionPct}%`);
  if (input.heatwaveDays) parts.push(`${input.heatwaveDays}-day heatwave`);
  if (input.humidityDeltaPct) parts.push(`Humidity ${input.humidityDeltaPct > 0 ? '+' : ''}${input.humidityDeltaPct}%`);
  if (input.tempDeltaC && !input.heatwaveDays) parts.push(`Temperature ${input.tempDeltaC > 0 ? '+' : ''}${input.tempDeltaC} °C`);
  return parts.length ? `Custom: ${parts.join(', ')}` : 'Current Irrigation Practice';
}

// ---- Rule-based data quality checks (not machine learning) ----
export function detectAnomalies(db) {
  const out = [];
  const now = new Date().toISOString();
  const push = (farmId, measurement, issue, severity, value, unit, source, time) =>
    out.push({ id: `ANM-${Date.now().toString(36)}-${out.length + 1}`, farmId, measurement, issue, severity, status: 'open', assignedTo: null, value, unit, source: source || 'Rule scan', detectedAt: time || now, auditHistory: [{ at: now, action: 'Detected by rule scan', by: 'system' }] });

  db.farms.forEach((f) => {
    if (!(Number(f.areaHa) > 0)) push(f.id, 'Greenhouse area', 'Invalid greenhouse area (must be > 0 ha)', 'critical', f.areaHa, 'ha', 'Farm profile');
    if (!(Number(f.pumpFlowM3h) > 0)) push(f.id, 'Pump flow rate', 'Zero or invalid pump flow rate', 'critical', f.pumpFlowM3h, 'm³/h', 'Irrigation system');
    if (Number(f.availableWaterM3) < 0) push(f.id, 'Available water', 'Impossible measurement value (negative availability)', 'critical', f.availableWaterM3, 'm³', 'Water budget');
    if (!(Number(f.greenhouseTemp) > 0) || Number(f.greenhouseTemp) > 60) push(f.id, 'Greenhouse temperature', 'Impossible temperature value', 'critical', f.greenhouseTemp, '°C', 'Growing conditions');
    if (!(Number(f.soilMoisturePct) >= 0) || Number(f.soilMoisturePct) > 100) push(f.id, 'Soil moisture', 'Impossible soil moisture value', 'high', f.soilMoisturePct, '%', 'Growing conditions');
    if (Number(f.dailyIrrigationM3) > Number(f.availableWaterM3)) push(f.id, 'Irrigation vs allocation', 'Irrigation exceeds available water for the day', 'high', f.dailyIrrigationM3, 'm³/day', 'Irrigation system');
    if (Number(f.pumpPowerKw) <= 0) push(f.id, 'Pump power', 'Zero or invalid pump power', 'medium', f.pumpPowerKw, 'kW', 'Irrigation system');
    const lastReading = (db.sensorReadings || []).filter((s) => s.farmId === f.id).map((s) => s.timestamp).sort().pop();
    if (!lastReading || (Date.now() - new Date(lastReading).getTime()) / 86400000 > 2) push(f.id, 'Sensor readings', 'Outdated or missing sensor readings', 'medium', lastReading ? lastReading.slice(0, 10) : 'none', 'date', 'Sensor gateway');
    if (!f.waterSource) push(f.id, 'Water source', 'Missing environmental / water measurement', 'low', '', '', 'Farm profile');
    if (Number(f.availableWaterM3) > 0 && Number(f.dailyIrrigationM3) / Number(f.availableWaterM3) > 0.1) push(f.id, 'Available water', 'Available water covers less than 10 irrigation days', 'low', Math.round(Number(f.availableWaterM3) / Math.max(1, Number(f.dailyIrrigationM3))), 'days', 'Water budget');
  });

  // Record-level checks.
  const seen = new Set();
  (db.irrigationRecords || []).forEach((rec) => {
    if (Number(rec.actualM3) < 0) push(rec.farmId, 'Daily irrigation record', 'Negative irrigation volume', 'critical', rec.actualM3, 'm³', `Irrigation record ${rec.date}`);
    const f = db.farms.find((x) => x.id === rec.farmId);
    if (f && Number(rec.actualM3) > Number(f.availableWaterM3) * 0.5) push(rec.farmId, 'Daily irrigation record', 'Unexpected change in water consumption (> 50% of allocation in one day)', 'high', rec.actualM3, 'm³', `Irrigation record ${rec.date}`);
    const key = `${rec.farmId}|${rec.zoneId}|${rec.date}|${rec.actualM3}`;
    if (seen.has(key)) push(rec.farmId, 'Daily irrigation record', 'Duplicate sensor record', 'low', rec.actualM3, 'm³', `Irrigation record ${rec.date}`);
    seen.add(key);
  });
  return out;
}

// ---- AgriSimu Insights: rule-based explanations over calculated results ----
export function buildInsight(questionKey, ctx) {
  const { farm, res, input, scenarios = [] } = ctx || {};
  if (!res || !farm) return { title: 'No simulation yet', blocks: [{ type: 'text', text: 'Run a simulation first. Insights only explain calculated results from the engine.' }] };
  const s = res.scenario;
  const b = res.baseline;
  const d = res.delta;
  const missing = [
    'Soil water tension or substrate drainage measurements are not available.',
    'No locally calibrated crop coefficient (Kc) or greenhouse microclimate factor is recorded.',
    'No yield or fruit-quality observations are linked to this scenario.',
    'Pump efficiency curve and real operating hours are not measured.',
  ];
  if (questionKey === 'why_demand') {
    return {
      title: 'Why has estimated water demand changed?',
      blocks: [
        { type: 'text', text: `Estimated crop water demand is ${r2(s.demandTotalM3)} m³ over ${input.durationDays} days versus ${r2(b.demandTotalM3)} m³ in the baseline (${d.demandDeltaM3 >= 0 ? '+' : ''}${r2(d.demandDeltaM3)} m³, ${d.demandDeltaPct >= 0 ? '+' : ''}${r2(d.demandDeltaPct)}%).` },
        { type: 'calc', text: 'Demand = ET0 × Kc × greenhouse factor × area (ha) × 10, summed over the days.' },
        { type: 'text', text: `The change comes from: ${input.heatwaveDays ? `heatwave days raising ET0 by the illustrative factor ×${P(null, 'heatwave_et0_factor')}; ` : ''}${input.growthStage !== farm.growthStage ? `a different crop stage (${input.growthStage} instead of ${farm.growthStage}); ` : ''}${Math.abs(Number(input.tempDeltaC) || 0) > 0 || Number(input.humidityDeltaPct) ? 'temperature or humidity inputs (these change risk flags and growing conditions, not the ET0 demand directly); ' : ''}${(Number(input.irrigationPct) || 0) !== 0 ? 'irrigation volume itself (this changes applied water, not crop demand).' : 'no demand driver was changed.'}` },
        { type: 'warn', text: 'Agronomic validation required. The demand model is illustrative and not locally calibrated.' },
      ],
    };
  }
  if (questionKey === 'least_energy') {
    const list = scenarios.length ? scenarios : [{ label: 'This scenario', res }];
    const best = [...list].sort((a, b2) => a.res.scenario.energyKwh - b2.res.scenario.energyKwh)[0];
    return {
      title: 'Which scenario consumes the least electricity?',
      blocks: [
        { type: 'text', text: `${best.label} uses the least electricity: ${r2(best.res.scenario.energyKwh)} kWh (${r2(best.res.scenario.pumpHours)} pump hours).` },
        { type: 'calc', text: 'Energy = pump power × (water volume ÷ pump flow). Less water pumped means less energy, as long as the pump and tariff values are the same.' },
        { type: 'warn', text: 'Lowest energy is not automatically the best agricultural choice. Check the demand coverage and soil moisture indicators for that scenario.' },
      ],
    };
  }
  if (questionKey === 'how_long') {
    const ratio = s.daysOfWaterLeft == null ? 'unknown' : r1(s.daysOfWaterLeft);
    return {
      title: 'How long could the current water allocation last?',
      blocks: [
        { type: 'text', text: `At ${r2(s.dailyVolumeM3)} m³/day, the available allocation of ${r2(s.availableAllocationM3)} m³ could last about ${ratio} days under this scenario.` },
        { type: 'calc', text: 'Days = available allocation ÷ daily irrigation volume. Allocation = farm allocation × (1 − availability reduction).' },
        { type: 'text', text: `After ${input.durationDays} days, the projected remaining allocation is ${r2(s.remainingM3)} m³. Weather, crop stage and real water use will change this estimate.` },
      ],
    };
  }
  if (questionKey === 'missing_info') {
    return {
      title: 'What information is missing from this simulation?',
      blocks: [
        { type: 'text', text: `Model ${MODEL_VERSION} uses synthetic weather, illustrative coefficients and farm-profile values.` },
        { type: 'list', items: missing },
        { type: 'warn', text: 'Request an agronomist review before a consequential irrigation decision.' },
      ],
    };
  }
  // Default: reduce irrigation by 10 % (or explain the current scenario).
  return {
    title: 'What happens if I reduce irrigation by 10%?',
    blocks: [
      { type: 'text', text: `For ${farm.name} (${farm.areaHa} ha), a 10% reduction lowers daily irrigation from 50 m³ to 45 m³. Over ${input.durationDays} days, that is ${r2(b.totalVolumeM3)} m³ → ${r2(s.totalVolumeM3)} m³, a potential saving of ${r2(d.waterSavedM3)} m³ (${r2(d.waterSavedPct)}%).` },
      { type: 'calc', text: 'Scenario volume = baseline volume × (1 + change / 100); saved = baseline − scenario.' },
      { type: 'text', text: `Pumping time changes by ${d.pumpHoursDelta >= 0 ? '−' : '+'}${Math.abs(r2(d.pumpHoursDelta))} h, electricity by ${d.energySavedKwh >= 0 ? '−' : '+'}${Math.abs(r2(d.energySavedKwh))} kWh and total variable cost by ${d.totalCostDelta >= 0 ? '−' : '+'}${Math.abs(r2(d.totalCostDelta))} MAD, using the farm tariffs.` },
      { type: 'text', text: `Potential benefit: less water and energy use. Potential risk: applied water covers about ${s.coveragePct == null ? 'n/a' : Math.round(s.coveragePct) + '%'} of estimated crop demand, and projected soil moisture ends near ${r1(s.soilMoistureEnd)}%. The agricultural effect of reducing irrigation depends on crop demand, growth stage and growing conditions.` },
      { type: 'warn', text: 'Agronomic validation required. This is not a recommendation to reduce irrigation.' },
    ],
  };
}
