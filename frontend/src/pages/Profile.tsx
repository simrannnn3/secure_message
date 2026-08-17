import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../api/auth';
import { usersApi } from '../api/security';
import {
  UserCheck,
  Key,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sliders,
  Shield,
  Clock,
  Eye,
  Settings,
} from 'lucide-react';

export const Profile: React.FC = () => {
  const { user, refreshUser } = useAuth();

  // Profile update state
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Message defaults state (stored locally)
  const [defaultExpiration, setDefaultExpiration] = useState(
    localStorage.getItem('smb_default_exp') || '1440'
  );
  const [defaultViewLimit, setDefaultViewLimit] = useState(
    localStorage.getItem('smb_default_views') || 'unlimited'
  );
  const [defaultRequireOtp, setDefaultRequireOtp] = useState(
    localStorage.getItem('smb_default_otp') === 'true'
  );
  const [defaultsSaved, setDefaultsSaved] = useState(false);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdatingProfile(true);
    setProfileError(null);
    setProfileSuccess(false);

    try {
      await usersApi.updateProfile({ full_name: fullName.trim() });
      await refreshUser();
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 3000);
    } catch (err: any) {
      setProfileError(err.response?.data?.message || 'Failed to update profile.');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }

    setIsChangingPassword(true);
    setPasswordError(null);
    setPasswordSuccess(false);

    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(false), 4000);
    } catch (err: any) {
      setPasswordError(err.response?.data?.message || 'Failed to update password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSaveDefaults = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('smb_default_exp', defaultExpiration);
    localStorage.setItem('smb_default_views', defaultViewLimit);
    localStorage.setItem('smb_default_otp', String(defaultRequireOtp));
    setDefaultsSaved(true);
    setTimeout(() => setDefaultsSaved(false), 3000);
  };

  return (
    <div className="space-y-5 animate-fade-up max-w-4xl mx-auto font-sans py-2">
      {/* Header */}
      <div className="border-b border-warm-gray-high/30 pb-4">
        <h1 className="font-headline text-base font-bold text-inverse-surface flex items-center gap-2">
          <Settings className="w-4 h-4 text-secondary" />
          <span>Account Settings & Security Defaults</span>
        </h1>
        <p className="text-xs text-on-surface-variant">
          Manage your vault identity, password credentials, and global message protection policies.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Account Details Card */}
        <div className="p-5 rounded-2xl glass-panel space-y-4">
          <div className="flex items-center gap-3 border-b border-warm-gray-high/30 pb-3.5">
            <div className="w-10 h-10 rounded-full bg-midnight-blue text-secondary flex items-center justify-center font-headline font-bold text-xs border border-secondary/30">
              {user?.username ? user.username.substring(0, 2).toUpperCase() : 'U'}
            </div>
            <div>
              <h2 className="text-xs font-headline font-semibold text-inverse-surface">Account Profile</h2>
              <p className="text-[11px] text-on-surface-variant">Personal identity credentials</p>
            </div>
          </div>

          {profileSuccess && (
            <div className="p-2.5 rounded-xl bg-tertiary-container/40 border border-security-green/40 text-xs text-security-green flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Profile updated successfully.</span>
            </div>
          )}

          {profileError && (
            <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs text-gentle-rose flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-on-surface-variant mb-1 font-mono text-[11px]">
                USERNAME:
              </label>
              <input
                type="text"
                disabled
                value={user?.username || ''}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-deep border border-warm-gray-high text-on-surface-variant/60 cursor-not-allowed font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-on-surface-variant mb-1 font-mono text-[11px]">
                EMAIL ADDRESS:
              </label>
              <input
                type="text"
                disabled
                value={user?.email || ''}
                className="w-full px-3 py-2 rounded-xl bg-obsidian-deep border border-warm-gray-high text-on-surface-variant/60 cursor-not-allowed text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-inverse-surface mb-1 font-medium">
                Full Display Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Sarah Connor"
                className="w-full px-3 py-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-secondary transition-colors text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={isUpdatingProfile}
              className="w-full py-2.5 font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed disabled:opacity-50 rounded-xl transition-all shadow-[0_0_15px_rgba(209,188,255,0.25)] text-xs hover:scale-[1.02] active:scale-95"
            >
              {isUpdatingProfile ? <Loader2 className="w-3.5 h-3.5 animate-spin mx-auto text-on-secondary" /> : 'Save Profile Changes'}
            </button>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="p-5 rounded-2xl glass-panel space-y-4">
          <div className="flex items-center gap-3 border-b border-warm-gray-high/30 pb-3.5">
            <div className="w-10 h-10 rounded-full bg-deep-violet/40 text-secondary flex items-center justify-center font-bold text-xs border border-secondary/30">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs font-headline font-semibold text-inverse-surface">Security & Password</h2>
              <p className="text-[11px] text-on-surface-variant">Update master passkey</p>
            </div>
          </div>

          {passwordSuccess && (
            <div className="p-2.5 rounded-xl bg-tertiary-container/40 border border-security-green/40 text-xs text-security-green flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Password updated successfully.</span>
            </div>
          )}

          {passwordError && (
            <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs text-gentle-rose flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
            <div>
              <label className="block text-inverse-surface mb-1">
                Current Password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface focus:outline-none focus:border-secondary transition-colors text-xs font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-inverse-surface mb-1">
                New Password (min 8 chars)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface focus:outline-none focus:border-secondary transition-colors text-xs font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-inverse-surface mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface focus:outline-none focus:border-secondary transition-colors text-xs font-mono"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isChangingPassword}
              className="w-full py-2.5 font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed disabled:opacity-50 rounded-xl transition-all shadow-[0_0_15px_rgba(209,188,255,0.25)] text-xs hover:scale-[1.02] active:scale-95"
            >
              {isChangingPassword ? <Loader2 className="w-3.5 h-3.5 animate-spin mx-auto text-on-secondary" /> : 'Update Account Password'}
            </button>
          </form>
        </div>
      </div>

      {/* Message Defaults Card */}
      <div className="p-5 rounded-2xl glass-panel space-y-4">
        <div className="flex items-center gap-3 border-b border-warm-gray-high/30 pb-3.5">
          <div className="w-10 h-10 rounded-full bg-deep-violet/40 text-secondary flex items-center justify-center font-bold text-xs border border-secondary/30">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-headline font-semibold text-inverse-surface">Message Protection Defaults</h2>
            <p className="text-[11px] text-on-surface-variant">Default policy preferences applied when initiating new messages</p>
          </div>
        </div>

        {defaultsSaved && (
          <div className="p-2.5 rounded-xl bg-tertiary-container/40 border border-security-green/40 text-xs text-security-green flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Default message protection preferences saved.</span>
          </div>
        )}

        <form onSubmit={handleSaveDefaults} className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-1">
          <div>
            <label className="block text-on-surface-variant mb-1 font-mono text-[11px]">DEFAULT EXPIRATION TTL:</label>
            <select
              value={defaultExpiration}
              onChange={(e) => setDefaultExpiration(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface text-xs font-mono focus:outline-none focus:border-secondary"
            >
              <option value="60">1 Hour</option>
              <option value="1440">24 Hours</option>
              <option value="4320">3 Days</option>
              <option value="10080">7 Days</option>
            </select>
          </div>

          <div>
            <label className="block text-on-surface-variant mb-1 font-mono text-[11px]">DEFAULT VIEW LIMIT:</label>
            <select
              value={defaultViewLimit}
              onChange={(e) => setDefaultViewLimit(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-warm-gray-low border border-warm-gray-high/60 text-inverse-surface text-xs font-mono focus:outline-none focus:border-secondary"
            >
              <option value="unlimited">Unlimited</option>
              <option value="1">View once</option>
              <option value="3">3 Views</option>
              <option value="5">5 Views</option>
            </select>
          </div>

          <div>
            <label className="block text-on-surface-variant mb-1 font-mono text-[11px]">DEFAULT VERIFICATION:</label>
            <label className="flex items-center gap-2 mt-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={defaultRequireOtp}
                onChange={(e) => setDefaultRequireOtp(e.target.checked)}
                className="w-4 h-4 rounded bg-obsidian-deep border-warm-gray-high text-secondary focus:ring-0"
              />
              <span className="text-inverse-surface">Require OTP passcode</span>
            </label>
          </div>

          <div className="sm:col-span-3 pt-2 flex justify-end">
            <button
              type="submit"
              className="px-5 py-2 font-semibold text-on-secondary bg-secondary hover:bg-secondary-fixed rounded-xl text-xs transition-all shadow-[0_0_15px_rgba(209,188,255,0.25)] hover:scale-105"
            >
              Save Protection Defaults
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
