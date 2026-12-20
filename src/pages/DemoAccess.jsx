import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sprout, Microscope, Settings2, ArrowRight, ShieldCheck, RefreshCw, Home, LogOut, FlaskConical, Users } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { Badge } from '../components/UI.jsx';
import { useApp } from '../store/AppContext.jsx';

const ROLES = [
  {
    key: 'farmer', title: 'Farmer / Farm Manager', dash: 'Farmer Dashboard', btn: 'Enter Farmer Dashboard', icon: Sprout,
    text: 'Manage your farm, create a digital twin and simulate irrigation decisions.',
    points: ['Atlas Green Farm: 2 ha, 4 greenhouses, 6 zones', 'What-if simulator with 7 preset scenarios', 'Water budget, weather, costs, risks and reports', 'Request agronomic review for a scenario'],
  },
  {
    key: 'agronomist', title: 'Agronomist / Agricultural Adviser', dash: 'Agronomist Dashboard', btn: 'Enter Agronomist Dashboard', icon: Microscope,
    text: 'Review farm conditions, examine scenarios and validate agricultural assumptions.',
    points: ['10 assigned farms across Souss-Massa', '8 scenarios pending review', 'Approve, reject or request more information', 'Record observations and validation conditions'],
  },
  {
    key: 'admin', title: 'Administrator', dash: 'Administrator Dashboard', btn: 'Enter Administrator Dashboard', icon: Settings2,
    text: 'Manage farms, users, simulation configurations, subscriptions and platform performance.',
    points: ['Farms, users, roles and permissions', 'Model versions, parameters and data quality', 'Anomalies, audit logs and pilot applications', 'Demo management and platform settings'],
  },
];

export default function DemoAccess() {
  const { enterDemo, resetDemo, db, user, isDemo, signOut, t, switchRole } = useApp();
  const navigate = useNavigate();
  const go = (role) => { enterDemo(role); navigate(role === 'admin' ? '/admin' : `/${role}`); };

  return (
    <div className="demo-page">
      <header className="demo-head">
        <Link to="/" aria-label="AgriSimu home"><Logo light /></Link>
        <div className="demo-head-actions">
          <Link to="/" className="btn btn-ghost-light"><Home size={15} /> {t('Return to Homepage')}</Link>
          <Link to="/login" className="btn btn-lime">{t('Sign In')}</Link>
        </div>
      </header>
      <main className="demo-main">
        <div className="demo-intro">
          <span className="eyebrow light">Demo Access Centre</span>
          <h1>Choose a workspace to explore.</h1>
          <p>All three demo roles open without a password. Each role sees the same shared demonstration database through its own permissions: a farmer sees only their own farm, an agronomist sees only assigned farms, and the administrator manages the platform.</p>
          <div className="demo-badges">
            <span><ShieldCheck size={14} /> Demo data is isolated from real accounts</span>
            <span><FlaskConical size={14} /> Deterministic engine · model AS-WR-1.0.0</span>
            <span><Users size={14} /> 10 farms · 25 zones · 25 simulations</span>
          </div>
        </div>

        <div className="demo-cards">
          {ROLES.map((r) => {
            const Icon = r.icon;
            return (
              <article key={r.key} className={`demo-card demo-card-${r.key}`}>
                <div className="demo-card-top">
                  <span className="demo-ico"><Icon size={24} /></span>
                  <Badge tone={r.key === 'farmer' ? 'green' : r.key === 'agronomist' ? 'blue' : 'dark'}>Demo role</Badge>
                </div>
                <h2>{r.title}</h2>
                <p className="demo-card-text">{r.text}</p>
                <ul>
                  {r.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
                <button className="btn btn-lg btn-block btn-lime" onClick={() => go(r.key)}>{r.btn} <ArrowRight size={16} /></button>
                {isDemo && user && user.role === r.key && <span className="demo-current">You are using this role now</span>}
              </article>
            );
          })}
        </div>

        <div className="demo-controls">
          <div className="demo-control">
            <h3>{t('Switch Demo Role')}</h3>
            <p>Jump to another demo workspace without signing out.</p>
            <div className="demo-control-btns">
              {['farmer', 'agronomist', 'admin'].map((r) => (
                <button key={r} className="btn btn-outline btn-sm" onClick={() => { switchRole(r); navigate(r === 'admin' ? '/admin' : `/${r}`); }}>{r === 'farmer' ? 'Farmer' : r === 'agronomist' ? 'Agronomist' : 'Administrator'}</button>
              ))}
            </div>
          </div>
          <div className="demo-control">
            <h3>{t('Reset Demo Data')}</h3>
            <p>Restore the seed: 10 farms, 25 zones, 30 days of records, 25 simulations, 8 pending reviews and 10 anomalies. Real accounts are not touched.</p>
            <button className="btn btn-outline btn-sm" onClick={resetDemo}><RefreshCw size={14} /> {t('Reset Demo Data')}</button>
          </div>
          <div className="demo-control">
            <h3>{t('Exit Demo')}</h3>
            <p>{isDemo && user ? `You are signed in as ${user.name}.` : 'You are browsing the public site.'} Exit to return to the public homepage.</p>
            <div className="demo-control-btns">
              <Link to="/" className="btn btn-outline btn-sm"><Home size={14} /> {t('Return to Homepage')}</Link>
              {user && <button className="btn btn-outline btn-sm" onClick={() => { signOut(); navigate('/'); }}><LogOut size={14} /> {t('Exit Demo')}</button>}
            </div>
          </div>
        </div>

        <div className="demo-foot">
          <p><strong>About the demo data:</strong> farms, people, weather, readings, tariffs and results are synthetic and fictional. This prototype does not control any real irrigation equipment and does not produce scientifically validated advice. See <Link to="/login">normal sign in</Link> for real accounts, which start empty and separate from the demo.</p>
        </div>
      </main>
    </div>
  );
}
