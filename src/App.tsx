import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import React, { Suspense, lazy, useState, useEffect } from 'react';
import Sidebar from './components/layout/Sidebar';
import TopBar from './components/layout/TopBar';
import LoadingSkeleton from './components/ui/LoadingSkeleton';
import ServerStatusBanner from './components/ui/ServerStatusBanner';
import { appStore } from './store/appStore';
import { ToastContainer, ToastData } from './components/ui/Toast';

// Lazy load pages
import { ErrorBoundary } from './components/ui/ErrorBoundary';

const Orders = lazy(() => import('./pages/Orders'));
const OrderDetail = lazy(() => import('./pages/OrderDetail'));
const Reservations = lazy(() => import('./pages/Reservations'));
const Payments = lazy(() => import('./pages/Payments'));
const Settings = lazy(() => import('./pages/Settings'));
const InventoryList = lazy(() => import('./pages/InventoryList'));
const InventoryDetail = lazy(() => import('./pages/InventoryDetail'));
const StockMovement = lazy(() => import('./pages/StockMovement'));
const ProductionList = lazy(() => import('./pages/ProductionList'));
const ProductionDetail = lazy(() => import('./pages/ProductionDetail'));
const Customers = lazy(() => import('./pages/Customers'));
const CustomerDetail = lazy(() => import('./pages/CustomerDetail'));
const SalesReport = lazy(() => import('./pages/SalesReport'));
const Products = lazy(() => import('./pages/Products'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Materials = lazy(() => import('./pages/Materials'));
const MaterialReceipts = lazy(() => import('./pages/MaterialReceipts'));
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage'));
const AccessDenied = lazy(() => import('./pages/AccessDenied'));
const MonoAcquiring = lazy(() => import('./pages/MonoAcquiring'));

function useUser() {
  const [user, setUser] = useState(appStore.getCurrentUser());
  useEffect(() => {
    const unsubscribe = appStore.subscribe(() => {
      setUser(appStore.getCurrentUser());
    });
    return () => unsubscribe();
  }, []);
  return user;
}

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode, allowedRoles: string[] }) {
  const currentUser = useUser();
  
  if (!allowedRoles.includes(currentUser.role)) {
    if (currentUser.role === 'production') {
      return <Navigate to="/production" replace />;
    }
    if (currentUser.role === 'admin') {
      return <Navigate to="/" replace />;
    }
    return <AccessDenied />;
  }
  return <>{children}</>;
}

export default function App() {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  useEffect(() => {
    appStore.checkServerHealth();

    const handleShowToast = (e: Event) => {
      const { detail } = e as CustomEvent;
      setToasts(prev => [...prev, { ...detail, id: Date.now() }]);
    };
    window.addEventListener('show-toast', handleShowToast);

    return () => {
      window.removeEventListener('show-toast', handleShowToast);
    };
  }, []);

  const dismissToast = (id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  return (
    <Router>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <div className="flex min-h-screen bg-[#F5F5F7]">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <TopBar />
          <main className="flex-1 p-4 md:p-10 overflow-y-auto custom-scrollbar">
            <ServerStatusBanner />
            <ErrorBoundary>
              <Suspense fallback={<LoadingSkeleton />}>
                <Routes>
                  {/* Admin Only Routes */}
                  <Route path="/" element={<ProtectedRoute allowedRoles={['admin']}><Orders /></ProtectedRoute>} />
                  <Route path="/orders/:id" element={<ProtectedRoute allowedRoles={['admin']}><OrderDetail /></ProtectedRoute>} />
                  <Route path="/products" element={<ProtectedRoute allowedRoles={['admin']}><Products /></ProtectedRoute>} />
                  <Route path="/products/:id" element={<ProtectedRoute allowedRoles={['admin']}><ProductDetail /></ProtectedRoute>} />
                  <Route path="/customers" element={<ProtectedRoute allowedRoles={['admin']}><Customers /></ProtectedRoute>} />
                  <Route path="/customers/:id" element={<ProtectedRoute allowedRoles={['admin']}><CustomerDetail /></ProtectedRoute>} />
                  <Route path="/reports/sales" element={<ProtectedRoute allowedRoles={['admin']}><SalesReport /></ProtectedRoute>} />
                  <Route path="/payments" element={<ProtectedRoute allowedRoles={['admin']}><Payments /></ProtectedRoute>} />
                  <Route path="/mono-acquiring" element={<ProtectedRoute allowedRoles={['admin']}><MonoAcquiring /></ProtectedRoute>} />
                  <Route path="/settings" element={<ProtectedRoute allowedRoles={['admin']}><Settings /></ProtectedRoute>} />
                  <Route path="/materials" element={<ProtectedRoute allowedRoles={['admin', 'production']}><Materials /></ProtectedRoute>} />
                  <Route path="/material-receipts" element={<ProtectedRoute allowedRoles={['admin', 'production']}><MaterialReceipts /></ProtectedRoute>} />
                  <Route path="/warehouse" element={<ProtectedRoute allowedRoles={['admin']}><PlaceholderPage title="Склад" /></ProtectedRoute>} />
                  <Route path="/warehouse/reservations" element={<ProtectedRoute allowedRoles={['admin']}><Reservations /></ProtectedRoute>} />
                  <Route path="/inventory" element={<ProtectedRoute allowedRoles={['admin']}><InventoryList /></ProtectedRoute>} />
                  <Route path="/inventory/:id" element={<ProtectedRoute allowedRoles={['admin']}><InventoryDetail /></ProtectedRoute>} />
                  <Route path="/stock-movement" element={<ProtectedRoute allowedRoles={['admin']}><StockMovement /></ProtectedRoute>} />
                  
                  {/* Shared Routes */}
                  <Route path="/production" element={<ProtectedRoute allowedRoles={['admin', 'production']}><ProductionList /></ProtectedRoute>} />
                  <Route path="/production/:id" element={<ProtectedRoute allowedRoles={['admin', 'production']}><ProductionDetail /></ProtectedRoute>} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </Router>
  );
}
