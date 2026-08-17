import React from 'react';
import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { messagesApi } from '../api/messages';
import {
  MessageSquare,
  Inbox,
  Send,
  PenSquare,
  ShieldCheck,
  Laptop,
  User,
  Lock,
} from 'lucide-react';

interface SidebarProps {
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile }) => {
  const { data: stats } = useQuery({
    queryKey: ['stats'],
    queryFn: messagesApi.getStats,
    refetchInterval: 30000,
  });

  const mainNav = [
    {
      label: 'All Messages',
      path: '/dashboard',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: stats?.unread_inbox && stats.unread_inbox > 0 ? stats.unread_inbox : undefined,
    },
    {
      label: 'New Message',
      path: '/compose',
      icon: <PenSquare className="w-4 h-4" />,
    },
    {
      label: 'Sent',
      path: '/sent',
      icon: <Send className="w-4 h-4" />,
    },
  ];

  const secondaryNav = [
    {
      label: 'Security Activity',
      path: '/security',
      icon: <ShieldCheck className="w-4 h-4" />,
      badge: stats?.security_alerts && stats.security_alerts > 0 ? stats.security_alerts : undefined,
      badgeColor: 'bg-rose-950 text-rose-300 border border-rose-800',
    },
    {
      label: 'Active Sessions',
      path: '/sessions',
      icon: <Laptop className="w-4 h-4" />,
    },
    {
      label: 'Account Profile',
      path: '/profile',
      icon: <User className="w-4 h-4" />,
    },
  ];

  return (
    <aside className="w-60 flex-shrink-0 border-r border-slate-800/80 bg-slate-950 flex flex-col justify-between h-[calc(100vh-3.5rem)] sticky top-14 font-sans select-none">
      <div className="p-3 space-y-1">
        <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Messages
        </div>
        {mainNav.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                isActive
                  ? 'bg-emerald-950/50 text-emerald-300 font-semibold border-l-2 border-emerald-400'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`
            }
          >
            <div className="flex items-center gap-2.5">
              <span className="text-slate-400">{item.icon}</span>
              <span>{item.label}</span>
            </div>
            {item.badge !== undefined && (
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-emerald-600 text-white">
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}

        <div className="pt-4 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Account & Security
        </div>
        {secondaryNav.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                isActive
                  ? 'bg-emerald-950/50 text-emerald-300 font-semibold border-l-2 border-emerald-400'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`
            }
          >
            <div className="flex items-center gap-2.5">
              <span className="text-slate-400">{item.icon}</span>
              <span>{item.label}</span>
            </div>
            {item.badge !== undefined && (
              <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${item.badgeColor || 'bg-emerald-600 text-white'}`}>
                {item.badge}
              </span>
            )}
          </NavLink>
        ))}
      </div>

      {/* Subtle Protected Notice */}
      <div className="p-3 m-3 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
        <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="leading-tight">Encrypted & protected with access controls</span>
      </div>
    </aside>
  );
};
