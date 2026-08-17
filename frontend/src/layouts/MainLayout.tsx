import React from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { SideNavBar } from '../components/SideNavBar';
import { TopHeader } from '../components/TopHeader';
import { ToastContainer } from '../components/ToastContainer';
import { VaultShaderBackground } from '../components/VaultShaderBackground';
import { Loader2 } from 'lucide-react';

export const MainLayout: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-obsidian-deep font-sans">
        <div className="flex flex-col items-center gap-3 text-xs text-on-surface-variant font-mono">
          <Loader2 className="w-6 h-6 text-security-green animate-spin" />
          <p className="tracking-wider">INITIALIZING SECURE SESSION...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const isFullHeightChat = location.pathname === '/dashboard' || location.pathname === '/inbox';

  return (
    <div className="h-screen w-screen bg-obsidian-deep text-on-surface font-sans overflow-hidden relative selection:bg-deep-violet selection:text-secondary flex">
      {/* WebGL Deep Vault Animated Waves & Glowing Data Points Background */}
      <VaultShaderBackground />

      {/* Side Navigation Bar (w-20 shrink-0) */}
      <SideNavBar />

      {/* Main Content Workspace Container (Takes remaining width and height) */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative z-10 overflow-hidden">
        {/* Top Header App Bar (Natural flow h-16, never covers page content) */}
        <TopHeader />

        {/* Dynamic Page Outlet Container */}
        <main className={`flex-1 min-h-0 ${isFullHeightChat ? 'overflow-hidden flex' : 'overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-5xl w-full mx-auto'}`}>
          <Outlet />
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
