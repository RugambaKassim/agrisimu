import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal, Ruler, Database, Gauge, ShieldAlert, ScrollText, RefreshCw, Save, Plus, CheckCircle2, AlertTriangle, BadgeCheck, FlaskConical, Info, Play } from 'lucide-react';
import { useApp } from '../../store/AppContext.jsx';
import { Card, KPI, Badge, SourceTag, Notice, EmptyState, Modal, Field, Tabs } from '../../components/UI.jsx';
import { computeZoneView, RISK_FILL } from '../../components/DigitalTwin.jsx';
import { detectAnomalies, MODEL_VERSION, DEFAULT_PARAMS, PRESET_SCENARIOS, r2 } from '../../lib/engine.js';
import { fmt, fmtDate, fmtDateTime, statusLabel, uid, logAudit, notify, canAccessFarm } from '../../lib/api.js';

const sevTone = { critical: 'red', high: 'orange', medium: 'orange', low: 'grey' };
const anTone = (st) => (st === 'resolved' ? 'green' : st === 'dismissed' ? 'grey' : st === 'investigating' ? 'blue' : 'orange');

/* ---------- Model configuration ---------- */
export function ModelConfig() {
  const { db, act, user, pushToast } = useApp();
  const cfg = (db.meta && db.meta.platform) || {};
  const [form, setForm] = useState({ defaultDurationDays: cfg.defaultDurationDays || 7, maxDurationDays: cfg.maxDurationDays || 30, reviewBeforeAction: cfg.reviewBeforeAction !== false, aiLayerEnabled: false, allowFarmerSubmission: cfg.allowFarmerSubmission !== false });
  const active = (db.modelVersions || []).find((m) => m.status === 'active');
  const save = (e) => {
    e.preventDefault();
    act((dbx, u) => {
      dbx.meta.platform = { ...(dbx.meta.platform || {}), ...form, aiLayerEnabled: false, updatedAt: new Date().toISOString() };
      logAudit(dbx, u, 'Updated model configuration', 'platform', 'model-config', JSON.stringify(form));
    });
    pushToast('Model configuration saved.');
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Model Configuration</h1><p>Active calculation model, demonstration engine constants and platform behaviour.</p></div><div className="page-actions"><Badge tone="sand">Engine {MODEL_VERSION}</Badge></div></div>
      <div className="grid-3">
        <Card title="Active model" subtitle={active ? active.name : 'Not registered'} right={<Badge tone="green">{active ? active.status : 'missing'}</Badge>}>
          <p className="small">{active ? active.description : 'No active model version.'}</p>
          <ul className="eq-list">{(active ? active.equations : []).map((e) => <li key={e}><code>{e}</code></li>)}</ul>
          <p className="muted small">Approved by: {active && active.approvedBy ? (db.users.find((u) => u.id === active.approvedBy) || {}).name || active.approvedBy : 'nobody yet — illustrative prototype engine'}.</p>
          <Notice tone="orange"><AlertTriangle size={15} /> The active model is an illustrative, deterministic prototype. It is not scientifically validated.</Notice>
        </Card>
        <Card title="Engine constants" subtitle="Fixed in code for every simulation (reproducible)">
          <ul className="cond-list">
            <li><span>ETc formula</span><strong>ET0 × Kc</strong></li>
            <li><span>Water per mm per ha</span><strong>10 m³</strong></li>
            <li><span>Pumping hours</span><strong>volume ÷ pump flow</strong></li>
            <li><span>Energy</span><strong>pump power × hours</strong></li>
            <li><span>Operating cost</span><strong>water + electricity</strong></li>
            <li><span>Heatwave ET0 multiplier</span><strong>× {DEFAULT_PARAMS.heatwave_et0_factor} (illustrative)</strong></li>
            <li><span>Greenhouse factor</span><strong>{DEFAULT_PARAMS.greenhouse_factor} (illustrative)</strong></li>
          </ul>
          <p className="muted small">Predefined scenarios: {PRESET_SCENARIOS.map((p) => p.key).join(', ')}. Each saved simulation stores its input snapshot and model version.</p>
        </Card>
        <Card title="Platform behaviour" subtitle="Applied to farmer and agronomist workspaces">
          <form onSubmit={save}>
            <div className="form-row">
              <Field label="Default simulation duration"><select value={form.defaultDurationDays} onChange={(e) => setForm((s) => ({ ...s, defaultDurationDays: Number(e.target.value) }))}>{[1, 7, 14, 30].map((n) => <option key={n} value={n}>{n} days</option>)}</select></Field>
              <Field label="Maximum duration"><select value={form.maxDurationDays} onChange={(e) => setForm((s) => ({ ...s, maxDurationDays: Number(e.target.value) }))}>{[7, 14, 30].map((n) => <option key={n} value={n}>{n} days</option>)}</select></Field>
            </div>
            <label className="switch-row"><input type="checkbox" checked={form.allowFarmerSubmission} onChange={(e) => setForm((s) => ({ ...s, allowFarmerSubmission: e.target.checked }))} /><span>Allow farmers to submit scenarios for review</span></label>
            <label className="switch-row"><input type="checkbox" checked={form.reviewBeforeAction} onChange={(e) => setForm((s) => ({ ...s, reviewBeforeAction: e.target.checked }))} /><span>Show the agronomic-review reminder before consequential actions</span></label>
            <label className="switch-row disabled"><input type="checkbox" checked={false} readOnly /><span>Optional AI explanation layer — not configured in this prototype</span></label>
            <button type="submit" className="btn btn-green"><Save size={15} /> Save configuration</button>
          </form>
          <p className="muted small">Default duration in the simulator is 7 days; the AI layer is disabled and no external service is called. AI text can never override calculations.</p>
        </Card>
      </div>
    </div>
  );
}

