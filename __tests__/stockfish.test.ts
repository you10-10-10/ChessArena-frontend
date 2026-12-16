import {
  BOT_PROFILES,
  getBotThinkingTimeMs,
  getBotUciSettings,
  parseUciOption,
} from '../src/lib/chess/botProfiles';
import {
  acquireDedicatedStockfishClient,
  StockfishClient,
  type StockfishWorkerFactory,
} from '../src/lib/chess/stockfishClient';
import { validateStockfishMove } from '../src/lib/chess/stockfishBot';

class FakeStockfishWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  commands: string[] = [];
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  postMessage(command: string): void {
    this.commands.push(command);
    if (command === 'uci') {
      queueMicrotask(() => {
        this.emit('option name UCI_LimitStrength type check default false');
        this.emit('option name UCI_Elo type spin default 1320 min 1320 max 3190');
        this.emit('option name Skill Level type spin default 20 min 0 max 20');
        this.emit('option name Hash type spin default 16 min 1 max 33554432');
        this.emit('option name MultiPV type spin default 1 min 1 max 500');
        this.emit('uciok');
      });
    } else if (command === 'isready') {
      queueMicrotask(() => this.emit('readyok'));
    } else if (command.startsWith('go ')) {
      this.searchTimer = setTimeout(() => {
        this.searchTimer = null;
        this.emit('info depth 10 multipv 1 score cp 24 pv e2e4');
        if (this.commands.includes('setoption name MultiPV value 2')) {
          this.emit('info depth 10 multipv 2 score cp 10 pv d2d4');
        }
        this.emit('bestmove e2e4');
      }, 10);
    } else if (command === 'stop') {
      if (this.searchTimer) clearTimeout(this.searchTimer);
      this.searchTimer = null;
      setTimeout(() => this.emit('bestmove (none)'), 10);
    }
  }

  terminate(): void {}

  private emit(line: string): void {
    this.onmessage?.(new MessageEvent('message', { data: line }));
  }
}

