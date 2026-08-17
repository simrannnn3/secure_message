import React from 'react';
import { useWebSocket } from '../context/WebSocketContext';
import { ShieldCheck, Lock, Activity, Cpu } from 'lucide-react';

export const SecurityStatusPanel: React.FC = () => {
  const { isConnected } = useWebSocket();

  return (
    <div className="cyber-card p-4 border border-cyber-750 bg-cyber-900/90 shadow-sm relative overflow-hidden">
      {/* Subtle top indicator bar */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-brand-500 via-cyan-500 to-transparent" />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left header */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-brand-950 border border-brand-800/80 text-brand-400 flex items-center justify-center shadow-glow-sm">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-brand-400">
                SYSTEM STATUS
              </span>
              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800/50">
                OPERATIONAL
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Zero-knowledge encrypted transmission pipeline
            </p>
          </div>
        </div>

        {/* Right status indicators */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 font-mono text-[11px]">
          {/* Encryption */}
          <div className="flex items-center gap-2 p-2 rounded-lg bg-cyber-950/70 border border-cyber-800">
            <span className="w-2 h-2 rounded-full bg-brand-500 shadow-[0_0_8px_#10b981]" />
            <div className="min-w-0">
              <p className="text-[10px] text-slate-500 uppercase">Encryption</p>
              <p className="font-semibold text-slate-200 truncate">AES-GCM-256</p>
            </div>
          </div>

          {/* Secure Channel */}
          <div className="flex items-center gap-2 p-2 rounded-lg bg-cyber-950/70 border border-cyber-800">
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#06b6d4]" />
            <div className="min-w-0">
              <p className="text-[10px] text-slate-500 uppercase">Secure Link</p>
              <p className="font-semibold text-slate-200 truncate">TLS / WSS</p>
            </div>
          </div>

          {/* Real-time sync */}
          <div className="flex items-center gap-2 p-2 rounded-lg bg-cyber-950/70 border border-cyber-800">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected
                  ? 'bg-emerald-500 shadow-[0_0_8px_#10b981] animate-pulse'
                  : 'bg-slate-500'
              }`}
            />
            <div className="min-w-0">
              <p className="text-[10px] text-slate-500 uppercase">Real-Time Sync</p>
              <p className="font-semibold text-slate-200 truncate">
                {isConnected ? 'CONNECTED' : 'STANDBY'}
              </p>
            </div>
          </div>

          {/* Threat detection */}
          <div className="flex items-center gap-2 p-2 rounded-lg bg-cyber-950/70 border border-cyber-800">
            <span className="w-2 h-2 rounded-full bg-brand-500 shadow-[0_0_8px_#10b981]" />
            <div className="min-w-0">
              <p className="text-[10px] text-slate-500 uppercase">Threat Scanner</p>
              <p className="font-semibold text-slate-200 truncate">ACTIVE</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