/* ---------- Agronomic parameters (admin edit) ---------- */
export function AdminParameters() {
  const { db, act, user, pushToast } = useApp();
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState({ value: '', description: '' });
  const open = (p) => { setEdit(p); setForm({ value: p.value, description: p.description }); };
  const save = () => {
    if (!Number.isFinite(Number(form.value))) { pushToast('Value must be a number.', 'info'); return; }
    act((dbx, u) => {
      const p = dbx.agronomicParameters.find((x) => x.key === edit.key);
      const old = p.value;
      p.value = Number(form.value); p.description = form.description.trim() || p.description; p.updatedAt = new Date().toISOString(); p.updatedBy = u.id;
      dbx.users.filter((x) => x.role === 'agronomist').forEach((ag) => notify(dbx, ag.id, 'agronomist', 'Agronomic parameter updated', `${p.label}: ${old} → ${p.value} ${p.unit} (administrator).`, 'model', '/agronomist/parameters'));
      logAudit(dbx, u, 'Updated agronomic parameter', 'agronomicParameter', p.id, `${p.key}: ${old} → ${p.value}. Applies to future simulations.`);
    });
    pushToast('Parameter updated. New simulations use the new value; saved simulations keep their snapshot.');
    setEdit(null);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Agronomic Parameters</h1><p>Illustrative model and risk thresholds. Changes apply to future simulations only; saved results are not rewritten.</p></div></div>
      <Notice tone="orange"><Info size={15} /><strong>These are not validated agronomic thresholds.</strong> Change them only with documented agronomic justification and record the reason.</Notice>
      <Card pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Parameter</th><th>Key</th><th>Value</th><th>Unit</th><th>Description</th><th>Version</th><th>Updated</th><th>Updated by</th><th></th></tr></thead>
            <tbody>{db.agronomicParameters.map((p) => (
              <tr key={p.id}><td><strong>{p.label}</strong></td><td><code>{p.key}</code></td><td><strong>{p.value}</strong></td><td>{p.unit}</td><td className="cell-sum">{p.description}</td><td>{p.version}</td><td>{fmtDate(p.updatedAt)}</td><td>{(db.users.find((u) => u.id === p.updatedBy) || {}).name || '—'}</td><td><button className="btn btn-outline btn-sm" onClick={() => open(p)}>Edit</button></td></tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `Edit — ${edit.label}` : ''} subtitle={edit ? `Key ${edit.key} · unit ${edit.unit} · version ${edit.version}` : ''}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-green" onClick={save}><Save size={14} /> Save parameter</button></div>}>
        <Field label={`Value (${edit ? edit.unit : ''})`}><input type="number" step="any" value={form.value} onChange={(e) => setForm((s) => ({ ...s, value: e.target.value }))} /></Field>
        <Field label="Description"><textarea rows="3" value={form.description} onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))} /></Field>
        <Notice tone="orange">Agronomic validation required. Changing a threshold changes which zones and scenarios are flagged for review.</Notice>
      </Modal>
    </div>
  );
}