describe('Stockfish opponent configuration', () => {
  it('exposes exactly the nine requested rating tiers', () => {
    expect(BOT_PROFILES.map(({ elo }) => elo)).toEqual([
      400, 700, 1000, 1300, 1600, 1900, 2200, 2600, 3000,
    ]);
  });

  it('uses Skill Level for targets below Stockfish UCI_Elo minimum', () => {
    const option = parseUciOption('option name UCI_Elo type spin default 1320 min 1320 max 3190');
    expect(option).toEqual({ name: 'UCI_Elo', min: 1320, max: 3190 });
    expect(getBotUciSettings(BOT_PROFILES[0], [option!])).toEqual({
      limitStrength: false,
      elo: null,
      skillLevel: 0,
    });
  });

  it('applies Elo limiting for supported tiers and leaves the top tier unrestricted', () => {
    const options = [{ name: 'UCI_Elo', min: 1320, max: 3190 }];
    expect(getBotUciSettings(BOT_PROFILES[4], options)).toEqual({
      limitStrength: true,
      elo: 1600,
      skillLevel: 20,
    });
    expect(getBotUciSettings(BOT_PROFILES[8], options)).toEqual({
      limitStrength: false,
      elo: null,
      skillLevel: 20,
    });
  });

  it('uses progressively longer thinking budgets for slower formats', () => {
    expect(getBotThinkingTimeMs(BOT_PROFILES[8], 'bullet'))
      .toBeLessThan(getBotThinkingTimeMs(BOT_PROFILES[8], 'blitz'));
    expect(getBotThinkingTimeMs(BOT_PROFILES[8], 'rapid'))
      .toBeLessThan(getBotThinkingTimeMs(BOT_PROFILES[8], 'classical'));
  });

  it('waits for UCI readiness, configures Elo, and returns engine search output', async () => {
    const worker = new FakeStockfishWorker();
    const client = new StockfishClient(() => worker);
    await client.configure(BOT_PROFILES[4]);
    const result = await client.search(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      100,
    );

    expect(worker.commands).toContain('setoption name UCI_Elo value 1600');
    expect(worker.commands).toContain('setoption name UCI_LimitStrength value true');
    expect(worker.commands).toContain('go movetime 100');
    expect(result).toMatchObject({ bestMove: 'e2e4', scoreCp: 24, depth: 10 });
    expect(result?.principalVariation).toEqual(['e2e4']);
  });

  it('configures and returns two principal variations for review analysis', async () => {
    const worker = new FakeStockfishWorker();
    const client = new StockfishClient(() => worker);
    await client.configure(BOT_PROFILES[8], true, 2);
    const result = await client.search(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      100,
    );

    expect(worker.commands).toContain('setoption name MultiPV value 2');
    expect(result?.variations).toHaveLength(2);
    expect(result?.variations.map((variation) => variation.principalVariation[0]))
      .toEqual(['e2e4', 'd2d4']);
  });

  it('rejects illegal Stockfish moves instead of applying them', () => {
    const startingFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(validateStockfishMove(startingFen, 'w', 'e2e4')).toEqual({
      from: 'e2',
      to: 'e4',
      promotion: undefined,
    });
    expect(() => validateStockfishMove(startingFen, 'w', 'e2e5')).toThrow('illegal move');
  });

  it('cancels an active search without applying stale output', async () => {
    const worker = new FakeStockfishWorker();
    const client = new StockfishClient(() => worker);
    await client.configure(BOT_PROFILES[2]);
    const search = client.search(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      500,
    );
    for (let index = 0; index < 5 && !worker.commands.some((command) => command.startsWith('go ')); index += 1) {
      await Promise.resolve();
    }
    client.cancelSearch();

    await expect(search).resolves.toBeNull();
    expect(worker.commands).toContain('stop');
  });

  it('waits for the cancelled search to finish before accepting another search', async () => {
    const worker = new FakeStockfishWorker();
    const client = new StockfishClient(() => worker);
    await client.configure(BOT_PROFILES[2]);
    const cancelledSearch = client.search(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      500,
    );
    for (let index = 0; index < 5 && !worker.commands.some((command) => command.startsWith('go ')); index += 1) {
      await Promise.resolve();
    }

    client.cancelSearch();
    await expect(client.search(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      500,
    )).rejects.toThrow('already in progress');
    await expect(cancelledSearch).resolves.toBeNull();

    await expect(client.search(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      500,
    )).resolves.toMatchObject({ bestMove: 'e2e4' });
  });

  it('reuses the dedicated analysis worker between runs', async () => {
    const worker = new FakeStockfishWorker();
    let workerCreations = 0;
    const workerFactory: StockfishWorkerFactory = () => {
      workerCreations += 1;
      return worker;
    };
    const originalFetch = globalThis.fetch;
    let responseRead = false;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => '1' },
      body: {
        getReader: () => ({
          read: async () => {
            if (responseRead) return { done: true, value: undefined };
            responseRead = true;
            return { done: false, value: new Uint8Array([1]) };
          },
          releaseLock: jest.fn(),
        }),
      },
    });
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      writable: true,
      value: fetchMock,
    });

    try {
      const firstLease = await acquireDedicatedStockfishClient(undefined, undefined, workerFactory);
      firstLease.release();
      const secondLease = await acquireDedicatedStockfishClient(undefined, undefined, workerFactory);

      expect(secondLease.client).toBe(firstLease.client);
      expect(workerCreations).toBe(1);
      secondLease.release(true);
    } finally {
      if (originalFetch) {
        Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: originalFetch });
      } else {
        Reflect.deleteProperty(globalThis, 'fetch');
      }
    }
  });

  it('cancels engine startup while the WASM asset is being downloaded', async () => {
    let cancelled = false;
    let workerCreations = 0;
    const workerFactory: StockfishWorkerFactory = () => {
      workerCreations += 1;
      return new FakeStockfishWorker();
    };
    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        });
      }),
    );
    Object.defineProperty(globalThis, 'fetch', {
      configurable: true,
      writable: true,
      value: fetchMock,
    });

    try {
      const acquisition = acquireDedicatedStockfishClient(
        undefined,
        () => cancelled,
        workerFactory,
      );
      setTimeout(() => { cancelled = true; }, 5);
      await expect(acquisition).rejects.toThrow('Analysis was cancelled.');
      expect(workerCreations).toBe(0);
    } finally {
      if (originalFetch) {
        Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: originalFetch });
      } else {
        Reflect.deleteProperty(globalThis, 'fetch');
      }
    }
  });
});
