/** @jest-environment node */

import { NextRequest } from 'next/server';
import { POST } from '../src/app/api/matchmaking/route';
import { createServerClient } from '../src/lib/supabase/server';

jest.mock('../src/lib/supabase/server', () => ({
  createServerClient: jest.fn(),
}));

const mockedCreateServerClient = createServerClient as unknown as jest.Mock<Promise<unknown>, []>;
const rpc = jest.fn();

describe('matchmaking API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    rpc.mockReset();
    mockedCreateServerClient.mockResolvedValue({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: '00000000-0000-4000-8000-000000000001', email_confirmed_at: '2026-01-01T00:00:00Z' } },
          error: null,
        }),
      },
      rpc,
    });
  });

  it('returns a conflict when the database prevents joining an active game', async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: 'P0001',
        message: 'One or both players already have an active game',
      },
    });

    const response = await POST(new NextRequest('http://localhost/api/matchmaking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'join', timeControl: '3+2' }),
    }));

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: 'One or both players already have an active game',
    });
  });

  it('keeps unexpected matchmaking RPC failures unavailable', async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { code: 'XX000', message: 'Unexpected database error' },
    });

    const response = await POST(new NextRequest('http://localhost/api/matchmaking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'join', timeControl: '3+2' }),
    }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: 'Matchmaking is temporarily unavailable',
    });
  });

  it('rejects an unverified email before invoking matchmaking RPCs', async () => {
    mockedCreateServerClient.mockResolvedValue({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: '00000000-0000-4000-8000-000000000001', email_confirmed_at: null } },
          error: null,
        }),
      },
      rpc,
    });

    const response = await POST(new NextRequest('http://localhost/api/matchmaking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'join', timeControl: '3+2' }),
    }));

    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
});
