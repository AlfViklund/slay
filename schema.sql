-- =============================================================================
-- DATABASE SCHEMA & RLS POLICIES FOR CO-OP GAME PLATFORM
-- Target Database: PostgreSQL 15+ (Supabase)
-- =============================================================================

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =============================================================================
-- 1. TABLES DEFINITION
-- =============================================================================

-- Table: public.profiles
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL,
    avatar_url TEXT,
    is_anonymous BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Table: public.friendships
CREATE TABLE IF NOT EXISTS public.friendships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id_1 UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    user_id_2 UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'blocked')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    CONSTRAINT unique_friendship UNIQUE (user_id_1, user_id_2),
    CONSTRAINT check_different_users CHECK (user_id_1 <> user_id_2)
);

-- Table: public.games
CREATE TABLE IF NOT EXISTS public.games (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    url_path TEXT NOT NULL,
    min_players INTEGER NOT NULL,
    max_players INTEGER NOT NULL,
    is_active BOOLEAN DEFAULT true
);

-- Table: public.lobbies
CREATE TABLE IF NOT EXISTS public.lobbies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    leader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    game_id TEXT REFERENCES public.games(id) ON DELETE SET NULL,
    invite_code TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'playing')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Table: public.lobby_members
CREATE TABLE IF NOT EXISTS public.lobby_members (
    lobby_id UUID NOT NULL REFERENCES public.lobbies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    joined_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    is_ready BOOLEAN DEFAULT false,
    PRIMARY KEY (lobby_id, user_id)
);

-- Seed games
INSERT INTO public.games (id, title, description, url_path, min_players, max_players, is_active) VALUES
('quantum-maze', 'Квантовый Лабиринт', 'Головоломка с асимметрией информации', '/games/quantum-maze/index.html', 2, 4, true),
('orbital-syndicate', 'Орбитальный Синдикат', 'Симулятор выживания падающей космической станции', '/games/orbital-syndicate/index.html', 2, 4, true),
('synchronous-alchemy', 'Синхронная Алхимия', 'Аркада на реакцию и ритм с синхронным сбросом', '/games/synchronous-alchemy/index.html', 2, 4, true)
ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    url_path = EXCLUDED.url_path,
    min_players = EXCLUDED.min_players,
    max_players = EXCLUDED.max_players,
    is_active = EXCLUDED.is_active;

-- =============================================================================
-- 2. INDEXES FOR PERFORMANCE & MULTI-TENANCY SCALABILITY
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_profiles_username ON public.profiles(username);
CREATE INDEX IF NOT EXISTS idx_friendships_user_id_1 ON public.friendships(user_id_1);
CREATE INDEX IF NOT EXISTS idx_friendships_user_id_2 ON public.friendships(user_id_2);
CREATE INDEX IF NOT EXISTS idx_friendships_status ON public.friendships(status);
CREATE INDEX IF NOT EXISTS idx_lobbies_leader_id ON public.lobbies(leader_id);
CREATE INDEX IF NOT EXISTS idx_lobbies_game_id ON public.lobbies(game_id);
CREATE INDEX IF NOT EXISTS idx_lobbies_invite_code ON public.lobbies(invite_code);
CREATE INDEX IF NOT EXISTS idx_lobbies_status ON public.lobbies(status);
CREATE INDEX IF NOT EXISTS idx_lobby_members_user_id ON public.lobby_members(user_id);
CREATE INDEX IF NOT EXISTS idx_lobby_members_lobby_id ON public.lobby_members(lobby_id);

-- =============================================================================
-- 3. AUTOMATIC PROFILE PROVISIONING TRIGGER (handle_new_user)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    default_username TEXT;
    is_anon_val BOOLEAN;
