import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LogIn, Lock, User, AlertCircle, Loader2 } from 'lucide-react';

export const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) {
      setError('Please enter your username/email and password.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      await login({ username_or_email: identifier, password });
      navigate('/dashboard');
    } catch (err: any) {
      setError(
        err.response?.data?.message || 'Login failed. Please verify your credentials.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickLogin = (user: string, pass: string) => {
    setIdentifier(user);
    setPassword(pass);
  };

  return (
    <div className="space-y-4 font-sans">
      <div className="space-y-1">
        <h2 className="text-base font-bold text-slate-100">
          Sign In
        </h2>
        <p className="text-xs text-slate-400">
          Enter your credentials to access your private messages.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block text-slate-300 mb-1">
            Username or Email
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <User className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="alice or alice@example.com"
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-chat-bg border border-chat-border text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 mb-1">
            Password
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

        <button
          type="submit"
          disabled={isLoading}
          className="w-full py-2.5 px-4 font-medium text-white bg-emerald-600 hover:bg-emerald-500 active:scale-98 disabled:opacity-50 rounded-xl transition-colors flex items-center justify-center gap-2 text-xs mt-1"
        >
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          <span>Sign In</span>
        </button>
      </form>

      {/* Demo Accounts */}
      <div className="pt-2 border-t border-chat-border space-y-2">
        <p className="text-[11px] text-slate-400 text-center">
          Quick Demo Accounts:
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleQuickLogin('alice@example.com', 'AliceSecurePassword123!')}
            className="py-1.5 px-2.5 text-xs font-medium rounded-lg bg-chat-bg hover:bg-chat-surfaceHover border border-chat-border text-slate-300 transition-colors text-center"
          >
            Demo Alice
          </button>
          <button
            type="button"
            onClick={() => handleQuickLogin('bob@example.com', 'BobSecurePassword123!')}
            className="py-1.5 px-2.5 text-xs font-medium rounded-lg bg-chat-bg hover:bg-chat-surfaceHover border border-chat-border text-slate-300 transition-colors text-center"
          >
            Demo Bob
          </button>
        </div>
      </div>

      <div className="text-center text-xs text-slate-400">
        Don't have an account?{' '}
        <Link to="/register" className="font-semibold text-emerald-400 hover:underline">
          Create Account
        </Link>
      </div>
    </div>
  );
};
