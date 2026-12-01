/** @jest-environment node */

import { PATCH, POST } from '../src/app/api/invitations/route';
import { createServerClient } from '../src/lib/supabase/server';

jest.mock('../src/lib/supabase/server', () => ({
  createServerClient: jest.fn(),
}));

const userId = '00000000-0000-4000-8000-000000000001';
const invitationId = '00000000-0000-4000-8000-000000000002';
const rpc = jest.fn();
const mockedCreateServerClient = createServerClient as unknown as jest.Mock<Promise<unknown>, []>;

describe('game invitation API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    rpc.mockResolvedValue({
      data: { status: 'invited', invitationId },
      error: null,
    });
    mockedCreateServerClient.mockResolvedValue({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: userId } },
          error: null,
        }),
      },
      rpc,
    });
  });

  it('creates invitations through the atomic database function', async () => {
    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientUsername: 'friend',
        gameMode: 'standard',
        timeControl: '3+2',
        selectedColor: 'random',
      }),
    }));

    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('send_game_invitation', {
      p_recipient_username: 'friend',
      p_game_mode: 'standard',
      p_time_control: '3+2',
      p_selected_color: 'random',
    });
  });

  it('rejects invalid settings before calling the database', async () => {
    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientUsername: 'friend', timeControl: '99+99' }),
    }));

    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('does not create an invitation when the atomic RPC is unavailable', async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: 'PGRST202', message: 'function not found' },
    });
    const response = await POST(new Request('http://localhost/api/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientUsername: 'friend' }),
    }));
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.error).toContain('sql/fix_game_invitations.sql');
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed invitation IDs before calling the response RPC', async () => {
    const response = await PATCH(new Request('http://localhost/api/invitations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitationId: 'not-a-uuid', action: 'accept' }),
    }));

    expect(response.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('preserves the database authorization decision for invitation responses', async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'recipient only' },
    });
    const response = await PATCH(new Request('http://localhost/api/invitations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitationId, action: 'accept' }),
    }));

    expect(response.status).toBe(403);
    expect(rpc).toHaveBeenCalledWith('respond_game_invitation', {
      p_invitation_id: invitationId,
      p_action: 'accept',
    });
  });
});
