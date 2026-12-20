import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { AppProvider, useApp } from './store/AppContext.jsx';
import AppShell from './components/AppShell.jsx';
import Landing from './pages/Landing.jsx';
import DemoAccess from './pages/DemoAccess.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/farmer/Overview.jsx';
import Farms from './pages/farmer/Farms.jsx';
import FarmWizard from './pages/farmer/FarmWizard.jsx';
import TwinPage from './pages/farmer/TwinPage.jsx';
import Simulator from './pages/farmer/Simulator.jsx';
import Compare from './pages/farmer/Compare.jsx';
import { IrrigationPage, WaterBudgetPage, WeatherPage, CostsPage, CropsPage, RiskPage } from './pages/farmer/Resources.jsx';
import { HistoryPage, ReportsPage, AgronomistSupportPage } from './pages/farmer/HistoryReports.jsx';
import { NotificationsPage, SettingsPage } from './pages/Shared.jsx';
import { AssignedFarms, FarmMonitoring, ReviewList, ReviewDetail, Observations, Parameters, Models, RiskFlags, Recommendations, Validation } from './pages/agronomist/Agronomist.jsx';
import {
  AdminDashboard, AdminAnalytics, RegisteredFarms, UsersAdmin, GreenhousesAdmin, RegionsAdmin, CropsAdmin, CooperativesAdmin, SimulationsAdmin, ValidationRecordsAdmin, RolesAdmin,
  PilotsAdmin, PlansAdmin, FeedbackAdmin, SupportAdmin, AuditLogsAdmin, SystemReportsAdmin, IntegrationsAdmin, LanguagesAdmin, DemoAdmin, PlatformAdmin,
} from './pages/admin/Admin.jsx';
import { ModelConfig, AdminParameters, ModelVersions, DataQuality, AnomaliesAdmin, RiskAlerts } from './pages/admin/AdminSim.jsx';

function Guard({ role }) {
  const { user, homeFor } = useApp();
  const loc = useLocation();
  if (!user) return <Navigate to="/demo" replace state={{ from: loc.pathname }} />;
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return <AppShell role={role} />;
}

function MaintenanceBanner() {
  const { db, isDemo } = useApp();
  const cfg = (db.meta && db.meta.platform) || {};
  if (!cfg.maintenanceMode || !isDemo) return null;
  return <div className="maintenance-banner">Maintenance notice: the demonstration platform may change without warning while the team updates the prototype.</div>;
}

function ShellOutlet() {
  const ctx = useOutletContext();
  return <><MaintenanceBanner /><Outlet context={ctx} /></>;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/demo" element={<DemoAccess />} />
          <Route path="/login" element={<Login />} />
          <Route path="/farmer" element={<Guard role="farmer" />}>
            <Route element={<ShellOutlet />}>
              <Route index element={<Overview />} />
              <Route path="farms" element={<Farms />} />
              <Route path="farms/new" element={<FarmWizard />} />
              <Route path="digital-twin" element={<TwinPage />} />
              <Route path="simulator" element={<Simulator />} />
              <Route path="compare" element={<Compare />} />
              <Route path="irrigation" element={<IrrigationPage />} />
              <Route path="water" element={<WaterBudgetPage />} />
              <Route path="weather" element={<WeatherPage />} />
              <Route path="costs" element={<CostsPage />} />
              <Route path="crops" element={<CropsPage />} />
              <Route path="risk" element={<RiskPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="agronomist" element={<AgronomistSupportPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="/agronomist" element={<Guard role="agronomist" />}>
            <Route element={<ShellOutlet />}>
              <Route index element={<AssignedFarms />} />
              <Route path="monitoring" element={<FarmMonitoring />} />
              <Route path="reviews" element={<ReviewList />} />
              <Route path="reviews/:reviewId" element={<ReviewDetail />} />
              <Route path="observations" element={<Observations />} />
              <Route path="parameters" element={<Parameters />} />
              <Route path="models" element={<Models />} />
              <Route path="risks" element={<RiskFlags />} />
              <Route path="recommendations" element={<Recommendations />} />
              <Route path="validation" element={<Validation />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="/admin" element={<Guard role="admin" />}>
            <Route element={<ShellOutlet />}>
              <Route index element={<AdminDashboard />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="farms" element={<RegisteredFarms />} />
              <Route path="farmers" element={<UsersAdmin role="farmer" />} />
              <Route path="greenhouses" element={<GreenhousesAdmin />} />
              <Route path="regions" element={<RegionsAdmin />} />
              <Route path="crops" element={<CropsAdmin />} />
              <Route path="cooperatives" element={<CooperativesAdmin />} />
              <Route path="simulations" element={<SimulationsAdmin />} />
              <Route path="model-config" element={<ModelConfig />} />
              <Route path="parameters" element={<AdminParameters />} />
              <Route path="model-versions" element={<ModelVersions />} />
              <Route path="data-quality" element={<DataQuality />} />
              <Route path="validation-records" element={<ValidationRecordsAdmin />} />
              <Route path="managers" element={<UsersAdmin role="farmer" />} />
              <Route path="agronomists" element={<UsersAdmin role="agronomist" />} />
              <Route path="administrators" element={<UsersAdmin role="admin" />} />
              <Route path="roles" element={<RolesAdmin />} />
              <Route path="pilots" element={<PilotsAdmin />} />
              <Route path="plans" element={<PlansAdmin />} />
              <Route path="feedback" element={<FeedbackAdmin />} />
              <Route path="support" element={<SupportAdmin />} />
              <Route path="risk-alerts" element={<RiskAlerts />} />
              <Route path="anomalies" element={<AnomaliesAdmin />} />
              <Route path="audit-logs" element={<AuditLogsAdmin />} />
              <Route path="system-reports" element={<SystemReportsAdmin />} />
              <Route path="integrations-weather" element={<IntegrationsAdmin kind="weather" />} />
              <Route path="integrations-sensors" element={<IntegrationsAdmin kind="sensors" />} />
              <Route path="languages" element={<LanguagesAdmin />} />
              <Route path="demo" element={<DemoAdmin />} />
              <Route path="platform" element={<PlatformAdmin />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
