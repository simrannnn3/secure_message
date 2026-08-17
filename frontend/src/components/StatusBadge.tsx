import React from 'react';
import type { MessageStatus } from '../types';
import { Ban, Check, Eye, Clock, Flame, Calendar, CheckCheck } from 'lucide-react';

interface StatusBadgeProps {
  status: MessageStatus;
  isRevoked?: boolean;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, isRevoked, size = 'sm' }) => {
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';

  if (isRevoked || status === 'REVOKED') {
    return (
      <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-rose-950/70 text-rose-300 border border-rose-800/50 ${sizeClasses}`}>
        <Ban className="w-2.5 h-2.5 text-rose-400" />
        Revoked
      </span>
    );
  }

  switch (status) {
    case 'SCHEDULED':
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-cyan-950/70 text-cyan-300 border border-cyan-800/50 ${sizeClasses}`}>
          <Calendar className="w-2.5 h-2.5 text-cyan-400" />
          Scheduled
        </span>
      );
    case 'SENT':
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-chat-bg text-slate-300 border border-chat-border ${sizeClasses}`}>
          <Check className="w-2.5 h-2.5 text-slate-400" />
          Sent
        </span>
      );
    case 'DELIVERED':
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-blue-950/70 text-blue-300 border border-blue-800/50 ${sizeClasses}`}>
          <CheckCheck className="w-2.5 h-2.5 text-blue-400" />
          Delivered
        </span>
      );
    case 'VIEWED':
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-emerald-950/70 text-emerald-300 border border-emerald-800/50 ${sizeClasses}`}>
          <Eye className="w-2.5 h-2.5 text-emerald-400" />
          Viewed
        </span>
      );
    case 'EXPIRED':
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-amber-950/70 text-amber-300 border border-amber-800/50 ${sizeClasses}`}>
          <Clock className="w-2.5 h-2.5 text-amber-400" />
          Expired
        </span>
      );
    case 'DESTROYED':
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-rose-950/70 text-rose-300 border border-rose-800/50 ${sizeClasses}`}>
          <Flame className="w-2.5 h-2.5 text-rose-400" />
          Unavailable
        </span>
      );
    default:
      return (
        <span className={`inline-flex items-center gap-1 rounded-md font-medium bg-chat-bg text-slate-400 border border-chat-border ${sizeClasses}`}>
          {status}
        </span>
      );
  }
};
