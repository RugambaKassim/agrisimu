import React, { useEffect } from 'react';
import { X, Info, FlaskConical, Ruler, PenLine, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export function Card({ title, subtitle, right, children, className = '', pad = true }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="card-head">
          <div>
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <p className="card-sub">{subtitle}</p>}
          </div>
          {right && <div className="card-right">{right}</div>}
        </header>
      )}
      <div className={pad ? 'card-body' : ''}>{children}</div>
    </section>
  );
}

export function KPI({ label, value, unit, hint, icon: Icon, tone = 'default', delta, deltaTone, badge }) {
  return (
    <div className={`kpi kpi-${tone}`}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {Icon && <span className="kpi-icon"><Icon size={17} /></span>}
      </div>
      <div className="kpi-value">
        {value}
        {unit && <span className="kpi-unit">{unit}</span>}
      </div>
      <div className="kpi-foot">
        {badge}
        {delta != null && <span className={`kpi-delta ${deltaTone || ''}`}>{delta}</span>}
        {hint && <span className="kpi-hint">{hint}</span>}
      </div>
    </div>
  );
}

const TONES = { green: 'green', lime: 'lime', blue: 'blue', orange: 'orange', red: 'red', grey: 'grey', sand: 'sand', dark: 'dark' };
export function Badge({ tone = 'grey', children, dot = false }) {
  return <span className={`badge badge-${TONES[tone] || 'grey'}`}>{dot && <i className="badge-dot" />}{children}</span>;
}

// Clearly marks the origin of a value: measured, estimated, simulated or manually entered.
export function SourceTag({ kind, label }) {
  const map = {
    measured: { label: 'Measured', tone: 'blue', icon: Ruler },
    estimated: { label: 'Estimated', tone: 'orange', icon: FlaskConical },
    simulated: { label: 'Simulated', tone: 'lime', icon: FlaskConical },
    entered: { label: 'Entered', tone: 'grey', icon: PenLine },
    demo: { label: 'Demo data', tone: 'sand', icon: Info },
  };
  const m = map[kind] || map.demo;
  const Icon = m.icon;
  return <span className={`source-tag src-${m.tone}`} title="Value origin"><Icon size={11} />{label || m.label}</span>;
}

export function Modal({ open, onClose, title, subtitle, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose && onClose(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function SliderRow({ label, value, min, max, step = 1, unit = '', onChange, hint, disabled }) {
  return (
    <div className="slider-row">
      <div className="slider-top">
        <span className="slider-label">{label}</span>
        <span className="slider-val">{value}{unit && <em>{unit}</em>}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      <div className="slider-scale"><span>{min}{unit}</span><span>{max}{unit}</span></div>
      {hint && <p className="slider-hint">{hint}</p>}
    </div>
  );
}

export function Progress({ value, tone = 'green' }) {
  return <div className={`progress prog-${tone}`}><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

export function EmptyState({ icon: Icon = Info, title, text, action }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon size={22} /></span>
      <h4>{title}</h4>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button key={tab.key} role="tab" aria-selected={active === tab.key} className={`tab ${active === tab.key ? 'active' : ''}`} onClick={() => onChange(tab.key)}>
          {tab.label}{tab.count != null && <span className="tab-count">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'blue', children, icon: Icon }) {
  const I = Icon || (tone === 'red' || tone === 'orange' ? AlertTriangle : Info);
  return <div className={`notice notice-${tone}`}><I size={16} /><div>{children}</div></div>;
}

export function Toast() {
  return null;
}

export { CheckCircle2, XCircle };
