import React from 'react';
import type { SensitivityLevel } from '../types';
import { ShieldCheck, ShieldAlert, AlertTriangle, Shield } from 'lucide-react';

interface SensitivityBadgeProps {
  level: SensitivityLevel;
  showIcon?: boolean;
  size?: 'sm' | 'md';
}

export const SensitivityBadge: React.FC<SensitivityBadgeProps> = ({
  level,
  showIcon = true,
  size = 'sm',
}) => {
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';

  switch (level) {
    case 'CRITICAL':
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md font-medium bg-rose-950/70 text-rose-300 border border-rose-800/50 ${sizeClasses}`}
        >
          {showIcon && <ShieldAlert className="w-3 h-3 text-rose-400" />}
          Critical
        </span>
      );
    case 'HIGH':
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md font-medium bg-orange-950/70 text-orange-300 border border-orange-800/50 ${sizeClasses}`}
        >
          {showIcon && <AlertTriangle className="w-3 h-3 text-orange-400" />}
          High
        </span>
      );
    case 'MEDIUM':
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md font-medium bg-amber-950/70 text-amber-300 border border-amber-800/50 ${sizeClasses}`}
        >
          {showIcon && <Shield className="w-3 h-3 text-amber-400" />}
          Medium
        </span>
      );
    case 'LOW':
    default:
      return (
        <span
          className={`inline-flex items-center gap-1 rounded-md font-medium bg-emerald-950/70 text-emerald-300 border border-emerald-800/50 ${sizeClasses}`}
        >
          {showIcon && <ShieldCheck className="w-3 h-3 text-emerald-400" />}
          Normal
        </span>
      );
  }
};
