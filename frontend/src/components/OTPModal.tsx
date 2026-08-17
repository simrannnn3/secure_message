import React, { useState, useEffect, useRef } from 'react';
import { KeyRound, ShieldCheck, AlertCircle, Loader2, X, Lock, Clock, CheckCircle2, RefreshCw } from 'lucide-react';

interface OTPModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRequestOTP: () => Promise<string | undefined>;
  onVerifyOTP: (otp: string) => Promise<void>;
}

export const OTPModal: React.FC<OTPModalProps> = ({
  isOpen,
  onClose,
  onRequestOTP,
  onVerifyOTP,
}) => {
  const [otp, setOtp] = useState('');
  const [isRequesting, setIsRequesting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [hintOtp, setHintOtp] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(300); // 5-minute countdown in sync with server TTL
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(5);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus and countdown timer
  useEffect(() => {
    if (!isOpen) {
      setOtp('');
      setError(null);
      setStatusMessage(null);
      setHintOtp(null);
      return;
    }

    // Auto-focus input on open
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);

    setTimeLeft(300);
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen) return null;

  const isExpired = timeLeft === 0;

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleRequestCode = async () => {
    setIsRequesting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const debugOtp = await onRequestOTP();
      if (debugOtp) {
        setHintOtp(debugOtp);
      }
      setTimeLeft(300);
      setAttemptsRemaining(5);
      setStatusMessage('✓ Verification passcode sent. Valid for 5 minutes.');
      setTimeout(() => setStatusMessage(null), 5000);
      inputRef.current?.focus();
    } catch (err: any) {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        err.message ||
        'Could not send passcode. Please retry.';
      setError(msg);
    } finally {
      setIsRequesting(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExpired) {
      setError('Passcode expired. Please request a new passcode.');
      return;
    }
    if (otp.length !== 6) {
      setError('Please enter a complete 6-digit passcode.');
      return;
    }

    setIsVerifying(true);
    setError(null);
    setStatusMessage(null);

    try {
      await onVerifyOTP(otp);
      setStatusMessage('✓ Verified');
      setTimeout(() => {
        onClose();
      }, 400);
    } catch (err: any) {
      const msg =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        err.message ||
        'Incorrect passcode. Please check and retry.';
      setError(msg);

      // Extract remaining attempts if present in error message
      const match = msg.match(/(\d+)\s+attempt/i);
      if (match) {
        setAttemptsRemaining(parseInt(match[1], 10));
      } else if (msg.toLowerCase().includes('exceeded') || msg.toLowerCase().includes('too many')) {
        setAttemptsRemaining(0);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian-deep/80 backdrop-blur-md animate-fade-in font-sans">
      <div className="glass-panel border border-warm-gray-high/50 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-fade-up relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-on-surface-variant hover:text-white rounded-xl transition-colors hover:bg-warm-gray-low"
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 border-b border-warm-gray-high/30 pb-3.5">
          <div className="w-10 h-10 rounded-xl bg-midnight-blue border border-secondary/30 text-secondary flex items-center justify-center shrink-0 shadow-sm">
            <KeyRound className="w-5 h-5 text-security-green" />
          </div>
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-security-green block">
              // SECURE_MESSAGE_BOX
            </span>
            <h3 className="font-headline text-sm font-bold text-inverse-surface">
              Passcode Verification Required
            </h3>
          </div>
        </div>

        <p className="text-xs text-on-surface-variant leading-relaxed font-sans">
          Enter the 6-digit one-time passcode generated for your session to decrypt and access this protected message.
        </p>

        {statusMessage && (
          <div className="p-3 rounded-xl bg-tertiary-container/30 border border-security-green/40 text-xs text-security-green flex items-center gap-2 font-mono">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-gentle-rose flex items-start gap-2 font-mono">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {hintOtp && (
          <div className="p-3 rounded-xl bg-deep-violet/40 border border-secondary/30 text-xs text-secondary flex items-center justify-between font-mono">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-security-green" />
              <span>Dev Passcode: <strong className="font-bold text-white tracking-widest">{hintOtp}</strong></span>
            </div>
            <button
              type="button"
              onClick={() => {
                setOtp(hintOtp);
                setError(null);
              }}
              className="text-[11px] font-semibold text-security-green hover:underline uppercase"
            >
              [ Autofill ]
            </button>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5 text-xs font-mono">
              <label className="text-inverse-surface font-semibold">
                6-DIGIT PASSCODE:
              </label>
              {attemptsRemaining !== null && attemptsRemaining > 0 && !isExpired && (
                <span className="text-on-surface-variant text-[11px]">
                  {attemptsRemaining} attempt(s) remaining
                </span>
              )}
            </div>

            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, ''));
                if (error) setError(null);
              }}
              placeholder="••••••"
              disabled={isExpired || attemptsRemaining === 0}
              className="w-full text-center tracking-[0.5em] text-2xl font-mono px-4 py-3 rounded-xl border border-warm-gray-high/60 bg-warm-gray-low text-security-green placeholder:text-on-surface-variant/30 focus:border-secondary focus:outline-none transition-all disabled:opacity-50"
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono">
            <button
              type="button"
              onClick={handleRequestCode}
              disabled={isRequesting}
              className="text-security-green hover:text-emerald-300 font-semibold flex items-center gap-1.5 disabled:opacity-50 transition-colors uppercase text-[11px]"
            >
              {isRequesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-security-green" />
                  <span>REQUESTING...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Request / Resend Passcode</span>
                </>
              )}
            </button>

            <span className={`text-[11px] flex items-center gap-1 font-mono ${isExpired ? 'text-gentle-rose font-bold' : 'text-on-surface-variant'}`}>
              <Clock className={`w-3.5 h-3.5 ${isExpired ? 'text-gentle-rose' : 'text-soft-gold'}`} />
              {isExpired ? 'EXPIRED' : `Expires in ${formatTimer(timeLeft)}`}
            </span>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 text-xs font-semibold text-on-surface-variant hover:text-inverse-surface bg-warm-gray-low hover:bg-warm-gray-high border border-warm-gray-high/60 rounded-xl transition-colors font-mono"
            >
              CANCEL
            </button>

            <button
              type="submit"
              disabled={isVerifying || otp.length !== 6 || isExpired || attemptsRemaining === 0}
              className="flex-1 py-2.5 text-xs font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed disabled:opacity-40 rounded-xl transition-all shadow-[0_0_15px_rgba(209,188,255,0.3)] flex items-center justify-center gap-1.5 hover:scale-[1.02] active:scale-95 font-mono"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-on-secondary" />
                  <span>VERIFYING...</span>
                </>
              ) : (
                'UNLOCK MESSAGE'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
