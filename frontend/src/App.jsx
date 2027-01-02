import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { PerformanceProvider } from './context/PerformanceContext';
import MainLayout from './layouts/MainLayout';
import ErrorBoundary from './components/ErrorBoundary';
import HomePage from './pages/HomePage';
import NoteDetailPage from './pages/NoteDetailPage';
import UploadPage from './pages/UploadPage';
import DashboardPage from './pages/DashboardPage';
import AdminPage from './pages/AdminPage';
import AuthPage from './pages/AuthPage';
import CommunityPage from './pages/CommunityPage';
import StudyToolsPage from './pages/StudyToolsPage';
import PlansPage from './pages/PlansPage';
import ProfilePage from './pages/ProfilePage';
import NotFoundPage from './pages/NotFoundPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  const { language, retranslatePage } = useLanguage();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (language !== 'en') {
      const id = window.setTimeout(() => retranslatePage(), 350);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [pathname, language, retranslatePage]);
  return null;
}

export default function App() {
  return (
    <PerformanceProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <ScrollToTop />
              <MainLayout>
                <ErrorBoundary>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/community" element={<CommunityPage />} />
                    <Route path="/tools" element={<StudyToolsPage />} />
                    <Route path="/plans" element={<PlansPage />} />
                    <Route path="/notes/:id" element={<NoteDetailPage />} />
                    <Route path="/upload" element={<UploadPage />} />
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="/auth" element={<AuthPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </ErrorBoundary>
              </MainLayout>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </PerformanceProvider>
  );
}
