import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowLeft, ShieldCheck, Info } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { Field, Notice, Tabs } from '../components/UI.jsx';
import { useApp } from '../store/AppContext.jsx';

const DEMO_ACCOUNTS = [
  ['Farmer demo', 'farmer@agrisimu.demo', 'Youssef El Amrani · Atlas Green Farm'],
  ['Agronomist demo', 'agronomist1@agrisimu.demo', 'Dr. Salma Bennani'],
  ['Administrator demo', 'admin@agrisimu.demo', 'Nadia El Fassi'],
];

export default function Login() {
  const { signIn, register, t, homeFor, pushToast } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState('signin');
  const [form, setForm] = useState({ email: '', password: '', name: '', confirm: '' });
  const [error, setError] = useState('');
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const doSignIn = (e) => {
    e.preventDefault();
    setError('');
    const r = signIn(form.email, form.password);
    if (!r.ok) { setError(r.error); return; }
    pushToast(`Signed in as ${r.user.name}.`);
    navigate(homeFor(r.user));
  };
  const doRegister = (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) { setError('The two passwords do not match.'); return; }
    const r = register(form.name, form.email, form.password);
    if (!r.ok) { setError(r.error); return; }
    pushToast('Your real account is ready. It is separate from demo data.');
    navigate('/farmer');
  };
  const quick = (email) => { setTab('signin'); setForm((f) => ({ ...f, email, password: 'demo1234' })); setError(''); };

  return (
    <div className="auth-page">
      <div className="auth-visual">
        <img src="/images/greenhouse.jpg" alt="Tomato vines and drip irrigation lines in a greenhouse" />
        <div className="auth-visual-shade" />
        <Link to="/" className="auth-logo"><Logo light /></Link>
        <div className="auth-quote">
          <span className="eyebrow light">Simulate Before You Farm.</span>
          <h2>Know what a decision could change — before you apply it.</h2>
          <p>AgriSimu helps greenhouse farmers in Souss-Massa test irrigation choices on a digital twin of their farm.</p>
        </div>
        <span className="auth-img-note">High-quality illustrative photo · real farm records are never shown publicly</span>
      </div>
      <div className="auth-panel">
        <div className="auth-box">
          <Link to="/" className="auth-back"><ArrowLeft size={15} /> {t('Back to homepage')}</Link>
          <h1>{tab === 'signin' ? t('Sign in to AgriSimu') : t('Create a real farmer account')}</h1>
          <p className="auth-sub">Normal authentication is separate from the demonstration space.</p>
          <Tabs tabs={[{ key: 'signin', label: 'Sign in' }, { key: 'register', label: 'Create account' }]} active={tab} onChange={(k) => { setTab(k); setError(''); }} />
          {tab === 'signin' ? (
            <form onSubmit={doSignIn} noValidate>
              <Field label={t('Email')}><input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="name@example.com" autoComplete="email" /></Field>
              <Field label="Password"><input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="Your password" autoComplete="current-password" /></Field>
              {error && <Notice tone="red">{error}</Notice>}
              <button type="submit" className="btn btn-green btn-lg btn-block">{t('Sign In')} <ArrowRight size={16} /></button>
            </form>
          ) : (
            <form onSubmit={doRegister} noValidate>
              <Field label={t('Full name')}><input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Your full name" autoComplete="name" /></Field>
              <Field label={t('Email')}><input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="name@example.com" autoComplete="email" /></Field>
              <div className="form-row">
                <Field label="Password" hint="At least 6 characters"><input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" /></Field>
                <Field label="Confirm password"><input type="password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} autoComplete="new-password" /></Field>
              </div>
              {error && <Notice tone="red">{error}</Notice>}
              <button type="submit" className="btn btn-green btn-lg btn-block">Create account <ArrowRight size={16} /></button>
              <p className="auth-note"><ShieldCheck size={14} /> A real account starts empty. It only sees farms that you register, and its data is stored apart from the demo data.</p>
            </form>
          )}

          <div className="auth-demo">
            <div className="auth-demo-head"><Info size={15} /><span><strong>No password needed for the demo.</strong> Open the <Link to="/demo">Demo Access Centre</Link>.</span></div>
            <p className="auth-demo-sub">Or sign in with a demo account (password <code>demo1234</code>) to try normal sign-in:</p>
            {DEMO_ACCOUNTS.map(([label, email, who]) => (
              <button key={email} type="button" className="auth-demo-row" onClick={() => quick(email)}>
                <span><strong>{label}</strong><small>{email} · {who}</small></span>
                <span className="link-like">Use</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
