// Branded PDF and CSV report generation for AgriSimu simulations.
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MODEL_VERSION, r2 } from './engine.js';
import { fmt, fmtDate, statusLabel } from './api.js';
import { PRESET_SCENARIOS } from './engine.js';

const C = { forest: '#102F27', green: '#347853', lime: '#B8E66B', blue: '#3298DB', sand: '#F5F2E9', terracotta: '#D97745', charcoal: '#182722', muted: '#64746B', red: '#D64545', line: '#DDE4E0' };

function drawMark(doc, x, y, s) {
  // simplified AgriSimu mark: dark rounded tile, lime droplet, leaf, blue nodes
  doc.setFillColor(C.forest); doc.roundedRect(x, y, s, s, s * 0.26, s * 0.26, 'F');
  doc.setFillColor(C.lime);
  const cx = x + s * 0.46, cy = y + s * 0.6, r = s * 0.2;
  doc.circle(cx, cy, r, 'F');
  doc.triangle(cx - r * 0.92, cy - r * 0.25, cx + r * 0.92, cy - r * 0.25, cx, cy - r * 1.95, 'F');
  doc.setFillColor(C.forest);
  doc.ellipse(cx, cy + r * 0.1, r * 0.36, r * 0.62, 'F');
  doc.setFillColor(C.blue);
  doc.circle(x + s * 0.76, y + s * 0.2, s * 0.055, 'F');
  doc.circle(x + s * 0.88, y + s * 0.32, s * 0.055, 'F');
  doc.circle(x + s * 0.76, y + s * 0.44, s * 0.055, 'F');
  doc.setDrawColor(C.blue); doc.setLineWidth(s * 0.03);
  doc.line(x + s * 0.76, y + s * 0.2, x + s * 0.88, y + s * 0.32);
  doc.line(x + s * 0.88, y + s * 0.32, x + s * 0.76, y + s * 0.44);
}

export function buildReportData(sim, farm, db) {
  const res = sim.results || {};
  const b = res.baseline || {}, s = res.scenario || {}, d = res.delta || {};
  const review = (db.agronomistReviews || []).find((r) => r.simulationId === sim.id);
  const agronomist = review ? (db.users || []).find((u) => u.id === review.agronomistId) : null;
  const inp = sim.input || res.input || {};
  return { sim, farm, res, b, s, d, review, agronomist, inp, generatedAt: new Date().toISOString() };
}

