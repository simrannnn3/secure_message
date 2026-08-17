import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  MessageSquare,
  Shield,
  Activity,
  Laptop,
  Settings,
  HelpCircle,
  LogOut,
  FolderLock,
  Lock,
  PenSquare,
} from 'lucide-react';

export const SideNavBar: React.FC = () => {
  const { logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    {
      label: 'Direct Chat',
      path: '/dashboard',
      matchPaths: ['/dashboard', '/inbox'],
      icon: MessageSquare,
      hasLiveDot: true,
    },
    {
      label: 'Compose Message',
      path: '/compose',
      matchPaths: ['/compose'],
      icon: PenSquare,
    },
    {
      label: 'Security Vault',
      path: '/sent',
      matchPaths: ['/sent'],
      icon: FolderLock,
    },
    {
      label: 'Activity Log',
      path: '/security',
      matchPaths: ['/security'],
      icon: Activity,
    },
    {
      label: 'Active Devices',
      path: '/sessions',
      matchPaths: ['/sessions'],
      icon: Laptop,
    },
  ];

  return (
    <nav className="w-20 h-screen shrink-0 bg-obsidian-deep/90 backdrop-blur-2xl flex flex-col items-center py-6 z-50 border-r border-warm-gray-high/30 select-none">
      {/* Brand */}
      <Link to="/dashboard" className="mb-8 flex flex-col items-center group cursor-pointer" title="Secure Message Box">
        <div className="w-10 h-10 rounded-xl bg-midnight-blue border border-primary/20 flex items-center justify-center mb-1.5 group-hover:border-secondary transition-colors shadow-sm">
          <span className="font-headline font-bold text-lg text-secondary">S</span>
        </div>
        <span className="text-[11px] font-sans font-medium text-on-surface-variant tracking-wider">SMB</span>
      </Link>

      {/* Main Navigation Tabs */}
      <div className="flex flex-col gap-4 flex-1 w-full items-center">
        {navItems.map((item) => {
          const isActive = item.matchPaths.some((p) => location.pathname === p);
          const Icon = item.icon;

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300 ease-in-out relative group ${
                isActive
                  ? 'text-secondary font-bold bg-deep-violet/30 border border-secondary/30 shadow-[0_0_15px_rgba(46,16,101,0.5)]'
                  : 'text-on-surface-variant hover:bg-deep-violet/20 hover:text-secondary'
              }`}
              title={item.label}
            >
              <Icon className="w-5 h-5" />
              {item.hasLiveDot && (
                <div className="absolute -right-0.5 top-1 w-2.5 h-2.5 bg-security-green rounded-full shadow-[0_0_8px_rgba(0,230,118,0.8)] animate-pulse" />
              )}
            </Link>
          );
        })}
      </div>

      {/* Footer Navigation */}
      <div className="flex flex-col gap-3 mt-auto w-full items-center">
        <Link
          to="/profile"
          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 ease-in-out ${
            location.pathname === '/profile'
              ? 'text-secondary bg-deep-violet/30 border border-secondary/30'
              : 'text-on-surface-variant hover:bg-deep-violet/20 hover:text-secondary'
          }`}
          title="Settings"
        >
          <Settings className="w-4 h-4" />
        </Link>

        <button
          onClick={handleLogout}
          className="w-11 h-11 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-rose-950/40 hover:text-gentle-rose transition-all duration-300 ease-in-out"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
};
