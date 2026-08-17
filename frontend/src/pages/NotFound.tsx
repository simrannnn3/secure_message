import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export const NotFound: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-chat-bg text-slate-200 text-center space-y-4 font-sans">
      <div className="w-14 h-14 rounded-2xl bg-chat-sidebar border border-chat-border text-rose-400 flex items-center justify-center shadow-lg">
        <ShieldAlert className="w-7 h-7" />
      </div>
      <h1 className="text-4xl font-extrabold tracking-tight text-white">404</h1>
      <div className="space-y-1">
        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-rose-950/80 text-rose-300 border border-rose-800/60">
          Page Not Found
        </span>
        <p className="text-xs text-slate-400 max-w-sm pt-2">
          The requested page or message route does not exist.
        </p>
      </div>
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-colors shadow-sm"
      >
        <ArrowLeft className="w-4 h-4" />
        Return to Messages
      </Link>
    </div>
  );
};
