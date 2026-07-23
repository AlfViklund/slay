import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import type { Profile } from '@/types';
import { createClient } from '@/utils/supabase/client';

interface AuthState {
  user: User | null;
  profile: Profile | null;
  isGuest: boolean;
  loading: boolean;
  setAuth: (user: User | null, profile: Profile | null) => void;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  initializeAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  isGuest: true,
  loading: true,
  setAuth: (user, profile) => {
    const isAnonymous = user?.is_anonymous ?? false;
    const isProfileAnonymous = profile?.is_anonymous ?? false;
    const isGuest = !user || isAnonymous || isProfileAnonymous;
    set({ user, profile, isGuest, loading: false });
  },
  signOut: async () => {
    set({ loading: true });
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch (e) {
      console.error('Signout error:', e);
    } finally {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('guest_user_id');
      }
      set({ user: null, profile: null, isGuest: true, loading: false });
    }
  },
  refreshProfile: async () => {
    const { user } = get();
    if (!user) return;
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();
      if (!error && data) {
        const fetchedProfile = data as unknown as Profile;
        const isAnonymous = user.is_anonymous ?? false;
        const isProfileAnonymous = fetchedProfile.is_anonymous ?? false;
        const isGuest = isAnonymous || isProfileAnonymous;
        set({ profile: fetchedProfile, isGuest });
      }
    } catch (err) {
      console.error('refreshProfile error:', err);
    }
  },
  initializeAuth: async () => {
    set({ loading: true });
    try {
      const supabase = createClient();
      const { data: authData } = await supabase.auth.getUser();

      let activeUser: User | null = authData?.user ?? null;
      if (!activeUser) {
        const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously();
        if (!anonError && anonData?.user) {
          activeUser = anonData.user;
        }
      }

      if (activeUser) {
        let userProfile: Profile | null = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', activeUser.id)
            .single();
          if (!error && data) {
            userProfile = data as unknown as Profile;
            break;
          }
          await new Promise((res) => setTimeout(res, 200));
        }

        const isAnonymous = activeUser.is_anonymous ?? false;
        const isProfileAnonymous = userProfile?.is_anonymous ?? false;
        const isGuest = isAnonymous || isProfileAnonymous;

        set({ user: activeUser, profile: userProfile, isGuest, loading: false });
      } else {
        set({ user: null, profile: null, isGuest: true, loading: false });
      }
    } catch (err) {
      console.error('initializeAuth error:', err);
      set({ loading: false });
    }
  },
}));