/* ---------- Model versions ---------- */
export function ModelVersions() {
  const { db, act, user, pushToast } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ version: '', name: '', description: '', equations: '' });
  const add = () => {
    if (!form.version.trim() || !form.name.trim()) { pushToast('Enter a version identifier and a name.', 'info'); return; }
    act((dbx, u) => {
      dbx.modelVersions.unshift({ id: uid('MV'), version: form.version.trim(), name: form.name.trim(), status: 'draft', description: form.description.trim() || 'Draft model version awaiting agronomic review.', equations: form.equations.split('\n').map((l) => l.trim()).filter(Boolean), createdAt: new Date().toISOString(), approvedBy: null });
      logAudit(dbx, u, 'Created draft model version', 'modelVersion', form.version.trim(), form.name.trim());
    });
    pushToast('Draft model version created. It is not used by simulations until approved.');
    setAddOpen(false); setForm({ version: '', name: '', description: '', equations: '' });
  };
  const approve = (m) => {
    act((dbx, u) => {
      const x = dbx.modelVersions.find((q) => q.id === m.id);
      x.status = 'approved_for_conditions'; x.approvedBy = u.id; x.approvedAt = new Date().toISOString();
      logAudit(dbx, u, 'Approved draft model version for specified conditions', 'modelVersion', x.id, `${x.version} — ${x.name}. Note: prototype engine ${MODEL_VERSION} still runs simulations; approval is a governance record only.`);
    });
    pushToast(`${m.version} marked approved for specified conditions. The prototype engine (${MODEL_VERSION}) is unchanged.`);
  };
  const archive = (m) => {
    act((dbx, u) => { const x = dbx.modelVersions.find((q) => q.id === m.id); x.status = 'archived'; logAudit(dbx, u, 'Archived model version', 'modelVersion', x.id, x.version); });
    pushToast(`${m.version} archived.`);
  };
  const tone = (s) => (s === 'active' ? 'green' : s === 'draft' ? 'orange' : s === 'approved_for_conditions' ? 'blue' : 'grey');
  return (
    <div className="page">
      <div className="page-head"><div><h1>Model Versions</h1><p>Registry of calculation model versions. Each simulation stores the model version and input snapshot used to produce it.</p></div><div className="page-actions"><button className="btn btn-green" onClick={() => setAddOpen(true)}><Plus size={15} /> New draft version</button></div></div>
      <Notice tone="sand"><Info size={15} /> The deterministic prototype engine runs <strong>{MODEL_VERSION}</strong>. Draft versions (for example a local Kc calibration) are stored for agronomic review and are <strong>never</strong> used by simulations until they are implemented and validated. Approval here records a governance decision for specified conditions only.</Notice>
      <div className="cards-2">
        {db.modelVersions.map((m) => (
          <Card key={m.id} title={m.version} subtitle={m.name} right={<Badge tone={tone(m.status)}>{m.status.replace(/_/g, ' ')}</Badge>}>
            <p className="small">{m.description}</p>
            <ul className="eq-list">{m.equations.map((e) => <li key={e}><code>{e}</code></li>)}</ul>
            <div className="mv-foot">
              <small className="muted">Created {fmtDate(m.createdAt)} · {m.approvedBy ? `approved by ${(db.users.find((u) => u.id === m.approvedBy) || {}).name || m.approvedBy}${m.approvedAt ? ` on ${fmtDate(m.approvedAt)}` : ''}` : 'not validated by an agronomist'}</small>
              <div className="row-actions">
                {m.status === 'draft' && <button className="btn btn-green btn-sm" onClick={() => approve(m)}><CheckCircle2 size={14} /> Approve for specified conditions</button>}
                {m.status !== 'archived' && m.status !== 'active' && <button className="btn btn-outline btn-sm" onClick={() => archive(m)}>Archive</button>}
                {m.status === 'archived' && <button className="btn btn-outline btn-sm" onClick={() => { act((dbx, u) => { const x = dbx.modelVersions.find((q) => q.id === m.id); x.status = 'draft'; logAudit(dbx, u, 'Restored model version to draft', 'modelVersion', x.id, x.version); }); pushToast(`${m.version} restored to draft.`); }}>Restore to draft</button>}
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="New draft model version" subtitle="Stored for review. Not used by the simulation engine."
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setAddOpen(false)}>Cancel</button><button className="btn btn-green" onClick={add}><Save size={14} /> Create draft</button></div>}>
        <div className="form-row">
          <Field label="Version identifier *"><input value={form.version} onChange={(e) => setForm((s) => ({ ...s, version: e.target.value }))} placeholder="e.g. AS-WR-1.2.0-draft" /></Field>
          <Field label="Name *"><input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} placeholder="e.g. Souss heatwave calibration (draft)" /></Field>
        </div>
        <Field label="Description"><textarea rows="2" value={form.description} onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))} /></Field>
        <Field label="Equations / changes (one per line)"><textarea rows="3" value={form.equations} onChange={(e) => setForm((s) => ({ ...s, equations: e.target.value }))} placeholder="Proposed equation or coefficient change" /></Field>
      </Modal>
    </div>
  );
}

