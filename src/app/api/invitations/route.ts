import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';

const TIME_CONTROLS = new Set(['1+0', '3+0', '3+2', '5+0', '10+0', '10+5', '15+10']);
const GAME_MODES = new Set(['standard', 'rapid', 'blitz', 'custom']);
const COLORS = new Set(['white', 'black', 'random']);
const INVITATION_MIGRATION_ERROR =
  'Game invitations are not enabled in the database. Apply sql/game_invitations.sql.';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INVITATION_SELECT = `
  id, sender_id, receiver_id, game_mode, time_control, selected_color, status, game_id,
  expires_at, created_at, updated_at,
  sender:profiles!game_invitations_sender_id_fkey(id, username, full_name, avatar_url, rating),
  receiver:profiles!game_invitations_receiver_id_fkey(id, username, full_name, avatar_url, rating)
`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invitationRpcError(
  error: { code?: string; message?: string },
  fallback: string,
) {
  const message = error.message || '';
  const normalized = message.toLowerCase();

  if (error.code === 'PGRST202' || error.code === '42883') {
    return NextResponse.json({ error: INVITATION_MIGRATION_ERROR }, { status: 503 });
  }
  if (error.code === '55000') {
    return NextResponse.json(
      { error: 'Your player profile is missing. Apply sql/fix_matchmaking_and_seed_puzzles.sql to sync existing accounts.' },
      { status: 503 },
    );
  }
  if (error.code === '42501' || normalized.startsWith('only the ')) {
    return NextResponse.json(
      { error: 'You are not authorized to respond to this invitation.' },
      { status: 403 },
    );
  }
  if (
    error.code === '40001'
    || error.code === '23505'
    || normalized.includes('already exists')
    || normalized.includes('already have an active game')
    || normalized.includes('no longer pending')
  ) {
    return NextResponse.json(
      { error: message || 'This invitation or game changed. Refresh and try again.' },
      { status: 409 },
    );
  }
  if (error.code === 'P0002' || normalized.includes('player not found')) {
    return NextResponse.json({ error: 'Player not found.' }, { status: 404 });
  }
  if (normalized.includes('expired')) {
    return NextResponse.json({ error: 'This invitation has expired.' }, { status: 410 });
  }
  if (
    error.code === '22023'
    || error.code === 'P0001'
    || normalized.includes('invalid')
    || normalized.includes('cannot invite yourself')
    || normalized.includes('valid username')
  ) {
    return NextResponse.json({ error: message || fallback }, { status: 400 });
  }

  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET() {
  let userId: string | null = null;
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    userId = user.id;

    const [receivedResult, pendingResult, acceptedResult] = await Promise.all([
      supabase
        .from('game_invitations')
        .select(INVITATION_SELECT)
        .eq('receiver_id', user.id)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('game_invitations')
        .select(INVITATION_SELECT)
        .eq('sender_id', user.id)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('game_invitations')
        .select(INVITATION_SELECT)
        .eq('sender_id', user.id)
        .eq('status', 'accepted')
        .not('game_id', 'is', null)
        .order('updated_at', { ascending: false })
        .limit(20),
    ]);

    if (receivedResult.error) throw receivedResult.error;
    if (pendingResult.error) throw pendingResult.error;
    if (acceptedResult.error) throw acceptedResult.error;

    const sent = [...(pendingResult.data || []), ...(acceptedResult.data || [])]
      .sort((left, right) => Date.parse(right.updated_at) - Date.parse(left.updated_at));
    return NextResponse.json({ received: receivedResult.data || [], sent });
  } catch (error) {
    console.error('Fetch game invitations error:', {
      endpoint: '/api/invitations',
      userId,
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    return NextResponse.json({ error: 'Unable to load invitations.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let userId: string | null = null;
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    userId = user.id;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
    }
    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
    }

    const recipientUsername = body.recipientUsername;
    const gameMode = body.gameMode ?? 'standard';
    const timeControl = body.timeControl ?? '3+2';
    const selectedColor = body.selectedColor ?? 'random';

    if (
      typeof recipientUsername !== 'string'
      || recipientUsername.trim().length === 0
      || recipientUsername.trim().length > 64
    ) {
      return NextResponse.json(
        { error: 'Enter a valid recipient username (up to 64 characters).' },
        { status: 400 },
      );
    }
    if (
      typeof gameMode !== 'string' || !GAME_MODES.has(gameMode)
      || typeof timeControl !== 'string' || !TIME_CONTROLS.has(timeControl)
      || typeof selectedColor !== 'string' || !COLORS.has(selectedColor)
    ) {
      return NextResponse.json(
        { error: 'Choose a valid game mode, time control, and color.' },
        { status: 400 },
      );
    }

    const { data, error } = await supabase.rpc('send_game_invitation', {
      p_recipient_username: recipientUsername.trim(),
      p_game_mode: gameMode,
      p_time_control: timeControl,
      p_selected_color: selectedColor,
    });
    if (error) {
      console.error('Send game invitation RPC failed:', {
        endpoint: '/api/invitations',
        userId,
        code: error.code,
        message: error.message,
      });
      return invitationRpcError(error, 'Unable to send game invitation.');
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Send game invitation error:', {
      endpoint: '/api/invitations',
      userId,
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    return NextResponse.json({ error: 'Unable to send game invitation.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  let invitationId: string | null = null;
  let userId: string | null = null;
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    userId = user.id;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
    }
    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
    }

    invitationId = typeof body.invitationId === 'string' ? body.invitationId : null;
    const action = body.action;
    if (
      !invitationId
      || !UUID_PATTERN.test(invitationId)
      || typeof action !== 'string'
      || !['accept', 'decline', 'cancel'].includes(action)
    ) {
      return NextResponse.json(
        { error: 'Valid invitation ID and action required.' },
        { status: 400 },
      );
    }

    const { data, error } = await supabase.rpc('respond_game_invitation', {
      p_invitation_id: invitationId,
      p_action: action,
    });
    if (error) {
      console.error('Respond game invitation RPC failed:', {
        endpoint: '/api/invitations',
        invitationId,
        userId,
        code: error.code,
        message: error.message,
      });
      return invitationRpcError(error, 'Unable to process invitation action.');
    }

    if (action !== 'accept' || !isRecord(data) || data.status !== 'accepted') {
      if (action === 'accept' && isRecord(data) && data.status === 'expired') {
        return NextResponse.json({ error: 'This invitation has expired.' }, { status: 410 });
      }
      return NextResponse.json(data);
    }

    const gameId = typeof data.gameId === 'string'
      ? data.gameId
      : typeof data.game_id === 'string'
        ? data.game_id
        : null;
    if (gameId) {
      return NextResponse.json({ ...data, gameId });
    }

    const { data: invitation, error: invitationError } = await supabase
      .from('game_invitations')
      .select('game_id')
      .eq('id', invitationId)
      .eq('receiver_id', user.id)
      .maybeSingle();
    if (invitationError) {
      console.error('Accepted invitation game lookup failed:', {
        endpoint: '/api/invitations',
        invitationId,
        userId,
        code: invitationError.code,
        message: invitationError.message,
      });
      return NextResponse.json(
        { error: 'Invitation accepted, but its game could not be loaded.' },
        { status: 500 },
      );
    }
    if (typeof invitation?.game_id !== 'string') {
      return NextResponse.json(
        { error: 'Invitation accepted, but the game ID was not returned.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ ...data, gameId: invitation.game_id });
  } catch (error) {
    console.error('Respond game invitation error:', {
      endpoint: '/api/invitations',
      invitationId,
      userId,
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    return NextResponse.json({ error: 'Unable to process invitation action.' }, { status: 500 });
  }
}
