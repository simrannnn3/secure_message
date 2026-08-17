import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { securityApi } from '../api/security';
import {
  ShieldCheck,
  ShieldAlert,
  Info,
  Key,
  LogIn,
  LogOut,
  Send,
  Eye,
  Ban,
  Link2,
  RefreshCw,
  Activity,
  Laptop,
  Lock,
} from 'lucide-react';

export const SecurityActivity: React.FC = () => {
  const [severityFilter, setSeverityFilter] = useState<string>('');

  const { data: events, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['security_activity', { severityFilter }],
    queryFn: () => securityApi.getActivity({ severity: severityFilter || undefined }),
  });

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'LOGIN_SUCCESS':
      case 'SESSION_CREATED':
        return <LogIn className="w-4 h-4 text-security-green" />;
      case 'LOGIN_FAILED':
      case 'SUSPICIOUS_ACCESS':
        return <ShieldAlert className="w-4 h-4 text-gentle-rose" />;
      case 'LOGOUT':
      case 'SESSION_REVOKED':
        return <LogOut className="w-4 h-4 text-on-surface-variant" />;
      case 'PASSWORD_CHANGE':
        return <Key className="w-4 h-4 text-secondary" />;
      case 'MESSAGE_SENT':
        return <Send className="w-4 h-4 text-security-green" />;
      case 'MESSAGE_VIEWED':
        return <Eye className="w-4 h-4 text-secondary" />;
      case 'MESSAGE_REVOKED':
        return <Ban className="w-4 h-4 text-gentle-rose" />;
      case 'SHARE_LINK_CREATED':
      case 'SHARE_LINK_ACCESSED':
        return <Link2 className="w-4 h-4 text-secondary" />;
      case 'OTP_REQUESTED':
      case 'OTP_VERIFICATION_SUCCESS':
      case 'OTP_VERIFICATION_FAILED':
        return <Key className="w-4 h-4 text-soft-gold" />;
      default:
        return <Info className="w-4 h-4 text-on-surface-variant" />;
    }
  };

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'CRITICAL':
        return <span className="px-2 py-0.5 text-[9px] font-mono font-bold rounded bg-rose-950/80 text-gentle-rose border border-rose-800/60 uppercase tracking-widest">[CRITICAL]</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 text-[9px] font-mono font-bold rounded bg-orange-950/80 text-orange-300 border border-orange-800/60 uppercase tracking-widest">[HIGH]</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 text-[9px] font-mono font-bold rounded bg-amber-950/80 text-soft-gold border border-amber-800/60 uppercase tracking-widest">[MEDIUM]</span>;
      default:
        return <span className="px-2 py-0.5 text-[9px] font-mono font-medium rounded bg-warm-gray-low text-on-surface-variant border border-warm-gray-high/60 uppercase tracking-widest">[INFO]</span>;
    }
  };

  return (
    <div className="space-y-5 animate-fade-up max-w-5xl mx-auto font-sans py-2">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-warm-gray-high/30 pb-4">
        <div>
          <h1 className="font-headline text-base font-bold text-inverse-surface flex items-center gap-2">
            <Activity className="w-4 h-4 text-secondary" />
            <span>Security Activity & Audit Log</span>
          </h1>
          <p className="text-xs text-on-surface-variant">
            Immutable cryptographic audit timeline of authentication, decryption receipts, and governance events.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="self-start sm:self-auto px-3.5 py-1.5 text-xs font-sans font-medium text-inverse-surface hover:text-white bg-warm-gray-low border border-warm-gray-high/60 rounded-xl hover:bg-warm-gray-high transition-colors flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-secondary' : ''}`} />
          <span>Refresh Log</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-3 rounded-2xl glass-panel flex items-center justify-between font-sans text-xs">
        <span className="text-xs font-semibold text-inverse-surface">
          Filter by Severity:
        </span>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface text-xs focus:outline-none focus:border-secondary font-sans"
        >
          <option value="">All Events</option>
          <option value="INFO">Info</option>
          <option value="MEDIUM">Medium</option>
          <option value="HIGH">High</option>
          <option value="CRITICAL">Critical</option>
        </select>
      </div>

      {/* Audit Log Timeline */}
      <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-warm-gray-high/20">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-on-surface-variant font-mono">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto text-secondary mb-2" />
            STREAMING AUDIT LOG...
          </div>
        ) : !events || events.length === 0 ? (
          <div className="py-16 text-center text-xs text-on-surface-variant space-y-2">
            <ShieldCheck className="w-8 h-8 mx-auto text-secondary/60" />
            <p className="font-headline font-semibold text-inverse-surface">No Security Events Recorded</p>
            <p className="text-on-surface-variant/70 text-xs">System access and authentication receipts will stream here in real time.</p>
          </div>
        ) : (
          events.map((ev) => (
            <div
              key={ev.id}
              className="p-4 hover:bg-warm-gray-low/50 flex items-start justify-between gap-3 transition-colors text-xs font-sans"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="p-2.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 shrink-0 mt-0.5">
                  {getEventIcon(ev.event_type)}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-headline font-semibold text-inverse-surface text-xs">
                      {ev.event_type}
                    </span>
                    {getSeverityBadge(ev.severity)}
                  </div>

                  {ev.details && (
                    <p className="text-on-surface-variant text-[11px] truncate max-w-lg bg-warm-gray-low/80 px-2 py-0.5 rounded-md border border-warm-gray-high/40 font-mono">
                      {JSON.stringify(ev.details)}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[10px] text-on-surface-variant/70 font-mono pt-0.5">
                    {ev.ip_address && <span>IP: <span className="text-secondary">{ev.ip_address}</span></span>}
                    {ev.user_agent && <span className="truncate max-w-[240px]">CLIENT: {ev.user_agent}</span>}
                  </div>
                </div>
              </div>

              <span className="text-[11px] text-on-surface-variant/70 shrink-0 font-mono">
                {new Date(ev.created_at).toLocaleString()}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
