import { NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';

const TIME_CONTROLS = new Set(['1+0', '3+0', '3+2', '5+0', '10+0', '10+5', '15+10']);
const GAME_MODES = new Set(['standard', 'rapid', 'blitz', 'custom']);
const COLORS = new Set(['white', 'black', 'random']);
const INVITATION_MIGRATION_ERROR =
  'Game invitations are not enabled in the database yet. Apply sql/game_invitations.sql and sql/fix_game_invitations.sql.';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getErrorDetails(error: unknown) {
  if (typeof error !== 'object' || error === null) {
    return { code: undefined, message: error instanceof Error ? error.message : 'Unknown error' };
  }
  const details = error as Record<string, unknown>;
  return {
    code: typeof details.code === 'string' ? details.code : undefined,
    message: typeof details.message === 'string' ? details.message : 'Unknown error',
  };
}

function invitationRpcError(error: { code?: string; message?: string }, fallback: string) {
  if (error.code === 'PGRST202' || error.code === '42883') {
    return NextResponse.json({ error: INVITATION_MIGRATION_ERROR }, { status: 503 });
  }
  if (error.code === '42501') {
    return NextResponse.json({ error: 'You are not authorized to respond to this invitation.' }, { status: 403 });
  }
  if (error.code === '40001') {
    return NextResponse.json({ error: 'The invitation changed before your action was saved. Refresh and retry.' }, { status: 409 });
  }
  if (error.code === '22023') {
    return NextResponse.json({ error: error.message || 'Invalid invitation settings.' }, { status: 400 });
  }
  if (error.code === 'P0001') {
    const status = /already exists|no longer pending|expired/i.test(error.message || '') ? 409 : 400;
    return NextResponse.json({ error: error.message || fallback }, { status });
  }
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET() {
  let userId: string | null = null;
  let stage = 'authenticate';
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    userId = user.id;

    // Fetch received pending invitations
    stage = 'load_received_invitations';
    const { data: received, error: receivedError } = await supabase
      .from('game_invitations')
      .select(`
        id, sender_id, receiver_id, game_mode, time_control, selected_color, status, game_id, expires_at, created_at, updated_at,
        sender:profiles!game_invitations_sender_id_fkey(id, username, full_name, avatar_url, rating)
      `)
      .eq('receiver_id', user.id)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (receivedError) throw receivedError;

    // Fetch sent pending invitations
    stage = 'load_sent_invitations';
    const { data: sent, error: sentError } = await supabase
      .from('game_invitations')
      .select(`
        id, sender_id, receiver_id, game_mode, time_control, selected_color, status, game_id, expires_at, created_at, updated_at,
        receiver:profiles!game_invitations_receiver_id_fkey(id, username, full_name, avatar_url, rating)
      `)
      .eq('sender_id', user.id)
      .in('status', ['pending', 'accepted'])
      .order('created_at', { ascending: false });

    if (sentError) throw sentError;

    const now = Date.now();
    const visibleSent = (sent || []).filter((invitation) => (
      invitation.status === 'accepted'
      || (invitation.status === 'pending'
        && typeof invitation.expires_at === 'string'
        && Date.parse(invitation.expires_at) > now)
    ));

    return NextResponse.json({ received: received || [], sent: visibleSent });
  } catch (error) {
    console.error('Fetch game invitations error:', {
      endpoint: '/api/invitations',
      userId,
      stage,
      ...getErrorDetails(error),
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to load invitations' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let userId: string | null = null;
  let stage = 'authenticate';
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    userId = user.id;

    stage = 'parse_request';
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
    }

    const requestBody = body as {
      recipientUsername?: unknown;
      gameMode?: unknown;
      timeControl?: unknown;
      selectedColor?: unknown;
    };
    const recipientUsername = requestBody.recipientUsername;
    const gameMode = requestBody.gameMode ?? 'standard';
    const timeControl = requestBody.timeControl ?? '3+2';
    const selectedColor = requestBody.selectedColor ?? 'random';

    if (
      typeof recipientUsername !== 'string'
      || recipientUsername.trim().length === 0
      || recipientUsername.trim().length > 64
    ) {
      return NextResponse.json({ error: 'Enter a valid recipient username (up to 64 characters).' }, { status: 400 });
    }
    if (
      typeof gameMode !== 'string' || !GAME_MODES.has(gameMode)
      || typeof timeControl !== 'string' || !TIME_CONTROLS.has(timeControl)
      || typeof selectedColor !== 'string' || !COLORS.has(selectedColor)
    ) {
      return NextResponse.json({ error: 'Choose a valid game mode, time control, and color.' }, { status: 400 });
    }

    stage = 'send_invitation_rpc';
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
        stage,
        ...getErrorDetails(error),
      });
      return invitationRpcError(error, 'Unable to send game invitation.');
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Send game invitation error:', {
      endpoint: '/api/invitations',
      userId,
      stage,
      ...getErrorDetails(error),
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to send invitation' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  let invitationId: string | null = null;
  let userId: string | null = null;
  let stage = 'authenticate';
  try {
    const supabase = await createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    userId = user.id;

    stage = 'parse_request';
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON' }, { status: 400 });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
    }
    const requestBody = body as { invitationId?: unknown; action?: unknown };
    invitationId = typeof requestBody.invitationId === 'string' ? requestBody.invitationId : null;
    const action = requestBody.action;

    if (
      !invitationId
      || !UUID_PATTERN.test(invitationId)
      || typeof action !== 'string'
      || !['accept', 'decline', 'cancel'].includes(action)
    ) {
      return NextResponse.json({ error: 'Valid invitation ID and action required' }, { status: 400 });
    }

    stage = 'respond_game_invitation_rpc';
    const { data, error } = await supabase.rpc('respond_game_invitation', {
      p_invitation_id: invitationId,
      p_action: action,
    });

    if (error) {
      console.error('Respond game invitation RPC failed:', {
        endpoint: '/api/invitations',
        invitationId,
        userId,
        stage,
        ...getErrorDetails(error),
      });
      return invitationRpcError(error, 'Unable to process invitation action.');
    }

    if (action === 'accept' && data && typeof data === 'object' &&
        !Array.isArray(data) && 'status' in data && data.status === 'expired') {
      return NextResponse.json({ error: 'This invitation has expired.' }, { status: 410 });
    }

    if (action === 'accept' && data && typeof data === 'object' && !Array.isArray(data)) {
      const response = data as Record<string, unknown>;
      const gameId = typeof response.gameId === 'string'
        ? response.gameId
        : typeof response.game_id === 'string'
          ? response.game_id
          : null;
      if (gameId) {
        return NextResponse.json({ ...response, gameId });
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
          stage: 'lookup_accepted_game_id',
          ...getErrorDetails(invitationError),
        });
        throw new Error('Invitation was accepted, but its game could not be loaded.');
      }
      if (typeof invitation?.game_id === 'string') {
        return NextResponse.json({ ...response, gameId: invitation.game_id });
      }
      return NextResponse.json(
        { error: 'Invitation was accepted, but the game ID was not returned.' },
        { status: 500 },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Respond game invitation error:', {
      endpoint: '/api/invitations',
      invitationId,
      userId,
      stage,
      ...getErrorDetails(error),
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to process invitation action' },
      { status: 500 }
    );
  }
}
