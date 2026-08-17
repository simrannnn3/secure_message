import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { messagesApi } from '../api/messages';
import { SensitivityBadge } from '../components/SensitivityBadge';
import { StatusBadge } from '../components/StatusBadge';
import {
  Inbox as InboxIcon,
  Search,
  Key,
  Paperclip,
  Clock,
  Eye,
  RefreshCw,
  ArrowRight,
  PenSquare,
} from 'lucide-react';

export const Inbox: React.FC = () => {
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [sensitivityFilter, setSensitivityFilter] = useState<string>('');

  const { data: messages, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['inbox', { search, unreadOnly, sensitivityFilter }],
    queryFn: () =>
      messagesApi.getInbox({
        search: search.trim() || undefined,
        unread_only: unreadOnly,
        sensitivity: sensitivityFilter || undefined,
      }),
  });

  return (
    <div className="space-y-5 animate-fade-up font-sans max-w-5xl mx-auto py-2">
      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-warm-gray-high/30 pb-4">
        <div>
          <h1 className="font-headline text-base font-bold text-inverse-surface flex items-center gap-2">
            <InboxIcon className="w-4 h-4 text-secondary" />
            <span>Incoming Secure Messages</span>
          </h1>
          <p className="text-xs text-on-surface-variant">
            Messages and protected payload transmissions dispatched to your account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/compose"
            className="px-3.5 py-1.5 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed rounded-xl transition-all flex items-center gap-1.5 shadow-sm hover:scale-105"
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>New Message</span>
          </Link>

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

      {/* Filter and Search Bar */}
      <div className="p-3 rounded-2xl glass-panel flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search received messages..."
            className="w-full pl-8 pr-3.5 py-1.5 text-xs rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary font-sans"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto text-xs">
          <button
            type="button"
            onClick={() => setUnreadOnly(!unreadOnly)}
            className={`px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
              unreadOnly
                ? 'bg-deep-violet/40 text-secondary border-secondary/40'
                : 'text-on-surface-variant border-warm-gray-high/60 bg-warm-gray-low hover:bg-warm-gray-high hover:text-inverse-surface'
            }`}
          >
            Unread Only
          </button>

          <select
            value={sensitivityFilter}
            onChange={(e) => setSensitivityFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface text-xs focus:outline-none focus:border-secondary font-sans"
          >
            <option value="">All Sensitivity</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>
      </div>

      {/* Message Rows */}
      <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-warm-gray-high/20">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-on-surface-variant font-mono">
            <RefreshCw className="w-5 h-5 animate-spin mx-auto text-secondary mb-2" />
            <p>SYNCING RECEIVED MESSAGES...</p>
          </div>
        ) : !messages || messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-on-surface-variant space-y-2">
            <p className="font-headline font-semibold text-inverse-surface text-sm">No Messages in Inbox</p>
            <p className="text-on-surface-variant/70 text-xs">Incoming direct messages will be listed here.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const sender = msg.sender_username || msg.sender_email || 'User';
            const initials = sender.substring(0, 2).toUpperCase();

            return (
              <Link
                key={msg.id}
                to={`/message/${msg.id}`}
                className="p-4 hover:bg-warm-gray-low/50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 group block"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-midnight-blue text-secondary flex items-center justify-center font-headline font-bold text-xs border border-secondary/30 shrink-0 mt-0.5">
                    {initials}
                  </div>

                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-headline font-semibold text-inverse-surface text-xs">
                        {sender}
                      </span>
                      <SensitivityBadge level={msg.sensitivity_level} size="sm" />
                      <StatusBadge status={msg.status} isRevoked={msg.is_revoked} />
                    </div>

                    <h3 className="text-xs font-medium text-inverse-surface group-hover:text-secondary transition-colors truncate">
                      {msg.subject}
                    </h3>

                    <div className="flex flex-wrap items-center gap-3.5 text-[11px] text-on-surface-variant font-mono pt-0.5">
                      {msg.require_verification && (
                        <span className="text-secondary flex items-center gap-1">
                          <Key className="w-3 h-3 text-security-green" /> [OTP] REQUIRED
                        </span>
                      )}
                      {msg.max_views && (
                        <span className="flex items-center gap-1">
                          <Eye className="w-3 h-3 text-secondary" /> {msg.view_count}/{msg.max_views} Views
                        </span>
                      )}
                      {msg.expires_at && (
                        <span className="text-soft-gold flex items-center gap-1">
                          <Clock className="w-3 h-3 text-soft-gold" /> Expires: {new Date(msg.expires_at).toLocaleDateString()}
                        </span>
                      )}
                      {msg.attachment_count > 0 && (
                        <span className="flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> {msg.attachment_count} files
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-warm-gray-high/30 text-xs text-on-surface-variant/70 font-mono">
                  <span>{new Date(msg.created_at).toLocaleDateString()}</span>
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-warm-gray-low group-hover:bg-deep-violet/50 group-hover:text-secondary transition-colors text-inverse-surface">
                    <span>View</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
};
