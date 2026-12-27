export interface NakamaAuthSession {
  token: string;
  refreshToken: string;
  expiresAt: number;
}

interface NakamaClientConfig {
  url: string;
  serverKey: string;
}

interface NakamaAuthResponse {
  token?: unknown;
  refresh_token?: unknown;
}

const REQUEST_TIMEOUT_MS = 7000;

function getTokenExpiry(token: string): number {
  const payload = token.split('.')[1];
  if (!payload) throw new Error('Nakama returned an invalid session token.');

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const claims: unknown = JSON.parse(atob(padded));
    if (
      typeof claims !== 'object'
      || claims === null
      || !('exp' in claims)
      || typeof claims.exp !== 'number'
      || !Number.isFinite(claims.exp)
      || claims.exp <= Date.now() / 1000 + 5
    ) {
      throw new Error('Nakama returned an expired session token.');
    }
    return claims.exp;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Nakama returned')) throw error;
    throw new Error('Nakama returned an invalid session token.');
  }
}

function validateConfig(config: NakamaClientConfig): URL {
  const url = new URL(config.url);
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHosts.has(url.hostname)))
    || url.username
    || url.password
    || url.pathname !== '/'
    || url.search
    || url.hash
  ) {
    throw new Error('Nakama URL must use HTTPS, or HTTP on localhost, and contain no path or credentials.');
  }
  if (!config.serverKey.trim()) throw new Error('Nakama server key is not configured.');
  return url;
}

export class NakamaClient {
  private readonly baseUrl: URL;
  private readonly serverKey: string;
  private readonly fetcher: typeof fetch;

  constructor(
    config: NakamaClientConfig,
    fetcher?: typeof fetch,
  ) {
    this.baseUrl = validateConfig(config);
    this.serverKey = config.serverKey;
    this.fetcher = fetcher ?? ((input, init) => globalThis.fetch(input, init));
  }

  async authenticateSupabaseToken(accessToken: string): Promise<NakamaAuthSession> {
    if (!accessToken.trim()) throw new Error('A Supabase access token is required.');

    const response = await this.request('/v2/account/authenticate/custom?create=true', {
      method: 'POST',
      headers: {
        Authorization: this.basicAuthorization(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ id: accessToken }),
    });

    if (!response.ok) throw new Error(`Nakama authentication failed (${response.status}).`);

    let data: NakamaAuthResponse;
    try {
      const payload: unknown = await response.json();
      if (typeof payload !== 'object' || payload === null) {
        throw new Error('Nakama returned an invalid authentication response.');
      }
      data = payload as NakamaAuthResponse;
    } catch {
      throw new Error('Nakama returned an invalid authentication response.');
    }

    if (typeof data.token !== 'string' || typeof data.refresh_token !== 'string') {
      throw new Error('Nakama returned an incomplete authentication response.');
    }

    return {
      token: data.token,
      refreshToken: data.refresh_token,
      expiresAt: getTokenExpiry(data.token),
    };
  }

  async logout(session: NakamaAuthSession): Promise<void> {
    const response = await this.request('/v2/session/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        token: session.token,
        refresh_token: session.refreshToken,
      }),
    });

    if (!response.ok) throw new Error(`Nakama logout failed (${response.status}).`);
  }

  private basicAuthorization(): string {
    return `Basic ${btoa(`${this.serverKey}:`)}`;
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await this.fetcher(new URL(path, this.baseUrl), {
        ...init,
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('Nakama request timed out.');
      }
      throw new Error('Unable to reach the Nakama server.');
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function createConfiguredNakamaClient(): NakamaClient | null {
  const url = process.env.NEXT_PUBLIC_NAKAMA_URL?.trim();
  const serverKey = process.env.NEXT_PUBLIC_NAKAMA_SERVER_KEY?.trim();
  if (!url && !serverKey) return null;
  if (!url || !serverKey) {
    throw new Error('Set both NEXT_PUBLIC_NAKAMA_URL and NEXT_PUBLIC_NAKAMA_SERVER_KEY.');
  }
  return new NakamaClient({ url, serverKey });
}
