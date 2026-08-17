import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth';
import { Laptop, Smartphone, Ban, RefreshCw, LogOut, ShieldCheck } from 'lucide-react';

export const Sessions: React.FC = () => {
  const queryClient = useQueryClient();

  const { data: sessions, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['sessions'],
    queryFn: authApi.getSessions,
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: string) => authApi.revokeSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
    },
  });

  const handleRevoke = (id: string) => {
    if (window.confirm('Sign out this device? The cryptographic token will be invalidated immediately.')) {
      revokeMutation.mutate(id);
    }
  };

  const handleSignOutOtherSessions = async () => {
    if (!sessions) return;
    const otherSessions = sessions.filter((s) => !s.is_current && !s.is_revoked);
    if (otherSessions.length === 0) {
      alert('No other active sessions to sign out.');
      return;
    }
    if (window.confirm(`Sign out of ${otherSessions.length} other device(s)?`)) {
      for (const s of otherSessions) {
        await authApi.revokeSession(s.id);
      }
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
    }
  };

  return (
    <div className="space-y-5 animate-fade-up max-w-5xl mx-auto font-sans py-2">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-warm-gray-high/30 pb-4">
        <div>
          <h1 className="font-headline text-base font-bold text-inverse-surface flex items-center gap-2">
            <Laptop className="w-4 h-4 text-secondary" />
            <span>Active Hardware Devices & Sessions</span>
          </h1>
          <p className="text-xs text-on-surface-variant">
            Manage authorized hardware clients, browser sessions, and remote cryptographic session revocation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSignOutOtherSessions}
            className="px-3.5 py-1.5 text-xs font-semibold text-gentle-rose bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/60 rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Revoke Other Sessions</span>
          </button>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="px-3 py-1.5 text-xs font-medium text-inverse-surface hover:text-white bg-warm-gray-low border border-warm-gray-high/60 rounded-xl hover:bg-warm-gray-high transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-secondary' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Sessions List */}
      <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-warm-gray-high/20">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-on-surface-variant font-mono">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto text-secondary mb-2" />
            POLLING HARDWARE SESSIONS...
          </div>
        ) : !sessions || sessions.length === 0 ? (
          <div className="py-16 text-center text-xs text-on-surface-variant space-y-2">
            <ShieldCheck className="w-8 h-8 mx-auto text-secondary/60" />
            <p className="font-headline font-semibold text-inverse-surface">No Active Sessions Recorded</p>
          </div>
        ) : (
          sessions.map((s) => {
            const isMobile = s.device_info?.toLowerCase().includes('mobile') || s.device_info?.toLowerCase().includes('iphone') || s.device_info?.toLowerCase().includes('android');

            return (
              <div
                key={s.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-warm-gray-low/50 transition-colors text-xs font-sans"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="p-2.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-secondary shrink-0 mt-0.5">
                    {isMobile ? (
                      <Smartphone className="w-4 h-4" />
                    ) : (
                      <Laptop className="w-4 h-4" />
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-headline font-semibold text-inverse-surface text-xs">
                        {s.device_info || 'Web Client'}
                      </span>
                      {s.is_current && (
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-tertiary-container/60 text-security-green border border-security-green/40 uppercase">
                          [THIS_DEVICE]
                        </span>
                      )}
                      {s.is_revoked && (
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-rose-950/80 text-gentle-rose border border-rose-800/60 uppercase">
                          [REVOKED]
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-on-surface-variant font-mono pt-0.5">
                      <span>IP: <span className="text-secondary">{s.ip_address || '127.0.0.1'}</span></span>
                      <span>SIGNED_IN: {new Date(s.created_at).toLocaleDateString()}</span>
                      <span>LAST_ACTIVE: {new Date(s.last_active_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                </div>

                {!s.is_current && !s.is_revoked && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(s.id)}
                    disabled={revokeMutation.isPending}
                    className="self-end sm:self-auto px-3 py-1.5 text-xs font-semibold text-gentle-rose bg-rose-950/30 hover:bg-rose-900/50 border border-rose-800/50 rounded-xl transition-colors flex items-center gap-1"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Revoke</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
