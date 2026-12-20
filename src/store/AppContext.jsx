import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { seedDemoDB, emptyDB, hashPass } from '../lib/seed.js';
import { translate, LANGS } from '../lib/i18n.js';

const DB_KEY = { demo: 'agrisimu_db_demo_v1', real: 'agrisimu_db_real_v1' };
const SESSION_KEY = 'agrisimu_session_v1';
const LANG_KEY = 'agrisimu_lang_v1';
const AppContext = createContext(null);

export const DEMO_IDS = { farmer: 'USR-DEMO-FARMER', agronomist: 'AGRO-01', admin: 'USR-ADMIN-01' };

function loadDB(mode) {
  try {
    const raw = localStorage.getItem(DB_KEY[mode]);
    if (raw) {
      const db = JSON.parse(raw);
      if (db && db.meta) return db;
    }
  } catch { /* corrupted -> reseed */ }
  const db = mode === 'demo' ? seedDemoDB() : emptyDB();
  try { localStorage.setItem(DB_KEY[mode], JSON.stringify(db)); } catch { /* storage full */ }
  return db;
}
function saveDB(mode, db) {
  try { localStorage.setItem(DB_KEY[mode], JSON.stringify(db)); } catch { /* ignore quota */ }
}

function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (s && (s.mode === 'demo' || s.mode === 'real') && s.userId) {
      const d = loadDB(s.mode);
      if (d.users.some((u) => u.id === s.userId)) return { mode: s.mode, db: d, userId: s.userId };
      localStorage.removeItem(SESSION_KEY);
    }
  } catch { /* ignore */ }
  return null;
}

export function AppProvider({ children }) {
  const [boot] = useState(() => readSession());
  const [mode, setMode] = useState(boot ? boot.mode : 'demo');
  const [db, setDb] = useState(() => (boot ? boot.db : loadDB('demo')));
  const [seedSnapshot, setSeedSnapshot] = useState(() => loadDB('demo'));
  const [userId, setUserId] = useState(boot ? boot.userId : null);
  const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) || 'en');
  const [toast, setToast] = useState(null);
  const dbRef = useRef(db); dbRef.current = db;
  const modeRef = useRef(mode); modeRef.current = mode;
  const userRef = useRef(null);

  const user = db.users.find((u) => u.id === userId) || null;
  userRef.current = user;

  const persistSession = (nextMode, nextUserId) => {
    try {
      if (nextUserId) localStorage.setItem(SESSION_KEY, JSON.stringify({ mode: nextMode, userId: nextUserId }));
      else localStorage.removeItem(SESSION_KEY);
    } catch { /* ignore */ }
  };

  const pushToast = useCallback((msg, type = 'success') => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.id >= 2400 ? null : t)), 3000);
  }, []);

  const enterDemo = useCallback((role) => {
    const d = loadDB('demo');
    const id = DEMO_IDS[role] || DEMO_IDS.farmer;
    if (!d.users.some((u) => u.id === id)) { const nd = seedDemoDB(); saveDB('demo', nd); setDb(nd); }
    else setDb(d);
    setMode('demo'); setUserId(id); persistSession('demo', id);
  }, []);

  const signIn = useCallback((email, password) => {
    const em = String(email || '').trim().toLowerCase();
    const pw = hashPass(String(password || ''));
    for (const m of ['real', 'demo']) {
      const d = loadDB(m);
      const u = d.users.find((x) => x.email.toLowerCase() === em);
      if (u) {
        if (!u.active) return { ok: false, error: 'This account is deactivated.' };
        if (u.passwordHash !== pw) return { ok: false, error: 'Wrong email or password.' };
        setMode(m); setDb(d); setUserId(u.id); persistSession(m, u.id);
        return { ok: true, user: u };
      }
    }
    return { ok: false, error: 'No account found with this email.' };
  }, []);

  const register = useCallback((name, email, password, role = 'farmer') => {
    const em = String(email || '').trim().toLowerCase();
    if (!name || !em || !password || password.length < 6) return { ok: false, error: 'Enter a name, an email and a password of at least 6 characters.' };
    const d = loadDB('real');
    if (d.users.some((x) => x.email.toLowerCase() === em)) return { ok: false, error: 'An account already uses this email.' };
    const u = { id: `USR-${Date.now().toString(36).toUpperCase()}`, role: 'farmer', name: name.trim(), email: em, phone: '', commune: '', passwordHash: hashPass(password), active: true, demo: false, createdAt: new Date().toISOString() };
    d.users.push(u);
    saveDB('real', d);
    setMode('real'); setDb(d); setUserId(u.id); persistSession('real', u.id);
    return { ok: true, user: u };
  }, []);

  const signOut = useCallback(() => {
    const d = loadDB('demo');
    setMode('demo'); setDb(d); setUserId(null); persistSession('demo', null);
  }, []);

  const switchRole = useCallback((role) => {
    // Switching role only exists inside the isolated demo space.
    enterDemo(role);
  }, [enterDemo]);

  const resetDemo = useCallback(() => {
    const d = seedDemoDB();
    saveDB('demo', d);
    setSeedSnapshot(d);
    if (modeRef.current === 'demo') { setDb(d); if (userRef.current && !d.users.some((u) => u.id === userRef.current.id)) { setUserId(null); persistSession('demo', null); } }
    pushToast('Demo data was reset to the seed. Real accounts and real farms were not changed.');
  }, [pushToast]);

  // Apply a change to the active database (demo or real). Each change is saved at once.
  const act = useCallback((mutator) => {
    setDb((prev) => {
      const next = structuredClone(prev);
      mutator(next, userRef.current);
      next.meta.updatedAt = new Date().toISOString();
      saveDB(modeRef.current, next);
      return next;
    });
  }, []);

  const setLang = useCallback((code) => {
    if (!LANGS.some((l) => l.code === code)) return;
    setLangState(code);
    try { localStorage.setItem(LANG_KEY, code); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const l = LANGS.find((x) => x.code === lang) || LANGS[0];
    document.documentElement.lang = l.code;
    document.documentElement.dir = l.dir;
  }, [lang]);

  const t = useCallback((key) => translate(lang, key), [lang]);
  const dir = (LANGS.find((l) => l.code === lang) || LANGS[0]).dir;

  const value = {
    mode, isDemo: mode === 'demo', db, demoDb: mode === 'demo' ? db : seedSnapshot, user, userId, lang, dir, setLang, t,
    enterDemo, signIn, register, signOut, switchRole, resetDemo, act, pushToast, toast, setToast,
    homeFor: (u) => (!u ? '/demo' : u.role === 'admin' ? '/admin' : u.role === 'agronomist' ? '/agronomist' : '/farmer'),
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
