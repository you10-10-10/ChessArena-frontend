// Plays real matches against a running Nakama: empty ones must end, live ones must not.
// Takes a little over two minutes. Run by security.e2e.sh.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const BASE = process.env.NAKAMA_URL || 'http://127.0.0.1:7350';
const basic = `Basic ${Buffer.from('defaultkey:').toString('base64')}`;

async function call(method, path, body, authorization) {
  const response = await fetch(BASE + path, {
    method,
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(response.status, 200, `${method} ${path} returned ${response.status}`);
  return response.json();
}

// Session tokens live 60 seconds, so sign in again before every use.
const signIn = async (token) =>
  (await call('POST', '/v2/account/authenticate/custom?create=true', { id: token }, basic)).token;
const createMatch = async () => {
  const bearer = `Bearer ${await signIn('white.player.token')}`;
  return JSON.parse((await call('POST', '/v2/rpc/create_chess_match', '', bearer)).payload).matchId;
};
const listed = async () => {
  const bearer = `Bearer ${await signIn('white.player.token')}`;
  const { matches = [] } = await call('GET', '/v2/match?authoritative=true&limit=100', undefined, bearer);
  return new Set(matches.map((match) => match.match_id));
};

async function connect(player) {
  const socket = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws?format=json&token=${await signIn(`${player}.player.token`)}`);
  const inbox = [];
  socket.onmessage = (event) => inbox.push(JSON.parse(event.data));
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  async function next(wanted) {
    for (let waited = 0; waited < 5000; waited += 50) {
      const found = inbox.findIndex(wanted);
      if (found >= 0) return inbox.splice(found, 1)[0];
      await sleep(50);
    }
    throw new Error(`${player}: no reply from Nakama`);
  }
  const data = async (type) => {
    const decode = (message) => JSON.parse(Buffer.from(message.match_data.data, 'base64'));
    return decode(await next((message) => message.match_data && decode(message).type === type));
  };

  return {
    data,
    async join(matchId) {
      socket.send(JSON.stringify({ cid: 'join', match_join: { match_id: matchId } }));
      const reply = await next((message) => message.cid === 'join');
      assert.ok(reply.match, `${player} could not join: ${reply.error?.message}`);
    },
    move(matchId, from, to) {
      const move = Buffer.from(JSON.stringify({ type: 'move', from, to })).toString('base64');
      socket.send(JSON.stringify({ match_data_send: { match_id: matchId, op_code: '1', data: move } }));
    },
    async close() { socket.close(); await sleep(1500); },
  };
}

const ok = (name) => console.log(`ok   ${name}`);

const neverJoined = await createMatch();
const live = await createMatch();
const abandoned = await createMatch();

let white = await connect('white');
const black = await connect('black');
await white.join(live);
await black.join(live);
white.move(live, 'e2', 'e4');
const { fen } = await black.data('move_accepted');

const leaver = await connect('white');
await leaver.join(abandoned);
await leaver.close();

await white.close();
white = await connect('white');
await white.join(live);
const restored = await white.data('game_state');
assert.equal(restored.fen, fen);
assert.equal(restored.status, 'playing');
assert.deepEqual(Object.values(restored.colors).sort(), ['b', 'w']);
ok('a reconnecting player gets the same board back');

const before = await listed();
for (const id of [neverJoined, live, abandoned]) assert.ok(before.has(id), 'new match is not listed');

await sleep(65_000);
const after = await listed();
assert.ok(!after.has(neverJoined), 'never-joined match is still running');
ok('a match nobody joined ends after 60 seconds');
assert.ok(!after.has(abandoned), 'abandoned match is still running');
ok('a match everyone left ends after 60 seconds');
assert.ok(after.has(live), 'active match was ended');
black.move(live, 'e7', 'e5');
await white.data('move_accepted');
ok('a match with connected players survives and stays playable');

await white.close();
await black.close();
await sleep(65_000);
assert.ok(!(await listed()).has(live), 'match is still running after both left');
ok('the live match ends once both players are gone');
