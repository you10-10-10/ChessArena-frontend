/**
 * @jest-environment node
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const source = fs.readFileSync(path.join(process.cwd(), 'nakama-local', 'runtime', 'index.js'), 'utf8');

/* eslint-disable @typescript-eslint/no-explicit-any */
function createMatch() {
  const sandbox: any = {};
  vm.runInNewContext(source, sandbox);
  let handlers: any;
  sandbox.InitModule({}, { info: jest.fn() }, {}, new Proxy({}, {
    get: (_t, method) => (...args: any[]) => { if (method === 'registerMatch') handlers = args[1]; },
  }));

  const logger = { info: jest.fn(), warn: jest.fn() };
  const sent: any[] = [];
  const dispatcher = { broadcastMessage: (op: number, data: string) => sent.push({ op, ...JSON.parse(data) }) };
  const ctx = { matchId: 'm' };
  let state = handlers.matchInit(ctx, logger, {}, {}).state;
  let tick = 0;
  let alive = true;
  const who = (userId: string) => ({ userId });
  const run = (messages: any[]) => {
    const result = handlers.matchLoop(ctx, logger, {}, dispatcher, ++tick, state, messages);
    if (result === null) alive = false; else state = result.state;
  };

  const match = {
    get state() { return state; },
    get alive() { return alive; },
    sent,
    wait(seconds: number) { for (let i = 0; i < seconds && alive; i += 1) run([]); },
    attempt(id: string): boolean {
      return handlers.matchJoinAttempt(ctx, logger, {}, dispatcher, tick, state, who(id), {}).accept;
    },
    join(id: string): boolean {
      const accepted = match.attempt(id);
      if (accepted) handlers.matchJoin(ctx, logger, {}, dispatcher, tick, state, [who(id)]);
      return accepted;
    },
    leave(id: string) { handlers.matchLeave(ctx, logger, {}, dispatcher, tick, state, [who(id)]); },
    move(id: string, from: string, to: string) {
      run([{ sender: who(id), opCode: 1, data: JSON.stringify({ type: 'move', from, to }) }]);
      return sent[sent.length - 1];
    },
  };
  return match;
}

describe('empty chess matches', () => {
  it('ends a match nobody joins at 60 seconds, not before', () => {
    const match = createMatch();
    match.wait(59);
    expect(match.alive).toBe(true);
    match.wait(1);
    expect(match.alive).toBe(false);
  });

  it('ends a match 60 seconds after the last player leaves', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    match.move('a', 'e2', 'e4');
    match.wait(100);
    match.leave('a'); match.leave('b');
    match.wait(59);
    expect(match.alive).toBe(true);
    match.wait(1);
    expect(match.alive).toBe(false);
  });

  it('does not let an accepted join that never completes keep a match open', () => {
    const match = createMatch();
    expect(match.attempt('a')).toBe(true);
    match.wait(80);
    expect(match.alive).toBe(false);
  });
});

describe('active chess matches', () => {
  it.each([[['a']], [['a', 'b']]])('never ends while %j is connected', (players) => {
    const match = createMatch();
    players.forEach((id) => match.join(id));
    match.wait(3600);
    expect(match.alive).toBe(true);
  });

  it('keeps running when one of two players leaves', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    match.leave('b');
    match.wait(3600);
    expect(match.alive).toBe(true);
  });

  it('refuses a third player', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    expect(match.join('c')).toBe(false);
  });
});

describe('chess reconnects', () => {
  it('keeps board, colour and turn for a returning player', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    match.move('a', 'e2', 'e4');
    const fen = match.state.fen;

    match.leave('a');
    expect(match.state.status).toBe('waiting');
    expect(match.move('b', 'e7', 'e5')).toMatchObject({ type: 'move_rejected', reason: 'Waiting for both players.' });
    expect(match.join('c')).toBe(false);

    expect(match.join('a')).toBe(true);
    expect(match.state).toMatchObject({ status: 'playing', fen, ply: 1, colors: { a: 'w', b: 'b' } });
    expect(match.move('b', 'e7', 'e5')).toMatchObject({ type: 'move_accepted' });
  });

  it('keeps the game when both players drop and return within 60 seconds', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    match.move('a', 'e2', 'e4');
    const fen = match.state.fen;
    match.leave('a'); match.leave('b');
    match.wait(45);

    match.join('b'); match.join('a');
    match.wait(120);

    expect(match.alive).toBe(true);
    expect(match.state).toMatchObject({ status: 'playing', fen, colors: { a: 'w', b: 'b' } });
  });

  it('frees the seat of a player who leaves before the first move', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    match.leave('b');
    expect(match.join('c')).toBe(true);
    expect(match.state.colors).toEqual({ a: 'w', c: 'b' });
  });

  it('keeps a finished game finished after a reconnect', () => {
    const match = createMatch();
    match.join('a'); match.join('b');
    match.move('a', 'f2', 'f3'); match.move('b', 'e7', 'e5');
    match.move('a', 'g2', 'g4'); match.move('b', 'd8', 'h4');
    expect(match.state.status).toBe('checkmate');
    match.leave('a'); match.join('a');
    expect(match.state.status).toBe('checkmate');
  });

  it('refuses a second connection for a player who is still connected', () => {
    const match = createMatch();
    match.join('a');
    expect(match.join('a')).toBe(false);
  });
});
