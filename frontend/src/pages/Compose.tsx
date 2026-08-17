import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { messagesApi } from '../api/messages';
import { usersApi, aiApi } from '../api/security';
import type { User, AIAnalysisResult } from '../types';
import {
  Send,
  Lock,
  Clock,
  KeyRound,
  Eye,
  Paperclip,
  X,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Sparkles,
  Loader2,
  FileText,
  Shield,
  ArrowLeft,
  Sliders,
  Flame,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export const Compose: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Form State
  const [recipients, setRecipients] = useState<string[]>([]);
  const [recipientInput, setRecipientInput] = useState('');
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [showRecipientDropdown, setShowRecipientDropdown] = useState(false);

  // Protection Controls
  const [viewLimit, setViewLimit] = useState<string>('unlimited');
  const [expirationMinutes, setExpirationMinutes] = useState<number>(1440); // 24 hours default
  const [requireVerification, setRequireVerification] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');

  // AI Sensitivity State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisResult | null>(null);
  const [dismissedAiWarning, setDismissedAiWarning] = useState(false);
  const [aiApplied, setAiApplied] = useState(false);

  // Send Progress Stages
  const [sendStage, setSendStage] = useState<'idle' | 'securing' | 'policy' | 'sent'>('idle');
  const [sentMessageData, setSentMessageData] = useState<any | null>(null);

  // Error State
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Search users for recipient autocomplete
  const { data: userSuggestions = [] } = useQuery({
    queryKey: ['user_search', recipientInput],
    queryFn: () => usersApi.searchUsers(recipientInput),
    enabled: recipientInput.length >= 1,
  });

  // Debounced dynamic AI sensitivity check
  useEffect(() => {
    if (!content.trim()) {
      setAiAnalysis(null);
      setAiApplied(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsAnalyzing(true);
      try {
        const result = await aiApi.analyzeContent(subject, content);
        setAiAnalysis(result);
        setDismissedAiWarning(false);
      } catch (err) {
        console.error('Sensitivity check error', err);
      } finally {
        setIsAnalyzing(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [content, subject]);

  const handleApplyAiRecommendation = () => {
    if (!aiAnalysis) return;
    const { recommendation } = aiAnalysis;

    if (recommendation.view_once) {
      setViewLimit('1');
    } else if (recommendation.max_views) {
      setViewLimit(String(recommendation.max_views));
    } else {
      setViewLimit('unlimited');
    }

    setRequireVerification(recommendation.require_verification);
    if (recommendation.expiration_minutes) {
      setExpirationMinutes(recommendation.expiration_minutes);
    }
    setAiApplied(true);
    setDismissedAiWarning(true);
  };

  const handleAddRecipient = (email: string) => {
    const trimmed = email.trim().toLowerCase();
    if (trimmed && !recipients.includes(trimmed)) {
      setRecipients([...recipients, trimmed]);
    }
    setRecipientInput('');
    setShowRecipientDropdown(false);
  };

  const handleRemoveRecipient = (email: string) => {
    setRecipients(recipients.filter((r) => r !== email));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setFiles([...files, ...newFiles]);
    }
  };

  const handleRemoveFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const formatScheduledSummary = () => {
    if (deliveryMode === 'now') {
      return 'Send immediately';
    }
    if (scheduledDate && scheduledTime) {
      const d = new Date(`${scheduledDate}T${scheduledTime}`);
      return isNaN(d.getTime())
        ? 'Scheduled date configured'
        : `Scheduled for ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
    }
    return 'Schedule pending date/time input';
  };

  const formatExpirationLabel = (minutes: number) => {
    if (minutes === 60) return '1 hour';
    if (minutes === 1440) return '24 hours';
    if (minutes === 4320) return '3 days';
    if (minutes === 10080) return '7 days';
    return `${minutes} minutes`;
  };

  const sendMessageMutation = useMutation({
    mutationFn: async () => {
      setErrorMessage(null);
      if (recipients.length === 0) {
        throw new Error('Please enter at least one recipient.');
      }
      if (!subject.trim()) {
        throw new Error('Please enter a message subject.');
      }
      if (!content.trim()) {
        throw new Error('Please enter message content.');
      }

      setSendStage('securing');

      let scheduledIso: string | undefined = undefined;
      if (deliveryMode === 'scheduled' && scheduledDate && scheduledTime) {
        const d = new Date(`${scheduledDate}T${scheduledTime}`);
        if (!isNaN(d.getTime())) {
          scheduledIso = d.toISOString();
        }
      }

      const maxViewsNum = viewLimit === 'unlimited' ? null : parseInt(viewLimit, 10);
      const sensitivity =
        aiAnalysis?.level || (requireVerification || maxViewsNum === 1 ? 'HIGH' : 'LOW');

      // Small real state progression
      await new Promise((r) => setTimeout(r, 150));
      setSendStage('policy');

      const createdMsg = await messagesApi.sendMessage({
        recipient_emails: recipients,
        subject: subject.trim(),
        content: content.trim(),
        sensitivity_level: sensitivity,
        max_views: maxViewsNum,
        expiration_minutes: expirationMinutes,
        require_verification: requireVerification,
        scheduled_for: scheduledIso,
        ai_applied_preset: aiApplied ? aiAnalysis?.recommendation?.preset_name : undefined,
        ai_user_overrode: !aiApplied && aiAnalysis !== null,
        ai_detected_categories: aiAnalysis?.categories || [],
        ai_confidence: aiAnalysis?.confidence,
        ai_recommendation: aiAnalysis?.recommendation ? { ...aiAnalysis.recommendation } : undefined,
      });

      if (files.length > 0) {
        for (const file of files) {
          await messagesApi.uploadAttachment(createdMsg.id, file);
        }
      }

      setSendStage('sent');
      return createdMsg;
    },
    onSuccess: (data) => {
      setSentMessageData(data);
      queryClient.invalidateQueries({ queryKey: ['sent'] });
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      queryClient.invalidateQueries({ queryKey: ['security_activity'] });
    },
    onError: (err: any) => {
      setSendStage('idle');
      setErrorMessage(
        err.response?.data?.message || err.message || 'Failed to dispatch secure message.'
      );
    },
  });

  return (
    <div className="max-w-3xl mx-auto py-2 space-y-5 animate-fade-up font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-warm-gray-high/30 pb-4">
        <div className="flex items-center gap-3">
          <Link
            to="/dashboard"
            className="p-2 rounded-xl text-on-surface-variant hover:text-secondary hover:bg-warm-gray-low transition-colors"
            title="Return to messages"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-headline text-base font-bold text-inverse-surface flex items-center gap-2">
              <Lock className="w-4 h-4 text-security-green" />
              <span>Compose Protected Message</span>
            </h1>
            <p className="text-xs text-on-surface-variant font-mono">
              // AES-256-GCM_ENCRYPTED_DELIVERY // ACCESS_GOVERNANCE_ACTIVE
            </p>
          </div>
        </div>

        <Link
          to="/sent"
          className="text-xs text-secondary hover:text-secondary-fixed transition-colors font-medium font-mono"
        >
          [ View Sent Vault ]
        </Link>
      </div>

      {/* Post-Send Success Confirmation Screen */}
      {sentMessageData ? (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xl animate-fade-up">
          <div className="flex items-center gap-3 border-b border-warm-gray-high/40 pb-4">
            <div className="w-10 h-10 rounded-xl bg-tertiary-container/30 border border-security-green/40 text-security-green flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-security-green" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-security-green block">
                // MESSAGE_SECURED_AND_DISPATCHED
              </span>
              <h2 className="font-headline text-base font-bold text-inverse-surface">
                Message Successfully Encrypted & Saved
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-3.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 space-y-1">
              <span className="text-on-surface-variant text-[11px] block">RECIPIENTS:</span>
              <p className="font-semibold text-inverse-surface truncate">
                {sentMessageData.recipient_emails.join(', ')}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 space-y-1">
              <span className="text-on-surface-variant text-[11px] block">SUBJECT:</span>
              <p className="font-semibold text-inverse-surface truncate">{sentMessageData.subject}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 space-y-1">
              <span className="text-on-surface-variant text-[11px] block">VIEW LIMIT:</span>
              <p className="font-semibold text-inverse-surface">
                {sentMessageData.max_views === 1 ? '👁 1 View (View-Once Self-Destruct)' : sentMessageData.max_views ? `${sentMessageData.max_views} Views` : 'Unlimited'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 space-y-1">
              <span className="text-on-surface-variant text-[11px] block">EXPIRATION / TTL:</span>
              <p className="font-semibold text-inverse-surface">
                {formatExpirationLabel(sentMessageData.expiration_minutes || 1440)}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 space-y-1">
              <span className="text-on-surface-variant text-[11px] block">OTP REQUIREMENT:</span>
              <p className="font-semibold text-security-green">
                {sentMessageData.require_verification ? '✓ 6-Digit Passcode Required' : 'Disabled (Direct Access)'}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 space-y-1">
              <span className="text-on-surface-variant text-[11px] block">DELIVERY STATUS:</span>
              <p className="font-semibold text-inverse-surface">
                {sentMessageData.scheduled_for ? `Scheduled (${new Date(sentMessageData.scheduled_for).toLocaleString()})` : 'Active / Dispatched'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/dashboard"
              className="flex-1 py-2.5 px-4 text-center rounded-xl bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 text-xs font-semibold text-inverse-surface transition-colors font-mono"
            >
              [ Return to Workspace ]
            </Link>

            <Link
              to="/sent"
              className="flex-1 py-2.5 px-4 text-center rounded-xl bg-secondary hover:bg-secondary-fixed text-on-secondary text-xs font-semibold transition-all shadow-[0_0_15px_rgba(209,188,255,0.3)] font-mono"
            >
              [ View Sent Vault Archive ]
            </Link>

            <button
              type="button"
              onClick={() => {
                setSentMessageData(null);
                setRecipients([]);
                setSubject('');
                setContent('');
                setFiles([]);
                setSendStage('idle');
              }}
              className="py-2.5 px-4 rounded-xl bg-warm-gray-low hover:bg-warm-gray-high text-on-surface-variant hover:text-white border border-warm-gray-high/60 text-xs font-semibold transition-colors font-mono"
            >
              [ Compose Another ]
            </button>
          </div>
        </div>
      ) : (
        /* Main Composer Form */
        <div className="glass-panel rounded-2xl p-6 space-y-5 shadow-2xl">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-gentle-rose flex items-start gap-2.5 font-mono">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Recipient Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-inverse-surface font-mono">
              RECIPIENTS <span className="text-gentle-rose">*</span>
            </label>

            <div className="min-h-[42px] p-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 flex flex-wrap items-center gap-1.5 relative focus-within:border-secondary/70 transition-colors">
              {recipients.map((email) => (
                <span
                  key={email}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-deep-violet/40 text-secondary text-xs border border-secondary/30 font-mono"
                >
                  <span>{email}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveRecipient(email)}
                    className="text-on-surface-variant hover:text-gentle-rose ml-1"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}

              <input
                type="text"
                value={recipientInput}
                onChange={(e) => {
                  setRecipientInput(e.target.value);
                  setShowRecipientDropdown(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    if (recipientInput.trim()) {
                      handleAddRecipient(recipientInput.trim());
                    }
                  }
                }}
                placeholder={
                  recipients.length === 0
                    ? 'Enter recipient email or username (press Enter)...'
                    : 'Add another recipient...'
                }
                className="flex-1 min-w-[200px] px-2 py-1 text-xs bg-transparent text-inverse-surface placeholder:text-on-surface-variant/40 border-none outline-none font-mono"
              />

              {/* Recipient Suggestions Dropdown */}
              {showRecipientDropdown && userSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1.5 bg-surface-container-high border border-secondary/20 rounded-xl shadow-2xl z-40 py-1.5 max-h-48 overflow-y-auto">
                  {userSuggestions.map((u: User) => (
                    <div
                      key={u.id}
                      onClick={() => handleAddRecipient(u.email)}
                      className="px-4 py-2 hover:bg-deep-violet/30 cursor-pointer flex items-center justify-between text-xs transition-colors"
                    >
                      <div>
                        <p className="font-semibold text-inverse-surface font-headline">
                          {u.full_name || u.username}
                        </p>
                        <p className="text-[11px] text-on-surface-variant/80 font-mono">{u.email}</p>
                      </div>
                      <span className="text-[10px] text-security-green font-medium font-mono">[ Select ]</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Subject Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-inverse-surface font-mono">
              SUBJECT <span className="text-gentle-rose">*</span>
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Vault Access Keys & Deployment Credentials"
              className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary/70 transition-colors font-sans"
            />
          </div>

          {/* Message Body Content Area */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-inverse-surface font-mono">
                MESSAGE PAYLOAD <span className="text-gentle-rose">*</span>
              </label>
              {isAnalyzing && (
                <span className="text-[11px] text-secondary flex items-center gap-1.5 font-mono">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-security-green" />
                  Analyzing sensitivity...
                </span>
              )}
            </div>

            <textarea
              rows={7}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your sensitive message, API tokens, passwords, CVV/CVC codes, or confidential notes here..."
              className="w-full p-4 text-xs font-mono rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary/70 leading-relaxed resize-y"
            />
          </div>

          {/* Dynamic AI Sensitivity Assistant Banner */}
          {aiAnalysis && (
            aiAnalysis.level === 'HIGH' ||
            aiAnalysis.level === 'CRITICAL' ||
            aiAnalysis.level === 'MEDIUM' ? (
              !dismissedAiWarning && (
                <div className="p-4 rounded-xl bg-deep-violet/40 border border-secondary/30 space-y-2.5 text-xs animate-fade-up">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Flame className="w-4 h-4 text-security-green shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-secondary font-mono uppercase tracking-wider text-[11px]">
                          ⚠ Sensitive Content Detected ({aiAnalysis.level})
                        </p>
                        <p className="text-inverse-surface text-xs mt-0.5">
                          {aiAnalysis.reason}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDismissedAiWarning(true)}
                      className="text-on-surface-variant hover:text-white p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="pt-2.5 border-t border-secondary/20 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-on-surface-variant font-mono">
                      Recommended: <strong>VIEW ONCE + 6-DIGIT OTP VERIFICATION</strong>
                    </span>

                    <button
                      type="button"
                      onClick={handleApplyAiRecommendation}
                      className="px-3.5 py-1.5 rounded-lg bg-secondary text-on-secondary font-semibold text-xs flex items-center gap-1.5 shadow-[0_0_15px_rgba(209,188,255,0.3)] hover:bg-secondary-fixed transition-all font-mono"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>[ Apply Recommendation ]</span>
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="p-3 rounded-xl bg-tertiary-container/30 border border-security-green/30 text-xs text-security-green flex items-center gap-2 font-mono">
                <CheckCircle2 className="w-4 h-4" />
                <span>✓ No sensitive credentials or secrets detected.</span>
              </div>
            )
          )}

          {/* Attachments Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-inverse-surface font-mono">
                ATTACHMENTS ({files.length})
              </label>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-warm-gray-low hover:bg-warm-gray-high text-secondary text-xs border border-warm-gray-high/60 transition-colors font-mono">
                <Paperclip className="w-3.5 h-3.5" />
                <span>[ Attach Encrypted Files ]</span>
                <input
                  type="file"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {files.length > 0 && (
              <div className="space-y-1.5">
                {files.map((file, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <FileText className="w-4 h-4 text-secondary shrink-0" />
                      <span className="truncate font-medium text-inverse-surface">{file.name}</span>
                      <span className="text-[11px] text-on-surface-variant font-mono">
                        ({(file.size / 1024 / (file.size > 1024 * 1024 ? 1024 : 1)).toFixed(1)}{' '}
                        {file.size > 1024 * 1024 ? 'MB' : 'KB'})
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-tertiary-container/40 text-security-green border border-security-green/30">
                        🔒 Encrypted
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(i)}
                      className="text-on-surface-variant hover:text-gentle-rose p-1 transition-colors"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Access Control & Policy Configuration Panel */}
          <div className="p-4 sm:p-5 rounded-xl bg-warm-gray-low/90 border border-warm-gray-high/60 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-warm-gray-high/40 pb-2.5">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-security-green" />
                <span className="font-mono font-bold text-inverse-surface uppercase tracking-wider text-[11px]">
                  // ACCESS_CONTROL_&_POLICY
                </span>
              </div>
              {viewLimit === '1' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-950/60 border border-gentle-rose/60 text-gentle-rose animate-pulse flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  VIEW ONCE ACTIVE
                </span>
              )}
            </div>

            {/* 1. View Limits */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-on-surface font-semibold font-mono text-[11px]">
                  VIEW LIMIT:
                </label>
                <span className="text-[11px] text-on-surface-variant">
                  {viewLimit === '1'
                    ? 'Destroys payload after 1st view'
                    : viewLimit === 'unlimited'
                    ? 'No limit on access count'
                    : `Destroys after ${viewLimit} views`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { value: '1', label: '1 View (View-Once)', badge: '👁' },
                  { value: '3', label: '3 Views', badge: '3x' },
                  { value: '5', label: '5 Views', badge: '5x' },
                  { value: 'unlimited', label: 'Unlimited', badge: '∞' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setViewLimit(opt.value)}
                    className={`py-2 px-2.5 rounded-xl font-mono text-xs font-semibold border transition-all text-center flex items-center justify-center gap-1.5 ${
                      viewLimit === opt.value
                        ? 'bg-secondary text-on-secondary border-secondary shadow-[0_0_10px_rgba(209,188,255,0.3)]'
                        : 'bg-obsidian-deep/80 text-on-surface-variant hover:text-inverse-surface border-warm-gray-high/60 hover:bg-warm-gray-low'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Expiration Timer */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-on-surface font-semibold font-mono text-[11px]">
                  MESSAGE EXPIRATION:
                </label>
                <span className="text-[11px] text-on-surface-variant">
                  Payload expires and burns {formatExpirationLabel(expirationMinutes)} after send
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { minutes: 60, label: '1 Hour' },
                  { minutes: 1440, label: '24 Hours' },
                  { minutes: 4320, label: '3 Days' },
                  { minutes: 10080, label: '7 Days' },
                ].map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => setExpirationMinutes(opt.minutes)}
                    className={`py-2 px-2.5 rounded-xl font-mono text-xs font-semibold border transition-all text-center ${
                      expirationMinutes === opt.minutes
                        ? 'bg-secondary text-on-secondary border-secondary shadow-[0_0_10px_rgba(209,188,255,0.3)]'
                        : 'bg-obsidian-deep/80 text-on-surface-variant hover:text-inverse-surface border-warm-gray-high/60 hover:bg-warm-gray-low'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Require Recipient OTP */}
            <div className="pt-2 border-t border-warm-gray-high/30">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={requireVerification}
                  onChange={(e) => setRequireVerification(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded bg-obsidian-deep border-warm-gray-high text-secondary focus:ring-0 cursor-pointer"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-inverse-surface font-semibold font-mono text-xs">
                      REQUIRE RECIPIENT OTP PASSCODE
                    </span>
                    {requireVerification && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-tertiary-container/40 text-security-green border border-security-green/40">
                        ✓ OTP Enabled
                      </span>
                    )}
                  </div>
                  <p className="text-on-surface-variant text-[11px]">
                    Recipient must verify a cryptographically generated 6-digit passcode before accessing and decrypting this message.
                  </p>
                </div>
              </label>
            </div>

            {/* 4. Schedule Delivery */}
            <div className="pt-2 border-t border-warm-gray-high/30 space-y-2.5">
              <label className="text-on-surface font-semibold font-mono text-[11px] block">
                DELIVERY SCHEDULE:
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('now')}
                  className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                    deliveryMode === 'now'
                      ? 'bg-deep-violet/30 border-secondary/60 text-secondary shadow-sm'
                      : 'bg-obsidian-deep/80 border-warm-gray-high/60 text-on-surface-variant hover:text-inverse-surface'
                  }`}
                >
                  <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${deliveryMode === 'now' ? 'border-secondary' : 'border-on-surface-variant'}`}>
                    {deliveryMode === 'now' && <div className="w-2 h-2 rounded-full bg-secondary" />}
                  </div>
                  <span className="font-mono text-xs font-semibold">Send Immediately</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeliveryMode('scheduled')}
                  className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                    deliveryMode === 'scheduled'
                      ? 'bg-deep-violet/30 border-secondary/60 text-secondary shadow-sm'
                      : 'bg-obsidian-deep/80 border-warm-gray-high/60 text-on-surface-variant hover:text-inverse-surface'
                  }`}
                >
                  <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${deliveryMode === 'scheduled' ? 'border-secondary' : 'border-on-surface-variant'}`}>
                    {deliveryMode === 'scheduled' && <div className="w-2 h-2 rounded-full bg-secondary" />}
                  </div>
                  <span className="font-mono text-xs font-semibold">Schedule for Later</span>
                </button>
              </div>

              {deliveryMode === 'scheduled' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-obsidian-deep/80 border border-warm-gray-high/60 animate-fade-up">
                  <div>
                    <label className="text-[10px] font-mono text-on-surface-variant block mb-1">
                      DELIVERY DATE:
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface text-xs font-mono focus:border-secondary focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-mono text-on-surface-variant block mb-1">
                      DELIVERY TIME:
                    </label>
                    <input
                      type="time"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface text-xs font-mono focus:border-secondary focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Compact Live Message Protection Summary */}
          <div className="p-4 rounded-xl bg-deep-violet/20 border border-secondary/30 space-y-2 text-xs font-mono">
            <div className="flex items-center gap-2 text-secondary font-bold text-[11px] uppercase tracking-wider">
              <Shield className="w-3.5 h-3.5 text-security-green" />
              <span>// LIVE_PROTECTION_SUMMARY</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
              <div>
                <span className="text-on-surface-variant block text-[10px]">STORAGE:</span>
                <span className="text-inverse-surface font-semibold">🔒 AES-256-GCM</span>
              </div>

              <div>
                <span className="text-on-surface-variant block text-[10px]">VIEW LIMIT:</span>
                <span className="text-inverse-surface font-semibold">
                  {viewLimit === '1' ? '👁 1 View' : viewLimit === 'unlimited' ? 'Unlimited' : `${viewLimit} Views`}
                </span>
              </div>

              <div>
                <span className="text-on-surface-variant block text-[10px]">EXPIRES:</span>
                <span className="text-inverse-surface font-semibold">
                  ⏱ {formatExpirationLabel(expirationMinutes)}
                </span>
              </div>

              <div>
                <span className="text-on-surface-variant block text-[10px]">PASSCODE:</span>
                <span className={requireVerification ? 'text-security-green font-semibold' : 'text-on-surface-variant'}>
                  {requireVerification ? '🔐 OTP Required' : 'None'}
                </span>
              </div>
            </div>

            <div className="pt-1.5 border-t border-secondary/20 flex items-center justify-between text-[11px]">
              <span className="text-on-surface-variant">DELIVERY:</span>
              <span className="text-secondary font-semibold">{formatScheduledSummary()}</span>
            </div>
          </div>

          {/* Submit Actions */}
          <div className="flex items-center justify-between pt-2">
            <Link
              to="/dashboard"
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-on-surface-variant hover:text-inverse-surface transition-colors font-mono"
            >
              [ Cancel ]
            </Link>

            <button
              type="button"
              onClick={() => sendMessageMutation.mutate()}
              disabled={sendMessageMutation.isPending || recipients.length === 0 || !subject.trim() || !content.trim()}
              className="px-6 py-2.5 rounded-xl bg-secondary hover:bg-secondary-fixed disabled:opacity-40 text-on-secondary text-xs font-semibold flex items-center gap-2 transition-all shadow-[0_0_15px_rgba(209,188,255,0.35)] hover:scale-[1.02] active:scale-95 font-mono"
            >
              {sendMessageMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-on-secondary" />
                  <span>
                    {sendStage === 'securing'
                      ? 'SECURING MESSAGE...'
                      : sendStage === 'policy'
                      ? 'APPLYING ACCESS POLICY...'
                      : 'DISPATCHING...'}
                  </span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>SEND SECURE MESSAGE</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
