import React, { useState } from 'react';
import { shareApi } from '../api/share';
import type { ShareLink } from '../types';
import { Link2, Copy, Check, Loader2, X, AlertCircle, Lock } from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  messageId: string;
  messageSubject: string;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  messageId,
  messageSubject,
}) => {
  const [password, setPassword] = useState('');
  const [maxViews, setMaxViews] = useState<number>(1);
  const [expirationMinutes, setExpirationMinutes] = useState<number>(1440); // 24h
  const [requireVerification, setRequireVerification] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [shareLink, setShareLink] = useState<ShareLink | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    try {
      const link = await shareApi.createShareLink({
        message_id: messageId,
        password: password.trim() || undefined,
        max_views: maxViews,
        expiration_minutes: expirationMinutes,
        require_verification: requireVerification,
      });
      setShareLink(link);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to generate share link.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = () => {
    if (shareLink) {
      const fullUrl = `${window.location.origin}/shared/${shareLink.token}`;
      navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in font-sans">
      <div className="bg-chat-sidebar border border-chat-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-slide-up relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 text-slate-400 hover:text-white rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 border-b border-chat-border pb-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-950/80 text-emerald-400 flex items-center justify-center border border-emerald-800/60">
            <Link2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              Create Secure Share Link
            </h3>
            <p className="text-xs text-slate-400 truncate max-w-[260px]">
              For: {messageSubject}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {shareLink ? (
          <div className="space-y-4 animate-fade-in text-xs">
            <div className="p-3.5 rounded-xl bg-chat-bg border border-chat-border space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                Shareable Decrypt Link
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/shared/${shareLink.token}`}
                  className="flex-1 text-xs font-mono px-3 py-2 rounded-lg border border-chat-border bg-chat-surface text-slate-200 outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-all shadow-sm shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div className="text-slate-400 space-y-1 p-3 rounded-xl bg-chat-bg border border-chat-border text-[11px]">
              <p>• Max Views: <strong className="text-slate-200">{shareLink.max_views || 'Unlimited'}</strong></p>
              <p>• Password Protection: <strong className="text-slate-200">{shareLink.has_password ? 'Enabled' : 'None'}</strong></p>
              <p>• Expiration: <strong className="text-slate-200">{shareLink.expires_at ? new Date(shareLink.expires_at).toLocaleString() : 'No expiration'}</strong></p>
            </div>

            <button
              onClick={onClose}
              className="w-full py-2 text-xs font-semibold text-slate-300 bg-chat-bg hover:bg-chat-surfaceHover border border-chat-border rounded-xl transition-colors"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleCreateLink} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-medium text-slate-300 mb-1">
                Maximum Views
              </label>
              <select
                value={maxViews}
                onChange={(e) => setMaxViews(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-200 text-xs focus:outline-none focus:border-emerald-500/70"
              >
                <option value={1}>1 View (Self-destruct after viewing)</option>
                <option value={3}>3 Views</option>
                <option value={5}>5 Views</option>
                <option value={10}>10 Views</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-300 mb-1">
                Link Expiration
              </label>
              <select
                value={expirationMinutes}
                onChange={(e) => setExpirationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-200 text-xs focus:outline-none focus:border-emerald-500/70"
              >
                <option value={60}>1 Hour</option>
                <option value={1440}>24 Hours</option>
                <option value={4320}>3 Days</option>
                <option value={10080}>7 Days</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-300 mb-1">
                Optional Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank for open link..."
                className="w-full px-3 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-200 text-xs focus:outline-none focus:border-emerald-500/70"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 font-medium text-slate-400 bg-chat-bg hover:bg-chat-surfaceHover border border-chat-border rounded-xl transition-colors"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isCreating}
                className="flex-1 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-sm"
              >
                {isCreating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Create Link'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
