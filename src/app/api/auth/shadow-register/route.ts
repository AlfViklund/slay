import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400 }
      );
    }

    const { username, password } = body;

    if (!username || typeof username !== 'string' || !username.trim()) {
      return NextResponse.json(
        { error: 'Username is required' },
        { status: 400 }
      );
    }

    const trimmedUsername = username.trim();

    if (trimmedUsername.length < 3) {
      return NextResponse.json(
        { error: 'Username must be at least 3 characters long' },
        { status: 400 }
      );
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters long' },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Verify session
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized session' },
        { status: 401 }
      );
    }

    // Check if username is taken in public.profiles
    const { data: existingProfiles, error: checkError } = await (supabase
      .from('profiles')
      .select('id, username')
      .ilike('username', trimmedUsername) as unknown as Promise<{
        data: { id: string; username: string }[] | null;
        error: Error | null;
      }>);

    if (checkError) {
      console.error('Error checking username uniqueness:', checkError);
      return NextResponse.json(
        { error: 'Failed to verify username availability' },
        { status: 500 }
      );
    }

    if (existingProfiles && existingProfiles.length > 0) {
      const takenByOther = existingProfiles.some(
        (p: { id: string }) => p.id !== user.id
      );
      if (takenByOther) {
        return NextResponse.json(
          { error: 'Username is already taken' },
          { status: 400 }
        );
      }
    }

    // Construct shadow email
    const shadowEmail = `user_${trimmedUsername}@internal.app.local`;

    // Update Supabase auth user with email and password without confirmation requirement
    const { error: updateAuthError } = await supabase.auth.updateUser({
      email: shadowEmail,
      password: password,
      data: {
        username: trimmedUsername,
        is_anonymous: false,
      },
    });

    if (updateAuthError) {
      console.error('Error updating Supabase auth user:', updateAuthError);
      return NextResponse.json(
        { error: updateAuthError.message || 'Failed to update credentials' },
        { status: 400 }
      );
    }

    // Update public.profiles record setting username and is_anonymous = false
    const updateFn = supabase.from('profiles').update as unknown as (
      data: Record<string, unknown>
    ) => { eq: (col: string, val: string) => Promise<{ error: Error | null }> };

    const { error: updateProfileError } = await updateFn({
      username: trimmedUsername,
      is_anonymous: false,
      updated_at: new Date().toISOString(),
    }).eq('id', user.id);

    if (updateProfileError) {
      console.error('Error updating public profile:', updateProfileError);
      return NextResponse.json(
        { error: 'Account credentials updated but profile update failed' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        user_id: user.id,
        username: trimmedUsername,
        is_anonymous: false,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    console.error('Unexpected shadow-register error:', err);
    const message = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
