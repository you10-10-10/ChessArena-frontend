import { NakamaClient } from '@/lib/nakama/client';

function sessionToken(expiresAt: number): string {
  const payload = btoa(JSON.stringify({ exp: expiresAt }))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `header.${payload}.signature`;
}

function httpResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response;
}

describe('Nakama browser client authentication', () => {
  const config = {
    url: 'http://127.0.0.1:7350',
    serverKey: 'public-client-key',
  };

  it('authenticates using only the Supabase token and validates the Nakama session expiry', async () => {
    const responseToken = sessionToken(Math.floor(Date.now() / 1000) + 3600);
    const fetcher = jest.fn().mockResolvedValue(httpResponse(200, {
      token: responseToken,
      refresh_token: 'nakama-refresh-token',
      created: true,
    }));
    const client = new NakamaClient(config, fetcher);

    const session = await client.authenticateSupabaseToken('supabase-access-token');

    expect(fetcher).toHaveBeenCalledWith(
      new URL('/v2/account/authenticate/custom?create=true', config.url),
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: `Basic ${btoa('public-client-key:')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ id: 'supabase-access-token' }),
      }),
    );
    expect(session).toEqual({
      token: responseToken,
      refreshToken: 'nakama-refresh-token',
      expiresAt: expect.any(Number),
    });
  });

  it('rejects invalid credentials and malformed Nakama responses', async () => {
    const unauthorizedClient = new NakamaClient(config, jest.fn().mockResolvedValue(
      httpResponse(401, null),
    ));
    await expect(unauthorizedClient.authenticateSupabaseToken('supabase-token'))
      .rejects.toThrow('Nakama authentication failed (401).');

    const malformedClient = new NakamaClient(config, jest.fn().mockResolvedValue(
      httpResponse(200, { token: 'not-a-jwt', refresh_token: 'refresh' }),
    ));
    await expect(malformedClient.authenticateSupabaseToken('supabase-token'))
      .rejects.toThrow('Nakama returned an invalid session token.');

    const expiredClient = new NakamaClient(config, jest.fn().mockResolvedValue(
      httpResponse(200, {
        token: sessionToken(Math.floor(Date.now() / 1000) - 1),
        refresh_token: 'refresh',
      }),
    ));
    await expect(expiredClient.authenticateSupabaseToken('supabase-token'))
      .rejects.toThrow('Nakama returned an expired session token.');
  });

  it('invalidates a Nakama session on logout', async () => {
    const fetcher = jest.fn().mockResolvedValue(httpResponse(204, null));
    const client = new NakamaClient(config, fetcher);
    const session = {
      token: 'nakama-session-token',
      refreshToken: 'nakama-refresh-token',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    };

    await client.logout(session);

    expect(fetcher).toHaveBeenCalledWith(
      new URL('/v2/session/logout', config.url),
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer nakama-session-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token: 'nakama-session-token',
          refresh_token: 'nakama-refresh-token',
        }),
      }),
    );
  });

  it('requires HTTPS outside localhost', () => {
    expect(() => new NakamaClient({
      url: 'http://nakama.example.com:7350',
      serverKey: 'public-client-key',
    })).toThrow('Nakama URL must use HTTPS');
  });
});
