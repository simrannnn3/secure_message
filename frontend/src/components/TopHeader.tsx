import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../context/WebSocketContext';
import {
  Search,
  Bell,
  ShieldCheck,
  PenSquare,
  Lock,
  UserCheck,
  CheckCircle2,
} from 'lucide-react';

interface TopHeaderProps {
  onSearchChange?: (term: string) => void;
  searchTerm?: string;
}

export const TopHeader: React.FC<TopHeaderProps> = ({ onSearchChange, searchTerm = '' }) => {
  const { user } = useAuth();
  const { isConnected } = useWebSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [term, setTerm] = useState(searchTerm);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchChange) {
      onSearchChange(term);
    } else if (term.trim()) {
      navigate(`/dashboard?q=${encodeURIComponent(term.trim())}`);
    }
  };

  const handleVerifyIdentity = () => {
    setIsVerifying(true);
    setTimeout(() => {
      setIsVerifying(false);
      setVerifiedSuccess(true);
      setTimeout(() => setVerifiedSuccess(false), 3000);
    }, 800);
  };

  return (
    <header className="w-full h-16 shrink-0 bg-surface/60 backdrop-blur-xl flex justify-between items-center px-6 sm:px-8 border-b border-warm-gray-high/20 select-none z-30">
      {/* Left category tabs */}
      <div className="flex items-center gap-8">
        <h1 className="font-headline text-lg font-semibold text-secondary tracking-tight">
          Direct
        </h1>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium">
          <Link
            to="/dashboard"
            className={`pb-0.5 tracking-wide transition-colors ${
              location.pathname === '/dashboard' || location.pathname === '/inbox'
                ? 'text-primary border-b-2 border-primary'
                : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            Direct
          </Link>
          <Link
            to="/compose"
            className={`pb-0.5 tracking-wide transition-colors ${
              location.pathname === '/compose'
                ? 'text-primary border-b-2 border-primary'
                : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            Compose
          </Link>
          <Link
            to="/sent"
            className={`pb-0.5 tracking-wide transition-colors ${
              location.pathname === '/sent'
                ? 'text-primary border-b-2 border-primary'
                : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            Vault Archive
          </Link>
          <Link
            to="/security"
            className={`pb-0.5 tracking-wide transition-colors ${
              location.pathname === '/security'
                ? 'text-primary border-b-2 border-primary'
                : 'text-on-surface-variant hover:text-primary'
            }`}
          >
            Activity
          </Link>
        </nav>
      </div>

      {/* Right search & identity actions */}
      <div className="flex items-center gap-4 sm:gap-6">
        {/* Search bar */}
        <form onSubmit={handleSearchSubmit} className="relative hidden lg:block w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input
            type="text"
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              if (onSearchChange) onSearchChange(e.target.value);
            }}
            placeholder="Search secure vault..."
            className="w-full bg-warm-gray-low border border-warm-gray-high/50 rounded-full py-1.5 pl-9 pr-4 text-xs focus:border-security-green focus:ring-0 transition-colors placeholder:text-on-surface-variant/50 text-inverse-surface"
          />
        </form>

        {/* New Message CTA */}
        <Link
          to="/compose"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-deep-violet/50 hover:bg-deep-violet/80 border border-secondary/30 text-secondary text-xs font-semibold transition-all hover:scale-105 shadow-sm active:scale-95"
          title="Create a new secure message"
        >
          <PenSquare className="w-3.5 h-3.5" />
          <span>New Message</span>
        </Link>

        {/* Action button pills */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              type="button"
              className="p-1.5 text-on-surface-variant hover:text-secondary transition-colors rounded-full"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
            </button>
            {isConnected && (
              <div className="absolute top-1 right-1 w-1.5 h-1.5 bg-security-green rounded-full shadow-[0_0_6px_rgba(0,230,118,0.8)]" />
            )}
          </div>

          <button
            type="button"
            onClick={handleVerifyIdentity}
            className="px-3.5 py-1.5 rounded-full bg-midnight-blue border border-secondary/25 text-secondary text-xs font-medium hover:bg-deep-violet/50 transition-all flex items-center gap-1.5 shadow-sm"
          >
            {verifiedSuccess ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-security-green" />
                <span className="text-security-green">Verified Active</span>
              </>
            ) : (
              <>
                <ShieldCheck className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin text-security-green' : 'text-secondary'}`} />
                <span>{isVerifying ? 'Verifying...' : 'Verify Identity'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
