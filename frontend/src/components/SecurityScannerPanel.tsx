import React from 'react';
import type { AIAnalysisResult } from '../types';
import { SensitivityBadge } from './SensitivityBadge';
import { ShieldAlert, ShieldCheck, Sparkles, Check, ArrowRight, Radar, AlertTriangle, Lock } from 'lucide-react';

interface SecurityScannerPanelProps {
  analysis: AIAnalysisResult | null;
  isScanning: boolean;
  onApplyPolicy: () => void;
  onManualOverride: () => void;
}

export const SecurityScannerPanel: React.FC<SecurityScannerPanelProps> = ({
  analysis,
  isScanning,
  onApplyPolicy,
  onManualOverride,
}) => {
  return (
    <div className="cyber-panel p-5 border border-cyber-750 bg-cyber-900/90 shadow-md flex flex-col justify-between h-full font-mono relative overflow-hidden">
      {/* Background technical accent */}
      <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
        <Radar className="w-32 h-32 text-brand-400" />
      </div>

      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-cyber-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-brand-950 border border-brand-800 text-brand-400 flex items-center justify-center">
              <Radar className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            </div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              SECURITY ANALYSIS
            </span>
          </div>

          <span className="text-[10px] px-2 py-0.5 rounded bg-cyber-950 text-slate-400 border border-cyber-800 uppercase">
            {isScanning ? 'SCANNING...' : analysis ? 'ANALYSIS COMPLETE' : 'AWAITING INPUT'}
          </span>
        </div>

        {/* Content State */}
        {isScanning ? (
          <div className="py-12 text-center space-y-3">
            <div className="relative w-12 h-12 mx-auto">
              <div className="absolute inset-0 rounded-full border-2 border-brand-500/20 animate-ping" />
              <div className="w-12 h-12 rounded-full border-2 border-brand-500 border-t-transparent animate-spin flex items-center justify-center">
                <Radar className="w-5 h-5 text-brand-400" />
              </div>
            </div>
            <p className="text-xs font-medium text-slate-300">
              Scanning message for credentials, API keys & high-entropy secrets...
            </p>
            <p className="text-[10px] text-slate-500 font-mono">
              Running heuristic inspection & Luhn checksum
            </p>
          </div>
        ) : !analysis ? (
          <div className="py-10 text-center space-y-2 text-slate-500">
            <Lock className="w-8 h-8 mx-auto text-slate-600 opacity-60" />
            <p className="text-xs text-slate-400">
              Automated sensitivity scanner is active.
            </p>
            <p className="text-[11px] text-slate-500 leading-relaxed font-sans max-w-xs mx-auto">
              Type your message content or subject to trigger automated sensitivity detection and policy recommendations.
            </p>
          </div>
        ) : (
          <div className="space-y-4 animate-fade-in text-xs">
            {/* Risk Level Badge & Score */}
            <div className="p-3.5 rounded-xl bg-cyber-950 border border-cyber-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-slate-400">
                  Risk Level
                </span>
                <SensitivityBadge level={analysis.level} size="md" />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-cyber-850 font-mono">
                <span>Scanner Confidence:</span>
                <span className="font-bold text-slate-200">
                  {Math.round(analysis.confidence * 100)}%
                </span>
              </div>
            </div>

            {/* Findings & Category Details */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Detection Findings
              </span>
              <p className="text-xs text-slate-300 font-sans leading-relaxed bg-cyber-950/60 p-2.5 rounded-lg border border-cyber-800/80">
                {analysis.reason}
              </p>

              {analysis.category_details && analysis.category_details.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {analysis.category_details.map((cat, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-cyber-950 border border-cyber-800 flex items-center justify-between text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-400" />
                        <span className="font-medium text-slate-200">{cat.description}</span>
                      </div>
                      {cat.sample_redacted && (
                        <span className="text-slate-500 font-mono text-[10px]">
                          {cat.sample_redacted}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recommendation Box */}
            <div className="p-3.5 rounded-xl bg-brand-950/30 border border-brand-800/60 space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-brand-400" />
                <span className="font-bold uppercase tracking-wider text-brand-300">
                  Security Recommendation
                </span>
              </div>

              <div className="space-y-1 text-[11px] text-slate-300 pl-6">
                <p>• Preset: <strong>{analysis.recommendation.preset_name}</strong></p>
                <p>• {analysis.recommendation.view_once ? 'View Once (Immediate self-destruct)' : analysis.recommendation.max_views ? `Max ${analysis.recommendation.max_views} Views` : 'Unlimited Views'}</p>
                <p>• Lifespan: {analysis.recommendation.expiration_minutes < 60 ? `${analysis.recommendation.expiration_minutes} minutes` : `${analysis.recommendation.expiration_minutes / 60} hour(s)`}</p>
                {analysis.recommendation.require_verification && (
                  <p className="text-cyan-400">• Require 6-digit Recipient OTP</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Action Buttons */}
      {analysis && (
        <div className="pt-4 border-t border-cyber-800 space-y-2">
          <button
            type="button"
            onClick={onApplyPolicy}
            className="w-full py-2.5 px-3 rounded-xl bg-brand-600 hover:bg-brand-500 active:scale-98 text-white font-mono font-semibold text-xs transition-all shadow-glow-sm flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            Apply Recommended Policy
          </button>
          <button
            type="button"
            onClick={onManualOverride}
            className="w-full py-2 px-3 rounded-xl bg-cyber-950 hover:bg-cyber-800 text-slate-400 hover:text-slate-200 text-[11px] font-mono transition-colors text-center"
          >
            Keep Manual Configuration
          </button>
        </div>
      )}
    </div>
  );
};
