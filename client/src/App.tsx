import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import TasksPage from './pages/TasksPage';
import AgentsPage from './pages/AgentsPage';
import GraphPage from './pages/GraphPage';
import AuditLogPage from './pages/AuditLogPage';
import LoginPage from './pages/LoginPage';

function AuthenticatedLayout() {
  const { user, logout } = useAuth();
  return (
    <Layout
      userName={user?.name}
      userEmail={user?.email}
      onLogout={logout}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<AuthenticatedLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="agents" element={<AgentsPage />} />
              <Route path="graph" element={<GraphPage />} />
              <Route path="audit" element={<AuditLogPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
