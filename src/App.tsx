import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { HostelProvider, useHostel } from '@/context/HostelContext';
import { AppShell } from '@/components/AppShell';
import { SignInPage } from '@/pages/SignInPage';
import { SignUpPage } from '@/pages/SignUpPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { MealsPage } from '@/pages/MealsPage';
import { PurchasesPage } from '@/pages/PurchasesPage';
import { SettlementsPage } from '@/pages/SettlementsPage';
import { MembersPage } from '@/pages/MembersPage';
import { SettingsPage } from '@/pages/SettingsPage';
import type { ReactNode } from 'react';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { hostel, loading: hostelLoading } = useHostel();

  if (loading || hostelLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="text-stone-400 text-sm">Loading...</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!hostel) return <Navigate to="/onboarding" replace />;

  return <AppShell>{children}</AppShell>;
}

function AuthRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { hostel, loading: hostelLoading } = useHostel();

  if (loading || hostelLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="text-stone-400 text-sm">Loading...</div>
      </div>
    );
  }

  if (user && hostel) return <Navigate to="/app" replace />;
  if (user && !hostel) return <Navigate to="/onboarding" replace />;

  return <>{children}</>;
}

function OnboardingRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { hostel, loading: hostelLoading } = useHostel();

  if (loading || hostelLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="text-stone-400 text-sm">Loading...</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (hostel) return <Navigate to="/app" replace />;

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <HostelProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<AuthRoute><SignInPage /></AuthRoute>} />
            <Route path="/signup" element={<AuthRoute><SignUpPage /></AuthRoute>} />
            <Route path="/onboarding" element={<OnboardingRoute><OnboardingPage /></OnboardingRoute>} />
            <Route path="/app" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
            <Route path="/app/meals" element={<ProtectedRoute><MealsPage /></ProtectedRoute>} />
            <Route path="/app/purchases" element={<ProtectedRoute><PurchasesPage /></ProtectedRoute>} />
            <Route path="/app/settlements" element={<ProtectedRoute><SettlementsPage /></ProtectedRoute>} />
            <Route path="/app/members" element={<ProtectedRoute><MembersPage /></ProtectedRoute>} />
            <Route path="/app/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
      </HostelProvider>
    </AuthProvider>
  );
}
