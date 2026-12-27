// Attacks a running Nakama the way a modified game client would.
import assert from 'node:assert/strict';

const BASE = process.env.NAKAMA_URL || 'http://127.0.0.1:7350';
const basic = `Basic ${Buffer.from('defaultkey:').toString('base64')}`;
let failures = 0;

async function call(method, path, body, authorization = basic) {
  const response = await fetch(BASE + path, {
    method,
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

async function test(name, run) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`);
  }
}

async function signIn(token) {
  const { status, body } = await call('POST', '/v2/account/authenticate/custom?create=true', { id: token });
  assert.equal(status, 200, `sign-in returned ${status}`);
  return body;
}

const credentials = {
  apple: { token: 'x'.repeat(20) },
  device: { id: 'attacker-device-0001' },
  email: { email: 'attacker@example.com', password: 'password1234' },
  facebook: { token: 'x'.repeat(20) },
  facebookinstantgame: { signed_player_info: 'x'.repeat(20) },
  gamecenter: { player_id: 'p', bundle_id: 'b', timestamp_seconds: '1', salt: 's', signature: 's', public_key_url: 'https://example.com' },
  google: { token: 'x'.repeat(20) },
  steam: { token: 'x'.repeat(20) },
};

const white = await signIn('white.player.token');
const black = await signIn('black.player.token');
const bearer = `Bearer ${white.token}`;
console.log('ok   Supabase sign-in creates a session');

await test('a token Supabase refuses gets no session', async () => {
  const { status } = await call('POST', '/v2/account/authenticate/custom?create=true', { id: 'forged.player.token' });
  assert.equal(status, 401);
});

for (const [provider, account] of Object.entries(credentials)) {
  await test(`${provider} sign-in is refused`, async () => {
    const { status, body } = await call('POST', `/v2/account/authenticate/${provider}?create=true`, account);
    assert.equal(status, 403, `got ${status}`);
    assert.equal(body.token, undefined);
  });
}

for (const [provider, account] of Object.entries({ ...credentials, custom: { id: '33333333-3333-4333-8333-333333333333' } })) {
  await test(`linking and unlinking ${provider} is refused`, async () => {
    for (const action of ['link', 'unlink']) {
      const { status } = await call('POST', `/v2/account/${action}/${provider}`, account, bearer);
      assert.equal(status, 403, `${action} got ${status}`);
    }
  });
}

await test('a session cannot be refreshed without Supabase', async () => {
  const { status } = await call('POST', '/v2/account/session/refresh', { token: white.refresh_token });
  assert.equal(status, 403, `got ${status}`);
});

await test('test_player_progress no longer exists', async () => {
  const { status } = await call('POST', '/v2/rpc/test_player_progress', '', bearer);
  assert.equal(status, 404, `got ${status}`);
});

await test('a client cannot write XP, wins or rating', async () => {
  const value = JSON.stringify({ xp: 999999, wins: 999, rating: 3000, level: 99 });
  for (const [collection, key] of [['player', 'profile'], ['ratings', 'blitz']]) {
    const { status } = await call('PUT', '/v2/storage', { objects: [{ collection, key, value }] }, bearer);
    assert.equal(status, 403, `write got ${status}`);
  }
  const read = await call('POST', '/v2/storage', { object_ids: [{ collection: 'player', key: 'profile', user_id: '11111111-1111-4111-8111-111111111111' }] }, bearer);
  assert.deepEqual(read.body.objects ?? [], []);
});

await test('a client cannot delete stored progress', async () => {
  const { status } = await call('PUT', '/v2/storage/delete', { object_ids: [{ collection: 'player', key: 'profile' }] }, bearer);
  assert.equal(status, 403, `got ${status}`);
});

await test('a client cannot submit leaderboard or tournament scores', async () => {
  for (const path of ['/v2/leaderboard/rating', '/v2/tournament/rating']) {
    const { status } = await call('POST', path, { score: '999999' }, bearer);
    assert.equal(status, 403, `${path} got ${status}`);
  }
});

function connect(token) {
  const socket = new WebSocket(`${BASE.replace('http', 'ws')}/ws?token=${token}`);
  const inbox = [];
  socket.onmessage = (event) => inbox.push(JSON.parse(event.data));
  const next = async (match) => {
    for (let i = 0; i < 100; i += 1) {
      const found = inbox.findIndex(match);
      if (found >= 0) return inbox.splice(found, 1)[0];
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('no reply from the match');
  };
  const open = new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('socket failed')); });
  return { socket, next, open };
}

await test('two signed-in players can still create a match and play a move', async () => {
  const rpc = await call('POST', '/v2/rpc/create_chess_match', '', bearer);
  const { matchId } = JSON.parse(rpc.body.payload);
  const players = [connect(white.token), connect(black.token)];
  try {
    for (const player of players) {
      await player.open;
      player.socket.send(JSON.stringify({ cid: '1', match_join: { match_id: matchId } }));
      await player.next((message) => message.match);
    }
    const data = Buffer.from(JSON.stringify({ type: 'move', from: 'e2', to: 'e4' })).toString('base64');
    players[0].socket.send(JSON.stringify({ match_data_send: { match_id: matchId, op_code: '1', data } }));
    const reply = await players[1].next((message) => message.match_data
      && Buffer.from(message.match_data.data, 'base64').toString().includes('move_accepted'));
    assert.ok(reply);
  } finally {
    players.forEach((player) => player.socket.close());
  }
});

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
