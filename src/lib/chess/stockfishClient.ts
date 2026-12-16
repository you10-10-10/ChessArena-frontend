import {
  getBotUciSettings,
  parseUciOption,
  type BotProfile,
  type UciOption,
} from '@/lib/chess/botProfiles';

const ENGINE_WASM_URL = '/stockfish/stockfish-19-single.wasm';
const ENGINE_WORKER_URL = '/stockfish/stockfish-19-single.js';
const INITIALIZATION_TIMEOUT_MS = 30_000;
const DEDICATED_WORKER_IDLE_TIMEOUT_MS = 60_000;

export interface StockfishProgress {
  loadedBytes: number;
  totalBytes: number | null;
  phase: 'download' | 'engine';
}

export interface StockfishSearchResult {
  bestMove: string;
  scoreCp: number;
  mateIn: number | null;
  depth: number;
  principalVariation: string[];
  variations: StockfishVariation[];
}

export interface StockfishVariation {
  scoreCp: number;
  mateIn: number | null;
  depth: number;
  principalVariation: string[];
}

interface StockfishWorker {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: string): void;
  terminate(): void;
}

export type StockfishWorkerFactory = () => StockfishWorker;

interface UciWaiter {
  matches: (line: string) => boolean;
  resolve: (line: string) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

interface PendingSearch {
  resolve: (result: StockfishSearchResult | null) => void;
  reject: (error: Error) => void;
  variations: Map<number, StockfishVariation>;
  cancelled: boolean;
}

async function preloadEngineWasm(
  onProgress?: (progress: StockfishProgress) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(ENGINE_WASM_URL, { cache: 'force-cache', signal });
  if (!response.ok) {
    throw new Error(`Stockfish engine download failed (HTTP ${response.status}).`);
  }
  if (!response.body) {
    throw new Error('This browser cannot stream the Stockfish engine download.');
  }

  const totalBytes = Number(response.headers.get('content-length')) || null;
  const reader = response.body.getReader();
  let loadedBytes = 0;
  onProgress?.({ loadedBytes, totalBytes, phase: 'download' });
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      loadedBytes += value.byteLength;
      onProgress?.({ loadedBytes, totalBytes, phase: 'download' });
    }
  } finally {
    reader.releaseLock();
  }
}

export class StockfishClient {
  private readonly worker: StockfishWorker;
  private readonly waiters = new Set<UciWaiter>();
  private readonly options = new Map<string, UciOption>();
  private pendingSearch: PendingSearch | null = null;
  private initialized: Promise<void> | null = null;
  private configuredKey: string | null = null;
  private failed = false;

  constructor(workerFactory: StockfishWorkerFactory = () => new Worker(ENGINE_WORKER_URL)) {
    this.worker = workerFactory();
    this.worker.onmessage = (event) => this.handleLine(String(event.data));
    this.worker.onerror = (event) => this.fail(new Error(event.message || 'Stockfish worker failed.'));
  }

  async initialize(): Promise<void> {
    if (this.initialized) return this.initialized;

    this.initialized = (async () => {
      const uciReady = this.waitForLine((line) => line === 'uciok');
      this.worker.postMessage('uci');
      await uciReady;

      const engineReady = this.waitForLine((line) => line === 'readyok');
      this.worker.postMessage('isready');
      await engineReady;
    })().catch((error: unknown) => {
      this.initialized = null;
      throw error;
    });

    return this.initialized;
  }

  get isFailed(): boolean {
    return this.failed;
  }

  async configure(
    profile: BotProfile,
    fullStrength = false,
    multiPv = 1,
  ): Promise<void> {
    await this.initialize();
    const requestedMultiPv = Math.max(1, Math.min(3, Math.round(multiPv)));
    const settings = getBotUciSettings(profile, [...this.options.values()]);
    const key = fullStrength
      ? `analysis-full-strength:${requestedMultiPv}`
      : `${profile.id}:${settings.limitStrength}:${settings.elo}:${settings.skillLevel}:${requestedMultiPv}`;
    if (this.configuredKey === key) return;

    const canSet = (name: string) => this.options.has(name);
    if (canSet('UCI_LimitStrength')) {
      this.worker.postMessage(`setoption name UCI_LimitStrength value ${fullStrength ? 'false' : settings.limitStrength ? 'true' : 'false'}`);
    }
    if (!fullStrength && settings.elo !== null && canSet('UCI_Elo')) {
      this.worker.postMessage(`setoption name UCI_Elo value ${settings.elo}`);
    }
    if (canSet('Skill Level')) {
      this.worker.postMessage(`setoption name Skill Level value ${fullStrength ? 20 : settings.skillLevel}`);
    }
    if (canSet('MultiPV')) {
      this.worker.postMessage(`setoption name MultiPV value ${requestedMultiPv}`);
    }
    if (canSet('Hash')) {
      this.worker.postMessage('setoption name Hash value 64');
    }

    const ready = this.waitForLine((line) => line === 'readyok');
    this.worker.postMessage('isready');
    await ready;
    this.configuredKey = key;
  }