BEGIN
    BEGIN
        is_anon_val := COALESCE(
            NEW.is_anonymous,
            (NEW.raw_app_meta_data->>'is_anonymous')::boolean,
            true
        );
    EXCEPTION WHEN OTHERS THEN
        is_anon_val := true;
    END;

    default_username := COALESCE(
        NEW.raw_user_meta_data->>'username',
        'Guest_' || substring(replace(NEW.id::text, '-', ''), 1, 8)
    );

    INSERT INTO public.profiles (id, username, avatar_url, is_anonymous)
    VALUES (
        NEW.id,
        default_username,
        NEW.raw_user_meta_data->>'avatar_url',
        is_anon_val
    )
    ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        is_anonymous = EXCLUDED.is_anonymous;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobbies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobby_members ENABLE ROW LEVEL SECURITY;

-- Helper function to check lobby membership avoiding RLS recursion
CREATE OR REPLACE FUNCTION public.is_lobby_member(lobby_uuid UUID, user_uuid UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.lobby_members
        WHERE lobby_id = lobby_uuid AND user_id = user_uuid
    );
$$;

-- Policies for: profiles
CREATE POLICY "profiles_select_policy" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles_insert_policy" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_policy" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_delete_policy" ON public.profiles FOR DELETE USING (auth.uid() = id);

-- Policies for: friendships
CREATE POLICY "friendships_select_policy" ON public.friendships FOR SELECT USING (auth.uid() = user_id_1 OR auth.uid() = user_id_2);
CREATE POLICY "friendships_insert_policy" ON public.friendships FOR INSERT WITH CHECK (auth.uid() = user_id_1 OR auth.uid() = user_id_2);
CREATE POLICY "friendships_update_policy" ON public.friendships FOR UPDATE USING (auth.uid() = user_id_1 OR auth.uid() = user_id_2) WITH CHECK (auth.uid() = user_id_1 OR auth.uid() = user_id_2);
CREATE POLICY "friendships_delete_policy" ON public.friendships FOR DELETE USING (auth.uid() = user_id_1 OR auth.uid() = user_id_2);

-- Policies for: games
CREATE POLICY "games_select_policy" ON public.games FOR SELECT USING (true);

-- Policies for: lobbies
CREATE POLICY "lobbies_select_policy" ON public.lobbies FOR SELECT USING (true);
CREATE POLICY "lobbies_insert_policy" ON public.lobbies FOR INSERT WITH CHECK (auth.uid() = leader_id);
CREATE POLICY "lobbies_update_policy" ON public.lobbies FOR UPDATE USING (auth.uid() = leader_id) WITH CHECK (auth.uid() = leader_id);
CREATE POLICY "lobbies_delete_policy" ON public.lobbies FOR DELETE USING (auth.uid() = leader_id);

-- Policies for: lobby_members
CREATE POLICY "lobby_members_select_policy" ON public.lobby_members FOR SELECT USING (
    auth.uid() = user_id OR 
    EXISTS (SELECT 1 FROM public.lobbies WHERE id = lobby_id AND leader_id = auth.uid()) OR
    public.is_lobby_member(lobby_id, auth.uid())
);
CREATE POLICY "lobby_members_insert_policy" ON public.lobby_members FOR INSERT WITH CHECK (
    auth.uid() = user_id AND 
    EXISTS (SELECT 1 FROM public.lobbies WHERE id = lobby_id AND status = 'waiting')
);
CREATE POLICY "lobby_members_update_policy" ON public.lobby_members FOR UPDATE USING (
    auth.uid() = user_id OR 
    EXISTS (SELECT 1 FROM public.lobbies WHERE id = lobby_id AND leader_id = auth.uid())
) WITH CHECK (
    auth.uid() = user_id OR 
    EXISTS (SELECT 1 FROM public.lobbies WHERE id = lobby_id AND leader_id = auth.uid())
);
CREATE POLICY "lobby_members_delete_policy" ON public.lobby_members FOR DELETE USING (
    auth.uid() = user_id OR 
    EXISTS (SELECT 1 FROM public.lobbies WHERE id = lobby_id AND leader_id = auth.uid())
);

-- =============================================================================
-- 5. REALTIME PUBLICATION SETUP
-- =============================================================================

-- Enable realtime publication for lobbies, lobby_members, profiles
ALTER PUBLICATION supabase_realtime ADD TABLE lobbies, lobby_members, profiles;
