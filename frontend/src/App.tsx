import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ActiveProfileProvider } from "./context/ActiveProfileContext";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { SignUpPage } from "./pages/SignUpPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { ToastProvider } from "./components/ui/ToastContext";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const ProfilesPage = lazy(() => import("./pages/ProfilesPage").then((m) => ({ default: m.ProfilesPage })));
const JobDescriptionsPage = lazy(() =>
  import("./pages/JobDescriptionsPage").then((m) => ({ default: m.JobDescriptionsPage }))
);
const ResumeBuilderPage = lazy(() =>
  import("./pages/ResumeBuilderPage").then((m) => ({ default: m.ResumeBuilderPage }))
);
const ResumesPage = lazy(() => import("./pages/ResumesPage").then((m) => ({ default: m.ResumesPage })));
const AtsAnalysisPage = lazy(() =>
  import("./pages/AtsAnalysisPage").then((m) => ({ default: m.AtsAnalysisPage }))
);
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const GitHubPage = lazy(() => import("./pages/GitHubPage").then((m) => ({ default: m.GitHubPage })));
const ImportResumePage = lazy(() =>
  import("./pages/ImportResumePage").then((m) => ({ default: m.ImportResumePage }))
);
const CoverLetterPage = lazy(() =>
  import("./pages/CoverLetterPage").then((m) => ({ default: m.CoverLetterPage }))
);

const PageLoader: React.FC = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
      <p className="text-xs font-medium text-slate-400">Loading workspace...</p>
    </div>
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 30, // 30 seconds
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const RootRoute: React.FC = () => {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-text-muted">
        <div className="w-8 h-8 border-2 border-[#17263C] dark:border-[#B79A65] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  return session ? <Navigate to="/dashboard" replace /> : <LandingPage />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <ActiveProfileProvider>
              <BrowserRouter>
                <Suspense fallback={<PageLoader />}>
                  <Routes>
                {/* Public Marketing & Auth Routes */}
                <Route path="/" element={<RootRoute />} />
                <Route path="/landing" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignUpPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/auth/callback" element={<AuthCallbackPage />} />

                {/* Protected Application Workspace */}
                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/profiles" element={<ProfilesPage />} />
                  <Route path="/github" element={<GitHubPage />} />
                  <Route path="/import" element={<ImportResumePage />} />
                  <Route path="/job-descriptions" element={<JobDescriptionsPage />} />
                  <Route path="/builder" element={<ResumeBuilderPage />} />
                  <Route path="/resumes" element={<ResumesPage />} />
                  <Route path="/cover-letters" element={<CoverLetterPage />} />
                  <Route path="/history" element={<Navigate to="/resumes" replace />} />
                  <Route path="/ats" element={<AtsAnalysisPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </ActiveProfileProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