export function exportCsv(sim, farm, db) {
  const R = buildReportData(sim, farm, db);
  const rows = [
    ['Section', 'Item', 'Value', 'Unit / note'],
    ['Report', 'Farm', farm.name, `${farm.commune}, ${farm.region}`],
    ['Report', 'Simulation ID', sim.id, ''],
    ['Report', 'Simulation date', fmtDate(sim.createdAt), ''],
    ['Report', 'Scenario', sim.name, `Key ${sim.scenarioKey || 'custom'}`],
    ['Report', 'Model version', sim.modelVersion || MODEL_VERSION, ''],
    ['Report', 'Review status', statusLabel(sim.status), R.review ? `Agronomist: ${R.agronomist?.name || '—'}` : 'Not submitted for review'],
    ['Farm profile', 'Area', farm.areaHa, 'ha'],
    ['Farm profile', 'Greenhouses', farm.greenhouseCount, ''],
    ['Farm profile', 'Crop', farm.crop, farm.variety],
    ['Farm profile', 'Growth stage', R.inp.growthStage || farm.growthStage, ''],
    ['Farm profile', 'Irrigation method', farm.irrigationMethod, ''],
    ['Farm profile', 'Pump flow rate', farm.pumpFlowM3h, 'm³/h'],
    ['Farm profile', 'Pump power', farm.pumpPowerKw, 'kW'],
    ['Assumptions', 'Duration', R.inp.durationDays, 'days'],
    ['Assumptions', 'Irrigation change', R.inp.irrigationPct || 0, '%'],
    ['Assumptions', 'Availability reduction', R.inp.availabilityReductionPct || 0, '%'],
    ['Assumptions', 'Heatwave days', R.inp.heatwaveDays || 0, 'days'],
    ['Assumptions', 'Kc', R.inp.kc, `stage: ${R.inp.stageName || ''}`],
    ['Baseline', 'Daily irrigation', R.b.dailyVolumeM3, 'm³/day'],
    ['Baseline', 'Total irrigation', R.b.totalVolumeM3, 'm³'],
    ['Baseline', 'Estimated crop water demand', R.b.demandTotalM3, 'm³'],
    ['Baseline', 'Pumping hours', R.b.pumpHours, 'h'],
    ['Baseline', 'Electricity', R.b.energyKwh, 'kWh'],
    ['Baseline', 'Water cost', R.b.waterCost, 'MAD'],
    ['Baseline', 'Electricity cost', R.b.electricityCost, 'MAD'],
    ['Baseline', 'Total variable operating cost', R.b.totalCost, 'MAD'],
    ['Scenario', 'Daily irrigation', R.s.dailyVolumeM3, 'm³/day'],
    ['Scenario', 'Total irrigation', R.s.totalVolumeM3, 'm³'],
    ['Scenario', 'Estimated crop water demand', R.s.demandTotalM3, 'm³'],
    ['Scenario', 'Pumping hours', R.s.pumpHours, 'h'],
    ['Scenario', 'Electricity', R.s.energyKwh, 'kWh'],
    ['Scenario', 'Water cost', R.s.waterCost, 'MAD'],
    ['Scenario', 'Electricity cost', R.s.electricityCost, 'MAD'],
    ['Scenario', 'Total variable operating cost', R.s.totalCost, 'MAD'],
    ['Scenario', 'Available allocation', R.s.availableAllocationM3, 'm³'],
    ['Scenario', 'Remaining allocation', R.s.remainingM3, 'm³'],
    ['Scenario', 'Water supply deficit', R.s.deficitM3, 'm³'],
    ['Scenario', 'Demand coverage', R.s.coveragePct, '%'],
    ['Comparison', 'Water saved (potential)', R.d.waterSavedM3, `m³ (${R.d.waterSavedPct}%)`],
    ['Comparison', 'Energy saved (potential)', R.d.energySavedKwh, 'kWh'],
    ['Comparison', 'Cost difference (potential)', R.d.totalCostDelta, 'MAD'],
    ['Comparison', 'Estimated demand change', R.d.demandDeltaM3, `m³ (${R.d.demandDeltaPct}%)`],
    ['Comparison', 'Projected soil moisture end', R.s.soilMoistureEnd, '% (illustrative)'],
  ];
  (R.res.risks || []).forEach((rk) => rows.push(['Risk indicator', rk.label, rk.level, rk.detail.replace(/,/g, ';')]));
  (R.res.assumptions || []).forEach((a) => rows.push(['Assumption', a.label, String(a.value).replace(/,/g, ';'), `${a.source}`]));
  (R.res.uncertainties || []).forEach((u) => rows.push(['Limitation', 'Uncertainty', u.replace(/,/g, ';'), '']));
  if (R.review) {
    rows.push(['Agronomic review', 'Status', statusLabel(R.review.status), `Review date: ${R.review.reviewDate || 'pending'}`]);
    rows.push(['Agronomic review', 'Comments', String(R.review.comments || '').replace(/,/g, ';'), R.agronomist?.name || '']);
  } else rows.push(['Agronomic review', 'Status', 'Not submitted', '']);
  rows.push(['Decision note', 'Note', 'Simulated, estimated and measured values are labelled separately. Simulated results are not scientifically validated advice and require agronomic review before consequential decisions.', '']);
  const csv = rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(',')).join('\n');
  return { csv, filename: `AgriSimu_${farm.id}_${sim.id}.csv` };
}