/* ---------- Data quality ---------- */
export function DataQuality() {
  const { db, act, user, pushToast } = useApp();
  const scanRes = useMemo(() => detectAnomalies(db), [db]);
  const existing = new Set(db.anomalies.map((a) => `${a.farmId}|${a.issue}`));
  const fresh = scanRes.filter((a) => !existing.has(`${a.farmId}|${a.issue}`));
  const anomalies = db.anomalies || [];
  const open = anomalies.filter((a) => ['open', 'investigating'].includes(a.status));
  const stale = (db.sensorReadings || []).length ? Math.max(...db.sensorReadings.map((s) => (Date.now() - new Date(s.timestamp).getTime()) / 3600000)) : 0;
  const negRecords = (db.irrigationRecords || []).filter((r) => Number(r.actualM3) < 0).length;
  const runScan = () => {
    act((dbx, u) => {
      const have = new Set(dbx.anomalies.map((a) => `${a.farmId}|${a.issue}`));
      const found = detectAnomalies(dbx).filter((a) => !have.has(`${a.farmId}|${a.issue}`));
      const year = new Date().getFullYear();
      found.forEach((a, i) => {
        const num = dbx.anomalies.length + i + 1;
        a.id = `ANM-${year}-${String(num).padStart(4, '0')}`;
        a.detectedAt = new Date().toISOString();
        a.auditHistory = [{ at: a.detectedAt, action: 'Detected by administrator rule scan', by: u.id }];
        dbx.anomalies.unshift(a);
        const f = dbx.farms.find((x) => x.id === a.farmId);
        if (f && f.agronomistId) notify(dbx, f.agronomistId, 'agronomist', 'New anomaly detected', `${a.id} · ${f.name}: ${a.issue}`, 'alert', '/agronomist/risks');
      });
      logAudit(dbx, u, 'Ran data-quality rule scan', 'anomaly', 'scan', `Rules evaluated: ${detectAnomalies(dbx).length}; new anomalies added: ${found.length}.`);
      pushToast(found.length ? `${found.length} new anomaly(ies) recorded.` : 'Scan complete: no new anomaly. All detected issues are already recorded.');
    });
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Data Quality</h1><p>Rule-based checks on records, readings and measurement consistency. Deterministic — no machine learning.</p></div><div className="page-actions"><button className="btn btn-green" onClick={runScan}><Play size={15} /> Run rule scan</button></div></div>
      <div className="kpi-grid kpi-grid-4">
        <KPI label="Anomalies recorded" value={anomalies.length} icon={Gauge} hint={`${open.length} open or under investigation`} tone={open.length ? 'orange' : 'green'} />
        <KPI label="New issues found by scan" value={fresh.length} icon={RefreshCw} hint="Not yet recorded as anomalies" tone={fresh.length ? 'orange' : 'default'} />
        <KPI label="Invalid irrigation records" value={negRecords} icon={AlertTriangle} hint="Negative volumes — excluded from charts and totals" tone={negRecords ? 'red' : 'green'} />
        <KPI label="Oldest sensor update" value={fmt(stale, 0)} unit="hours" icon={Gauge} hint="Threshold for missing readings: 24 h" tone={stale > 24 ? 'orange' : 'green'} />
      </div>
      <div className="grid-2">
        <Card title={`Rule engine result (${scanRes.length} open findings on current data)`} subtitle="A finding creates an anomaly unless the same farm + issue is already recorded" pad={false}>
          <div className="tbl-wrap tbl-scroll">
            <table className="tbl">
              <thead><tr><th>Farm</th><th>Measurement</th><th>Issue</th><th>Severity</th><th>Value</th><th>Recorded?</th></tr></thead>
              <tbody>{scanRes.map((a, i) => <tr key={i}><td>{(db.farms.find((f) => f.id === a.farmId) || {}).name || a.farmId}</td><td>{a.measurement}</td><td>{a.issue}</td><td><Badge tone={sevTone[a.severity]}>{a.severity}</Badge></td><td>{a.value != null && a.value !== '' ? `${a.value} ${a.unit || ''}` : '—'}</td><td>{existing.has(`${a.farmId}|${a.issue}`) ? <Badge tone="green">Recorded</Badge> : <Badge tone="orange">New</Badge>}</td></tr>)}</tbody>
            </table>
          </div>
        </Card>
        <Card title="Rules implemented" subtitle="Each rule is documented and testable">
          <ul className="bullet-list">
            <li><strong>Negative irrigation volume</strong> — critical. Any record with actual volume &lt; 0.</li>
            <li><strong>Invalid greenhouse area</strong> — critical when area ≤ 0 ha; high when zone areas do not match the farm area.</li>
            <li><strong>Impossible measurement values</strong> — soil moisture outside 0–100%, temperature outside 0–60 °C, negative allocation.</li>
            <li><strong>Zero or invalid pump flow / power</strong> — critical for flow ≤ 0, medium for power ≤ 0.</li>
            <li><strong>Duplicate sensor records</strong> — low. Same farm, zone, date and volume. Excluded from calculations.</li>
            <li><strong>Missing / outdated measurements</strong> — medium when the latest reading is older than 24–48 h or absent.</li>
            <li><strong>Unexpected consumption change</strong> — high when one day exceeds 50% of allocation or differs by more than 25% from the average.</li>
            <li><strong>Irrigation exceeding available water</strong> — high when daily irrigation &gt; allocation.</li>
            <li><strong>Inconsistent units</strong> — volumes recorded in m³, flows in m³/h, power in kW, tariffs in MAD/m³ and MAD/kWh; the rule scan flags values outside plausible ranges.</li>
          </ul>
        </Card>
      </div>
      <Card title="Status by severity" pad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Severity</th><th>Open</th><th>Investigating</th><th>Resolved</th><th>Dismissed</th><th>Total</th></tr></thead>
            <tbody>{['critical', 'high', 'medium', 'low'].map((sev) => {
              const rows = anomalies.filter((a) => a.severity === sev);
              return <tr key={sev}><td><Badge tone={sevTone[sev]}>{sev}</Badge></td><td>{rows.filter((a) => a.status === 'open').length}</td><td>{rows.filter((a) => a.status === 'investigating').length}</td><td>{rows.filter((a) => a.status === 'resolved').length}</td><td>{rows.filter((a) => a.status === 'dismissed').length}</td><td><strong>{rows.length}</strong></td></tr>;
            })}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ---------- Anomalies (admin) ---------- */
export function AnomaliesAdmin({ initialFilter = 'open' }) {
  const { db, act, user, pushToast } = useApp();
  const [tab, setTab] = useState(initialFilter);
  const [action, setAction] = useState(null);
  const [status, setStatus] = useState('investigating');
  const [note, setNote] = useState('');
  const [assignee, setAssignee] = useState('');
  const all = [...(db.anomalies || [])].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  const list = all.filter((a) => tab === 'all' || (tab === 'open' ? ['open', 'investigating'].includes(a.status) : a.status === tab));
  const count = (fn) => all.filter(fn).length;
  const openAct = (a) => { setAction(a); setStatus(a.status === 'open' ? 'investigating' : a.status === 'investigating' ? 'resolved' : a.status); setNote(''); setAssignee(a.assignedTo || ''); };
  const apply = () => {
    if (!note.trim()) { pushToast('Add an investigation note for the audit history.', 'info'); return; }
    const now = new Date().toISOString();
    act((dbx, u) => {
      const a = dbx.anomalies.find((x) => x.id === action.id);
      a.status = status; a.assignedTo = assignee || a.assignedTo || u.id;
      if (['resolved', 'dismissed'].includes(status)) a.resolvedAt = now; else a.resolvedAt = null;
      a.auditHistory = [...(a.auditHistory || []), { at: now, action: `${statusLabel(status)}: ${note.trim()}`, by: u.id }];
      const f = dbx.farms.find((x) => x.id === a.farmId);
      if (f) notify(dbx, f.ownerId, 'farmer', `Anomaly ${statusLabel(status)} — ${f.name}`, `${a.id}: ${a.issue}. Administrator note: ${note.trim()}`, 'alert', '/farmer/risk');
      if (f && f.agronomistId) notify(dbx, f.agronomistId, 'agronomist', `Anomaly update — ${f.name}`, `${a.id} is now ${statusLabel(status)}.`, 'alert', '/agronomist/risks');
      logAudit(dbx, u, `Anomaly ${statusLabel(status)}`, 'anomaly', a.id, `${a.issue} — ${note.trim()}`);
    });
    pushToast(`${action.id} is now ${statusLabel(status)}. Change written to the audit history.`);
    setAction(null);
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Anomalies</h1><p>Investigate, correct, dismiss or resolve data-quality anomalies. Every change is kept in the audit history and shared with the farm.</p></div><div className="page-actions"><Link to="/admin/data-quality" className="btn btn-green"><Play size={15} /> Rule scan &amp; data quality</Link></div></div>
      <div className="list-toolbar"><Tabs active={tab} onChange={setTab} tabs={[{ key: 'open', label: 'Open / investigating', count: count((a) => ['open', 'investigating'].includes(a.status)) }, { key: 'resolved', label: 'Resolved', count: count((a) => a.status === 'resolved') }, { key: 'dismissed', label: 'Dismissed', count: count((a) => a.status === 'dismissed') }, { key: 'all', label: 'All', count: all.length }]} /></div>
      <Card pad={false}>
        {list.length === 0 ? <EmptyState icon={ScrollText} title="No anomaly in this view" text="Run the rule scan in Data Quality to detect issues." /> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Anomaly ID</th><th>Farm</th><th>Measurement</th><th>Detected issue</th><th>Value</th><th>Time</th><th>Severity</th><th>Status</th><th>Assigned reviewer</th><th>Actions</th></tr></thead>
              <tbody>{list.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.id}</strong></td>
                  <td>{(db.farms.find((f) => f.id === a.farmId) || {}).name}<small className="block muted">{a.farmId}</small></td>
                  <td>{a.measurement}</td>
                  <td className="cell-sum">{a.issue}{(a.auditHistory || []).length > 1 && <details className="audit-det"><summary>Audit history ({a.auditHistory.length})</summary><ul>{a.auditHistory.map((h, i) => <li key={i}>{fmtDateTime(h.at)} · {(db.users.find((u) => u.id === h.by) || {}).name || h.by}: {h.action}</li>)}</ul></details>}</td>
                  <td>{a.value != null ? `${a.value} ${a.unit || ''}` : '—'}</td>
                  <td>{fmtDateTime(a.detectedAt)}</td>
                  <td><Badge tone={sevTone[a.severity]}>{a.severity}</Badge></td>
                  <td><Badge tone={anTone(a.status)}>{statusLabel(a.status)}</Badge></td>
                  <td>{(db.users.find((u) => u.id === a.assignedTo) || {}).name || 'Unassigned'}</td>
                  <td>{['resolved', 'dismissed'].includes(a.status) ? <button className="btn btn-outline btn-sm" onClick={() => openAct(a)}>Reopen</button> : <button className="btn btn-outline btn-sm" onClick={() => openAct(a)}>Investigate</button>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={!!action} onClose={() => setAction(null)} title={action ? `${action.id} — ${action.measurement}` : ''} subtitle={action ? `${(db.farms.find((f) => f.id === action.farmId) || {}).name} · ${action.issue}` : ''}
        footer={<div className="modal-actions"><button className="btn btn-outline" onClick={() => setAction(null)}>Cancel</button><button className="btn btn-green" onClick={apply}><Save size={14} /> Save action</button></div>}>
        <div className="form-row">
          <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved (corrected)</option><option value="dismissed">Dismissed (not an issue)</option></select></Field>
          <Field label="Assigned reviewer"><select value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">Unassigned</option>{db.users.filter((u) => ['agronomist', 'admin'].includes(u.role)).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select></Field>
        </div>
        <Field label="Investigation / correction note"><textarea rows="3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was checked? What correction was applied, or why is the finding not an issue?" /></Field>
        <Notice tone="sand">Existing audit entries are kept. The farmer and the assigned agronomist are notified.</Notice>
      </Modal>
    </div>
  );
}

/* ---------- Risk alerts (admin) ---------- */
export function RiskAlerts() {
  const { db } = useApp();
  const flags = [];
  (db.farms || []).forEach((f) => {
    if (f.availableWaterM3 < 0 || f.dailyIrrigationM3 > f.availableWaterM3) flags.push({ level: 'high', farm: f, title: 'Allocation risk', detail: `Daily irrigation ${f.dailyIrrigationM3} m³ exceeds available water ${f.availableWaterM3} m³.` });
    else if (f.dailyIrrigationM3 > 0 && f.availableWaterM3 / f.dailyIrrigationM3 < 7) flags.push({ level: 'moderate', farm: f, title: 'Low water allocation horizon', detail: `About ${Math.floor(f.availableWaterM3 / f.dailyIrrigationM3)} days of allocation remain at the planned volume.` });
    db.productionZones.filter((z) => z.farmId === f.id).forEach((z) => {
      const v = computeZoneView({ zone: z, farm: f, params: db.agronomicParameters, db });
      if (v.risk !== 'low') flags.push({ level: v.risk === 'high' ? 'high' : 'moderate', farm: f, title: `${z.code} ${z.name}`, detail: `Moisture ${v.sm}%, temperature ${v.temp} °C, demand coverage ${v.coverage == null ? '—' : Math.round(v.coverage) + '%'} — ${v.risk === 'high' ? 'high-risk flag' : 'review flag'}.` });
    });
  });
  const simRisks = (db.simulations || []).filter((s) => s.results && (s.results.scenario.deficitM3 > 0 || s.results.risks.some((r) => r.level === 'high')));
  const openAn = (db.anomalies || []).filter((a) => ['open', 'investigating'].includes(a.status));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Risk Alerts</h1><p>Farm, zone, scenario and data-quality alerts derived from current records. Rule-based and illustrative.</p></div></div>
      <Notice tone="orange"><AlertTriangle size={15} /><strong>Agronomic validation required.</strong> Flags indicate conditions for review, not confirmed crop stress or loss.</Notice>
      <div className="grid-3">
        <Card title={`Farm & zone flags (${flags.length})`} pad={false}>
          <ul className="alert-page-list">{flags.length === 0 && <li className="muted">No farm or zone flag on current readings.</li>}{flags.map((fl, i) => <li key={i}><Badge tone={fl.level === 'high' ? 'red' : 'orange'}>{fl.level === 'high' ? 'High' : 'Review'}</Badge><div><strong>{fl.farm.name} · {fl.title}</strong><small>{fl.detail}</small></div></li>)}</ul>
        </Card>
        <Card title={`Scenario alerts (${simRisks.length})`} pad={false}>
          <ul className="alert-page-list">{simRisks.length === 0 && <li className="muted">No saved simulation has a high-risk flag or supply deficit.</li>}{simRisks.slice(0, 20).map((s) => { const f = db.farms.find((x) => x.id === s.farmId) || {}; return <li key={s.id}><Badge tone={s.results.scenario.deficitM3 > 0 ? 'red' : 'orange'}>{s.results.scenario.deficitM3 > 0 ? 'Deficit' : 'High flag'}</Badge><div><strong>{f.name} · {s.name}</strong><small>{s.id} · deficit {fmt(s.results.scenario.deficitM3, 1)} m³ · coverage {s.results.scenario.coveragePct == null ? '—' : Math.round(s.results.scenario.coveragePct) + '%'} · {statusLabel(s.status)}</small></div></li>; })}</ul>
        </Card>
        <Card title={`Open data-quality anomalies (${openAn.length})`} pad={false}>
          <ul className="alert-page-list">{openAn.length === 0 && <li className="muted">No open anomaly.</li>}{openAn.map((a) => <li key={a.id}><Badge tone={sevTone[a.severity]}>{a.severity}</Badge><div><strong>{(db.farms.find((f) => f.id === a.farmId) || {}).name} · {a.measurement}</strong><small>{a.id} · {a.issue}</small></div></li>)}</ul>
          <div className="card-body"><Link to="/admin/anomalies" className="btn btn-outline btn-sm">Open anomalies</Link></div>
        </Card>
      </div>
    </div>
  );
}
