'use client';

import React, { useEffect } from 'react';
import type { User, Session, AuthChangeEvent } from '@supabase/supabase-js';
import type { Profile } from '@/types';
import { useAuthStore } from '@/store/useAuthStore';
import { createClient } from '@/utils/supabase/client';

async function fetchOrInitProfile(
  supabase: ReturnType<typeof createClient>,
  user: User
): Promise<Profile> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (data) {
    return data as unknown as Profile;
  }

  const defaultUsername = `Guest_${user.id.replace(/-/g, '').substring(0, 4)}`;
  const insertPayload = {
    id: user.id,
    username: defaultUsername,
    is_anonymous: !!user.is_anonymous,
  };

  const { data: inserted } = await (supabase
    .from('profiles')
    .upsert as unknown as (payload: Record<string, unknown>) => { select: (cols: string) => { single: () => Promise<{ data: unknown }> } })(insertPayload)
    .select('*')
    .single();

  if (inserted) {
    return inserted as unknown as Profile;
  }

  return {
    id: user.id,
    username: defaultUsername,
    avatar_url: null,
    is_anonymous: !!user.is_anonymous,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { setAuth, loading } = useAuthStore();

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      const supabase = createClient();
      
      const applyFallback = () => {
        if (!mounted) return;
        let guestUserId = typeof localStorage !== 'undefined' ? localStorage.getItem('guest_user_id') : null;
        if (!guestUserId) {
          guestUserId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'guest-' + Math.random().toString(36).substring(2, 10);
          if (typeof localStorage !== 'undefined') localStorage.setItem('guest_user_id', guestUserId);
        }
        const fallbackUser = { id: guestUserId, is_anonymous: true, aud: 'authenticated', role: 'authenticated', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), app_metadata: {}, user_metadata: {} } as User;
        const fallbackProfile: Profile = { id: guestUserId, username: `Guest_${guestUserId.replace(/-/g, '').substring(0, 4)}`, avatar_url: null, is_anonymous: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
        setAuth(fallbackUser, fallbackProfile);
      };

      // 300ms safety timeout to unblock rendering immediately
      const timeoutId = setTimeout(applyFallback, 300);

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          clearTimeout(timeoutId);
          const profile = await fetchOrInitProfile(supabase, session.user);
          if (mounted) setAuth(session.user, profile);
        } else {
          try {
            const { data: signInData } = await Promise.race([
              supabase.auth.signInAnonymously(),
              new Promise<{ data: null }>((res) => setTimeout(() => res({ data: null }), 500))
            ]);
            if (signInData?.user) {
              clearTimeout(timeoutId);
              const profile = await fetchOrInitProfile(supabase, signInData.user);
              if (mounted) setAuth(signInData.user, profile);
            }
          } catch {
            applyFallback();
          }
        }
      } catch {
        applyFallback();
      }
    };

    initAuth();

    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event: AuthChangeEvent, session: Session | null) => {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          if (session?.user) {
            const profile = await fetchOrInitProfile(supabase, session.user);
            if (mounted) {
              setAuth(session.user, profile);
            }
          }
        } else if (event === 'SIGNED_OUT') {
          initAuth();
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [setAuth]);

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950 text-white">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
      </div>
    );
  }

  return <>{children}</>;
}