export function buildPdf(sim, farm, db) {
  const R = buildReportData(sim, farm, db);
  const { b, s, d, res, review, agronomist, inp } = R;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297;

  // ---------- Cover ----------
  doc.setFillColor(C.forest); doc.rect(0, 0, W, H, 'F');
  doc.setFillColor(C.green); doc.circle(178, 34, 46, 'F');
  doc.setFillColor(C.green); doc.circle(18, 262, 62, 'F');
  doc.setFillColor(C.lime); doc.rect(0, 0, 4, H, 'F');
  drawMark(doc, 18, 22, 16);
  doc.setTextColor('#FFFFFF'); doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text('AgriSimu', 39, 30.5);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(C.lime); doc.text('SIMULATE BEFORE YOU FARM.', 39, 36);

  doc.setDrawColor(184, 230, 107); doc.setLineWidth(0.5); doc.line(18, 66, 192, 66);
  doc.setTextColor('#B8E66B'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('SIMULATION REPORT', 18, 80);
  doc.setTextColor('#FFFFFF'); doc.setFont('helvetica', 'bold'); doc.setFontSize(30);
  const titleLines = doc.splitTextToSize(sim.name || 'Scenario', 170);
  doc.text(titleLines.slice(0, 3), 18, 96);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(14); doc.setTextColor('#DCE9E2');
  doc.text(farm.name, 18, 96 + titleLines.length * 12 + 4);
  doc.setFontSize(10.5); doc.setTextColor('#A9C2B7');
  doc.text(`${farm.commune}, ${farm.region}, ${farm.country}  ·  ${farm.areaHa} ha  ·  ${farm.crop}`, 18, 96 + titleLines.length * 12 + 12);

  const facts = [
    ['Report ID', `REP-${sim.id}`],
    ['Simulation ID', sim.id],
    ['Simulation date', fmtDate(sim.createdAt)],
    ['Scenario duration', `${inp.durationDays || sim.durationDays} days`],
    ['Model version', sim.modelVersion || MODEL_VERSION],
    ['Review status', statusLabel(sim.status)],
    ['Generated', fmtDate(R.generatedAt)],
  ];
  let fy = 196;
  facts.forEach(([k, v]) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor('#8FAEA0'); doc.text(k.toUpperCase(), 18, fy);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor('#FFFFFF'); doc.text(String(v), 82, fy);
    fy += 8;
  });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); doc.setTextColor('#9DB7AB');
  doc.text('Prototype report. Demonstration data and illustrative assumptions only.', 18, 276);
  doc.text('Not scientifically validated agricultural advice. Agronomic review required before consequential decisions.', 18, 281);
  doc.text(`Model ${MODEL_VERSION}  ·  AgriSimu  ·  Africa/Casablanca`, 18, 286);

  // ---------- Page 2+ content ----------
  const content = (title) => {
    doc.addPage();
    doc.setFillColor(C.forest); doc.rect(0, 0, W, 18, 'F');
    drawMark(doc, 14, 4, 9.5);
    doc.setTextColor('#FFFFFF'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.text('AgriSimu', 26, 10.6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor('#B8E66B'); doc.text(`${farm.name} · ${sim.id} · ${fmtDate(R.generatedAt)}`, W - 14, 10.6, { align: 'right' });
    doc.setTextColor(C.forest); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(title, 14, 29);
    return 35;
  };
  const para = (text, y, size = 9.2, color = C.charcoal) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(color);
    const lines = doc.splitTextToSize(text, 182);
    doc.text(lines, 14, y);
    return y + lines.length * (size * 0.45) + 3;
  };
  const head = (text, y) => {
    doc.setFillColor(C.sand); doc.rect(14, y - 5, 182, 8.5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(C.forest); doc.text(text, 17, y + 0.8);
    return y + 9;
  };
  const tbl = (body, startY, opts = {}) => {
    autoTable(doc, {
      startY, margin: { left: 14, right: 14 }, body, theme: 'plain',
      styles: { fontSize: 8.6, cellPadding: 1.7, textColor: C.charcoal, lineColor: C.line, lineWidth: 0.1, overflow: 'linebreak' },
      columnStyles: { 0: { cellWidth: opts.w0 || 78, textColor: C.muted }, 1: { cellWidth: opts.w1 || 48, fontStyle: 'bold' }, 2: { cellWidth: 56, textColor: C.muted, fontSize: 7.8 } },
      alternateRowStyles: { fillColor: [248, 250, 249] },
      didParseCell: (data) => { if (data.column.index === 1 && opts.risk && ['high', 'moderate', 'low'].includes(body[data.row.index]?.[1])) { data.cell.styles.textColor = body[data.row.index][1] === 'high' ? C.red : body[data.row.index][1] === 'moderate' ? C.terracotta : C.green; } },
    });
    return doc.lastAutoTable.finalY + 7;
  };
  const pageBreakIf = (y, need = 40) => { if (y + need > H - 16) { doc.addPage(); return 22; } return y; };

  // 1. Page 2 — summary + farm profile
  let y = content('1. Farm profile and scenario');
  doc.setFillColor(C.sand); doc.roundedRect(14, y, 182, 30, 3, 3, 'F');
  const cards = [
    ['Baseline water', `${fmt(b.totalVolumeM3, 1)} m³`, `≈ ${fmt(b.dailyVolumeM3, 1)} m³/day`],
    ['Scenario water', `${fmt(s.totalVolumeM3, 1)} m³`, `≈ ${fmt(s.dailyVolumeM3, 1)} m³/day`],
    ['Potential saving', `${fmt(d.waterSavedM3, 1)} m³`, `${fmt(d.waterSavedPct, 1)}% vs baseline`],
    ['Cost difference', `${fmt(d.totalCostDelta, 1)} MAD`, d.totalCostDelta >= 0 ? 'lower estimated cost' : 'higher estimated cost'],
  ];
  cards.forEach((c, i) => {
    const x = 19 + i * 44.5;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(C.muted); doc.text(c[0].toUpperCase(), x, y + 8);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(C.forest); doc.text(c[1], x, y + 17);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(C.muted); doc.text(c[2], x, y + 24);
  });
  y += 38;
  y = tbl([
    ['Farm', farm.name, `${farm.commune}, ${farm.region}`],
    ['Farm manager', farm.farmerName, 'Demo profile'],
    ['Total greenhouse area', `${farm.areaHa} ha`, `${farm.greenhouseCount} greenhouses`],
    ['Crop and variety', farm.crop, farm.variety],
    ['Growth stage (baseline)', farm.growthStage, 'Entered in farm profile'],
    ['Irrigation method', farm.irrigationMethod, `${farm.frequencyPerDay} cycles/day`],
    ['Available water allocation', `${fmt(farm.availableWaterM3, 1)} m³`, 'Farm water budget (demo)'],
    ['Pump flow / power', `${farm.pumpFlowM3h} m³/h · ${farm.pumpPowerKw} kW`, 'Farm profile'],
    ['Tariffs', `${inp.electricityPrice ?? farm.electricityPriceMadKwh} MAD/kWh`, `${inp.waterPrice ?? farm.waterPriceMadM3} MAD/m³`],
    ['Data origin', 'Synthetic demonstration data', 'Not a real farm record'],
  ], y);
  y = pageBreakIf(y, 55);
  y = head('Baseline and modified conditions', y);
  const rowsCond = (R.res.assumptions || []).map((a) => [a.label, String(a.value), a.source]);
  y = tbl(rowsCond, y, { w0: 70, w1: 52, w2: 60 });

  // 2. Comparison
  y = pageBreakIf(y, 70);
  if (y < 30) y = content('2. Water, energy and cost comparison');
  else { y = head('2. Water, energy and cost comparison', y); }
  y = tbl([
    ['Daily irrigation', `${fmt(b.dailyVolumeM3, 2)} m³/day`, `${fmt(s.dailyVolumeM3, 2)} m³/day`],
    [`Total irrigation (${inp.durationDays || sim.durationDays} days)`, `${fmt(b.totalVolumeM3, 2)} m³`, `${fmt(s.totalVolumeM3, 2)} m³`],
    ['Estimated crop water demand', `${fmt(b.demandTotalM3, 2)} m³`, `${fmt(s.demandTotalM3, 2)} m³`],
    ['Demand coverage (illustrative)', '—', s.coveragePct == null ? '—' : `${s.coveragePct}%`],
    ['Pumping hours', `${fmt(b.pumpHours, 2)} h`, `${fmt(s.pumpHours, 2)} h`],
    ['Electricity consumption', `${fmt(b.energyKwh, 2)} kWh`, `${fmt(s.energyKwh, 2)} kWh`],
    ['Water cost', `${fmt(b.waterCost, 2)} MAD`, `${fmt(s.waterCost, 2)} MAD`],
    ['Electricity cost', `${fmt(b.electricityCost, 2)} MAD`, `${fmt(s.electricityCost, 2)} MAD`],
    ['Total variable operating cost', `${fmt(b.totalCost, 2)} MAD`, `${fmt(s.totalCost, 2)} MAD`],
    ['Remaining allocation at end', `${fmt(res.series?.[res.series.length - 1]?.baselineRemainingM3, 2)} m³`, `${fmt(s.remainingM3, 2)} m³`],
    ['Water supply deficit', '—', `${fmt(s.deficitM3, 2)} m³`],
    ['Projected root-zone moisture (end, illustrative)', `${fmt(b.soilMoistureEnd, 1)}%`, `${fmt(s.soilMoistureEnd, 1)}%`],
  ], y, { w0: 72, w1: 55, w2: 55 });

  // 3. Risks
  y = pageBreakIf(y, 55);
  if (y < 30) y = content('3. Risk indicators, data quality and review');
  else y = head('3. Risk indicators, data quality and review', y);
  y = para('Rule-based review flags from illustrative, configurable thresholds. They are not validated crop-stress thresholds.', y, 8.4, C.muted);
  y = tbl((res.risks || []).map((rk) => [rk.label, rk.level, rk.detail]), y, { w0: 56, w1: 24, w2: 102, risk: true });
  y = pageBreakIf(y, 50);
  y = head('Data quality assessment', y);
  y = para(`Farm profile completeness: complete. Weather data: synthetic demonstration dataset. Sensor data: latest readings are stored with source and time; data-quality anomalies are handled in the platform. Input snapshot, model version and calculation trace are stored with this simulation so the result can be reproduced.`, y, 8.8);
  y = pageBreakIf(y, 52);
  y = head('Agronomic review', y);
  if (review) {
    y = tbl([
      ['Review ID', review.id, `Status: ${statusLabel(review.status)}`],
      ['Agronomist', agronomist?.name || review.agronomistId, `Review date: ${review.reviewDate || 'pending'}`],
      ['Model version reviewed', review.modelVersion, 'Input snapshot stored'],
      ['Comments', review.comments || '—', ''],
      ['Supporting observations', review.observations || '—', ''],
    ], y, { w0: 46, w1: 82, w2: 54 });
  } else {
    y = para('This simulation has not been submitted for agronomic review. Request a review from the simulator before using the result for a consequential irrigation decision.', y, 9, C.muted);
  }
  if (sim.status === 'validated') y = para('Validation applies only to the specified conditions and input snapshot recorded with this report.', y, 8.4, C.muted);

  // 4. Limitations + decision notes + method
  y = pageBreakIf(y, 70);
  if (y < 30) y = content('4. Limitations, decision notes and calculation method');
  else y = head('4. Limitations, decision notes and calculation method', y);
  (res.uncertainties || []).forEach((u) => {
    y = pageBreakIf(y, 14);
    doc.setFillColor(C.terracotta); doc.circle(16, y - 1.2, 0.9, 'F');
    y = para(u, y, 8.6) + 0.5;
  });
  y += 2;
  y = head('Decision notes', y);
  y = para(sim.notes || 'No decision note was added to this simulation.', y, 9);
  y = para('Measured values (sensor or field readings), manually entered values, estimated values (agronomic model) and simulated values (scenario projection) are kept distinct in this report. Water savings and cost differences are projections, not measured savings.', y, 8.6, C.muted);
  y = pageBreakIf(y, 60);
  y = head('How was this calculated?', y);
  y = tbl((res.trace || []).map((tr) => [tr.label, tr.result, `${tr.formula} — ${tr.sub}`]), y, { w0: 44, w1: 40, w2: 98 });
  y = para('Agronomic validation required. This prototype does not predict yield, quality or disease. It does not control irrigation equipment. A reduction in irrigation is not automatically an improvement.', y, 8.4, C.red);

  // footers
  const pages = doc.getNumberOfPages();
  for (let i = 2; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(C.line); doc.setLineWidth(0.2); doc.line(14, H - 11, W - 14, H - 11);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.4); doc.setTextColor(C.muted);
    doc.text(`AgriSimu · Simulation report ${sim.id} · ${MODEL_VERSION} · Prototype — not validated advice`, 14, H - 7);
    doc.text(`${i} / ${pages}`, W - 14, H - 7, { align: 'right' });
  }
  return { doc, filename: `AgriSimu_Report_${farm.id}_${sim.id}.pdf` };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
}

export function downloadPdf(sim, farm, db) {
  const { doc, filename } = buildPdf(sim, farm, db);
  doc.save(filename);
  return filename;
}

export function downloadCsv(sim, farm, db) {
  const { csv, filename } = exportCsv(sim, farm, db);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
  return filename;
}

export const SCENARIO_KEYS = PRESET_SCENARIOS.map((p) => ({ key: p.key, name: p.name }));
