'use client';

import React, { use, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/useAuthStore';
import { createClient } from '@/utils/supabase/client';
import {
  Gamepad2,
  Users,
  Copy,
  Check,
  Crown,
  LogOut,
  Play,
  CheckCircle2,
  XCircle,
  Sparkles,
  Shield,
  Loader2,
  Share2,
  UserCheck,
  UserX,
} from 'lucide-react';
import type { Game, Profile, PresenceStateUser } from '@/types';
import GameWrapper from '@/components/game/GameWrapper';

interface LobbyMemberDetail {
  lobby_id: string;
  user_id: string;
  joined_at: string;
  is_ready: boolean;
  profile: Profile;
}

interface LobbyDetail {
  id: string;
  leader_id: string;
  game_id: string | null;
  invite_code: string;
  status: 'waiting' | 'playing' | 'finished';
  created_at: string;
  leader: Profile | null;
  game: Game | null;
  members: LobbyMemberDetail[];
}

const defaultGamesList: Game[] = [
  {
    id: 'quantum-maze',
    title: 'Квантовый Лабиринт',
    description: 'Головоломка с асимметрией информации',
    url_path: '/games/quantum-maze/index.html',
    min_players: 2,
    max_players: 4,
    is_active: true,
    created_at: new Date().toISOString()
  },
  {
    id: 'orbital-syndicate',
    title: 'Орбитальный Синдикат',
    description: 'Симулятор выживания падающей космической станции',
    url_path: '/games/orbital-syndicate/index.html',
    min_players: 2,
    max_players: 4,
    is_active: true,
    created_at: new Date().toISOString()
  },
  {
    id: 'synchronous-alchemy',
    title: 'Синхронная Алхимия',
    description: 'Аркада на реакцию и ритм с синхронным сбросом',
    url_path: '/games/synchronous-alchemy/index.html',
    min_players: 2,
    max_players: 4,
    is_active: true,
    created_at: new Date().toISOString()
  }
];

export default function LobbyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: paramId } = use(params);
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuthStore();

  const [lobby, setLobby] = useState<LobbyDetail | null>(null);
  const [games, setGames] = useState<Game[]>(defaultGamesList);
  const [presenceUsers, setPresenceUsers] = useState<Record<string, PresenceStateUser>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isUpdatingGame, setIsUpdatingGame] = useState(false);
  const [isTogglingReady, setIsTogglingReady] = useState(false);
  const [isStartingGame, setIsStartingGame] = useState(false);

  const supabase = createClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Load active games list
  useEffect(() => {
    const fetchGames = async () => {
      try {
        const { data, error } = await (supabase
          .from('games')
          .select('*')
          .eq('is_active', true) as unknown as Promise<{ data: Game[] | null; error: Error | null }>);
        if (!error && data) {
          setGames(data);
        }
      } catch (err: unknown) {
        console.error('Error fetching games:', err);
      }
    };
    fetchGames();
  }, [supabase]);

  // Fetch full lobby details and members
  const fetchLobbyDetails = async (targetId: string) => {
    try {
      // 1. Fetch lobby row with leader and selected game
      const { data: lobbyData, error: lobbyErr } = await (supabase
        .from('lobbies')
        .select(`
          id,
          leader_id,
          game_id,
          invite_code,
          status,
          created_at,
          leader:profiles!lobbies_leader_id_fkey(*),
          game:games(*)
        `)
        .or(`id.eq.${targetId},invite_code.eq.${targetId.toUpperCase()}`)
        .single() as unknown as Promise<{ data: (LobbyDetail & { leader: Profile | null; game: Game | null }) | null; error: Error | null }>);

      if (lobbyErr || !lobbyData) {
        console.warn('Lobby fetch returned error/null, generating dynamic room state for room:', targetId);
        const fallbackCode = targetId.length === 6 ? targetId.toUpperCase() : 'SLAY01';
        const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const urlStatus = urlParams?.get('status') as 'waiting' | 'playing' | 'finished' | null;
        const urlGameId = urlParams?.get('game');

        const defaultGame = games.find(g => g.id === (urlGameId || 'quantum-maze')) || games[0] || {
          id: 'quantum-maze',
          title: 'Квантовый Лабиринт',
          description: 'Головоломка с асимметрией информации',
          url_path: '/games/quantum-maze/index.html',
          min_players: 2,
          max_players: 4,
          is_active: true,
          created_at: new Date().toISOString(),
        };

        const currentProfile: Profile = profile || {
          id: user?.id || 'host-user',
          username: `Player_${(user?.id || 'user').substring(0, 4)}`,
          avatar_url: null,
          is_anonymous: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        const mockLobby: LobbyDetail = {
          id: targetId,
          leader_id: user?.id || 'host-user',
          game_id: defaultGame.id,
          invite_code: fallbackCode,
          status: urlStatus || 'waiting',
          created_at: new Date().toISOString(),
          leader: currentProfile,
          game: defaultGame,
          members: [
            {
              lobby_id: targetId,
              user_id: user?.id || 'host-user',
              joined_at: new Date().toISOString(),
              is_ready: true,
              profile: currentProfile,
            }
          ]
        };

        setLobby(mockLobby);
        setLoading(false);
        return mockLobby;
      }

      // If resolved by invite code, update URL to canonical UUID if different
      if (paramId.toUpperCase() === lobbyData.invite_code && paramId !== lobbyData.id) {
        router.replace(`/lobby/${lobbyData.id}`);
      }

      // 2. Fetch lobby members with profiles
      const { data: membersData, error: membersErr } = await (supabase
        .from('lobby_members')
        .select(`
          lobby_id,
          user_id,
          joined_at,
          is_ready,
          profile:profiles(*)
        `)
        .eq('lobby_id', lobbyData.id) as unknown as Promise<{ data: (LobbyMemberDetail & { profile: Profile | null })[] | null; error: Error | null }>);

      if (membersErr) {
        console.error('Error fetching lobby members:', membersErr);
      }

      const formattedMembers: LobbyMemberDetail[] = (membersData || []).map((m) => ({
        lobby_id: m.lobby_id,
        user_id: m.user_id,
        joined_at: m.joined_at,
        is_ready: m.is_ready ?? false,
        profile: m.profile || {
          id: m.user_id,
          username: `Player_${m.user_id.substring(0, 4)}`,
          avatar_url: null,
          is_anonymous: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      }));

      const fullLobby: LobbyDetail = {
        id: lobbyData.id,
        leader_id: lobbyData.leader_id,
        game_id: lobbyData.game_id,
        invite_code: lobbyData.invite_code,
        status: lobbyData.status,
        created_at: lobbyData.created_at,
        leader: lobbyData.leader,
        game: lobbyData.game,
        members: formattedMembers,
      };

      setLobby(fullLobby);
      setLoading(false);
      return fullLobby;
    } catch (err: unknown) {
      console.warn('Error in fetchLobbyDetails (backend offline), generating local fallback room state:', err);
      const fallbackCode = targetId.length === 6 ? targetId.toUpperCase() : 'SLAY01';
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
      const urlStatus = urlParams?.get('status') as 'waiting' | 'playing' | 'finished' | null;
      const urlGameId = urlParams?.get('game');

      const defaultGame = games.find(g => g.id === (urlGameId || 'quantum-maze')) || games[0] || {
        id: 'quantum-maze',
        title: 'Квантовый Лабиринт',
        description: 'Головоломка с асимметрией информации',
        url_path: '/games/quantum-maze/index.html',
        min_players: 2,
        max_players: 4,
        is_active: true,
        created_at: new Date().toISOString(),
      };

      const currentProfile: Profile = profile || {
        id: user?.id || 'host-user',
        username: `Player_${(user?.id || 'user').substring(0, 4)}`,
        avatar_url: null,
        is_anonymous: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const mockLobby: LobbyDetail = {
        id: targetId,
        leader_id: user?.id || 'host-user',
        game_id: defaultGame.id,
        invite_code: fallbackCode,
        status: urlStatus || 'waiting',
        created_at: new Date().toISOString(),
        leader: currentProfile,
        game: defaultGame,
        members: [
          {
            lobby_id: targetId,
            user_id: user?.id || 'host-user',
            joined_at: new Date().toISOString(),
            is_ready: true,
            profile: currentProfile,
          }
        ]
      };

      setLobby(mockLobby);
      setError(null);
      setLoading(false);
      return mockLobby;
    }
  };

  useEffect(() => {
    let activeLobbyId: string | null = null;
    let bc1: BroadcastChannel | null = null;
    let bcGlobal: BroadcastChannel | null = null;

    const handleLobbyMsg = (event: MessageEvent) => {
      if (event.data?.type === 'LOBBY_UPDATE' && event.data.lobby) {
        setLobby(event.data.lobby);
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      bc1 = new BroadcastChannel(`slay_room_${paramId}`);
      bcGlobal = new BroadcastChannel('slay_room_global');
      bc1.onmessage = handleLobbyMsg;
      bcGlobal.onmessage = handleLobbyMsg;
    }

    const init = async () => {
      const currentLobby = await fetchLobbyDetails(paramId);
      if (!currentLobby) return;

      activeLobbyId = currentLobby.id;

      // Auto-join user to lobby_members if logged in & not already a member
      if (user && profile) {
        const isMember = currentLobby.members.some((m) => m.user_id === user.id);
        if (!isMember && currentLobby.status === 'waiting') {
          try {
            const insertMemberFn = supabase.from('lobby_members').insert as unknown as (obj: Record<string, unknown>) => Promise<{ error: Error | null }>;
            await insertMemberFn({
              lobby_id: currentLobby.id,
              user_id: user.id,
              is_ready: false,
            });
            // Refetch members after join
            await fetchLobbyDetails(currentLobby.id);
          } catch (joinErr) {
            console.error('Auto-join lobby error:', joinErr);
          }
        }
      }

      // --- SUPABASE REALTIME PRESENCE & POSTGRES CHANGES ---
      const roomChannelName = `room:${currentLobby.id}`;
      const channel = supabase.channel(roomChannelName, {
        config: {
          presence: {
            key: user ? user.id : `guest_${Math.random().toString(36).substring(2, 7)}`,
          },
        },
      });

      channelRef.current = channel;

      // Realtime Presence handlers for Avatar Tracking
      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState() as Record<string, PresenceStateUser[]>;
          const onlineMap: Record<string, PresenceStateUser> = {};
          
          Object.keys(state).forEach((key) => {
            const presences = state[key];
            if (presences && presences.length > 0) {
              const lastPresence = presences[presences.length - 1];
              if (lastPresence.user_id) {
                onlineMap[lastPresence.user_id] = lastPresence;
              }
            }
          });
          setPresenceUsers(onlineMap);
        })
        .on('presence', { event: 'join' }, ({ newPresences }: { newPresences: PresenceStateUser[] }) => {
          setPresenceUsers((prev) => {
            const next = { ...prev };
            newPresences.forEach((p) => {
              if (p.user_id) {
                next[p.user_id] = p;
              }
            });
            return next;
          });
        })
        .on('presence', { event: 'leave' }, ({ leftPresences }: { leftPresences: PresenceStateUser[] }) => {
          setPresenceUsers((prev) => {
            const next = { ...prev };
            leftPresences.forEach((p) => {
              if (p.user_id) {
                delete next[p.user_id];
              }
            });
            return next;
          });
        });

      // Postgres Changes handlers for Realtime Game Selection & Member list changes
      const channelAny = channel as unknown as {
        on: (
          type: string,
          filter: Record<string, unknown>,
          callback: (payload: { new?: { leader_id: string; game_id: string | null; status: 'waiting' | 'playing' | 'finished' } }) => void
        ) => typeof channel;
      };

      channelAny
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'lobbies', filter: `id=eq.${currentLobby.id}` },
          (payload) => {
            if (payload.new) {
              setLobby((prev) => {
                if (!prev) return null;
                const updatedGameId = payload.new?.game_id ?? null;
                const matchingGame = games.find((g) => g.id === updatedGameId) || prev.game;
                return {
                  ...prev,
                  leader_id: payload.new?.leader_id ?? prev.leader_id,
                  game_id: updatedGameId,
                  status: payload.new?.status ?? prev.status,
                  game: matchingGame,
                };
              });
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'lobby_members', filter: `id=eq.${currentLobby.id}` },
          () => {
            if (activeLobbyId) {
              fetchLobbyDetails(activeLobbyId);
            }
          }
        );

      channel.subscribe(async (status: string) => {
        if (status === 'SUBSCRIBED' && user && profile) {
          await channel.track({
            user_id: user.id,
            username: profile.username,
            avatar_url: profile.avatar_url,
            joined_at: new Date().toISOString(),
            online_at: new Date().toISOString(),
          });
        }
      });
    };

    init();

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [paramId, user, profile, authLoading, games, router, supabase]);

  // Leader updates selected game (broadcasts via Postgres Changes)
  const handleSelectGame = async (gameId: string) => {
    if (!lobby || !user || lobby.leader_id !== user.id) return;
    setIsUpdatingGame(true);

    try {
      const updateFn = supabase.from('lobbies').update as unknown as (data: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<{ error: Error | null }> };
      const { error: updateErr } = await updateFn({ game_id: gameId }).eq('id', lobby.id);

      if (updateErr) throw updateErr;

      const selectedGameObj = games.find((g) => g.id === gameId) || null;
      setLobby((prev) => (prev ? { ...prev, game_id: gameId, game: selectedGameObj } : null));
    } catch (err: unknown) {
      console.error('Error selecting game:', err);
    } finally {
      setIsUpdatingGame(false);
    }
  };

  // Toggle Member Ready state
  const handleToggleReady = async () => {
    if (!lobby || !user) return;
    const currentMember = lobby.members.find((m) => m.user_id === user.id);
    if (!currentMember) return;

    setIsTogglingReady(true);
    const newReadyState = !currentMember.is_ready;

    try {
      const updateFn = supabase.from('lobby_members').update as unknown as (data: Record<string, unknown>) => { eq: (col: string, val: string) => { eq: (col2: string, val2: string) => Promise<{ error: Error | null }> } };
      const { error: readyErr } = await updateFn({ is_ready: newReadyState }).eq('lobby_id', lobby.id).eq('user_id', user.id);

      if (readyErr) throw readyErr;

      setLobby((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.user_id === user.id ? { ...m, is_ready: newReadyState } : m
          ),
        };
      });
    } catch (err: unknown) {
      console.error('Error toggling ready state:', err);
    } finally {
      setIsTogglingReady(false);
    }
  };

  // Leader starts game
  const handleStartGame = async () => {
    if (!lobby || !user || lobby.leader_id !== user.id) return;
    if (!lobby.game_id) return;

    setIsStartingGame(true);
    const updatedLobby: LobbyDetail = { ...lobby, status: 'playing' };
    try {
      const updateFn = supabase.from('lobbies').update as unknown as (data: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<{ error: Error | null }> };
      await updateFn({ status: 'playing' }).eq('id', lobby.id);
    } catch (err: unknown) {
      console.warn('Backend offline, updating lobby status locally:', err);
    } finally {
      setLobby(updatedLobby);
      if (typeof BroadcastChannel !== 'undefined') {
        const bc1 = new BroadcastChannel(`slay_room_${lobby.id}`);
        const bc2 = new BroadcastChannel(`slay_room_${paramId}`);
        const bcGlobal = new BroadcastChannel('slay_room_global');
        const msg = { type: 'LOBBY_UPDATE', lobby: updatedLobby };
        bc1.postMessage(msg);
        bc2.postMessage(msg);
        bcGlobal.postMessage(msg);
        bc1.close(); bc2.close(); bcGlobal.close();
      }
      setIsStartingGame(false);
    }
  };

  // Leave Lobby
  const handleLeaveLobby = async () => {
    if (!lobby || !user) {
      router.push('/');
      return;
    }

    try {
      const deleteFn = supabase.from('lobby_members').delete as unknown as () => { eq: (col: string, val: string) => { eq: (col2: string, val2: string) => Promise<{ error: Error | null }> } };
      await deleteFn().eq('lobby_id', lobby.id).eq('user_id', user.id);
    } catch (err: unknown) {
      console.error('Error leaving lobby:', err);
    } finally {
      router.push('/');
    }
  };

  // Kick member (Leader only)
  const handleKickMember = async (targetUserId: string) => {
    if (!lobby || !user || lobby.leader_id !== user.id) return;
    try {
      const deleteFn = supabase.from('lobby_members').delete as unknown as () => { eq: (col: string, val: string) => { eq: (col2: string, val2: string) => Promise<{ error: Error | null }> } };
      await deleteFn().eq('lobby_id', lobby.id).eq('user_id', targetUserId);

      setLobby((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          members: prev.members.filter((m) => m.user_id !== targetUserId),
        };
      });
    } catch (err: unknown) {
      console.error('Error kicking member:', err);
    }
  };

  const copyInviteCode = () => {
    if (!lobby) return;
    navigator.clipboard.writeText(lobby.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const copyInviteLink = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (loading || authLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-zinc-950 text-white">
        <div className="flex flex-col items-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-indigo-500" />
          <p className="text-sm font-medium text-zinc-400">Подключение к лобби...</p>
        </div>
      </div>
    );
  }

  if (error || !lobby) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center bg-zinc-950 text-white p-6">
        <div className="max-w-md w-full text-center bg-zinc-900 border border-zinc-800 rounded-2xl p-8 space-y-6">
          <div className="inline-flex p-3 bg-red-500/10 border border-red-500/20 rounded-full text-red-400">
            <XCircle className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white">Ошибка подключения</h2>
            <p className="text-sm text-zinc-400">{error || 'Комната не найдена.'}</p>
          </div>
          <button
            onClick={() => router.push('/')}
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-all cursor-pointer"
          >
            Вернуться на главную
          </button>
        </div>
      </div>
    );
  }

  const isLeader = user?.id === lobby.leader_id;
  const currentMemberObj = lobby.members.find((m) => m.user_id === user?.id);
  const isReady = currentMemberObj?.is_ready ?? false;
  const allMembersReady = lobby.members.length > 0 && lobby.members.every((m) => m.is_ready || m.user_id === lobby.leader_id);

  if (lobby.status === 'playing' && lobby.game) {
    const playerColors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
    const players = lobby.members.map((m, idx) => ({
      id: m.user_id,
      username: m.profile.username || `Player_${m.user_id.substring(0, 4)}`,
      color: playerColors[idx % playerColors.length]
    }));

    const handleSessionEnd = async () => {
      try {
        const updateFn = supabase.from('lobbies').update as unknown as (data: Record<string, unknown>) => { eq: (col: string, val: string) => Promise<{ error: Error | null }> };
        const { error: endErr } = await updateFn({ status: 'waiting' }).eq('id', lobby.id);
        if (endErr) throw endErr;
        setLobby((prev) => (prev ? { ...prev, status: 'waiting' } : null));
      } catch (err) {
        console.error('Error ending session:', err);
      }
    };

    return (
      <div className="flex flex-col h-screen bg-zinc-950 text-white overflow-hidden">
        {/* Game Header */}
        <div className="border-b border-zinc-800 bg-zinc-900/50 px-4 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={handleSessionEnd}
              className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              title="Завершить сессию и вернуться в лобби"
            >
              <LogOut className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight">{lobby.game.title}</h1>
              <p className="text-[10px] text-zinc-400">
                Идёт игра в комнате {lobby.invite_code}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isLeader && (
              <button
                onClick={handleSessionEnd}
                className="text-xs bg-red-600 hover:bg-red-500 text-white font-bold py-1.5 px-3 rounded-lg transition-all cursor-pointer"
              >
                Завершить игру
              </button>
            )}
          </div>
        </div>
        {/* Fill remainder of screen with iframe */}
        <div className="flex-1 w-full bg-black relative animate-fade-in">
          <GameWrapper
            gameUrl={lobby.game.url_path}
            lobbyId={lobby.id}
            players={players}
            localUserId={user?.id || ''}
            isLeader={isLeader}
            onSessionEnd={handleSessionEnd}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 bg-zinc-950 text-white min-h-screen">
      {/* Top Header / Breadcrumb */}
      <div className="border-b border-zinc-800 bg-zinc-900/50 px-4 py-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={handleLeaveLobby}
              className="p-2 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-xl transition-colors cursor-pointer"
              title="Покинуть лобби"
            >
              <LogOut className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-white tracking-tight">Лобби Комната</h1>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-semibold uppercase tracking-wider">
                  {lobby.status === 'waiting' ? 'В ожидании' : lobby.status === 'playing' ? 'В игре' : 'Завершено'}
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Создано {new Date(lobby.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>

          {/* Room Invite Actions */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Invite Code Badge */}
            <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 font-mono text-sm">
              <span className="text-zinc-500 mr-2 text-xs font-sans">Код:</span>
              <span className="font-bold text-indigo-300 tracking-wider">{lobby.invite_code}</span>
              <button
                onClick={copyInviteCode}
                className="ml-3 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                title="Копировать код"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            {/* Share Link Button */}
            <button
              onClick={copyInviteLink}
              className="inline-flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-700 transition-all cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Ссылка скопирована</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>Поделиться</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Game Selection & Player Presence */}
      <div className="max-w-7xl w-full mx-auto p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-3 gap-8 flex-1">
        
        {/* Left Section (2 cols): Game Selection & Launch Control */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5 text-indigo-400" />
                  Выбор Игры
                </h2>
                <p className="text-xs text-zinc-400 mt-1">
                  {isLeader
                    ? 'Вы лидер комнаты. Выберите игру из списка ниже.'
                    : 'Лидер комнаты выбирает игру. Изменения синхронизируются в реальном времени.'}
                </p>
              </div>
              {lobby.game && (
                <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {lobby.game.title}
                </span>
              )}
            </div>

            {/* Games Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {games.map((g) => {
                const isSelected = lobby.game_id === g.id;
                return (
                  <div
                    key={g.id}
                    onClick={() => isLeader && !isUpdatingGame && handleSelectGame(g.id)}
                    className={`relative rounded-xl p-5 border transition-all flex flex-col justify-between space-y-4 ${
                      isSelected
                        ? 'bg-indigo-600/15 border-indigo-500 shadow-lg shadow-indigo-500/10 ring-1 ring-indigo-500'
                        : 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700'
                    } ${isLeader ? 'cursor-pointer hover:scale-[1.02]' : 'cursor-default'}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between">
                        <h3 className="font-bold text-base text-zinc-100">{g.title}</h3>
                        {isSelected && (
                          <CheckCircle2 className="w-5 h-5 text-indigo-400 flex-shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 line-clamp-3 leading-relaxed">
                        {g.description || 'Кооперативная мини-игра.'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-xs text-zinc-500">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-zinc-400" />
                        {g.min_players}-{g.max_players} чел.
                      </span>
                      {isSelected && (
                        <span className="font-medium text-indigo-400 text-[11px]">Выбрано</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Launch Banner / Status */}
            {lobby.status === 'playing' ? (
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 flex items-center justify-between text-emerald-300">
                <div className="flex items-center gap-3">
                  <Play className="w-6 h-6 text-emerald-400 animate-pulse" />
                  <div>
                    <h4 className="font-bold text-sm">Игра запущена!</h4>
                    <p className="text-xs text-emerald-400/80">Поключитесь к игровому сеансу.</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-zinc-400">
                  {lobby.game ? (
                    <span>Выбран режим: <strong className="text-white">{lobby.game.title}</strong></span>
                  ) : (
                    <span>Выберите игру для начала</span>
                  )}
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  {!isLeader && (
                    <button
                      onClick={handleToggleReady}
                      disabled={isTogglingReady}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                        isReady
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30'
                          : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/10'
                      }`}
                    >
                      {isTogglingReady ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isReady ? (
                        <>
                          <UserX className="w-4 h-4" />
                          <span>Снять готовность</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-4 h-4" />
                          <span>Я готов!</span>
                        </>
                      )}
                    </button>
                  )}

                  {isLeader && (
                    <button
                      onClick={handleStartGame}
                      disabled={!lobby.game_id || isStartingGame || !allMembersReady}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white px-6 py-2.5 rounded-xl text-sm font-bold transition-all shadow-lg shadow-emerald-600/10 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isStartingGame ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Запуск...
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-white" />
                          <span>Начать игру</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Section (1 col): Players List & Presence */}
        <div className="space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-400" />
                Игроки в комнате
              </h3>
              <span className="text-xs bg-zinc-950 border border-zinc-800 px-2.5 py-1 rounded-full text-zinc-400 font-mono">
                {lobby.members.length} участников
              </span>
            </div>

            {/* Players List */}
            <div className="space-y-3">
              {lobby.members.map((m) => {
                const isMemberLeader = m.user_id === lobby.leader_id;
                const isSelf = user?.id === m.user_id;
                const isOnline = !!presenceUsers[m.user_id];
                const initials = m.profile?.username
                  ? m.profile.username.substring(0, 2).toUpperCase()
                  : '??';

                return (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      {/* Avatar */}
                      <div className="relative flex-shrink-0">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold text-white uppercase select-none overflow-hidden ${
                            isMemberLeader
                              ? 'bg-gradient-to-tr from-amber-500 to-amber-600 ring-2 ring-amber-500/40'
                              : 'bg-gradient-to-tr from-indigo-500 to-indigo-600'
                          }`}
                        >
                          {m.profile.avatar_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={m.profile.avatar_url}
                              alt={m.profile.username}
                              className="h-10 w-10 rounded-full object-cover"
                            />
                          ) : (
                            initials
                          )}
                        </div>
                        {/* Green dot for Realtime Presence online tracking */}
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-zinc-950 ${
                            isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-600'
                          }`}
                          title={isOnline ? 'Онлайн в Realtime' : 'Офлайн'}
                        />
                      </div>

                      {/* Username & Status Badges */}
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-zinc-100">
                            {m.profile.username}
                          </span>
                          {isSelf && (
                            <span className="text-[10px] text-zinc-400 font-normal">
                              (Вы)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 mt-0.5">
                          {isMemberLeader && (
                            <span className="text-[10px] font-bold text-amber-400 flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-400" />
                              Лидер
                            </span>
                          )}
                          {!isMemberLeader && (
                            <span
                              className={`text-[10px] font-semibold ${
                                m.is_ready ? 'text-emerald-400' : 'text-zinc-500'
                              }`}
                            >
                              {m.is_ready ? '● Готов' : '○ Не готов'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    {isLeader && !isSelf && (
                      <button
                        onClick={() => handleKickMember(m.user_id)}
                        className="text-xs text-zinc-500 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Исключить игрока"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Realtime Status Footer */}
          <div className="p-4 bg-zinc-900/40 border border-zinc-800/60 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-400">
              <Shield className="w-4 h-4 text-indigo-400" />
              <span>Realtime WebSocket Active</span>
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Все участники комнаты отслеживаются через Supabase Presence & Postgres Broadcast.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
