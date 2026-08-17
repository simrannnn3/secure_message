import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, Check, Cpu } from 'lucide-react';

interface SecureSendModalProps {
  isOpen: boolean;
  onComplete: () => void;
  hasOtp: boolean;
  maxViews: number | null;
  expirationMinutes: number;
}

export const SecureSendModal: React.FC<SecureSendModalProps> = ({
  isOpen,
  onComplete,
  hasOtp,
  maxViews,
  expirationMinutes,
}) => {
  const [step, setStep] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) {
      setStep(0);
      return;
    }

    const timer1 = setTimeout(() => setStep(1), 350);
    const timer2 = setTimeout(() => setStep(2), 750);
    const timer3 = setTimeout(() => setStep(3), 1150);
    const timer4 = setTimeout(() => {
      setStep(4);
      setTimeout(onComplete, 450);
    }, 1550);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const steps = [
    {
      title: 'ENCRYPTING PAYLOAD...',
      detail: '✓ AES-GCM-256 Authenticated Nonce Generated',
    },
    {
      title: 'STORING SECURELY...',
      detail: '✓ Zero-Knowledge Ciphertext Persisted',
    },
    {
      title: 'APPLYING ACCESS POLICY...',
      detail: `✓ ${hasOtp ? 'OTP ENFORCED' : 'NO OTP'} • ${maxViews ? `VIEW LIMIT: ${maxViews}` : 'UNLIMITED'} • EXPIRES: ${expirationMinutes}m`,
    },
    {
      title: 'TRANSMISSION COMPLETE',
      detail: '✓ Message Secured and Ready for Recipient',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-cyber-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-cyber-900 border border-cyber-700/90 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-6 relative overflow-hidden font-mono">
        {/* Subtle grid background */}
        <div className="absolute inset-0 bg-security-grid opacity-30 pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center gap-3 border-b border-cyber-750 pb-4 relative z-10">
          <div className="w-10 h-10 rounded-xl bg-brand-950/80 border border-brand-800 text-brand-400 flex items-center justify-center shadow-glow-sm">
            <Lock className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider">
              Secure Transmission Console
            </h3>
            <p className="text-[11px] text-brand-400">
              Protocol: AES-GCM-256 / SHA-256
            </p>
          </div>
        </div>

        {/* Sequence Steps */}
        <div className="space-y-3.5 relative z-10 text-xs">
          {steps.map((s, idx) => {
            const isFinished = step > idx;
            const isCurrent = step === idx;

            return (
              <div
                key={idx}
                className={`p-2.5 rounded-xl border transition-all duration-200 ${
                  isFinished
                    ? 'bg-brand-950/40 border-brand-800/60 text-brand-300'
                    : isCurrent
                    ? 'bg-cyber-850 border-brand-500/80 text-white shadow-glow-sm'
                    : 'bg-cyber-950/40 border-cyber-800 text-slate-500 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold tracking-wide">
                    {s.title}
                  </span>
                  {isFinished ? (
                    <span className="flex items-center gap-1 text-[10px] text-brand-400 font-bold">
                      <Check className="w-3.5 h-3.5" /> DONE
                    </span>
                  ) : isCurrent ? (
                    <span className="w-2 h-2 rounded-full bg-brand-400 animate-ping" />
                  ) : null}
                </div>
                {isFinished && (
                  <p className="text-[11px] text-slate-400 mt-1 font-mono">
                    {s.detail}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer Status */}
        <div className="pt-2 text-center text-[11px] text-slate-500 flex items-center justify-center gap-1.5 border-t border-cyber-800">
          <ShieldCheck className="w-3.5 h-3.5 text-brand-400" />
          <span>Encrypted zero-knowledge delivery in progress...</span>
        </div>
      </div>
    </div>
  );
};
