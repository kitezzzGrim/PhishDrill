import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './store/auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Campaigns from './pages/Campaigns';
import CampaignCreate from './pages/CampaignCreate';
import CampaignDetail from './pages/CampaignDetail';
import Templates from './pages/Templates';
import Persons from './pages/Persons';
import LandingPages from './pages/LandingPages';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import LandingView from './pages/LandingView';
import Education from './pages/Education';
import InlineForm from './pages/InlineForm';
import ReportPhish from './pages/ReportPhish';
import Credentials from './pages/Credentials';

function Private({ children }: { children: React.ReactNode }) {
  const token = useAuth((s) => s.token);
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RoleHome() {
  const role = useAuth((s) => s.user?.role);
  if (role === 'auditor') return <Navigate to="/reports" replace />;
  return <Dashboard />;
}

function RequireCreate({ children }: { children: React.ReactNode }) {
  const role = useAuth((s) => s.user?.role);
  if (role === 'auditor') return <Navigate to="/reports" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/l/:token" element={<LandingView />} />
      <Route path="/l/form/:token" element={<InlineForm />} />
      <Route path="/education" element={<Education />} />
      <Route path="/report" element={<ReportPhish />} />
      <Route
        path="/"
        element={
          <Private>
            <Layout />
          </Private>
        }
      >
        <Route index element={<RoleHome />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route
          path="campaigns/new"
          element={
            <RequireCreate>
              <CampaignCreate />
            </RequireCreate>
          }
        />
        <Route
          path="campaigns/:id/edit"
          element={
            <RequireCreate>
              <CampaignCreate />
            </RequireCreate>
          }
        />
        <Route path="campaigns/:id" element={<CampaignDetail />} />
        <Route path="templates" element={<Templates />} />
        <Route path="persons" element={<Persons />} />
        <Route path="landing-pages" element={<LandingPages />} />
        <Route path="reports" element={<Reports />} />
        <Route path="credentials" element={<Credentials />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}