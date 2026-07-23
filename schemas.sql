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
    is_anonymous BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Table: public.friendships
CREATE TABLE IF NOT EXISTS public.friendships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id_1 UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    user_id_2 UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'blocked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_friendship UNIQUE (user_id_1, user_id_2),
    CONSTRAINT check_different_users CHECK (user_id_1 <> user_id_2)
);

-- Table: public.games
CREATE TABLE IF NOT EXISTS public.games (
    id TEXT PRIMARY KEY, -- e.g. 'quantum-maze', 'orbital-syndicate'
    title TEXT NOT NULL,
    description TEXT,
    url_path TEXT NOT NULL,
    min_players INTEGER NOT NULL DEFAULT 1 CHECK (min_players > 0),
    max_players INTEGER NOT NULL DEFAULT 4 CHECK (max_players >= min_players),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Table: public.lobbies
CREATE TABLE IF NOT EXISTS public.lobbies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    leader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    game_id TEXT REFERENCES public.games(id) ON DELETE SET NULL,
    invite_code TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('waiting', 'playing', 'finished')) DEFAULT 'waiting',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Table: public.lobby_members
CREATE TABLE IF NOT EXISTS public.lobby_members (
    lobby_id UUID NOT NULL REFERENCES public.lobbies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    is_ready BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (lobby_id, user_id)
);

-- =============================================================================
-- 2. INDEXES FOR MULTI-TENANCY PERFORMANCE & SCALABILITY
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
BEGIN
    -- Extract username from raw_user_meta_data if present, otherwise generate Guest_XXXXXX
    default_username := COALESCE(
        NEW.raw_user_meta_data->>'username',
        'Guest_' || substring(replace(NEW.id::text, '-', ''), 1, 8)
    );

    INSERT INTO public.profiles (id, username, avatar_url, is_anonymous)
    VALUES (
        NEW.id,
        default_username,
        NEW.raw_user_meta_data->>'avatar_url',
        COALESCE((NEW.raw_app_meta_data->>'is_anonymous')::boolean, true)
    )
    ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        is_anonymous = EXCLUDED.is_anonymous,
        updated_at = timezone('utc'::text, now());

    RETURN NEW;
END;
$$;

-- Register trigger on auth.users table
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

-- Enable RLS on all public tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobbies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lobby_members ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Policies for: profiles
-- -----------------------------------------------------------------------------

-- Read: Anyone authenticated or anon can read profile metadata
CREATE POLICY "Profiles are readable by authenticated users"
    ON public.profiles FOR SELECT
    TO authenticated, anon
    USING (true);

-- Insert: Handled by trigger or owner
CREATE POLICY "Users can insert their own profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

-- Update: Only owner can update profile
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Delete: Only owner can delete profile
CREATE POLICY "Users can delete own profile"
    ON public.profiles FOR DELETE
    TO authenticated
    USING (auth.uid() = id);

-- -----------------------------------------------------------------------------
-- Policies for: friendships
-- -----------------------------------------------------------------------------

-- Read: Only participants can read friendship record
CREATE POLICY "Friendships are readable by participants"
    ON public.friendships FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id_1 OR auth.uid() = user_id_2);

-- Insert: Sender must be user_id_1
CREATE POLICY "Users can initiate friendship"
    ON public.friendships FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id_1);

-- Update: Only participants can accept/reject/block friendship
CREATE POLICY "Participants can update friendship status"
    ON public.friendships FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id_1 OR auth.uid() = user_id_2)
    WITH CHECK (auth.uid() = user_id_1 OR auth.uid() = user_id_2);

-- Delete: Either participant can delete/unfriend
CREATE POLICY "Participants can delete friendship"
    ON public.friendships FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id_1 OR auth.uid() = user_id_2);

-- -----------------------------------------------------------------------------
-- Policies for: games
-- -----------------------------------------------------------------------------

-- Read: Public read access for game registry
CREATE POLICY "Games registry is readable by all"
    ON public.games FOR SELECT
    TO authenticated, anon
    USING (true);

-- Write: Restricted (Admin / Service Role only by default)

-- -----------------------------------------------------------------------------
-- Policies for: lobbies
-- -----------------------------------------------------------------------------

-- Read: Readable by everyone (or members/invite code lookup)
CREATE POLICY "Lobbies readable by active users"
    ON public.lobbies FOR SELECT
    TO authenticated, anon
    USING (true);

-- Insert: Any authenticated user can create a lobby as leader
CREATE POLICY "Authenticated users can create lobby"
    ON public.lobbies FOR INSERT
    TO authenticated, anon
    WITH CHECK (auth.uid() = leader_id);

-- Update: Only lobby leader can modify lobby state (e.g. status, game_id)
CREATE POLICY "Lobby leader can update lobby"
    ON public.lobbies FOR UPDATE
    TO authenticated, anon
    USING (auth.uid() = leader_id)
    WITH CHECK (auth.uid() = leader_id);

-- Delete: Only lobby leader can disband lobby
CREATE POLICY "Lobby leader can delete lobby"
    ON public.lobbies FOR DELETE
    TO authenticated, anon
    USING (auth.uid() = leader_id);

-- -----------------------------------------------------------------------------
-- Policies for: lobby_members
-- -----------------------------------------------------------------------------

-- Read: Members of the lobby or authenticated users can read member list
CREATE POLICY "Lobby members readable by authenticated users"
    ON public.lobby_members FOR SELECT
    TO authenticated, anon
    USING (true);

-- Insert: Users can join a lobby if it is in 'waiting' status
CREATE POLICY "Users can join waiting lobbies"
    ON public.lobby_members FOR INSERT
    TO authenticated, anon
    WITH CHECK (
        auth.uid() = user_id AND
        EXISTS (
            SELECT 1 FROM public.lobbies
            WHERE id = lobby_id AND status = 'waiting'
        )
    );

-- Update: User can update own status (is_ready), or leader can update member state
CREATE POLICY "Users can update own readiness or leader manage members"
    ON public.lobby_members FOR UPDATE
    TO authenticated, anon
    USING (
        auth.uid() = user_id OR
        EXISTS (
            SELECT 1 FROM public.lobbies
            WHERE id = lobby_id AND leader_id = auth.uid()
        )
    )
    WITH CHECK (
        auth.uid() = user_id OR
        EXISTS (
            SELECT 1 FROM public.lobbies
            WHERE id = lobby_id AND leader_id = auth.uid()
        )
    );

-- Delete: User can leave lobby, or leader can kick member
CREATE POLICY "Users can leave lobby or leader kick"
    ON public.lobby_members FOR DELETE
    TO authenticated, anon
    USING (
        auth.uid() = user_id OR
        EXISTS (
            SELECT 1 FROM public.lobbies
            WHERE id = lobby_id AND leader_id = auth.uid()
        )
    );

-- =============================================================================
-- 5. REALTIME PUBLICATION SETUP
-- =============================================================================

-- Enable Supabase Realtime replication on lobbies and lobby_members
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.lobbies;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.lobby_members;
        ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    END IF;
EXCEPTION WHEN OTHERS THEN
    -- Ignore if publication does not exist in standalone Postgres environment
    NULL;
END $$;
