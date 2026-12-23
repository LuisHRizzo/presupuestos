import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { QuotesDashboardPage } from './pages/QuotesDashboardPage';
import { QuoteEditorPage } from './pages/QuoteEditorPage';
import { ClientsPage } from './pages/ClientsPage';
import { CatalogPage } from './pages/CatalogPage';
import { ServicesKitsPage } from './pages/ServicesKitsPage';
import { ImportExcelPage } from './pages/ImportExcelPage';
import { SettingsPage } from './pages/SettingsPage';
import { PublicQuotePage } from './pages/PublicQuotePage';
import { PipelinePage } from './pages/PipelinePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { DeliveryNotePrintPage } from './pages/DeliveryNotePrintPage';
import { FinancePage } from './pages/FinancePage';
import { AuditPage } from './pages/AuditPage';

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="text-sm font-medium text-slate-500">Cargando IOTEC...</div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function PrivilegedRoute({ children }: { children: React.ReactNode }) {
  const { isPrivileged, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!isPrivileged) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/p/:shareToken" element={<PublicQuotePage />} />
          <Route
            path="/projects/:id/remitos/:remitoId"
            element={
              <ProtectedRoute>
                <DeliveryNotePrintPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<HomePage />} />
            <Route path="quotes" element={<QuotesDashboardPage />} />
            <Route path="pipeline" element={<PipelinePage />} />
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="projects/:id" element={<ProjectDetailPage />} />
            <Route
              path="finance"
              element={
                <PrivilegedRoute>
                  <FinancePage />
                </PrivilegedRoute>
              }
            />
            <Route
              path="audit"
              element={
                <PrivilegedRoute>
                  <AuditPage />
                </PrivilegedRoute>
              }
            />
            <Route path="quotes/new" element={<QuoteEditorPage />} />
            <Route path="quotes/:id" element={<QuoteEditorPage />} />
            <Route path="clients" element={<ClientsPage />} />
            <Route path="catalog" element={<CatalogPage />} />
            <Route path="services-kits" element={<ServicesKitsPage />} />
            <Route
              path="import"
              element={
                <PrivilegedRoute>
                  <ImportExcelPage />
                </PrivilegedRoute>
              }
            />
            <Route
              path="settings"
              element={
                <PrivilegedRoute>
                  <SettingsPage />
                </PrivilegedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
