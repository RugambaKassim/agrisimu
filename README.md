# AgriSimu — Simulate Before You Farm.

Agricultural digital twin and what-if decision-support prototype for greenhouse tomato farms in Souss-Massa, Morocco. The first module is a **Water and Resource Digital Twin**.

> Prototype notice: farms, people, weather, readings, tariffs and results are synthetic demonstration data. Calculations are transparent and deterministic (model `AS-WR-1.0.0`), but they are **not scientifically validated advice**. The prototype does not control pumps, valves or any physical irrigation equipment.

## Run locally

```bash
cd agrisimu
npm install
npm run dev      # http://localhost:3080
npm run build    # production build in dist/
npm run preview  # serve the build on http://localhost:3080
```

Requirements: Node 18+ (tested on Node 24). No API keys or external services are needed.

## What is inside

| Area | Routes | Notes |
| --- | --- | --- |
| Public landing page | `/` | 10 sections, interactive hero preview, live comparison table, SDG, team, pilot form |
| Demo Access Centre | `/demo` | 3 roles without passwords, reset, switch role, exit demo |
| Normal sign in / register | `/login` | Separate real accounts that start empty |
| Farmer workspace | `/farmer/*` | Overview, farms + 6-step wizard, digital twin, simulator, compare, irrigation, water budget, weather, costs, crops, risk, history, reports, agronomist support, notifications, settings |
| Agronomist workspace | `/agronomist/*` | Assigned farms, monitoring, review list/detail, observations, parameters, models, risk flags, recommendations, validation reports |
| Administrator workspace | `/admin/*` | Dashboard, analytics, farms, users, roles, simulations, model config, parameters, versions, data quality, validation records, pilots, plans, feedback, support, risk alerts, anomalies, audit logs, system reports, integrations, languages, demo management, platform settings |

Demo entry points:

- Farmer: `farmer@agrisimu.demo` / `demo1234` (or "Enter Farmer Dashboard" at `/demo`)
- Agronomist: `agronomist1@agrisimu.demo` / `demo1234`
- Administrator: `admin@agrisimu.demo` / `demo1234`

The reference demonstration is Atlas Green Farm (2 ha, 4 greenhouses, 6 zones, tomatoes, drip, flowering): 50 m³/day baseline, −10 % scenario, 7 days → 45 m³/day, 350 → 315 m³, **35 m³ saved (10 %)**.

## Architecture

```
src/
  lib/        engine.js (model AS-WR-1.0.0, formulas, presets, risks, insights)
              seed.js (demo database), api.js (RBAC, audit, formatters)
              reports.js (PDF/CSV), i18n.js (EN/FR/AR), tray.js (comparison tray)
  store/      AppContext.jsx (session, mode, persistence, demo reset)
  components/ AppShell, DigitalTwin, UI, Logo
  pages/      Landing, DemoAccess, Login, Shared, farmer/*, agronomist/*, admin/*
  styles/     base, landing, shell, pages, twin, responsive
```

### Persistence — an honest limitation

The app is a static single-page build. There is **no remote server or hosted database**: the "backend" is a structured in-browser database layer (`localStorage`) with role-based access helpers, validation, audit logging and reproducible input snapshots. Data lives only in the browser that created it and is lost if that browser storage is cleared. A production version needs a real server API and database behind the same data model and service functions.

Storage keys: `agrisimu_db_demo_v1` (seeded demo), `agrisimu_db_real_v1` (real accounts, starts empty), `agrisimu_session_v1`, `agrisimu_lang_v1`, `agrisimu_compare_v1`, `agrisimu_farm_<userId>`.

### Calculation engine (transparent, deterministic)

- Scenario volume = baseline × (1 + change % / 100)
- Water saved = baseline − scenario; pumping hours = volume / pump flow
- Energy (kWh) = pump kW × hours; electricity cost = kWh × tariff
- Water cost = volume × water tariff; total variable cost = water + electricity
- Crop demand: ETc = ET0 × Kc × greenhouse factor; heatwave days multiply ET0 by a configurable illustrative factor
- Root-zone moisture depletion and risk flags are **illustrative rule-based indicators**, not a validated crop model, and no yield prediction is made.

Every result can be inspected through "How was this calculated?" (formula trace, assumptions, units, limits).

### Demo data (seeded, deterministic)

10 farms, 25 zones, 10 farmers, 3 agronomists, 1 administrator, 30 days of irrigation and weather records per farm, 25 seed simulations, 8 pending reviews, 10 anomalies, water budgets, tariffs, reports and notifications. All IDs and statistics in the UI come from these records.

### Languages and devices

English, French and Arabic (RTL) are available for the landing page, navigation, common buttons and simulator controls. Long tables, reports and some page descriptions are English only. Layouts are responsive; on phones the navigation becomes a 5-item bottom bar (Dashboard, Digital Twin, Simulate, Resources, Profile) and the isometric twin switches to a 2D zone view.

### Not implemented / limits

- No trained machine-learning model. "AgriSimu Insights" is rule-based; the optional AI layer is shown as not configured and can never override calculations.
- No external weather API or sensor gateway. The integration pages store configuration only; demonstration data is always used and no API keys are stored in the frontend.
- No physical equipment control. Consequential irrigation decisions require agronomic review in the workflow.
- PDF/CSV reports are generated in the browser (jsPDF); report content is English.
- Projected savings are kept separate from measured or verified savings. No partner, customer or validated field result is claimed.

## Deploying

`npm run build` produces static files in `dist/`. The app uses browser history routing, so the host must rewrite unknown paths to `/index.html` (see `vercel.json`).
