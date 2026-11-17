import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FilterProvider } from './context/FilterContext';
import { LoginPage } from './components/auth/LoginPage';
import { TeamLeadPortal } from './components/field/TeamLeadPortal';
import { Loader2 } from 'lucide-react';

const AdminDashboardLayout = React.lazy(() => import('./AdminDashboardLayout'));

function AppRoot() {
  const { user, isAuthenticated, isLoading } = useAuth();

  // 1. Initial Session Verification (from GET /api/auth/me)
  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#02060D] text-white font-sans">
        <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-[#060D19] border border-white/10 shadow-2xl">
          <Loader2 className="w-6 h-6 text-[#00E599] animate-spin" />
          <div>
            <div className="text-sm font-bold text-white leading-tight">NH-334 Operations Portal</div>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">Restoring verified session...</div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated: Full-Screen Dedicated Login Gatekeeper
  // (Prevents loading of Executive Dashboard, GIS maps, S-Curves, and DPR analytics)
  if (!isAuthenticated || !user) {
    return <LoginPage />;
  }

  // 3. Team Lead: Dedicated Field Portal
  // (Directly routes to Field Work Entry and Photo Verification; no Executive modules loaded)
  if (user.role === 'team_lead') {
    return <TeamLeadPortal />;
  }

  // 4. Admin: Executive Dashboard Layout (Code-Split via React.lazy)
  // (Provides Executive Summary, DPR Analytics, GIS Maps, Strip Charts, Excel Upload + Corridor Field Review)
  if (user.role === 'admin') {
    return (
      <FilterProvider>
        <React.Suspense
          fallback={
            <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#070B14] text-white font-sans">
              <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-[#0C1220] border border-white/10 shadow-2xl">
                <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
                <div>
                  <div className="text-sm font-bold text-white leading-tight">NH-334 Executive Suite</div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">Loading corridor models & analytics...</div>
                </div>
              </div>
            </div>
          }
        >
          <AdminDashboardLayout />
        </React.Suspense>
      </FilterProvider>
    );
  }

  // Fallback to Login
  return <LoginPage />;
}

export function App() {
  return (
    <AuthProvider>
      <AppRoot />
    </AuthProvider>
  );
}

export default App;
