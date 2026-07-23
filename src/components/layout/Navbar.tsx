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

  // Avatar text (first 2 letters or first letter)
  const avatarText = profile?.username
    ? profile.username.substring(0, 2).toUpperCase()
    : '??';

  return (
    <nav className="sticky top-0 z-40 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo / Title */}
          <div className="flex items-center gap-2">
            <Link href="/" className="flex items-center gap-2 text-indigo-400 font-bold text-lg hover:text-indigo-300 transition-colors">
              <Gamepad2 className="h-6 w-6" />
              <span>Co-op Play</span>
            </Link>
          </div>

          {/* Right Section: User & Auth Buttons */}
          <div className="flex items-center gap-4">
            {profile && (
              <div className="flex items-center gap-3 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-full">
                {/* User Avatar */}
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-indigo-500 to-indigo-600 text-xs font-bold text-white uppercase select-none overflow-hidden">
                  {profile.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img 
                      src={profile.avatar_url} 
                      alt={profile.username} 
                      className="h-7 w-7 rounded-full object-cover"
                    />
                  ) : (
                    avatarText
                  )}
                </div>

                {/* Username */}
                <span className="text-sm font-medium text-zinc-200">
                  {profile.username}
                </span>

                {/* Badge if Guest */}
                {isGuest && (
                  <span className="text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Гость
                  </span>
                )}
              </div>
            )}

            {/* Auth Actions */}
            <div className="flex items-center gap-2">
              {isGuest ? (
                <>
                  <button
                    onClick={() => setIsConvertOpen(true)}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-lg shadow-indigo-600/10 cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span className="hidden sm:inline">Сохранить аккаунт</span>
                    <span className="sm:hidden">Сохранить</span>
                  </button>

                  <button
                    onClick={() => setIsLoginOpen(true)}
                    className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold border border-zinc-700 transition-all cursor-pointer"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Войти</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => signOut()}
                  className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 text-zinc-300 px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold border border-zinc-700 transition-all cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Выйти</span>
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
