import React from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { Info, CheckCircle2, AlertTriangle, AlertOctagon, X, Radio } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useWebSocket();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none font-sans">
      {toasts.map((toast) => {
        let icon = <Info className="w-4 h-4 text-cyan-400 shrink-0" />;
        let borderClass = 'border-cyan-800/80 bg-cyber-900 shadow-glow-cyan';
        let badgeClass = 'bg-cyan-950 text-cyan-400 border-cyan-800';

        if (toast.type === 'success') {
          icon = <CheckCircle2 className="w-4 h-4 text-brand-400 shrink-0" />;
          borderClass = 'border-brand-800/80 bg-cyber-900 shadow-glow-emerald';
          badgeClass = 'bg-brand-950 text-brand-400 border-brand-800';
        } else if (toast.type === 'warning') {
          icon = <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
          borderClass = 'border-amber-800/80 bg-cyber-900';
          badgeClass = 'bg-amber-950 text-amber-400 border-amber-800';
        } else if (toast.type === 'error') {
          icon = <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />;
          borderClass = 'border-rose-800/80 bg-cyber-900 shadow-glow-red';
          badgeClass = 'bg-rose-950 text-rose-400 border-rose-800';
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto p-4 rounded-xl border ${borderClass} transition-all duration-200 flex items-start gap-3 animate-slide-up relative overflow-hidden`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wide">
                  {toast.title}
                </h4>
                <span className="text-[9px] font-mono text-slate-500">
                  {new Date(toast.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed font-mono text-[11px]">
                {toast.message}
              </p>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-slate-100 p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