  async search(
    fen: string,
    moveTimeMs: number,
    isCancelled: () => boolean = () => false,
    moveHistory: readonly string[] = [],
  ): Promise<StockfishSearchResult | null> {
    await this.initialize();
    if (this.pendingSearch) {
      throw new Error('A Stockfish search is already in progress.');
    }

    return new Promise<StockfishSearchResult | null>((resolve, reject) => {
      const pending: PendingSearch = {
        resolve,
        reject,
        variations: new Map(),
        cancelled: false,
      };
      this.pendingSearch = pending;
      const cancellationPoll = setInterval(() => {
        if (!pending.cancelled && isCancelled()) {
          pending.cancelled = true;
          this.worker.postMessage('stop');
        }
      }, 50);
      const timeout = setTimeout(() => {
        this.worker.postMessage('stop');
        this.finishSearch(new Error('Stockfish search timed out.'));
      }, Math.max(15_000, moveTimeMs * 10));

      const finish = (result: StockfishSearchResult | null) => {
        clearInterval(cancellationPoll);
        clearTimeout(timeout);
        resolve(result);
      };
      pending.resolve = finish;
      pending.reject = (error) => {
        clearInterval(cancellationPoll);
        clearTimeout(timeout);
        reject(error);
      };

      this.worker.postMessage(moveHistory.length > 0
        ? `position startpos moves ${moveHistory.join(' ')}`
        : `position fen ${fen}`);
      this.worker.postMessage(`go movetime ${Math.max(50, Math.round(moveTimeMs))}`);
    });
  }

  cancelSearch(): void {
    if (!this.pendingSearch || this.pendingSearch.cancelled) return;
    this.pendingSearch.cancelled = true;
    this.worker.postMessage('stop');
  }

  terminate(): void {
    this.worker.terminate();
    this.fail(new Error('Stockfish worker terminated.'));
  }

  private waitForLine(matches: (line: string) => boolean): Promise<string> {
    return new Promise((resolve, reject) => {
      const waiter: UciWaiter = {
        matches,
        resolve,
        reject,
        timeout: setTimeout(() => {
          this.waiters.delete(waiter);
          reject(new Error('Stockfish did not respond to the UCI initialization command.'));
        }, INITIALIZATION_TIMEOUT_MS),
      };
      this.waiters.add(waiter);
    });
  }

  private handleLine(line: string): void {
    const option = parseUciOption(line);
    if (option) this.options.set(option.name, option);

    for (const waiter of [...this.waiters]) {
      if (waiter.matches(line)) {
        clearTimeout(waiter.timeout);
        this.waiters.delete(waiter);
        waiter.resolve(line);
      }
    }

    const pending = this.pendingSearch;
    if (!pending) return;
    const bestMove = /^bestmove (\S+)/.exec(line);
    if (bestMove) {
      const variations = [...pending.variations.entries()]
        .sort(([left], [right]) => left - right)
        .map(([, variation]) => ({
          ...variation,
          principalVariation: [...variation.principalVariation],
        }));
      const primary = variations[0] ?? {
        scoreCp: 0,
        mateIn: null,
        depth: 0,
        principalVariation: [],
      };
      const result = pending.cancelled || bestMove[1] === '(none)'
        ? null
        : {
            bestMove: bestMove[1],
            ...primary,
            principalVariation: [...primary.principalVariation],
            variations,
          };
      this.finishSearch(undefined, result);
      return;
    }
    if (!line.startsWith('info depth ')) return;

    const depth = /\bdepth (\d+)\b/.exec(line);
    const multiPv = /\bmultipv (\d+)\b/.exec(line);
    const variationIndex = multiPv ? Number(multiPv[1]) : 1;
    const previous = pending.variations.get(variationIndex) ?? {
      scoreCp: 0,
      mateIn: null,
      depth: 0,
      principalVariation: [],
    };
    const currentDepth = depth ? Number(depth[1]) : previous.depth;
    if (currentDepth < previous.depth) return;

    const centipawns = /\bscore cp (-?\d+)\b/.exec(line);
    const mate = /\bscore mate (-?\d+)\b/.exec(line);
    const mateIn = mate ? Number(mate[1]) : null;
    const scoreCp = centipawns
      ? Number(centipawns[1])
      : mateIn !== null
        ? mateIn >= 0
          ? 10_000 - Math.abs(mateIn)
          : -10_000 + Math.abs(mateIn)
        : previous.scoreCp;
    const pv = /\b pv (.+)$/.exec(line);
    pending.variations.set(variationIndex, {
      scoreCp,
      mateIn: centipawns ? null : mateIn ?? previous.mateIn,
      depth: currentDepth,
      principalVariation: pv
        ? pv[1].trim().split(/\s+/).slice(0, 12)
        : previous.principalVariation,
    });
  }

