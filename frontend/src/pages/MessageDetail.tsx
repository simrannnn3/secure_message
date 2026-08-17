import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { messagesApi } from '../api/messages';
import { SensitivityBadge } from '../components/SensitivityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { OTPModal } from '../components/OTPModal';
import { ShareModal } from '../components/ShareModal';
import {
  ArrowLeft,
  Copy,
  Check,
  Download,
  KeyRound,
  Lock,
  Clock,
  Eye,
  Ban,
  FileText,
  Loader2,
  Share2,
  Shield,
  ShieldCheck,
  Flame,
  AlertTriangle,
} from 'lucide-react';

export const MessageDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [copied, setCopied] = useState(false);
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [timeLeft, setTimeLeft] = useState<string | null>(null);

  const {
    data: message,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['message', id],
    queryFn: () => messagesApi.getMessage(id!),
    enabled: !!id,
    retry: false,
  });

  useEffect(() => {
    if (!message?.expires_at) return;

    const updateTimer = () => {
      const diff = new Date(message.expires_at!).getTime() - new Date().getTime();
      if (diff <= 0) {
        setTimeLeft('Expired');
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      const hours = Math.floor(mins / 60);

      if (hours > 0) {
        setTimeLeft(`${hours}h ${mins % 60}m`);
      } else {
        setTimeLeft(`${mins}m ${secs}s`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [message?.expires_at]);

  const revokeMutation = useMutation({
    mutationFn: () => messagesApi.revokeMessage(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['message', id] });
      queryClient.invalidateQueries({ queryKey: ['sent'] });
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
    },
  });

  const handleCopyContent = () => {
    if (message?.content) {
      navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRequestOTP = async () => {
    if (!id) return;
    const res = await messagesApi.requestOTP(id);
    return res.debug_otp;
  };

  const handleVerifyOTP = async (otp: string) => {
    if (!id) return;
    await messagesApi.verifyOTP(id, otp);
    await refetch();
  };

  if (isLoading) {
    return (
      <div className="py-24 text-center text-xs text-on-surface-variant space-y-3 font-sans">
        <Loader2 className="w-6 h-6 animate-spin mx-auto text-secondary" />
        <p className="font-mono">DECRYPTING MESSAGE PAYLOAD...</p>
      </div>
    );
  }

  if (error || !message) {
    const errorMsg = (error as any)?.response?.data?.message || 'This message is no longer available in the vault.';
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4 font-sans animate-fade-up">
        <div className="w-12 h-12 rounded-2xl bg-midnight-blue border border-secondary/20 flex items-center justify-center mx-auto text-gentle-rose">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="font-headline text-base font-bold text-inverse-surface">
            Message Unavailable
          </h2>
          <p className="text-xs text-on-surface-variant leading-relaxed">
            {errorMsg}
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed rounded-xl transition-all shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Direct Messages
        </button>
      </div>
    );
  }

  const sender = message.sender_username || message.sender_email || 'User';
  const initials = sender.substring(0, 2).toUpperCase();

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-fade-up font-sans py-2">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-warm-gray-high/30 pb-4">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-inverse-surface transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="flex items-center gap-2">
          {!message.is_revoked && message.status !== 'EXPIRED' && message.status !== 'DESTROYED' && (
            <button
              onClick={() => setIsShareModalOpen(true)}
              className="px-3.5 py-1.5 text-xs font-medium text-inverse-surface hover:text-white bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5 text-secondary" />
              <span>Share Link</span>
            </button>
          )}

          {message.is_sender && !message.is_revoked && message.status !== 'EXPIRED' && message.status !== 'DESTROYED' && (
            <button
              onClick={() => {
                if (window.confirm('Revoke access to this message?')) {
                  revokeMutation.mutate();
                }
              }}
              disabled={revokeMutation.isPending}
              className="px-3.5 py-1.5 text-xs font-semibold text-gentle-rose bg-rose-950/30 hover:bg-rose-900/50 border border-rose-800/50 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Revoke Access</span>
            </button>
          )}
        </div>
      </div>

      {/* View-Once Callout */}
      {message.max_views === 1 && !message.is_sender && (
        <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-800/50 text-xs text-soft-gold flex items-center gap-2.5">
          <Eye className="w-4 h-4 text-soft-gold shrink-0" />
          <span>
            <strong>View-Once Message:</strong> This message self-destructs after this viewing session.
          </span>
        </div>
      )}

      {/* Message Container Card */}
      <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-warm-gray-high/20 shadow-2xl">
        {/* Header Details */}
        <div className="p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-midnight-blue text-secondary flex items-center justify-center font-headline font-bold text-xs border border-secondary/30 shrink-0">
                {initials}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-inverse-surface font-headline">{sender}</span>
                  <span className="text-[10px] text-security-green flex items-center gap-1 font-medium font-mono">
                    <Lock className="w-2.5 h-2.5" /> E2E_PROTECTED
                  </span>
                  <SensitivityBadge level={message.sensitivity_level} size="sm" />
                </div>
                <p className="text-[11px] text-on-surface-variant font-mono">
                  To: {message.recipient_emails.join(', ')} • {new Date(message.created_at).toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono">
              {timeLeft && (
                <span className="text-soft-gold bg-warm-gray-low px-2.5 py-1 rounded-lg border border-warm-gray-high/60 flex items-center gap-1 text-[11px]">
                  <Clock className="w-3 h-3" />
                  Expires: {timeLeft}
                </span>
              )}
              {message.max_views && (
                <span className="px-2.5 py-1 rounded-lg bg-warm-gray-low text-on-surface border border-warm-gray-high/60 text-[11px]">
                  {message.view_count} / {message.max_views} Views
                </span>
              )}
            </div>
          </div>

          <h2 className="font-headline text-base font-bold text-inverse-surface pt-1">
            {message.subject}
          </h2>
        </div>

        {/* Message Body or Protected States */}
        <div className="p-5 space-y-4">
          {!message.is_verified && message.require_verification && !message.is_sender ? (
            /* OTP Required State */
            <div className="py-8 text-center space-y-3 max-w-sm mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-midnight-blue text-secondary flex items-center justify-center mx-auto border border-secondary/30 shadow-sm">
                <KeyRound className="w-6 h-6 text-security-green" />
              </div>
              <div className="space-y-1">
                <h4 className="font-headline text-xs font-bold text-inverse-surface">Passcode Verification Required</h4>
                <p className="text-[11px] text-on-surface-variant">Enter the 6-digit passcode to decrypt and reveal this payload.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOtpModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed rounded-xl shadow-[0_0_15px_rgba(209,188,255,0.3)] transition-all hover:scale-105"
              >
                Enter Passcode
              </button>
            </div>
          ) : message.is_revoked ? (
            /* Revoked State */
            <div className="py-6 text-center space-y-2 max-w-sm mx-auto">
              <div className="w-10 h-10 rounded-xl bg-rose-950/60 text-gentle-rose flex items-center justify-center mx-auto border border-rose-800/60">
                <Ban className="w-5 h-5" />
              </div>
              <h4 className="font-headline text-xs font-bold text-gentle-rose">Access Revoked</h4>
              <p className="text-[11px] text-on-surface-variant">The sender has revoked access to this message. Payload is destroyed.</p>
            </div>
          ) : message.status === 'EXPIRED' || message.status === 'DESTROYED' ? (
            /* Expired State */
            <div className="py-6 text-center space-y-2 max-w-sm mx-auto">
              <div className="w-10 h-10 rounded-xl bg-amber-950/60 text-soft-gold flex items-center justify-center mx-auto border border-amber-800/60">
                <Flame className="w-5 h-5" />
              </div>
              <h4 className="font-headline text-xs font-bold text-soft-gold">Message Expired</h4>
              <p className="text-[11px] text-on-surface-variant">This message has reached its expiration time or view limit.</p>
            </div>
          ) : (
            /* Active Decrypted Content */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-on-surface-variant">
                <span className="font-semibold text-inverse-surface">Decrypted Content:</span>
                <button
                  type="button"
                  onClick={handleCopyContent}
                  className="flex items-center gap-1 text-[11px] text-on-surface-variant hover:text-secondary transition-colors"
                >
                  {copied ? <Check className="w-3 h-3 text-security-green" /> : <Copy className="w-3 h-3 text-secondary" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-xs font-mono text-inverse-surface whitespace-pre-wrap leading-relaxed select-text shadow-inner">
                {message.content || '[Empty message]'}
              </div>
            </div>
          )}

          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="pt-3.5 border-t border-warm-gray-high/30 space-y-2">
              <span className="text-xs text-inverse-surface font-semibold">Attachments ({message.attachments.length}):</span>
              <div className="space-y-1.5">
                {message.attachments.map((att) => {
                  const downloadUrl = `http://localhost:8000/api/v1/attachments/${att.id}/download?token=${localStorage.getItem('access_token')}`;
                  return (
                    <a
                      key={att.id}
                      href={downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 flex items-center justify-between text-xs transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <FileText className="w-4 h-4 text-secondary" />
                        <span className="truncate text-inverse-surface group-hover:text-secondary">{att.file_name}</span>
                      </div>
                      <Download className="w-4 h-4 text-on-surface-variant group-hover:text-white" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* OTP Modal */}
      <OTPModal
        isOpen={isOtpModalOpen}
        onClose={() => setIsOtpModalOpen(false)}
        onRequestOTP={handleRequestOTP}
        onVerifyOTP={handleVerifyOTP}
      />

      {/* Share Modal */}
      {isShareModalOpen && (
        <ShareModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          messageId={message.id}
          messageSubject={message.subject}
        />
      )}
    </div>
  );
};
