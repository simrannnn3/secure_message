import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { shareApi } from '../api/share';
import type { SharedMessageDetail } from '../types';
import { SensitivityBadge } from '../components/SensitivityBadge';
import { VaultShaderBackground } from '../components/VaultShaderBackground';
import {
  Shield,
  Lock,
  Eye,
  FileText,
  Copy,
  Check,
  AlertTriangle,
  Loader2,
  KeyRound,
} from 'lucide-react';

export const SharedMessage: React.FC = () => {
  const { token } = useParams<{ token: string }>();

  const [message, setMessage] = useState<SharedMessageDetail | null>(null);
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchSharedMessage = async (params: { password?: string; recipient_email?: string; otp?: string } = {}) => {
    if (!token) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const data = await shareApi.accessSharedMessage(token, params);
      setMessage(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Shared link is invalid, expired, or has reached view limits.');
    } finally {
      setIsLoading(false);
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    fetchSharedMessage();
  }, [token]);

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchSharedMessage({ password: password.trim() });
  };

  const handleCopyContent = () => {
    if (message?.content) {
      navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-obsidian-deep p-4 font-sans relative">
        <VaultShaderBackground />
        <div className="flex flex-col items-center gap-3 text-xs text-on-surface-variant relative z-10 font-mono">
          <Loader2 className="w-8 h-8 text-secondary animate-spin" />
          <p>DECRYPTING VAULT RECORD...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4 sm:p-6 bg-obsidian-deep text-on-surface font-sans relative selection:bg-deep-violet selection:text-secondary">
      <VaultShaderBackground />

      {/* Header Branding */}
      <div className="mb-6 text-center space-y-1.5 relative z-10">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-midnight-blue border border-secondary/30 flex items-center justify-center text-secondary shadow-[0_0_15px_rgba(46,16,101,0.5)]">
            <Shield className="w-5 h-5" />
          </div>
          <span className="font-headline font-bold text-lg text-inverse-surface tracking-tight">
            Secure Message Box
          </span>
        </div>
        <p className="text-xs text-on-surface-variant font-mono">
          // PROTECTED_MESSAGE_PORTAL
        </p>
      </div>

      {/* Main Container */}
      <div className="w-full max-w-xl glass-panel rounded-2xl shadow-2xl overflow-hidden divide-y divide-warm-gray-high/20 animate-fade-up relative z-10">
        {error ? (
          <div className="p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-midnight-blue border border-secondary/20 text-gentle-rose flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-headline text-base font-bold text-inverse-surface">
                Message Unavailable
              </h3>
              <p className="text-xs text-on-surface-variant max-w-sm mx-auto leading-relaxed">
                {error}
              </p>
            </div>
          </div>
        ) : message?.requires_password ? (
          <form onSubmit={handlePasswordSubmit} className="p-6 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-midnight-blue text-secondary flex items-center justify-center border border-secondary/30">
                <KeyRound className="w-5 h-5 text-security-green" />
              </div>
              <div>
                <h3 className="font-headline text-sm font-bold text-inverse-surface">
                  Password Protected Message
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Enter the decryption password to unlock this message payload.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-inverse-surface mb-1.5">
                Decryption Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password..."
                className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary font-mono"
                required
                autoFocus
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !password.trim()}
              className="w-full py-2.5 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed disabled:opacity-50 rounded-xl transition-all shadow-[0_0_15px_rgba(209,188,255,0.3)] hover:scale-[1.02] active:scale-95"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mx-auto text-on-secondary" /> : 'Unlock & Decrypt Message'}
            </button>
          </form>
        ) : message ? (
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SensitivityBadge level={message.sensitivity_level} size="md" />
              <div className="flex items-center gap-1.5 text-xs text-on-surface-variant bg-warm-gray-low px-3 py-1 rounded-lg border border-warm-gray-high/60 font-mono">
                <Eye className="w-3.5 h-3.5 text-secondary" />
                <span>Views: {message.view_count} / {message.max_views || '∞'}</span>
              </div>
            </div>

            <div>
              <h2 className="font-headline text-base font-bold text-inverse-surface">
                {message.subject}
              </h2>
              <div className="text-xs text-on-surface-variant/70 mt-0.5 font-mono">
                Shared on {new Date(message.created_at).toLocaleString()}
              </div>
            </div>

            {/* Message Body */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-inverse-surface">
                  Decrypted Message:
                </span>
                <button
                  type="button"
                  onClick={handleCopyContent}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-inverse-surface hover:text-white bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 rounded-lg transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-security-green" /> : <Copy className="w-3.5 h-3.5 text-secondary" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="p-4 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-xs font-mono text-inverse-surface whitespace-pre-wrap leading-relaxed select-text shadow-inner">
                {message.content}
              </div>
            </div>

            {/* Attachments */}
            {message.attachments && message.attachments.length > 0 && (
              <div className="pt-3 border-t border-warm-gray-high/30 space-y-2">
                <span className="text-xs font-semibold text-inverse-surface">
                  Attachments ({message.attachments.length})
                </span>
                <div className="space-y-1.5">
                  {message.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="p-3 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <FileText className="w-4 h-4 text-secondary shrink-0" />
                        <span className="font-semibold text-inverse-surface truncate">
                          {att.file_name}
                        </span>
                      </div>
                      <span className="text-[10px] text-on-surface-variant/60 font-mono">
                        {(att.file_size / 1024).toFixed(0)} KB
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <div className="mt-6 text-center text-xs text-on-surface-variant/70 flex items-center gap-1.5 relative z-10 font-mono">
        <Lock className="w-3.5 h-3.5 text-security-green" />
        <span>PROTECTED WITH AES-256 ACCESS GOVERNANCE</span>
      </div>
    </div>
  );
};
