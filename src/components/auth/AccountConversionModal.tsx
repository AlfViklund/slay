'use client';

import React, { useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { createClient } from '@/utils/supabase/client';
import { X, Lock, User, Loader2 } from 'lucide-react';

interface AccountConversionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AccountConversionModal({ isOpen, onClose }: AccountConversionModalProps) {
  const { user, refreshProfile } = useAuthStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setErrorMsg('Вы не вошли в систему');
      return;
    }

    const trimmedUsername = username.trim();
    if (!trimmedUsername) {
      setErrorMsg('Пожалуйста, введите имя пользователя (логин)');
      return;
    }

    if (trimmedUsername.length < 3) {
      setErrorMsg('Имя пользователя должно быть не менее 3 символов');
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg('Пароль должен быть не менее 6 символов');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      // Primary route: POST /api/auth/shadow-register per api-contract.yaml
      const response = await fetch('/api/auth/shadow-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUsername, password }),
      });

      const resData = await response.json().catch(() => ({}));

      if (!response.ok) {
        // Fallback client-side logic if API endpoint returns error or is unreachable
        if (response.status === 404 || response.status === 500) {
          const supabase = createClient();
          const shadowEmail = `user_${trimmedUsername}@internal.app.local`;

          const { error: updateAuthError } = await supabase.auth.updateUser({
            email: shadowEmail,
            password: password,
            data: { username: trimmedUsername, is_anonymous: false },
          });

          if (updateAuthError) {
            throw updateAuthError;
          }

          const { error: updateProfileError } = await (supabase
            .from('profiles')
            .update as unknown as (data: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<{ error: Error | null }> })({
              username: trimmedUsername,
              is_anonymous: false,
              updated_at: new Date().toISOString(),
            })
            .eq('id', user.id);

          if (updateProfileError) {
            throw updateProfileError;
          }
        } else {
          throw new Error(resData.error || 'Ошибка при сохранении аккаунта');
        }
      }

      await refreshProfile();
      setSuccessMsg('Аккаунт успешно сохранен!');
      setTimeout(() => {
        onClose();
        setUsername('');
        setPassword('');
        setSuccessMsg(null);
      }, 1500);
    } catch (err: unknown) {
      console.error('Account conversion error:', err);
      const message = err instanceof Error ? err.message : 'Произошла ошибка при сохранении аккаунта';
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-800 p-6 text-white shadow-2xl transition-all">
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute right-4 top-4 text-zinc-400 hover:text-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">Сохранить аккаунт</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Создайте логин и пароль, чтобы не потерять свой игровой прогресс и играть с других устройств.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-400">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Имя пользователя (Логин)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-zinc-500">
                  <User className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  required
                  disabled={submitting || !!successMsg}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Введите желаемый логин"
                  className="w-full bg-zinc-900 rounded-xl border border-zinc-700 py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Пароль
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-zinc-500">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type="password"
                  required
                  disabled={submitting || !!successMsg}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Придумайте пароль"
                  className="w-full bg-zinc-900 rounded-xl border border-zinc-700 py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting || !!successMsg}
                className="flex-1 bg-zinc-700 hover:bg-zinc-600 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={submitting || !!successMsg}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/50 text-white py-2.5 rounded-xl text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Сохранение...
                  </>
                ) : (
                  'Сохранить'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
