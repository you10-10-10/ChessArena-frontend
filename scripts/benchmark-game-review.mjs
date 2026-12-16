import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { Chess } from 'chess.js';

const require = createRequire(import.meta.url);
const stockfish = require('stockfish');

const benchmarks = [
  { name: 'opening', pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7' },
  { name: 'hanging-piece', pgn: '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5 4. d4 Nf6 5. Nf3' },
  { name: 'tactical-win', pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#' },
  { name: 'missed-win', pgn: '1. f3 e5 2. g4 Qh4#' },
  { name: 'defensive-line', pgn: '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 7. Bh4 b6' },
  { name: 'endgame', pgn: '1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. d4 d5 6. Bd3 Nc6 7. O-O Be7 8. Re1' },
  { name: 'checkmate-sequence', pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#' },
  { name: 'draw-repetition', pgn: '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8' },
];

function createEngine() {
  const executable = stockfish.findEngine('single');
  const child = spawn(process.execPath, [executable], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buffer = '';
  let pending = null;
  let readyResolve = null;
  let readyReject = null;
  let ready = new Promise((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  let stderr = '';

  const write = (command) => child.stdin.write(`${command}\n`);

  const handleLine = (line) => {
    if (line === 'uciok') {
      write('isready');
      return;
    }
    if (line === 'readyok' && readyResolve) {
      readyResolve();
      readyResolve = null;
      return;
    }
    if (!pending) return;
    if (line.startsWith('info ') && pending) {
      const depth = /\bdepth (\d+)\b/.exec(line);
      const cp = /\bscore cp (-?\d+)\b/.exec(line);
      const mate = /\bscore mate (-?\d+)\b/.exec(line);
      const pv = /\b pv (.+)$/.exec(line);
      if (depth) pending.depth = Number(depth[1]);
      if (cp) pending.scoreCp = Number(cp[1]);
      if (mate) pending.mate = Number(mate[1]);
      if (pv) pending.pv = pv[1].trim().split(/\s+/).slice(0, 12);
    }
    if (line.startsWith('bestmove ')) {
      const search = pending;
      pending = null;
      clearTimeout(search.timeout);
      const bestMove = /^bestmove (\S+)/.exec(line)?.[1];
      search.resolve({
        bestMove: bestMove && bestMove !== '(none)' ? bestMove : null,
        depth: search.depth,
        scoreCp: search.scoreCp,
        mate: search.mate,
        pv: search.pv,
      });
    }
  };

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    lines.forEach((line) => handleLine(line.trim()));
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr = `${stderr}${chunk}`.slice(-2000);
  });
  child.on('error', (error) => readyReject?.(error));

  write('uci');

  return {
    async initialize() {
      await ready;
      write('ucinewgame');
      write('isready');
    },
    search(fen, moveTimeMs) {
      if (pending) throw new Error('Stockfish benchmark search already active.');
      return new Promise((resolve, reject) => {
        const search = {
          depth: 0,
          scoreCp: null,
          mate: null,
          pv: [],
          resolve,
          reject,
          timeout: setTimeout(() => {
            reject(new Error('Stockfish benchmark search timed out.'));
            write('stop');
          }, 15000),
        };
        pending = search;
        write(`position fen ${fen}`);
        write(`go movetime ${moveTimeMs}`);
      });
    },
    cancel() {
      if (!pending) return Promise.resolve(0);
      const started = process.hrtime.bigint();
      return new Promise((resolve) => {
        const poll = setInterval(() => {
          if (!pending) {
            clearInterval(poll);
            resolve(Number(process.hrtime.bigint() - started) / 1e6);
          }
        }, 1);
        write('stop');
      });
    },
    close() {
      write('quit');
      child.kill();
    },
  };
}

function replayPositions(pgn) {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (error) {
    throw new Error(`Invalid benchmark PGN: ${pgn}`);
  }
  const moves = chess.history({ verbose: true });
  if (moves.length === 0) throw new Error(`Invalid benchmark PGN: ${pgn}`);

  const replay = new Chess();
  const positions = [];
  for (const move of moves) {
    const position = {
      fen: replay.fen(),
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ''}`,
    };
    positions.push(position);
    const played = replay.move(move.san);
    if (!played) throw new Error(`Benchmark PGN replay failed: ${pgn}`);
    position.afterFen = replay.fen();
    position.isTerminal = replay.isGameOver();
  }
  return positions;
}

async function main() {
  const engine = createEngine();
  const initStarted = process.hrtime.bigint();
  await engine.initialize();
  const initMs = Number(process.hrtime.bigint() - initStarted) / 1e6;
  const results = [];
  let totalCpuBefore = process.cpuUsage();
  const rssBefore = process.memoryUsage().rss;

  for (const mode of [
    { name: 'quick', moveTimeMs: 300 },
    { name: 'deep', moveTimeMs: 900 },
  ]) {
    const modeResults = [];
    for (const benchmark of benchmarks) {
      let positions;
      try {
        positions = replayPositions(benchmark.pgn);
      } catch (error) {
        modeResults.push({ name: benchmark.name, error: error instanceof Error ? error.message : String(error) });
        continue;
      }

      const timings = [];
      const gameStartedAt = process.hrtime.bigint();
      let firstPlyMs = null;
      let searchCount = 0;
      let mateOrCpChanges = 0;
      let unresolved = 0;
      let firstResult = null;
      let lastResult = null;
      for (const position of positions) {
        const plyStarted = process.hrtime.bigint();
        const before = await engine.search(position.fen, mode.moveTimeMs);
        const beforeMs = Number(process.hrtime.bigint() - plyStarted) / 1e6;
        timings.push(beforeMs);
        searchCount += 1;
        if (!before.bestMove) unresolved += 1;
        if (before.mate !== null || before.scoreCp !== null) mateOrCpChanges += 1;
        if (!firstResult) firstResult = before;
        lastResult = before;

        if (!position.isTerminal) {
          const afterStarted = process.hrtime.bigint();
          const after = await engine.search(position.afterFen, mode.moveTimeMs);
          const afterMs = Number(process.hrtime.bigint() - afterStarted) / 1e6;
          timings.push(afterMs);
          searchCount += 1;
          if (!after.bestMove) unresolved += 1;
          if (after.mate !== null || after.scoreCp !== null) mateOrCpChanges += 1;
        }

        if (firstPlyMs === null) {
          firstPlyMs = Number(process.hrtime.bigint() - plyStarted) / 1e6;
        }
      }
      modeResults.push({
        name: benchmark.name,
        moves: positions.length,
        searches: searchCount,
        firstPlyMs,
        fullReviewMs: Number(process.hrtime.bigint() - gameStartedAt) / 1e6,
        averageSearchMs: timings.reduce((sum, value) => sum + value, 0) / timings.length,
        maxMs: Math.max(...timings),
        unresolved,
        evaluated: mateOrCpChanges,
        firstBestMove: firstResult?.bestMove ?? null,
        firstScoreCp: firstResult?.scoreCp ?? null,
        firstMate: firstResult?.mate ?? null,
        firstPv: firstResult?.pv ?? [],
        lastBestMove: lastResult?.bestMove ?? null,
      });
    }
    results.push({ mode: mode.name, benchmarks: modeResults });
  }

  const cancellationSearch = engine.search(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    10000,
  );
  await new Promise((resolve) => setTimeout(resolve, 50));
  const cancellation = await engine.cancel();
  await cancellationSearch.catch(() => null);
  const cpu = process.cpuUsage(totalCpuBefore);
  const rssAfter = process.memoryUsage().rss;
  const quick = results.find((item) => item.mode === 'quick')?.benchmarks ?? [];
  const deep = results.find((item) => item.mode === 'deep')?.benchmarks ?? [];
  const quickVsDeep = deep.map((deepBenchmark) => {
    const quickBenchmark = quick.find((item) => item.name === deepBenchmark.name);
    return {
      name: deepBenchmark.name,
      firstBestMoveChanged:
        quickBenchmark?.firstBestMove !== deepBenchmark.firstBestMove,
      lastBestMoveChanged:
        quickBenchmark?.lastBestMove !== deepBenchmark.lastBestMove,
      quickBest: quickBenchmark?.firstBestMove ?? null,
      deepBest: deepBenchmark.firstBestMove,
    };
  });

  engine.close();
  console.log(JSON.stringify({
    engine: 'Stockfish 19 single',
    initializationBenchmarkMs: initMs,
    cancellationAfterBestmoveFallbackMs: cancellation,
    processCpuUserMs: cpu.user / 1000,
    processCpuSystemMs: cpu.system / 1000,
    rssDeltaBytes: rssAfter - rssBefore,
    results,
    quickVsDeep,
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
