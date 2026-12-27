import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const moduleSource = fs.readFileSync(
  path.join(process.cwd(), 'nakama-local', 'runtime', 'index.js'),
  'utf8',
);

type RuntimeContext = { env?: Record<string, string> };
type RuntimeRequest = { account?: { id?: string; vars?: Record<string, string> }; username?: string };
type RuntimeNakama = { httpRequest: (...args: unknown[]) => unknown };
type BeforeAuthenticateCustom = (
  ctx: RuntimeContext,
  logger: unknown,
  nk: RuntimeNakama,
  request: RuntimeRequest,
) => unknown;
type RuntimeInitializer = {
  registerBeforeAuthenticateCustom: (callback: BeforeAuthenticateCustom) => void;
  registerRpc: (name: string, callback: unknown) => void;
  registerMatch: (name: string, handlers: Record<string, unknown>) => void;
};

function getBeforeAuthenticateCustom(): BeforeAuthenticateCustom {
  const sandbox: {
    InitModule?: (ctx: unknown, logger: unknown, nk: unknown, initializer: RuntimeInitializer) => void;
    beforeAuthenticateCustom?: BeforeAuthenticateCustom;
  } = {};
  vm.runInNewContext(moduleSource, sandbox);

  let hook: BeforeAuthenticateCustom | undefined;
  sandbox.InitModule?.({}, { info: jest.fn() }, {}, {
    registerBeforeAuthenticateCustom: (callback: BeforeAuthenticateCustom) => {
      hook = callback;
    },
    registerRpc: jest.fn(),
    registerMatch: jest.fn(),
  });
  if (!hook) throw new Error('Nakama custom-auth hook was not registered.');
  if (sandbox.beforeAuthenticateCustom !== hook) {
    throw new Error('Nakama custom-auth hook must be registered from global scope.');
  }
  return hook;
}

const authContext = {
  env: {
    SUPABASE_AUTH_URL: 'https://project.supabase.co/auth/v1/user',
    SUPABASE_ANON_KEY: 'public-anon-key',
  },
};

const userId = '93e8da55-5631-4ab9-a43d-90dd4f8e4101';

describe('Nakama Supabase custom-auth runtime', () => {
  it('validates the token with Supabase and replaces all client-controlled identity fields', () => {
    const longSupabaseToken = `header.${'a'.repeat(300)}.signature`;
    const httpRequest = jest.fn(() => ({
      code: 200,
      body: JSON.stringify({
        id: userId,
        email_confirmed_at: '2024-01-01T00:00:00.000Z',
        email: 'not-used@example.com',
      }),
    }));
    const request = {
      account: { id: longSupabaseToken, vars: { userId: 'spoofed' } },
      username: 'client-controlled-name',
    };

    const result = getBeforeAuthenticateCustom()(
      authContext,
      { info: jest.fn(), error: jest.fn() },
      { httpRequest },
      request,
    );

    expect(httpRequest).toHaveBeenCalledWith(
      authContext.env.SUPABASE_AUTH_URL,
      'GET',
      {
        Authorization: `Bearer ${longSupabaseToken}`,
        apikey: 'public-anon-key',
        Accept: 'application/json',
      },
      '',
      5000,
      false,
    );
    expect(JSON.parse(JSON.stringify(result))).toEqual({
      account: { id: userId, vars: {} },
      create: true,
      username: '',
    });
  });

  it.each([
    ['rejected token', { code: 401, body: '{}' }],
    ['malformed response', { code: 200, body: '{' }],
    ['invalid user UUID', { code: 200, body: JSON.stringify({ id: 'not-a-uuid', email_confirmed_at: 'verified' }) }],
    ['unconfirmed account', { code: 200, body: JSON.stringify({ id: userId, email_confirmed_at: null }) }],
  ])('rejects a %s', (_description, response) => {
    const httpRequest = jest.fn(() => response);
    let thrown: unknown;
    try {
      getBeforeAuthenticateCustom()(authContext, { info: jest.fn(), error: jest.fn() }, { httpRequest }, { account: { id: 'header.payload.signature' } });
    } catch (error) {
      thrown = error;
    }

    expect(JSON.parse(JSON.stringify(thrown))).toEqual({
      message: 'Supabase authentication failed.',
      code: 16,
    });
  });

  it('fails closed without making a request when runtime configuration is invalid', () => {
    const httpRequest = jest.fn();
    let thrown: unknown;
    try {
      getBeforeAuthenticateCustom()(
        { env: { ...authContext.env, SUPABASE_AUTH_URL: 'http://untrusted.example/auth/v1/user' } },
        { info: jest.fn(), error: jest.fn() },
        { httpRequest },
        { account: { id: 'header.payload.signature' } },
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeDefined();
    expect(httpRequest).not.toHaveBeenCalled();
  });
});
