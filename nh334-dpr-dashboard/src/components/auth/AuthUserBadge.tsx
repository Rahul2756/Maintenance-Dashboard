import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { User, LogIn, LogOut, PlusCircle, Shield, HardHat } from 'lucide-react';

interface AuthUserBadgeProps {
  onOpenNewEntry: () => void;
}

export const AuthUserBadge: React.FC<AuthUserBadgeProps> = ({ onOpenNewEntry }) => {
  const { user, isAuthenticated, openLoginModal, logout } = useAuth();

  if (!isAuthenticated || !user) {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={openLoginModal}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#00E599]/20 to-[#00E599]/10 hover:from-[#00E599]/30 hover:to-[#00E599]/20 text-[#00E599] border border-[#00E599]/40 text-xs font-semibold tracking-wide transition-all shadow-sm cursor-pointer"
          title="Sign in with Team Lead or Admin account"
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>Field Login</span>
        </button>
      </div>
    );
  }

  const isTL = user.role === 'team_lead';

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {/* Quick Action: New Daily Work Entry */}
      <button
        onClick={onOpenNewEntry}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#00E599] hover:bg-[#00F5A3] text-black text-xs font-bold transition-all shadow-md shadow-[#00E599]/20 cursor-pointer"
        title="Submit New Daily Work Entry"
      >
        <PlusCircle className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">New Work Entry</span>
        <span className="sm:hidden">New</span>
      </button>

      {/* User Info Capsule */}
      <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-xs">
        <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${isTL ? 'bg-emerald-500/20 text-emerald-400' : 'bg-cyan-500/20 text-cyan-400'}`}>
          {isTL ? <HardHat className="w-3 h-3" /> : <Shield className="w-3 h-3" />}
        </div>
        <div className="flex flex-col text-left">
          <span className="font-semibold text-white leading-none truncate max-w-[110px] sm:max-w-[140px]">
            {user.fullName || user.email}
          </span>
          <span className="text-[10px] text-slate-400 uppercase tracking-wider leading-tight">
            {isTL ? 'Team Lead' : 'Admin'}
          </span>
        </div>

        {/* Logout Button */}
        <button
          onClick={logout}
          className="ml-1 p-1 rounded hover:bg-white/10 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
          title="Logout"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
