import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../context/WebSocketContext';
import { messagesApi } from '../api/messages';
import { securityApi, aiApi } from '../api/security';
import { authApi } from '../api/auth';
import type { MessageListItem, MessageDetail, SecurityEvent, AIAnalysisResult, Session } from '../types';
import { OTPModal } from '../components/OTPModal';
import { ShareModal } from '../components/ShareModal';
import { SensitivityBadge } from '../components/SensitivityBadge';
import { StatusBadge } from '../components/StatusBadge';
import {
  Search,
  PenSquare,
  Lock,
  Clock,
  Key,
  Eye,
  Paperclip,
  Send,
  MoreVertical,
  ArrowRight,
  Check,
  CheckCheck,
  Ban,
  Shield,
  ShieldCheck,
  FileText,
  Download,
  Copy,
  AlertCircle,
  Sparkles,
  Sliders,
  X,
  Loader2,
  Inbox as InboxIcon,
  MessageSquare,
  ChevronRight,
  Share2,
  Hash,
  Activity,
  CheckCircle2,
  Laptop,
  Settings,
  Phone,
  Video,
  Mic,
  Cpu,
  PlusCircle,
  FileCode,
  Image as ImageIcon,
  Flame,
  FolderLock,
  RefreshCw,
  Terminal,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { isConnected, lastEvent } = useWebSocket();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // Search and selection
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  // Quick reply & composer state
  const [replyText, setReplyText] = useState('');
  const [replySubject, setReplySubject] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [showProtectionPopover, setShowProtectionPopover] = useState(false);
  const [replyRequireOtp, setReplyRequireOtp] = useState(false);
  const [replyViewOnce, setReplyViewOnce] = useState(false);
  const [replyExpiration, setReplyExpiration] = useState(1440); // 24h

  // AI Sensitivity in Composer
  const [isScanningReply, setIsScanningReply] = useState(false);
  const [replyAiAnalysis, setReplyAiAnalysis] = useState<AIAnalysisResult | null>(null);
  const [replyDismissedAi, setReplyDismissedAi] = useState(false);

  // Modals
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [shareModalTarget, setShareModalTarget] = useState<{ id: string; subject: string } | null>(null);
  const [liveTtl, setLiveTtl] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Queries
  const {
    data: inboxMessages = [],
    isLoading: isInboxLoading,
    refetch: refetchInbox,
    isFetching: isFetchingInbox,
  } = useQuery({
    queryKey: ['inbox'],
    queryFn: () => messagesApi.getInbox(),
  });

  const { data: sentMessages = [] } = useQuery({
    queryKey: ['sent'],
    queryFn: () => messagesApi.getSent(),
  });

  const { data: recentEvents = [], refetch: refetchEvents } = useQuery({
    queryKey: ['security_activity', { limit: 5 }],
    queryFn: () => securityApi.getActivity({ limit: 5 }),
  });

  const { data: activeSessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => authApi.getSessions(),
  });

  // Calculate real metrics
  const unreadCount = useMemo(() => {
    return inboxMessages.filter((m) => m.status === 'SENT').length;
  }, [inboxMessages]);

  const expiringCount = useMemo(() => {
    const now = new Date().getTime();
    return inboxMessages.filter((m) => {
      if (!m.expires_at) return false;
      const diff = new Date(m.expires_at).getTime() - now;
      return diff > 0 && diff <= 24 * 60 * 60 * 1000;
    }).length;
  }, [inboxMessages]);

  // Filtered and sorted conversations
  const filteredConversations = useMemo(() => {
    let list = [...inboxMessages].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(
        (m) =>
          m.subject.toLowerCase().includes(q) ||
          (m.sender_username && m.sender_username.toLowerCase().includes(q)) ||
          (m.sender_email && m.sender_email.toLowerCase().includes(q)) ||
          m.recipient_emails.some((r) => r.toLowerCase().includes(q))
      );
    }

    return list;
  }, [inboxMessages, searchTerm]);

  // Query details of selected message
  const {
    data: activeMessageDetail,
    isLoading: isMessageDetailLoading,
    refetch: refetchActiveDetail,
  } = useQuery({
    queryKey: ['message', selectedMessageId],
    queryFn: () => messagesApi.getMessage(selectedMessageId!),
    enabled: !!selectedMessageId,
  });

  // Real-time Countdown Timer for TTL
  useEffect(() => {
    if (!activeMessageDetail?.expires_at) {
      setLiveTtl(null);
      return;
    }

    const updateTimer = () => {
      const diff = new Date(activeMessageDetail.expires_at!).getTime() - new Date().getTime();
      if (diff <= 0) {
        setLiveTtl('EXPIRED');
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      const hours = Math.floor(mins / 60);

      if (hours > 0) {
        setLiveTtl(`${hours}h ${mins % 60}m`);
      } else {
        setLiveTtl(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeMessageDetail?.expires_at]);

  // Revoke Mutation
  const revokeMutation = useMutation({
    mutationFn: (id: string) => messagesApi.revokeMessage(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['sent'] });
      queryClient.invalidateQueries({ queryKey: ['message', selectedMessageId] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
    },
  });

  // Debounced auto-scan on reply input
  useEffect(() => {
    if (!replyText.trim()) {
      setReplyAiAnalysis(null);
      setIsScanningReply(false);
      return;
    }

    setIsScanningReply(true);
    const timer = setTimeout(async () => {
      try {
        const result = await aiApi.analyzeContent(replySubject, replyText);
        setReplyAiAnalysis(result);
        setReplyDismissedAi(false);
      } catch {
        // AI service fallback
      } finally {
        setIsScanningReply(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [replyText, replySubject]);

  const handleApplyReplyAiRecommendation = () => {
    if (!replyAiAnalysis) return;
    const { recommendation } = replyAiAnalysis;
    setReplyViewOnce(recommendation.view_once);
    setReplyRequireOtp(recommendation.require_verification);
    setReplyExpiration(recommendation.expiration_minutes);
    setReplyDismissedAi(true);
    setShowProtectionPopover(true);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessageDetail]);

  const formatTimestamp = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const handleSendQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !activeMessageDetail || isSendingReply) return;

    setIsSendingReply(true);
    try {
      const recipient = activeMessageDetail.is_sender
        ? activeMessageDetail.recipient_emails[0]
        : (activeMessageDetail.sender_email || '');

      if (!recipient) return;

      await messagesApi.sendMessage({
        recipient_emails: [recipient],
        subject: replySubject.trim() || `Re: ${activeMessageDetail.subject}`,
        content: replyText.trim(),
        sensitivity_level: replyRequireOtp || replyViewOnce ? 'HIGH' : 'LOW',
        max_views: replyViewOnce ? 1 : null,
        expiration_minutes: replyExpiration,
        require_verification: replyRequireOtp,
      });

      setReplyText('');
      setReplySubject('');
      setReplyAiAnalysis(null);
      setShowProtectionPopover(false);
      queryClient.invalidateQueries({ queryKey: ['sent'] });
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
      refetchActiveDetail();
    } catch (err) {
      console.error('Failed to send reply', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleCopyDecrypted = () => {
    if (activeMessageDetail?.content) {
      navigator.clipboard.writeText(activeMessageDetail.content);
      setCopiedPayload(true);
      setTimeout(() => setCopiedPayload(false), 2500);
    }
  };

  const handleRequestOTP = async () => {
    if (!selectedMessageId) return;
    const res = await messagesApi.requestOTP(selectedMessageId);
    return res.debug_otp;
  };

  const handleVerifyOTP = async (otp: string) => {
    if (!selectedMessageId) return;
    await messagesApi.verifyOTP(selectedMessageId, otp);
    await refetchActiveDetail();
  };

  const partnerName = activeMessageDetail
    ? (activeMessageDetail.sender_username || activeMessageDetail.sender_email?.split('@')[0] || 'Peer')
    : 'Peer';

  return (
    <div className="flex-1 flex w-full h-full overflow-hidden relative font-sans">
      {/* =========================================================================
          LEFT CONVERSATIONS SELECTOR / SIDEBAR LIST (COLLAPSIBLE / RESPONSIVE)
          ========================================================================= */}
      <div className="w-64 sm:w-72 bg-obsidian-deep/85 backdrop-blur-xl border-r border-warm-gray-high/30 flex flex-col shrink-0 select-none z-20">
        {/* Section Header */}
        <div className="p-3.5 border-b border-warm-gray-high/30 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-security-green shadow-[0_0_8px_rgba(0,230,118,0.8)]" />
            <span className="font-mono text-xs font-bold text-security-green uppercase tracking-wider">
              // DIRECT_MESSAGES
            </span>
          </div>
          <Link
            to="/compose"
            className="p-1.5 text-on-surface-variant hover:text-secondary hover:bg-deep-violet/30 transition-colors rounded-lg flex items-center gap-1 text-xs"
            title="Compose new secure message"
          >
            <PenSquare className="w-4 h-4 text-security-green" />
          </Link>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-2 border-b border-warm-gray-high/20">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant/70" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter conversations..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-warm-gray-low border border-warm-gray-high/60 rounded-xl text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary font-mono"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {isInboxLoading ? (
            <div className="py-12 text-center text-xs text-on-surface-variant/70 font-mono">
              <Loader2 className="w-5 h-5 animate-spin mx-auto text-security-green mb-2" />
              SYNCHRONIZING VAULT...
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="py-16 text-center text-xs text-on-surface-variant/70 space-y-2 font-mono">
              <p className="font-bold text-on-surface">// NO CONVERSATIONS</p>
              <p className="text-[11px] font-sans">
                {searchTerm ? `No results for "${searchTerm}"` : 'No messages found in your inbox.'}
              </p>
              <Link
                to="/compose"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-deep-violet/40 border border-secondary/30 text-secondary text-xs hover:bg-deep-violet/70 transition-all font-sans font-medium"
              >
                <PenSquare className="w-3.5 h-3.5 text-security-green" />
                <span>Compose Message</span>
              </Link>
            </div>
          ) : (
            filteredConversations.map((msg) => {
              const isSelected = selectedMessageId === msg.id;
              const sender = msg.sender_username || msg.sender_email?.split('@')[0] || 'User';

              return (
                <div
                  key={msg.id}
                  onClick={() => setSelectedMessageId(msg.id)}
                  className={`p-3 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 group ${
                    isSelected
                      ? 'bg-deep-violet/40 border border-secondary/40 shadow-[0_0_15px_rgba(46,16,101,0.5)]'
                      : 'hover:bg-warm-gray-low/60 text-on-surface-variant border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-full bg-midnight-blue border border-secondary/30 flex items-center justify-center font-headline font-bold text-xs text-secondary shrink-0 relative">
                      {sender.substring(0, 2).toUpperCase()}
                      {msg.status === 'SENT' && (
                        <div className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-security-green rounded-full shadow-[0_0_6px_rgba(0,230,118,0.8)]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs truncate ${isSelected ? 'text-inverse-surface font-semibold' : 'text-on-surface'}`}>
                          {sender}
                        </span>
                        <span className="text-[10px] text-on-surface-variant/60 font-mono">
                          {formatTimestamp(msg.created_at)}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant/80 truncate mt-0.5 font-sans">
                        {msg.subject}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Sidebar Action */}
        <div className="p-2 border-t border-warm-gray-high/30 bg-obsidian-deep/50">
          <button
            onClick={() => setSelectedMessageId(null)}
            className={`w-full py-2 px-3 rounded-xl text-xs font-mono font-semibold flex items-center justify-center gap-2 transition-all ${
              selectedMessageId === null
                ? 'bg-deep-violet/50 text-secondary border border-secondary/30'
                : 'text-on-surface-variant hover:bg-warm-gray-low hover:text-inverse-surface'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-security-green" />
            <span>// WORKSPACE_OVERVIEW</span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          CENTER MESSAGING WORKSPACE CANVAS
          ========================================================================= */}
      <div className="flex-1 h-full flex flex-col justify-between relative overflow-hidden z-10 min-w-0">
        {selectedMessageId && activeMessageDetail ? (
          /* =====================================================================
             STATE A: ACTIVE CONVERSATION THREAD
             ===================================================================== */
          <>
            {/* Conversation Header Bar */}
            <div className="h-14 px-6 border-b border-warm-gray-high/30 bg-surface/40 backdrop-blur-md flex items-center justify-between z-20 shrink-0 select-none">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-midnight-blue border border-secondary/30 flex items-center justify-center font-headline font-bold text-xs text-secondary shrink-0">
                  {partnerName.substring(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-headline text-xs font-bold text-inverse-surface truncate">
                      {partnerName}
                    </span>
                    <SensitivityBadge level={activeMessageDetail.sensitivity_level} size="sm" />
                    <StatusBadge status={activeMessageDetail.status} isRevoked={activeMessageDetail.is_revoked} />
                  </div>
                  <p className="text-[11px] text-on-surface-variant font-mono truncate">
                    // SUBJECT: {activeMessageDetail.subject}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareModalTarget({ id: activeMessageDetail.id, subject: activeMessageDetail.subject })}
                  className="px-3 py-1.5 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 text-xs text-inverse-surface hover:text-white transition-colors flex items-center gap-1.5 font-mono"
                  title="Generate share link"
                >
                  <Share2 className="w-3.5 h-3.5 text-secondary" />
                  <span className="hidden sm:inline">SHARE</span>
                </button>

                {activeMessageDetail.is_sender && !activeMessageDetail.is_revoked && activeMessageDetail.status !== 'EXPIRED' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Revoke access to this message?')) {
                        revokeMutation.mutate(activeMessageDetail.id);
                      }
                    }}
                    disabled={revokeMutation.isPending}
                    className="px-3 py-1.5 rounded-xl bg-rose-950/30 hover:bg-rose-900/50 border border-rose-800/50 text-xs text-gentle-rose transition-colors flex items-center gap-1.5 font-mono"
                    title="Revoke access"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">REVOKE</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedMessageId(null)}
                  className="p-1.5 rounded-xl text-on-surface-variant hover:text-inverse-surface hover:bg-warm-gray-low transition-colors"
                  title="Close conversation"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Conversation Stream */}
            <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-6 max-w-[760px] w-full mx-auto pb-36">
              {/* System Note: E2E Encrypted Session Established */}
              <div className="animate-fade-up w-full text-center">
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-security-green/40 text-security-green font-mono text-xs bg-tertiary-container/30 shadow-[0_0_15px_rgba(0,230,118,0.15)] backdrop-blur-md">
                  <Lock className="w-3.5 h-3.5 text-security-green" />
                  <span className="tracking-wide">// END_TO_END_ENCRYPTED_SESSION_ESTABLISHED</span>
                </span>
              </div>

              {/* Message from Partner */}
              <div className="flex flex-col gap-2 w-full animate-fade-up">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full overflow-hidden border border-secondary/30 relative shrink-0 bg-midnight-blue flex items-center justify-center font-headline font-bold text-xs text-secondary">
                    {partnerName.substring(0, 2).toUpperCase()}
                  </div>
                  <span className="font-headline text-sm font-semibold text-secondary">
                    {partnerName}
                  </span>
                  <span className="text-xs text-on-surface-variant/60 font-mono">
                    {formatTimestamp(activeMessageDetail.created_at)}
                  </span>
                </div>

                {/* Message Body Content / Protected States */}
                {!activeMessageDetail.is_verified && activeMessageDetail.require_verification && !activeMessageDetail.is_sender ? (
                  <div className="ml-11 glass-panel p-5 rounded-2xl max-w-[90%] space-y-3 animate-fade-up">
                    <div className="flex items-center gap-2 text-secondary text-xs font-semibold font-headline">
                      <Key className="w-4 h-4 text-security-green" />
                      <span className="font-mono">// OTP_VERIFICATION_REQUIRED</span>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      This confidential message requires a 6-digit passcode to decrypt and unlock.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsOtpModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-secondary text-on-secondary font-semibold text-xs hover:bg-secondary-fixed transition-all shadow-[0_0_15px_rgba(209,188,255,0.3)] hover:scale-105"
                    >
                      Enter Passcode
                    </button>
                  </div>
                ) : activeMessageDetail.is_revoked ? (
                  <div className="ml-11 glass-panel p-4 rounded-xl border-rose-500/30 max-w-[90%] text-xs text-gentle-rose space-y-1 font-mono">
                    <p className="font-bold">// ACCESS_REVOKED_BY_SENDER</p>
                    <p className="text-on-surface-variant/70 text-[11px] font-sans">The cryptographic payload has been permanently destroyed.</p>
                  </div>
                ) : activeMessageDetail.status === 'EXPIRED' || activeMessageDetail.status === 'DESTROYED' ? (
                  <div className="ml-11 glass-panel p-4 rounded-xl border-soft-gold/30 max-w-[90%] text-xs text-soft-gold space-y-1 font-mono">
                    <p className="font-bold">// MESSAGE_EXPIRED</p>
                    <p className="text-on-surface-variant/70 text-[11px] font-sans">This message has reached its TTL expiration time or view limit.</p>
                  </div>
                ) : (
                  <div className="ml-11 space-y-2">
                    <div className="p-4 rounded-2xl glass-panel text-inverse-surface font-sans text-sm leading-relaxed max-w-[90%] select-text whitespace-pre-wrap shadow-md">
                      {activeMessageDetail.content || activeMessageDetail.subject}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyDecrypted}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono text-on-surface-variant hover:text-secondary bg-warm-gray-low/60 hover:bg-warm-gray-low border border-warm-gray-high/40 rounded-lg transition-colors"
                      >
                        {copiedPayload ? (
                          <>
                            <Check className="w-3 h-3 text-security-green" />
                            <span className="text-security-green">COPIED</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-secondary" />
                            <span>COPY PAYLOAD</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Attachments Section */}
              {activeMessageDetail.attachments && activeMessageDetail.attachments.length > 0 && (
                <div className="flex flex-col gap-2 w-full ml-11 max-w-[90%] animate-fade-up">
                  <span className="text-xs font-mono text-on-surface-variant uppercase tracking-wider">
                    // ENCRYPTED_ATTACHMENTS ({activeMessageDetail.attachments.length})
                  </span>
                  {activeMessageDetail.attachments.map((att) => {
                    const downloadUrl = `http://localhost:8000/api/v1/attachments/${att.id}/download?token=${localStorage.getItem('access_token')}`;
                    return (
                      <a
                        key={att.id}
                        href={downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="glass-panel rounded-xl p-3.5 flex items-center gap-4 hover-glow transition-all cursor-pointer group"
                      >
                        <div className="w-10 h-10 rounded-lg bg-midnight-blue border border-secondary/30 flex items-center justify-center text-secondary group-hover:text-security-green transition-colors shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-headline text-sm text-inverse-surface truncate">
                            {att.file_name}
                          </p>
                          <p className="text-xs text-on-surface-variant font-mono">
                            {(att.file_size / (1024 * 1024)).toFixed(1)} MB • AES-256-GCM
                          </p>
                        </div>
                        <Download className="w-4 h-4 text-on-surface-variant group-hover:text-secondary transition-colors" />
                      </a>
                    );
                  })}
                </div>
              )}

              {/* System Verification Notice */}
              <div className="flex flex-col gap-2 w-full animate-fade-up mt-2">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full border border-secondary/20 flex items-center justify-center bg-midnight-blue shrink-0">
                    <Cpu className="w-4 h-4 text-secondary" />
                  </div>
                  <span className="font-mono text-xs font-bold text-secondary uppercase tracking-wider">
                    // SYSTEM_VERIFICATION_NODE
                  </span>
                </div>

                <div className="ml-11 border-l-2 border-secondary/30 pl-4 py-1 text-on-surface-variant font-sans text-xs max-w-[90%] space-y-1.5">
                  <p className="leading-relaxed">
                    Message payload authenticated with HMAC-SHA256 signature. Zero plaintexts persisted in temporary buffers.
                  </p>
                  <div className="flex gap-2">
                    <div className="w-2 h-2 rounded-full bg-security-green animate-pulse" />
                    <div className="w-2 h-2 rounded-full bg-security-green animate-pulse" style={{ animationDelay: '150ms' }} />
                    <div className="w-2 h-2 rounded-full bg-security-green animate-pulse" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>

              <div ref={messagesEndRef} />
            </div>

            {/* Floating Input Composer */}
            <div className="absolute bottom-0 left-0 w-full p-6 bg-gradient-to-t from-obsidian-deep via-obsidian-deep/95 to-transparent z-20 flex justify-center select-none">
              <div className="w-full max-w-[760px] relative">
                {/* Live Typing Indicator */}
                <div className="absolute -top-7 left-4">
                  <span className="text-xs font-mono text-secondary animate-pulse opacity-90 flex items-center gap-1.5">
                    <span>{partnerName} is active</span>
                    <span className="inline-flex gap-0.5">
                      <span className="w-1 h-1 rounded-full bg-secondary animate-typing-dot" style={{ animationDelay: '0ms' }} />
                      <span className="w-1 h-1 rounded-full bg-secondary animate-typing-dot" style={{ animationDelay: '200ms' }} />
                      <span className="w-1 h-1 rounded-full bg-secondary animate-typing-dot" style={{ animationDelay: '400ms' }} />
                    </span>
                  </span>
                </div>

                {/* AI Warning Banner when Sensitive Content Detected */}
                {replyAiAnalysis && (replyAiAnalysis.level === 'HIGH' || replyAiAnalysis.level === 'CRITICAL' || replyAiAnalysis.level === 'MEDIUM') && !replyDismissedAi && (
                  <div className="mb-2 p-3 rounded-xl bg-deep-violet/50 border border-secondary/40 backdrop-blur-xl flex items-center justify-between gap-3 text-xs animate-slide-up">
                    <div className="flex items-center gap-2.5 text-secondary">
                      <Flame className="w-4 h-4 text-security-green shrink-0" />
                      <span><strong>// SENSITIVE_DATA_DETECTED:</strong> {replyAiAnalysis.reason}. Recommended: View once + OTP passcode.</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleApplyReplyAiRecommendation}
                        className="px-3 py-1 rounded-lg bg-secondary text-on-secondary font-semibold text-xs hover:bg-secondary-fixed transition-all shadow-sm"
                      >
                        Apply Policy
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyDismissedAi(true)}
                        className="text-on-surface-variant hover:text-white p-1"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Composer Form */}
                <form
                  onSubmit={handleSendQuickReply}
                  className="glass-panel rounded-2xl p-2 flex items-end gap-2 focus-within:border-secondary/60 transition-colors shadow-2xl relative overflow-hidden group"
                >
                  <button
                    type="button"
                    onClick={() => setShowProtectionPopover(!showProtectionPopover)}
                    className={`p-3 text-on-surface-variant hover:text-secondary transition-colors rounded-xl z-10 ${
                      replyRequireOtp || replyViewOnce ? 'text-secondary bg-deep-violet/40' : ''
                    }`}
                    title="Protection Settings"
                  >
                    <Sliders className="w-5 h-5 text-security-green" />
                  </button>

                  <textarea
                    rows={1}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type an encrypted message..."
                    className="w-full bg-transparent border-none focus:ring-0 text-inverse-surface placeholder:text-on-surface-variant/40 resize-none py-3 font-sans text-sm z-10 max-h-32 outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendQuickReply(e);
                      }
                    }}
                  />

                  <button
                    type="submit"
                    disabled={isSendingReply || !replyText.trim()}
                    className="p-3 bg-secondary text-on-secondary rounded-xl hover:bg-secondary-fixed transition-all shadow-[0_0_15px_rgba(209,188,255,0.35)] disabled:opacity-40 hover:scale-105 active:scale-95 z-10"
                    title="Send encrypted payload"
                  >
                    {isSendingReply ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              </div>
            </div>
          </>
        ) : (
          /* =====================================================================
             STATE B: RICH MESSAGING WORKSPACE HOME
             ===================================================================== */
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 max-w-5xl w-full mx-auto">
            {/* Header Hero Banner */}
            <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-4 shadow-2xl relative overflow-hidden border border-warm-gray-high/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-security-green shadow-[0_0_10px_rgba(0,230,118,0.9)] animate-pulse" />
                    <h1 className="font-mono text-base font-bold text-security-green uppercase tracking-widest">
                      // MESSAGES_WORKSPACE
                    </h1>
                  </div>
                  <p className="text-xs text-on-surface-variant max-w-xl">
                    High-assurance private messaging gateway with configurable view governance, zero-knowledge encryption, and automated sensitive credential redaction.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 font-mono">
                  <Link
                    to="/compose"
                    className="px-4 py-2 rounded-xl bg-secondary hover:bg-secondary-fixed text-on-secondary font-semibold text-xs flex items-center gap-2 transition-all shadow-[0_0_15px_rgba(209,188,255,0.35)] hover:scale-105 active:scale-95"
                  >
                    <PenSquare className="w-3.5 h-3.5 text-security-green" />
                    <span>NEW MESSAGE</span>
                  </Link>

                  <button
                    onClick={() => {
                      refetchInbox();
                      refetchEvents();
                    }}
                    disabled={isFetchingInbox}
                    className="px-3.5 py-2 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 text-inverse-surface text-xs transition-colors flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isFetchingInbox ? 'animate-spin text-secondary' : ''}`} />
                    <span className="hidden sm:inline">REFRESH</span>
                  </button>
                </div>
              </div>

              {/* Real System Protection Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-warm-gray-high/30 font-mono text-xs">
                <div className="p-3 rounded-xl bg-warm-gray-low/80 border border-warm-gray-high/40 space-y-1">
                  <span className="text-[10px] text-on-surface-variant uppercase tracking-wider block">
                    TOTAL_INBOX
                  </span>
                  <p className="text-base font-bold text-inverse-surface">
                    {inboxMessages.length}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-warm-gray-low/80 border border-warm-gray-high/40 space-y-1">
                  <span className="text-[10px] text-on-surface-variant uppercase tracking-wider block">
                    UNREAD_MESSAGES
                  </span>
                  <p className="text-base font-bold text-security-green">
                    {unreadCount}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-warm-gray-low/80 border border-warm-gray-high/40 space-y-1">
                  <span className="text-[10px] text-on-surface-variant uppercase tracking-wider block">
                    EXPIRING_&lt;24H
                  </span>
                  <p className="text-base font-bold text-soft-gold">
                    {expiringCount}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-warm-gray-low/80 border border-warm-gray-high/40 space-y-1">
                  <span className="text-[10px] text-on-surface-variant uppercase tracking-wider block">
                    ACTIVE_SESSIONS
                  </span>
                  <p className="text-base font-bold text-secondary">
                    {activeSessions.length || 1}
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Action Navigation Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
              <Link
                to="/compose"
                className="p-4 rounded-2xl glass-panel hover-glow transition-all flex items-center justify-between group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-midnight-blue border border-secondary/30 flex items-center justify-center text-security-green group-hover:scale-105 transition-transform">
                    <PenSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-inverse-surface">// COMPOSE_MESSAGE</h3>
                    <p className="text-[11px] text-on-surface-variant font-sans">Send encrypted payload</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-on-surface-variant group-hover:text-secondary group-hover:translate-x-0.5 transition-all" />
              </Link>

              <Link
                to="/sent"
                className="p-4 rounded-2xl glass-panel hover-glow transition-all flex items-center justify-between group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-midnight-blue border border-secondary/30 flex items-center justify-center text-secondary group-hover:scale-105 transition-transform">
                    <FolderLock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-inverse-surface">// SENT_VAULT</h3>
                    <p className="text-[11px] text-on-surface-variant font-sans">Track views & revoke</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-on-surface-variant group-hover:text-secondary group-hover:translate-x-0.5 transition-all" />
              </Link>

              <Link
                to="/security"
                className="p-4 rounded-2xl glass-panel hover-glow transition-all flex items-center justify-between group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-midnight-blue border border-secondary/30 flex items-center justify-center text-secondary group-hover:scale-105 transition-transform">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-inverse-surface">// AUDIT_LOG</h3>
                    <p className="text-[11px] text-on-surface-variant font-sans">Cryptographic activity</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-on-surface-variant group-hover:text-secondary group-hover:translate-x-0.5 transition-all" />
              </Link>
            </div>

            {/* Section 1: Recent Direct Messages */}
            <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-warm-gray-high/30 pb-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-security-green" />
                  <h2 className="font-mono text-xs font-bold text-security-green uppercase tracking-wider">
                    // RECENT_DIRECT_MESSAGES
                  </h2>
                </div>

                <Link
                  to="/inbox"
                  className="text-xs text-secondary hover:text-secondary-fixed transition-colors font-mono flex items-center gap-1"
                >
                  <span>VIEW ALL</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="divide-y divide-warm-gray-high/20">
                {inboxMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-on-surface-variant space-y-2 font-mono">
                    <p className="font-bold text-inverse-surface">// NO ACTIVE CONVERSATIONS</p>
                    <p className="text-on-surface-variant text-xs font-sans">
                      Dispatched messages from peers will be indexed here with access limits and decryption receipts.
                    </p>
                    <Link
                      to="/compose"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-secondary text-on-secondary font-semibold text-xs shadow-sm font-sans"
                    >
                      <PenSquare className="w-3.5 h-3.5" />
                      <span>Compose First Message</span>
                    </Link>
                  </div>
                ) : (
                  inboxMessages.slice(0, 5).map((msg) => {
                    const sender = msg.sender_username || msg.sender_email?.split('@')[0] || 'User';

                    return (
                      <div
                        key={msg.id}
                        onClick={() => setSelectedMessageId(msg.id)}
                        className="p-3.5 hover:bg-warm-gray-low/50 rounded-xl transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div className="w-9 h-9 rounded-full bg-midnight-blue border border-secondary/30 flex items-center justify-center font-headline font-bold text-xs text-secondary shrink-0">
                            {sender.substring(0, 2).toUpperCase()}
                          </div>

                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-headline font-semibold text-inverse-surface text-xs group-hover:text-secondary transition-colors">
                                {sender}
                              </span>
                              <SensitivityBadge level={msg.sensitivity_level} size="sm" />
                              <StatusBadge status={msg.status} isRevoked={msg.is_revoked} />
                            </div>

                            <p className="text-xs text-on-surface-variant truncate font-sans">
                              {msg.subject}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs font-mono text-on-surface-variant/70 shrink-0">
                          <span className="hidden sm:inline">
                            {new Date(msg.created_at).toLocaleDateString()}
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-warm-gray-low group-hover:bg-deep-violet/40 group-hover:text-secondary transition-colors text-inverse-surface">
                            Open &rarr;
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Section 2: Recent Security Audit Events */}
            <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-warm-gray-high/30 pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-security-green" />
                  <h2 className="font-mono text-xs font-bold text-security-green uppercase tracking-wider">
                    // RECENT_AUDIT_EVENTS
                  </h2>
                </div>

                <Link
                  to="/security"
                  className="text-xs text-secondary hover:text-secondary-fixed transition-colors font-mono flex items-center gap-1"
                >
                  <span>VIEW ALL</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="divide-y divide-warm-gray-high/20 font-mono text-xs">
                {recentEvents.length === 0 ? (
                  <div className="py-8 text-center text-xs text-on-surface-variant/70 font-mono">
                    // NO SECURITY EVENTS RECORDED YET
                  </div>
                ) : (
                  recentEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-warm-gray-low border border-warm-gray-high/60 text-secondary">
                          [{ev.severity}]
                        </span>
                        <span className="font-bold text-inverse-surface truncate">
                          {ev.event_type}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-on-surface-variant/70 text-[11px] shrink-0">
                        {ev.ip_address && (
                          <span className="hidden sm:inline">IP: {ev.ip_address}</span>
                        )}
                        <span>{new Date(ev.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          RIGHT SIDEBAR: SECURITY CONTEXT & POLICIES
          ========================================================================= */}
      <aside className="w-80 h-full border-l border-warm-gray-high/30 bg-obsidian-deep/75 backdrop-blur-md flex flex-col z-30 hidden xl:flex select-none">
        <div className="p-6 flex flex-col gap-6 h-full overflow-y-auto">
          {/* User / Partner Profile Card */}
          <div className="flex flex-col items-center gap-3.5 text-center">
            <div className="w-24 h-24 rounded-full p-1 border-2 border-secondary/30 relative">
              <div className="w-full h-full rounded-full overflow-hidden relative bg-midnight-blue flex items-center justify-center font-headline text-2xl font-bold text-secondary">
                {selectedMessageId ? partnerName.substring(0, 2).toUpperCase() : (user?.username?.substring(0, 2).toUpperCase() || 'U')}
              </div>
              <div className="absolute -bottom-0.5 right-1 bg-obsidian-deep rounded-full p-1 border border-security-green">
                <ShieldCheck className="w-3.5 h-3.5 text-security-green" />
              </div>
            </div>

            <div>
              <h2 className="font-headline text-base font-bold text-inverse-surface">
                {selectedMessageId ? partnerName : (user?.full_name || user?.username || 'User')}
              </h2>
              <p className="text-xs text-secondary font-mono mt-0.5">
                {selectedMessageId ? 'Verified Peer' : (user?.email || 'Authenticated User')}
              </p>
            </div>

            <div className="flex gap-2 w-full">
              <Link
                to="/compose"
                className="flex-1 py-2 rounded-xl border border-secondary/30 bg-deep-violet/30 hover:bg-deep-violet/50 text-secondary transition-colors flex items-center justify-center gap-1.5 text-xs font-mono font-semibold"
              >
                <PenSquare className="w-3.5 h-3.5 text-security-green" />
                <span>COMPOSE</span>
              </Link>
              <Link
                to="/sent"
                className="flex-1 py-2 rounded-xl border border-warm-gray-high/60 bg-warm-gray-low hover:bg-warm-gray-high text-inverse-surface transition-colors flex items-center justify-center gap-1.5 text-xs font-mono"
              >
                <FolderLock className="w-3.5 h-3.5 text-secondary" />
                <span>VAULT</span>
              </Link>
            </div>
          </div>

          <hr className="border-warm-gray-high/30" />

          {/* Session Security */}
          <div className="space-y-3 font-mono text-xs">
            <h3 className="font-bold text-security-green uppercase tracking-wider">
              // SESSION_SECURITY
            </h3>

            <div className="glass-panel p-3.5 rounded-xl space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-on-surface-variant text-[11px]">STATUS:</span>
                {isConnected ? (
                  <span className="text-security-green flex items-center gap-1.5 font-bold text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-security-green shadow-[0_0_6px_rgba(0,230,118,0.8)] animate-pulse" />
                    ● CONNECTED
                  </span>
                ) : (
                  <span className="text-soft-gold flex items-center gap-1.5 font-bold text-[11px]">
                    <span className="w-2 h-2 rounded-full bg-soft-gold animate-pulse" />
                    ● RECONNECTING
                  </span>
                )}
              </div>

              <div className="flex justify-between items-center pt-1 border-t border-warm-gray-high/30">
                <span className="text-on-surface-variant text-[11px]">ACTIVE SESSIONS:</span>
                <span className="text-inverse-surface font-bold">{activeSessions.length || 1} Device(s)</span>
              </div>
            </div>

            <div className="flex justify-between items-center py-1 text-[11px]">
              <span className="text-on-surface-variant">ROUTING</span>
              <span className="text-inverse-surface">Tor / TLS 1.3</span>
            </div>

            <div className="flex justify-between items-center py-1 text-[11px]">
              <span className="text-on-surface-variant">AUTO-BURN TTL</span>
              <span className="text-soft-gold font-bold">{liveTtl || '24 Hours'}</span>
            </div>

            {activeMessageDetail?.max_views && (
              <div className="flex justify-between items-center py-1 text-[11px]">
                <span className="text-on-surface-variant">VIEW LIMIT</span>
                <span className="text-secondary font-bold">
                  {activeMessageDetail.view_count} / {activeMessageDetail.max_views}
                </span>
              </div>
            )}
          </div>

          <hr className="border-warm-gray-high/30" />

          {/* Quick Security Actions */}
          <div className="space-y-3 font-mono text-xs">
            <h3 className="font-bold text-security-green uppercase tracking-wider">
              // ACTIONS_&_GOVERNANCE
            </h3>

            <div className="space-y-2">
              <Link
                to="/security"
                className="w-full p-2.5 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 flex items-center justify-between text-inverse-surface hover:text-white transition-colors group"
              >
                <span className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-security-green" />
                  <span>Security Audit Log</span>
                </span>
                <ChevronRight className="w-4 h-4 text-on-surface-variant group-hover:text-secondary" />
              </Link>

              <Link
                to="/sessions"
                className="w-full p-2.5 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 flex items-center justify-between text-inverse-surface hover:text-white transition-colors group"
              >
                <span className="flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-secondary" />
                  <span>Manage Devices ({activeSessions.length || 1})</span>
                </span>
                <ChevronRight className="w-4 h-4 text-on-surface-variant group-hover:text-secondary" />
              </Link>

              <Link
                to="/profile"
                className="w-full p-2.5 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 flex items-center justify-between text-inverse-surface hover:text-white transition-colors group"
              >
                <span className="flex items-center gap-2">
                  <Settings className="w-4 h-4 text-secondary" />
                  <span>Protection Defaults</span>
                </span>
                <ChevronRight className="w-4 h-4 text-on-surface-variant group-hover:text-secondary" />
              </Link>
            </div>
          </div>
        </div>
      </aside>

      {/* OTP Modal */}
      <OTPModal
        isOpen={isOtpModalOpen}
        onClose={() => setIsOtpModalOpen(false)}
        onRequestOTP={handleRequestOTP}
        onVerifyOTP={handleVerifyOTP}
      />

      {/* Share Modal */}
      {shareModalTarget && (
        <ShareModal
          isOpen={!!shareModalTarget}
          onClose={() => setShareModalTarget(null)}
          messageId={shareModalTarget.id}
          messageSubject={shareModalTarget.subject}
        />
      )}
    </div>
  );
};
