'use client';

import React, { useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { AccountConversionModal } from '@/components/auth/AccountConversionModal';
import { LoginModal } from '@/components/auth/LoginModal';
import { Gamepad2, LogOut, LogIn, Save } from 'lucide-react';
import Link from 'next/link';

export function Navbar() {
  const { profile, isGuest, signOut } = useAuthStore();
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);

  // Avatar text (first 2 letters or fallback)
  const avatarText = profile?.username
    ? profile.username.substring(0, 2).toUpperCase()
    : '??';

  return (
    <nav className="sticky top-0 z-40 w-full border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-md select-none overflow-x-hidden">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex h-14 sm:h-16 items-center justify-between gap-2">
          
          {/* Brand / Logo */}
          <Link 
            href="/" 
            className="flex items-center gap-1.5 text-indigo-400 font-bold text-base sm:text-lg hover:text-indigo-300 transition-colors flex-shrink-0"
          >
            <Gamepad2 className="h-5 w-5 sm:h-6 sm:w-6 flex-shrink-0" />
            <span className="whitespace-nowrap tracking-tight">SLAY</span>
            <span className="hidden xs:inline-block text-xs text-zinc-500 font-normal">Co-op</span>
          </Link>

          {/* Right Area: Profile & Auth Actions */}
          <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0 min-w-0">
            {profile && (
              <div className="flex items-center gap-1.5 sm:gap-2 bg-zinc-900 border border-zinc-800 px-2 sm:px-3 py-1 rounded-full flex-shrink-0">
                {/* User Avatar */}
                <div className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-500 to-indigo-600 text-[10px] sm:text-xs font-bold text-white uppercase select-none overflow-hidden flex-shrink-0">
                  {profile.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img 
                      src={profile.avatar_url} 
                      alt={profile.username} 
                      className="h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    avatarText
                  )}
                </div>

                {/* Username (Truncated on small screens) */}
                <span className="text-xs sm:text-sm font-medium text-zinc-200 max-w-[80px] sm:max-w-[140px] truncate">
                  {profile.username}
                </span>

                {/* Badge if Guest */}
                {isGuest && (
                  <span className="hidden md:inline-block text-[9px] font-semibold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                    Гость
                  </span>
                )}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              {isGuest ? (
                <>
                  <button
                    onClick={() => setIsConvertOpen(true)}
                    className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold transition-all shadow-md shadow-indigo-600/10 cursor-pointer flex-shrink-0"
                    title="Сохранить аккаунт"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Сохранить</span>
                  </button>

                  <button
                    onClick={() => setIsLoginOpen(true)}
                    className="inline-flex items-center gap-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold border border-zinc-700 transition-all cursor-pointer flex-shrink-0"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Войти</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => signOut()}
                  className="inline-flex items-center gap-1 bg-zinc-800 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 text-zinc-300 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs font-semibold border border-zinc-700 transition-all cursor-pointer flex-shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden xs:inline">Выйти</span>
                </button>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* Modals */}
      <AccountConversionModal 
        isOpen={isConvertOpen}
        onClose={() => setIsConvertOpen(false)}
      />
      
      <LoginModal 
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
      />
    </nav>
  );
}
