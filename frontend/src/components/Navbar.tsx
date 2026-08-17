import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../context/WebSocketContext';
import {
  Lock,
  LogOut,
  User,
  ShieldCheck,
  PenSquare,
  Laptop,
  MessageSquare,
  Send,
  Activity,
  Settings,
  ChevronDown,
  Search,
  Terminal,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const { isConnected } = useWebSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [topSearch, setTopSearch] = useState('');

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (topSearch.trim()) {
      navigate(`/dashboard?q=${encodeURIComponent(topSearch.trim())}`);
    }
  };

  const navLinks = [
    { label: 'Messages', path: '/dashboard', matchPaths: ['/dashboard', '/inbox'] },
    { label: 'Sent', path: '/sent', matchPaths: ['/sent'] },
    { label: 'Security Activity', path: '/security', matchPaths: ['/security'] },
    { label: 'Devices', path: '/sessions', matchPaths: ['/sessions'] },
    { label: 'Settings', path: '/profile', matchPaths: ['/profile'] },
  ];

  return (
    <header className="h-12 border-b border-chat-border bg-chat-sidebar/95 backdrop-blur-sm flex items-center justify-between px-3 sm:px-4 select-none shrink-0 z-30 font-sans">
      {/* Left Workspace Branding & Nav tabs */}
      <div className="flex items-center gap-6 shrink-0">
        <Link to="/dashboard" className="flex items-center gap-2 group">
          <div className="w-7 h-7 rounded-md bg-emerald-950/90 border border-emerald-500/50 flex items-center justify-center text-emerald-400 group-hover:border-emerald-400 transition-colors shadow-sm">
            <Lock className="w-3.5 h-3.5" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-bold text-xs sm:text-sm text-slate-100 tracking-tight leading-none uppercase font-mono">
              Secure Message Box
            </span>
            <span className="hidden xl:inline text-[9px] font-mono text-emerald-400/80 bg-emerald-950/40 px-1 py-0.2 rounded border border-emerald-800/40">
              v2.4
            </span>
          </div>
        </Link>

        {/* Workspace navigation links */}
        <nav className="hidden lg:flex items-center gap-1">
          {navLinks.map((link) => {
            const isActive = link.matchPaths.some((p) => location.pathname === p);
            return (
              <Link
                key={link.path}
                to={link.path}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-chat-surfaceActive text-emerald-400 font-semibold border border-chat-border/60'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-chat-surfaceHover'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Prominent Center Search Bar */}
      <div className="flex-1 max-w-md mx-4 hidden md:block">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2" />
          <input
            type="text"
            value={topSearch}
            onChange={(e) => setTopSearch(e.target.value)}
            placeholder="Search messages, recipients, or encrypted records..."
            className="w-full pl-8 pr-12 py-1.5 text-xs rounded-lg bg-chat-bg border border-chat-border text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70 transition-colors"
          />
          <span className="absolute right-2.5 top-1.5 text-[10px] text-slate-500 border border-chat-border/80 px-1.5 py-0.2 rounded font-mono">
            /
          </span>
        </form>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Real-time terminal status indicator */}
        <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono text-slate-300 bg-chat-bg border border-chat-border">
          <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)] animate-pulse' : 'bg-slate-500'}`} />
          <span className="tracking-wider">{isConnected ? 'CONNECTED' : 'SYNCING'}</span>
        </div>

        {/* New Message CTA */}
        <Link
          to="/compose"
          className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shadow-sm"
        >
          <PenSquare className="w-3.5 h-3.5" />
          <span>New Message</span>
        </Link>

        {/* User Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-1.5 p-1 hover:bg-chat-surfaceHover rounded-lg transition-colors"
          >
            <div className="w-7 h-7 rounded-md bg-slate-800 text-emerald-400 flex items-center justify-center font-bold text-xs border border-slate-700 font-mono">
              {user?.username ? user.username.substring(0, 2).toUpperCase() : 'U'}
            </div>
            <ChevronDown className="w-3 h-3 text-slate-500 hidden sm:block" />
          </button>

          {profileOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setProfileOpen(false)}
              />
              <div className="absolute right-0 mt-1.5 w-56 bg-chat-sidebar rounded-xl shadow-2xl border border-chat-border py-1.5 z-50 animate-slide-up text-xs">
                <div className="px-3.5 py-2.5 border-b border-chat-border">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-md bg-slate-800 text-emerald-400 flex items-center justify-center font-bold text-[11px] border border-slate-700 font-mono">
                      {user?.username ? user.username.substring(0, 2).toUpperCase() : 'U'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-100 truncate">
                        {user?.full_name || user?.username}
                      </p>
                      <p className="text-[10px] text-emerald-400 flex items-center gap-1 font-mono">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> ACTIVE // ONLINE
                      </p>
                    </div>
                  </div>
                </div>

                <div className="py-1">
                  <Link
                    to="/dashboard"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-1.5 text-slate-300 hover:bg-chat-surfaceHover hover:text-white"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                    Messages Workspace
                  </Link>

                  <Link
                    to="/sent"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-1.5 text-slate-300 hover:bg-chat-surfaceHover hover:text-white"
                  >
                    <Send className="w-3.5 h-3.5 text-slate-400" />
                    Sent Messages
                  </Link>

                  <Link
                    to="/security"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-1.5 text-slate-300 hover:bg-chat-surfaceHover hover:text-white"
                  >
                    <Activity className="w-3.5 h-3.5 text-slate-400" />
                    Security Activity Log
                  </Link>

                  <Link
                    to="/sessions"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-1.5 text-slate-300 hover:bg-chat-surfaceHover hover:text-white"
                  >
                    <Laptop className="w-3.5 h-3.5 text-slate-400" />
                    Active Devices
                  </Link>

                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-1.5 text-slate-300 hover:bg-chat-surfaceHover hover:text-white"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-400" />
                    Settings & Defaults
                  </Link>
                </div>

                <div className="border-t border-chat-border my-1" />

                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3.5 py-1.5 text-rose-400 hover:bg-rose-950/30 font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
