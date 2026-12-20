/** @jest-environment node */

import { GET, PATCH, POST } from '../src/app/api/invitations/route';
import { createServerClient } from '../src/lib/supabase/server';

jest.mock('../src/lib/supabase/server', () => ({
  createServerClient: jest.fn(),
}));

const userId = '00000000-0000-4000-8000-000000000001';
const gameId = '00000000-0000-4000-8000-000000000002';
const mockedCreateServerClient = createServerClient as unknown as jest.Mock<Promise<unknown>, []>;
const rpc = jest.fn();

function createQuery(result: { data: unknown; error: null }) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'eq', 'gt', 'not', 'gte', 'order']) {
    query[method] = jest.fn(() => query);
  }
  query.limit = jest.fn(() => Promise.resolve(result));
  return query;
}

function setupClient(overrides: Record<string, unknown> = {}) {
  mockedCreateServerClient.mockResolvedValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: { user: { id: userId, email_confirmed_at: '2026-01-01T00:00:00Z' } },
        error: null,
      }),
    },
    rpc,
    ...overrides,
  });
}

describe('game invitation API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    rpc.mockReset();
    setupClient();
  });

  it('returns incoming pending invitations and accepted sent invitations with their game IDs', async () => {
    const incoming = [{ id: 'incoming', status: 'pending' }];
    const accepted = [{ id: 'accepted', status: 'accepted', game_id: gameId, updated_at: new Date().toISOString() }];
    const queries = [
      createQuery({ data: incoming, error: null }),
      createQuery({ data: [], error: null }),
      createQuery({ data: accepted, error: null }),
    ];
    const from = jest.fn().mockImplementation(() => queries.shift());
    setupClient({ from });

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.received).toEqual(incoming);
    expect(payload.sent).toEqual(accepted);
  });

  it('rejects invalid invitation options before invoking the database RPC', async () => {
    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientUsername: 'friend',
        timeControl: '3+2',
        selectedColor: 'sideways',
      }),
    }));

    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends an invitation using the selected player and game options', async () => {
    rpc.mockResolvedValue({
      data: { status: 'invited', invitationId: '00000000-0000-4000-8000-000000000003' },
      error: null,
    });

    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientUsername: '  FriendName  ',
        gameMode: 'blitz',
        timeControl: '3+2',
        selectedColor: 'white',
      }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: 'invited',
      invitationId: '00000000-0000-4000-8000-000000000003',
    });
    expect(rpc).toHaveBeenCalledWith('send_game_invitation', {
      p_recipient_username: 'FriendName',
      p_game_mode: 'blitz',
      p_time_control: '3+2',
      p_selected_color: 'white',
    });
  });

  it('returns a conflict when the database rejects a duplicate active invitation', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: {
        code: 'P0001',
        message: 'An active invitation already exists between you and this player',
      },
    });

    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientUsername: 'FriendName' }),
    }));

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: 'An active invitation already exists between you and this player',
    });
  });

  it('explains when the signed-in account has no player profile', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: '55000', message: 'profile missing' },
    });

    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientUsername: 'friend' }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.error).toContain('sql/fix_matchmaking_and_seed_puzzles.sql');
  });

  it('normalizes an accepted invitation game ID for navigation', async () => {
    rpc.mockResolvedValue({
      data: { status: 'accepted', gameId },
      error: null,
    });

    const response = await PATCH(new Request('http://localhost/api/invitations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invitationId: '00000000-0000-4000-8000-000000000003',
        action: 'accept',
      }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({ status: 'accepted', gameId });
    expect(rpc).toHaveBeenCalledWith('respond_game_invitation', {
      p_invitation_id: '00000000-0000-4000-8000-000000000003',
      p_action: 'accept',
    });
  });

  it('loads the accepted game ID when the RPC response omits it', async () => {
    rpc.mockResolvedValue({ data: { status: 'accepted' }, error: null });
    const invitationQuery = {
      select: jest.fn(),
      eq: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { game_id: gameId },
        error: null,
      }),
    };
    invitationQuery.select.mockReturnValue(invitationQuery);
    invitationQuery.eq.mockReturnValue(invitationQuery);
    const from = jest.fn().mockReturnValue(invitationQuery);
    setupClient({ from });

    const response = await PATCH(new Request('http://localhost/api/invitations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invitationId: '00000000-0000-4000-8000-000000000003',
        action: 'accept',
      }),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'accepted', gameId });
    expect(from).toHaveBeenCalledWith('game_invitations');
    expect(invitationQuery.eq).toHaveBeenNthCalledWith(1, 'id', '00000000-0000-4000-8000-000000000003');
    expect(invitationQuery.eq).toHaveBeenNthCalledWith(2, 'receiver_id', userId);
  });

  it('returns an expired response when the acceptance RPC reports expiry', async () => {
    rpc.mockResolvedValue({ data: { status: 'expired' }, error: null });

    const response = await PATCH(new Request('http://localhost/api/invitations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invitationId: '00000000-0000-4000-8000-000000000003',
        action: 'accept',
      }),
    }));

    expect(response.status).toBe(410);
    expect(rpc).toHaveBeenCalledWith('respond_game_invitation', {
      p_invitation_id: '00000000-0000-4000-8000-000000000003',
      p_action: 'accept',
    });
  });
});
