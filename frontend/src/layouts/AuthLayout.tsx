import React from 'react';
import { Outlet, Navigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Shield, Lock } from 'lucide-react';
import { ToastContainer } from '../components/ToastContainer';

export const AuthLayout: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 bg-slate-950 text-slate-200 font-sans relative">
      {/* Header / Brand */}
      <div className="mb-6 text-center space-y-1.5">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-950 border border-emerald-500/60 flex items-center justify-center text-emerald-400">
            <Shield className="w-5 h-5" />
          </div>
          <span className="font-bold text-xl tracking-tight text-white">
            Secure Message Box
          </span>
        </Link>
        <p className="text-xs text-slate-400 max-w-xs mx-auto">
          Private, encrypted messaging with custom access controls
        </p>
      </div>

      {/* Auth Card */}
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8">
        <Outlet />
      </div>

      {/* Footer Info */}
      <div className="mt-8 text-center text-xs text-slate-500 flex items-center gap-1.5">
        <Lock className="w-3.5 h-3.5 text-emerald-400" />
        <span>Protected with end-to-end encrypted messaging</span>
      </div>

      <ToastContainer />
    </div>
  );
};
