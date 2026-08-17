import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { messagesApi } from '../api/messages';
import { SensitivityBadge } from '../components/SensitivityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { ShareModal } from '../components/ShareModal';
import {
  Send as SendIcon,
  Search,
  Ban,
  Link2,
  Clock,
  RefreshCw,
  ArrowRight,
  Key,
  Eye,
  FileText,
  Shield,
  PenSquare,
  Lock,
} from 'lucide-react';

export const Sent: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [activeShareMessage, setActiveShareMessage] = useState<{ id: string; subject: string } | null>(null);

  const { data: messages, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['sent', { search }],
    queryFn: () => messagesApi.getSent({ search: search.trim() || undefined }),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => messagesApi.revokeMessage(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sent'] });
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
    },
  });

  const handleRevoke = (id: string, subject: string) => {
    if (window.confirm(`Revoke access to "${subject}"? Recipients will immediately lose access to decrypt.`)) {
      revokeMutation.mutate(id);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up font-sans max-w-5xl mx-auto py-2">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-warm-gray-high/30 pb-4">
        <div>
          <h1 className="font-headline text-base font-bold text-inverse-surface flex items-center gap-2">
            <SendIcon className="w-4 h-4 text-secondary" />
            <span>Vault Archive & Sent Messages</span>
          </h1>
          <p className="text-xs text-on-surface-variant">
            Dispatched records, view counts, TTL expiration timers, and sender access revocation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/compose"
            className="px-3.5 py-1.5 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed rounded-xl transition-all flex items-center gap-1.5 shadow-[0_0_15px_rgba(209,188,255,0.25)] hover:scale-105"
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>New Message</span>
          </Link>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="px-3 py-1.5 text-xs font-medium text-on-surface-variant hover:text-inverse-surface bg-warm-gray-low border border-warm-gray-high/60 rounded-xl hover:bg-warm-gray-high transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-secondary' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="p-3 rounded-2xl glass-panel flex items-center justify-between">
        <div className="relative w-full max-w-xs">
          <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter sent vault records..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary transition-colors font-sans"
          />
        </div>
      </div>

      {/* Clean Glass Row List */}
      <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-warm-gray-high/20">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-on-surface-variant font-mono">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto text-secondary mb-2" />
            LOADING VAULT RECORDS...
          </div>
        ) : !messages || messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-on-surface-variant space-y-3">
            <p className="font-headline font-semibold text-inverse-surface text-sm">No Sent Messages Recorded</p>
            <p className="text-on-surface-variant text-xs font-sans max-w-sm mx-auto">
              Messages you dispatch will be indexed here with access limits and real-time revocation controls.
            </p>
            <Link
              to="/compose"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed rounded-xl shadow-[0_0_15px_rgba(209,188,255,0.3)] transition-all hover:scale-105"
            >
              <PenSquare className="w-3.5 h-3.5" />
              <span>Compose First Message</span>
            </Link>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-warm-gray-low/50 transition-colors group text-xs font-sans"
            >
              {/* Recipient & Subject Info */}
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-headline font-semibold text-secondary text-xs">
                    TO: {msg.recipient_emails.join(', ')}
                  </span>
                  <SensitivityBadge level={msg.sensitivity_level} size="sm" />
                  <StatusBadge status={msg.status} isRevoked={msg.is_revoked} />
                </div>

                <Link
                  to={`/message/${msg.id}`}
                  className="font-medium text-inverse-surface group-hover:text-secondary transition-colors block truncate text-xs"
                >
                  {msg.subject}
                </Link>

                <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-on-surface-variant font-mono pt-0.5">
                  <span className="text-inverse-surface flex items-center gap-1">
                    <Eye className="w-3 h-3 text-secondary" />
                    [VIEWS] {msg.view_count} / {msg.max_views ?? '∞'}
                  </span>

                  {msg.require_verification && (
                    <span className="text-secondary flex items-center gap-1">
                      <Key className="w-3 h-3 text-security-green" /> [OTP] REQUIRED
                    </span>
                  )}

                  {msg.expires_at && (
                    <span className="text-soft-gold flex items-center gap-1">
                      <Clock className="w-3 h-3 text-soft-gold" /> [EXP] {new Date(msg.expires_at).toLocaleDateString()}
                    </span>
                  )}

                  <span className="text-on-surface-variant/70">
                    {new Date(msg.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0 self-end md:self-center pt-2 md:pt-0 border-t md:border-t-0 border-warm-gray-high/30 font-sans">
                {!msg.is_revoked && msg.status !== 'EXPIRED' && msg.status !== 'DESTROYED' && (
                  <button
                    type="button"
                    onClick={() => setActiveShareMessage({ id: msg.id, subject: msg.subject })}
                    className="px-3 py-1.5 text-xs font-medium text-inverse-surface hover:text-white bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 rounded-xl transition-colors flex items-center gap-1.5"
                    title="Generate share link"
                  >
                    <Link2 className="w-3.5 h-3.5 text-secondary" />
                    <span>Share Link</span>
                  </button>
                )}

                {!msg.is_revoked && msg.status !== 'EXPIRED' && msg.status !== 'DESTROYED' && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(msg.id, msg.subject)}
                    disabled={revokeMutation.isPending}
                    className="px-3 py-1.5 text-xs font-medium text-gentle-rose bg-rose-950/30 hover:bg-rose-900/50 border border-rose-800/50 rounded-xl transition-colors flex items-center gap-1.5"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Revoke</span>
                  </button>
                )}

                <Link
                  to={`/message/${msg.id}`}
                  className="p-2 rounded-xl bg-warm-gray-low hover:bg-deep-violet/40 hover:text-secondary text-on-surface-variant transition-colors"
                  title="View details"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))
        )}
      </div>

      {activeShareMessage && (
        <ShareModal
          isOpen={!!activeShareMessage}
          onClose={() => setActiveShareMessage(null)}
          messageId={activeShareMessage.id}
          messageSubject={activeShareMessage.subject}
        />
      )}
    </div>
  );
};
