import React from 'react';
import { AIAnalysisResult } from '../types';
import { SensitivityBadge } from './SensitivityBadge';
import { Sparkles, Check, ArrowRight, ShieldAlert, AlertTriangle } from 'lucide-react';

interface AIRecommendationBannerProps {
  analysis: AIAnalysisResult;
  onApplyRecommendation: () => void;
  onDismiss: () => void;
}

export const AIRecommendationBanner: React.FC<AIRecommendationBannerProps> = ({
  analysis,
  onApplyRecommendation,
  onDismiss,
}) => {
  const { level, categories, category_details, reason, recommendation } = analysis;

  const isSensitive = level === 'HIGH' || level === 'CRITICAL';

  return (
    <div
      className={`p-4 rounded-xl border transition-all animate-fade-in ${
        isSensitive
          ? 'bg-red-50/70 border-red-200 dark:bg-red-950/20 dark:border-red-900/40'
          : level === 'MEDIUM'
          ? 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/20 dark:border-amber-900/40'
          : 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/40'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3.5">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              AI Security Advisory
            </span>
            <SensitivityBadge level={level} size="sm" />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              ({Math.round(analysis.confidence * 100)}% confidence)
            </span>
          </div>

          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {reason}
          </p>

          {category_details && category_details.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {category_details.map((cat, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                  {cat.description} {cat.sample_redacted ? `(${cat.sample_redacted})` : ''}
                </span>
              ))}
            </div>
          )}

          {/* Recommended settings breakdown */}
          <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">
              Recommended Preset: {recommendation.preset_name}
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span>
              {recommendation.view_once
                ? '✓ View once'
                : recommendation.max_views
                ? `✓ Max ${recommendation.max_views} views`
                : '✓ Unlimited views'}
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span>
              ✓ Expire in{' '}
              {recommendation.expiration_minutes < 60
                ? `${recommendation.expiration_minutes} mins`
                : recommendation.expiration_minutes <= 1440
                ? `${recommendation.expiration_minutes / 60} hour(s)`
                : `${recommendation.expiration_minutes / 1440} day(s)`}
            </span>
            {recommendation.require_verification && (
              <>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span>✓ Require recipient OTP</span>
              </>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
          <button
            type="button"
            onClick={onDismiss}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
          >
            Continue with My Settings
          </button>

          <button
            type="button"
            onClick={onApplyRecommendation}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-brand-600 hover:bg-brand-700 active:scale-95 rounded-lg shadow-sm shadow-brand-600/20 transition-all"
          >
            <Check className="w-3.5 h-3.5" />
            Apply Recommendation
          </button>
        </div>
      </div>
    </div>
  );
};
