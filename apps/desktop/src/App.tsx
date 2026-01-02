import { lazy, Suspense, useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "./layout/AppShell";
import { PageTransition } from "./components/PageTransition";
import { ToastProvider } from "./components/ui/toast";
import { useTheme } from "./hooks/useTheme";
import { Loader2 } from "./components/icons";
import { startSyncWorker } from "./sync";
import { disconnectWebSocket, initWebSocketClient } from "./lib/websocket/client";
import { startAutoSync, stopAutoSync } from "./lib/sync/syncEngine";
import { initFirebase, listenForNotifications, registerForPushNotifications } from "./lib/notifications/firebase";
import { getSessionContext } from "./sync/session";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";

const LoginPage = lazy(() => import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const ProductsPage = lazy(() => import("./pages/ProductsPage").then((m) => ({ default: m.ProductsPage })));
const CategoriesPage = lazy(() => import("./pages/CategoriesPage").then((m) => ({ default: m.CategoriesPage })));
const InventoryPage = lazy(() => import("./pages/InventoryPage").then((m) => ({ default: m.InventoryPage })));
const PosPage = lazy(() => import("./pages/PosPage").then((m) => ({ default: m.PosPage })));
const SalesPage = lazy(() => import("./pages/SalesPage").then((m) => ({ default: m.SalesPage })));
const PendingSalesPage = lazy(() => import("./pages/PendingSalesPage").then((m) => ({ default: m.PendingSalesPage })));
const ReportsPage = lazy(() => import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const CustomersPage = lazy(() => import("./pages/CustomersPage").then((m) => ({ default: m.CustomersPage })));
const UsersPage = lazy(() => import("./pages/UsersPage").then((m) => ({ default: m.UsersPage })));
const SuperAdminDashboard = lazy(() => import("./pages/SuperAdminDashboard").then((m) => ({ default: m.SuperAdminDashboard })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5_000,
    },
  },
});

const LoadingSpinner = () => (
  <div className="flex min-h-screen items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-accent" />
      <span className="text-sm text-muted">Loading...</span>
    </div>
  </div>
);

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Suspense fallback={<LoadingSpinner />}>
        <Routes location={location} key={location.pathname}>
          <Route
            path="/login"
            element={
              <PageTransition>
                <LoginPage />
              </PageTransition>
            }
          />
          <Route
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route
              path="/dashboard"
              element={
                <PageTransition>
                  <DashboardPage />
                </PageTransition>
              }
            />
            <Route
              path="/products"
              element={
                <PageTransition>
                  <ProductsPage />
                </PageTransition>
              }
            />
            <Route
              path="/categories"
              element={
                <PageTransition>
                  <CategoriesPage />
                </PageTransition>
              }
            />
            <Route
              path="/inventory"
              element={
                <PageTransition>
                  <ProtectedRoute permission="view_inventory">
                    <InventoryPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/pos"
              element={
                <PageTransition>
                  <ProtectedRoute permission="create_sales">
                    <PosPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/sales"
              element={
                <PageTransition>
                  <ProtectedRoute permission="view_sales">
                    <SalesPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/pending-sales"
              element={
                <PageTransition>
                  <ProtectedRoute permission="approve_pending_sales">
                    <PendingSalesPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/customers"
              element={
                <PageTransition>
                  <ProtectedRoute permission="view_customers">
                    <CustomersPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/reports"
              element={
                <PageTransition>
                  <ProtectedRoute permission={["view_sales_reports", "view_inventory_reports"]}>
                    <ReportsPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/users"
              element={
                <PageTransition>
                  <ProtectedRoute permission="view_users">
                    <UsersPage />
                  </ProtectedRoute>
                </PageTransition>
              }
            />
            <Route
              path="/admin"
              element={
                <PageTransition>
                  <SuperAdminDashboard />
                </PageTransition>
              }
            />
            <Route
              path="/settings"
              element={
                <PageTransition>
                  <SettingsPage />
                </PageTransition>
              }
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </AnimatePresence>
  );
};

const AppContent = () => {
  useTheme();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) return;
    // WebSocket client (real-time pending sales, inventory alerts)
    const session = getSessionContext();
    initWebSocketClient(session.tenantId, session.branchId);

    // Offline-first sync engine (local queue/caches)
    startAutoSync(session.tenantId ?? "default");

    // Firebase (best-effort; desktop push support depends on environment)
    void initFirebase()
      .then(async () => {
        await registerForPushNotifications(session.tenantId ?? null);
        listenForNotifications((payload) => {
          if (payload.data?.type === 'PENDING_SALE') {
            void queryClient.invalidateQueries({ queryKey: ['pending-sales'] });
          }
        });
      })
      .catch(() => null);

    return () => {
      stopAutoSync();
      disconnectWebSocket();
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const stop = startSyncWorker();
    return () => stop();
  }, [isAuthenticated]);

  return <AnimatedRoutes />;
};

export const App = () => {
  return (
    <ToastProvider>
      <QueryClientProvider client={queryClient}>
        <HashRouter>
          <AuthProvider>
            <AppContent />
          </AuthProvider>
        </HashRouter>
      </QueryClientProvider>
    </ToastProvider>
  );
};
