import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  HardHat,
  ArrowRight,
  Route,
  Activity,
  Layers,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage('Please enter both email address and password.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await login(email, password);
    } catch (err: any) {
      setErrorMessage(
        err.message || 'Authentication failed. Please verify your email and password.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoFill = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setErrorMessage(null);
  };

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-[#02060D] text-white font-sans overflow-hidden px-4 py-8">
      {/* Background Highway Ambience with Gradient Overlays */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <img
          src="/images/highway-header-banner.jpg"
          alt="NH-334 Highway Corridor"
          className="w-full h-full object-cover object-center opacity-25 filter blur-[2px] scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#02060D] via-[#040A17]/90 to-[#0A1628]/85" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_var(--tw-gradient-stops))] from-[#00E599]/10 via-transparent to-transparent" />
      </div>

      {/* Login Container */}
      <div className="relative z-10 w-full max-w-md">
        {/* Header Branding */}
        <div className="text-center mb-6 space-y-3">
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-white shadow-xl shadow-black/60 border border-white/20 mb-2">
            <img
              src="/cubetech-logo.png"
              alt="Cube Highways"
              className="h-10 w-auto object-contain"
            />
          </div>

          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00E599]/15 border border-[#00E599]/30 text-[#00E599] text-[11px] font-bold uppercase tracking-wider mb-1.5">
              <Route className="w-3.5 h-3.5" />
              <span>National Highway 334</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight">
              Major Maintenance Operations Portal
            </h1>
            <p className="text-xs text-slate-400 mt-1 font-mono">
              Muzaffarnagar – Haridwar Section (KM 130+560 to KM 206+220)
            </p>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-[#060D19]/95 border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/90 backdrop-blur-xl">
          <div className="mb-5 border-b border-white/10 pb-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#00E599]" />
              <span>Authorized Portal Sign In</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Role-based access for Field Team Leads & Executive Administrators
            </p>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Official Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. lead1.photo@nh334.in"
                  required
                  autoComplete="username"
                  className="w-full pl-10 pr-4 py-2.5 bg-[#10192A] border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00E599] focus:ring-1 focus:ring-[#00E599]/30 transition-all font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                Portal Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full pl-10 pr-11 py-2.5 bg-[#10192A] border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00E599] focus:ring-1 focus:ring-[#00E599]/30 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-white transition-colors cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#00E599] to-[#00B377] hover:from-[#00F5A3] hover:to-[#00C583] text-black font-extrabold text-sm tracking-wide transition-all shadow-lg shadow-[#00E599]/25 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying Credentials...</span>
                </>
              ) : (
                <>
                  <span>Sign In to Operation Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Role Routing Information Notice */}
          <div className="mt-6 pt-5 border-t border-white/10 space-y-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Automated Role Routing:
            </span>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2">
                <HardHat className="w-3.5 h-3.5 text-[#00E599] shrink-0" />
                <span className="text-slate-300">Team Lead → Field Daily Entry</span>
              </div>
              <div className="p-2 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-slate-300">Admin → Executive Suite</span>
              </div>
            </div>
          </div>

          {/* Developer Quick Demo Credentials (Strictly excluded in production builds) */}
          {import.meta.env.DEV && (
            <div className="mt-5 pt-4 border-t border-dashed border-white/10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400/90 block mb-2">
                Dev / Demo Shortcuts (Local Only):
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleDemoFill('lead1.photo@nh334.in', 'LeadSecurePassword@2026')
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <UserCheck className="w-3 h-3 text-[#00E599]" />
                  <span>Team Lead 1</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDemoFill('admin.photo@nh334.in', 'AdminSecurePassword@2026')
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-[11px] text-cyan-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3 h-3 text-cyan-400" />
                  <span>Chief Admin</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Security Notice */}
        <p className="text-center text-[11px] text-slate-500 mt-5 font-mono">
          Cube Highways Technologies &bull; National Highways InvIT Project Managers
        </p>
      </div>
    </div>
  );
};
