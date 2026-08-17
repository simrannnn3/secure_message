import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserPlus, Mail, Lock, User, AlertCircle, Loader2 } from 'lucide-react';

export const Register: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Password confirmation does not match.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      await register({
        email,
        username,
        password,
        full_name: fullName.trim() || undefined,
      });
      navigate('/dashboard');
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Registration failed. Email or username may already be in use.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      <div className="space-y-1">
        <h2 className="text-base font-bold text-slate-100">
          Create Account
        </h2>
        <p className="text-xs text-slate-400">
          Sign up to start sending and receiving private messages.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2.5 text-xs">
        <div>
          <label className="block text-slate-300 mb-1">
            Email Address
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Mail className="w-4 h-4" />
            </div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@example.com"
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 mb-1">
            Username
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <User className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. alice"
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 mb-1">
            Full Name (Optional)
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alice Adams"
            className="w-full px-3.5 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
          />
        </div>

        <div>
          <label className="block text-slate-300 mb-1">
            Password (min 8 chars)
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Lock className="w-4 h-4" />
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 mb-1">
            Confirm Password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Lock className="w-4 h-4" />
            </div>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-1 py-2.5 px-4 font-medium text-white bg-emerald-600 hover:bg-emerald-500 active:scale-98 disabled:opacity-50 rounded-xl transition-colors flex items-center justify-center gap-2 text-xs"
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          <span>Create Account</span>
        </button>
      </form>

      <div className="text-center text-xs text-slate-400">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-emerald-400 hover:underline">
          Sign In
        </Link>
      </div>
    </div>
  );
};