  private finishSearch(
    error?: Error,
    result: StockfishSearchResult | null = null,
  ): void {
    const pending = this.pendingSearch;
    if (!pending) return;
    this.pendingSearch = null;
    if (error) pending.reject(error);
    else pending.resolve(result);
  }

  private fail(error: Error): void {
    this.failed = true;
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timeout);
      waiter.reject(error);
    }
    this.waiters.clear();
    this.finishSearch(error);
  }
}

let sharedClientPromise: Promise<StockfishClient> | null = null;
let dedicatedClientPromise: Promise<StockfishClient> | null = null;
let dedicatedClient: StockfishClient | null = null;
let dedicatedClientInUse = false;
let dedicatedClientIdleTimeout: ReturnType<typeof setTimeout> | null = null;

export async function getStockfishClient(
  onProgress?: (progress: StockfishProgress) => void,
): Promise<StockfishClient> {
  if (typeof window === 'undefined') {
    throw new Error('Stockfish is only available in a browser.');
  }
  if (!sharedClientPromise) {
    sharedClientPromise = (async () => {
      await preloadEngineWasm(onProgress);
      onProgress?.({ loadedBytes: 0, totalBytes: null, phase: 'engine' });
      const client = new StockfishClient();
      await client.initialize();
      return client;
    })().catch((error: unknown) => {
      sharedClientPromise = null;
      throw error;
    });
  }
  return sharedClientPromise;
}

export interface DedicatedStockfishLease {
  client: StockfishClient;
  release: (discard?: boolean) => void;
}

export async function acquireDedicatedStockfishClient(
  onProgress?: (progress: StockfishProgress) => void,
  isCancelled: () => boolean = () => false,
  workerFactory: StockfishWorkerFactory = () => new Worker(ENGINE_WORKER_URL),
): Promise<DedicatedStockfishLease> {
  if (typeof window === 'undefined') {
    throw new Error('Stockfish analysis is only available in a browser.');
  }
  if (dedicatedClientInUse) {
    throw new Error('A game analysis is already using the analysis engine.');
  }

  dedicatedClientInUse = true;
  if (dedicatedClientIdleTimeout) {
    clearTimeout(dedicatedClientIdleTimeout);
    dedicatedClientIdleTimeout = null;
  }
  if (dedicatedClient?.isFailed) {
    dedicatedClient = null;
    dedicatedClientPromise = null;
  }

  const controller = new AbortController();
  let initializingClient: StockfishClient | null = null;
  const cancellationPoll = setInterval(() => {
    if (!isCancelled()) return;
    controller.abort();
    if (initializingClient) {
      const client = initializingClient;
      initializingClient = null;
      client.terminate();
    }
  }, 50);

  try {
    if (!dedicatedClientPromise) {
      dedicatedClientPromise = (async () => {
        await preloadEngineWasm(onProgress, controller.signal);
        if (isCancelled()) throw new Error('Analysis was cancelled.');
        onProgress?.({ loadedBytes: 0, totalBytes: null, phase: 'engine' });
        const client = new StockfishClient(workerFactory);
        initializingClient = client;
        try {
          await client.initialize();
          if (isCancelled()) throw new Error('Analysis was cancelled.');
          dedicatedClient = client;
          initializingClient = null;
          return client;
        } catch (error) {
          if (initializingClient) {
            initializingClient = null;
            client.terminate();
          }
          throw error;
        }
      })().catch((error: unknown) => {
        dedicatedClientPromise = null;
        dedicatedClient = null;
        if (isCancelled()) throw new Error('Analysis was cancelled.');
        throw error;
      });
    }

    const client = await dedicatedClientPromise;
    let released = false;
    return {
      client,
      release: (discard = false) => {
        if (released) return;
        released = true;
        if (dedicatedClient !== client) return;

        dedicatedClientInUse = false;
        if (discard) {
          if (dedicatedClientIdleTimeout) clearTimeout(dedicatedClientIdleTimeout);
          dedicatedClientIdleTimeout = null;
          dedicatedClient = null;
          dedicatedClientPromise = null;
          client.terminate();
          return;
        }

        dedicatedClientIdleTimeout = setTimeout(() => {
          if (dedicatedClient !== client || dedicatedClientInUse) return;
          dedicatedClient = null;
          dedicatedClientPromise = null;
          dedicatedClientIdleTimeout = null;
          client.terminate();
        }, DEDICATED_WORKER_IDLE_TIMEOUT_MS);
      },
    };
  } catch (error) {
    dedicatedClientInUse = false;
    throw error;
  } finally {
    clearInterval(cancellationPoll);
  }
}
