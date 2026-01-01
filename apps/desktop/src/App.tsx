import { lazy, Suspense, useEffect } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppShell } from "./layout/AppShell";
import { PageTransition } from "./components/PageTransition";
import { ToastProvider } from "./components/ui/toast";
import { useTheme } from "./hooks/useTheme";
import { useAuthStore } from "./store/authStore";
import { getDb } from "./db";
import { Loader2 } from "./components/icons";
import { startSyncWorker } from "./sync";
import { initWebSocketClient } from "./lib/websocket/client";
import { startAutoSync, stopAutoSync } from "./lib/sync/syncEngine";
import { initFirebase, listenForNotifications, registerForPushNotifications } from "./lib/notifications/firebase";
import { getSessionContext } from "./sync/session";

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

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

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
                  <InventoryPage />
                </PageTransition>
              }
            />
            <Route
              path="/pos"
              element={
                <PageTransition>
                  <PosPage />
                </PageTransition>
              }
            />
            <Route
              path="/sales"
              element={
                <PageTransition>
                  <SalesPage />
                </PageTransition>
              }
            />
            <Route
              path="/pending-sales"
              element={
                <PageTransition>
                  <PendingSalesPage />
                </PageTransition>
              }
            />
            <Route
              path="/reports"
              element={
                <PageTransition>
                  <ReportsPage />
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

export const App = () => {
  useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    void getDb();
  }, []);

  useEffect(() => {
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
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const stop = startSyncWorker();
    return () => stop();
  }, [isAuthenticated]);

  return (
    <ToastProvider>
      <QueryClientProvider client={queryClient}>
        <HashRouter>
          <AnimatedRoutes />
        </HashRouter>
      </QueryClientProvider>
    </ToastProvider>
  );
};
