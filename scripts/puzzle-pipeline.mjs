import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { spawn } from 'node:child_process';
import { PassThrough, Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createZstdDecompress } from 'node:zlib';
import { Chess, validateFen } from 'chess.js';

const require = createRequire(import.meta.url);
const stockfish = require('stockfish');

const DATASET_URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const SOURCE_NAME = 'lichess-puzzle-database';
const SOURCE_LICENSE = 'CC0-1.0';
const CATALOG_ID = 'verified_lichess_100_v1';
const ENGINE_DEPTH = 16;
const SAMPLE_SIZE_PER_DIFFICULTY = 1000;
const PUZZLES_PER_DIFFICULTY = 25;

const DIFFICULTIES = [
  { name: 'Easy', minimum: 600, maximum: 1200, seed: 0x19a2d31 },
  { name: 'Medium', minimum: 1200, maximum: 1600, seed: 0x39b4e17 },
  { name: 'Hard', minimum: 1600, maximum: 2000, seed: 0x58c6f29 },
  { name: 'Expert', minimum: 2000, maximum: 3001, seed: 0x77d803b },
];

const TACTICAL_THEMES = [
  'mate',
  'mateIn2',
  'mateIn3',
  'mateIn4',
  'mateIn5',
  'mateIn6',
  'mateIn7',
  'mateIn8',
  'backRankMate',
  'smotheredMate',
  'fork',
  'pin',
  'skewer',
  'discoveredAttack',
  'doubleCheck',
  'deflection',
  'attraction',
  'sacrifice',
  'hangingPiece',
  'interference',
  'trappedPiece',
  'xRayAttack',
  'clearance',
  'quietMove',
  'capturingDefender',
  'exposedKing',
  'promotion',
  'underpromotion',
  'enPassant',
  'defensiveMove',
  'zugzwang',
];

const DEFAULT_OUTPUTS = {
  input: 'src/data/verified-puzzles.json',
  report: 'docs/architecture/puzzle-validation-report.md',
  sql: 'sql/verified_puzzles_seed.sql',
};

function parseArguments(argv) {
  const [command = 'validate', ...args] = argv;
  const options = { command };
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${key}`);
    options[key.slice(2)] = value;
    index += 1;
  }
  return options;
}

function createHashingTransform() {
  const digest = createHash('sha256');
  let sha256 = null;
  const stream = new Transform({
    transform(chunk, _encoding, callback) {
      digest.update(chunk);
      callback(null, chunk);
    },
    flush(callback) {
      sha256 = digest.digest('hex');
      callback();
    },
  });
  return { stream, getSha256: () => sha256 };
}

function stripLichessZstdChunkHeaders() {
  let buffer = Buffer.alloc(0);
  let frameBytesRemaining = null;
  return new Transform({
    transform(chunk, _encoding, callback) {
      buffer = Buffer.concat([buffer, chunk]);
      const output = [];

      while (true) {
        if (frameBytesRemaining === null) {
          if (buffer.length < 12) break;

          const magic = buffer.readUInt32LE(0);
          const headerLength = buffer.readUInt32LE(4);
          if (magic !== 0x184d2a50 || headerLength !== 4) {
            callback(new Error('Puzzle dataset contains an invalid Zstandard chunk header.'));
            return;
          }

          frameBytesRemaining = buffer.readUInt32LE(8);
          if (frameBytesRemaining < 4) {
            callback(new Error('Puzzle dataset contains an empty or truncated Zstandard frame.'));
            return;
          }
          buffer = buffer.subarray(12);
        }

        if (buffer.length === 0) break;
        const outputLength = Math.min(buffer.length, frameBytesRemaining);
        output.push(buffer.subarray(0, outputLength));
        buffer = buffer.subarray(outputLength);
        frameBytesRemaining -= outputLength;
        if (frameBytesRemaining === 0) frameBytesRemaining = null;
      }

      callback(null, Buffer.concat(output));
    },
    flush(callback) {
      if (buffer.length > 0 || frameBytesRemaining !== null) {
        callback(new Error('Puzzle dataset ends inside a Zstandard chunk header or frame.'));
        return;
      }
      callback();
    },
  });
}

async function openSource(source) {
  const isRemote = /^https?:\/\//i.test(source);
  const compressed = /\.zst(?:$|\?)/i.test(source);
  let input;
  const metadata = { url: isRemote ? source : null, etag: null, lastModified: null };

  if (isRemote) {
    const response = await fetch(source, { signal: AbortSignal.timeout(15 * 60 * 1000) });
    if (!response.ok || !response.body) {
      throw new Error(`Puzzle dataset download failed with HTTP ${response.status}.`);
    }
    metadata.etag = response.headers.get('etag');
    metadata.lastModified = response.headers.get('last-modified');
    input = Readable.fromWeb(response.body);
  } else {
    input = createReadStream(resolve(source));
    metadata.url = `file:${resolve(source)}`;
    metadata.lastModified = (await stat(resolve(source))).mtime.toISOString();
  }

  const hashing = createHashingTransform();
  const output = new PassThrough();
  const streams = [input, hashing.stream];
  if (compressed) {
    if (typeof createZstdDecompress !== 'function') {
      throw new Error('Zstandard decompression requires Node.js 22.15 or newer.');
    }
    streams.push(stripLichessZstdChunkHeaders(), createZstdDecompress());
  }
  streams.push(output);

  const completion = pipeline(...streams);
  return { stream: output, metadata, getSha256: hashing.getSha256, completion };
}

function parseCsvRow(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted) {
      if (character === '"' && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      fields.push(field);
      field = '';
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error('The puzzle CSV contains an unterminated quoted field.');
  fields.push(field);
  return fields;
}

function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function getDifficulty(rating) {
  return DIFFICULTIES.find(({ minimum, maximum }) => rating >= minimum && rating < maximum) ?? null;
}

function addToReservoir(reservoir, row) {
  reservoir.count += 1;
  if (reservoir.rows.length < SAMPLE_SIZE_PER_DIFFICULTY) {
    reservoir.rows.push(row);
    return;
  }
  const index = Math.floor(reservoir.random() * reservoir.count);
  if (index < SAMPLE_SIZE_PER_DIFFICULTY) reservoir.rows[index] = row;
}

function sourceRowsToCandidate(row) {
  if (!row.PuzzleId || !row.FEN || !row.Moves || !row.GameUrl || !row.Themes) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(row.PuzzleId)) return null;

  const rating = Number(row.Rating);
  const popularity = Number(row.Popularity);
  const plays = Number(row.NbPlays);
  const deviation = Number(row.RatingDeviation);
  const themes = row.Themes.trim().split(/\s+/).filter(Boolean);
  const sourceMoves = row.Moves.trim().split(/\s+/).filter(Boolean);
  const gameUrl = validLichessGameUrl(row.GameUrl);
  const difficulty = getDifficulty(rating);

  if (
    !difficulty ||
    !Number.isInteger(popularity) ||
    popularity < 80 ||
    !Number.isInteger(plays) ||
    plays < 100 ||
    !Number.isInteger(deviation) ||
    deviation > 200 ||
    !gameUrl ||
    themes.length === 0 ||
    themes.includes('mateIn1') ||
    !themes.some((theme) => TACTICAL_THEMES.includes(theme)) ||
    sourceMoves.length < 2 ||
    sourceMoves.length > 17
  ) {
    return null;
  }

  return {
    sourceId: row.PuzzleId,
    sourceFen: row.FEN,
    sourceMoves,
    rating,
    popularity,
    plays,
    deviation,
    themes: [...new Set(themes)].sort(),
    gameUrl,
    difficulty: difficulty.name,
    rank: hashRank(row.PuzzleId),
  };
}

function validLichessGameUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'lichess.org' ? url.toString() : null;
  } catch {
    return null;
  }
}

function hashRank(value) {
  return createHash('sha256').update(value).digest('hex');
}

function uuidV5(name) {
  const namespace = Buffer.from('6ba7b8109dad11d180b400c04fd430c8', 'hex');
  const hash = createHash('sha1').update(namespace).update(name).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const value = hash.subarray(0, 16).toString('hex');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function uciToMove(chess, uci) {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(uci);
  if (!match) throw new Error(`Invalid UCI move: ${uci}`);
  const move = chess.move({
    from: match[1].toLowerCase(),
    to: match[2].toLowerCase(),
    ...(match[3] ? { promotion: match[3].toLowerCase() } : {}),
  });
  if (!move) throw new Error(`Illegal UCI move: ${uci}`);
  return move;
}

function puzzlePositionIdentity(fen) {
  return fen.split(/\s+/).slice(0, 4).join(' ');
}

function formatTheme(theme) {
  return theme
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/([0-9])([a-z])/gi, '$1 $2')
    .toLowerCase();
}

function primaryTheme(themes) {
  return TACTICAL_THEMES.find((theme) => themes.includes(theme)) ?? 'tactics';
}

function sourceExplanation(themes, moves) {
  const readableThemes = themes
    .filter((theme) => TACTICAL_THEMES.includes(theme))
    .map(formatTheme);
  const labels = readableThemes.length ? readableThemes.join(', ') : 'tactics';
  return `The source classifies this position with the theme${readableThemes.length === 1 ? '' : 's'} ${labels}. Its principal line is ${moves.join(' ')}. The Lichess puzzle dataset states that solver moves are only-moves; mate-in-one puzzles, which may have multiple accepted solutions, are excluded from this catalog.`;
}

function prepareCandidate(candidate) {
  const fenStatus = validateFen(candidate.sourceFen);
  if (!fenStatus.ok) throw new Error(`Invalid source FEN: ${fenStatus.error ?? 'unknown FEN error'}`);

  const prePuzzle = new Chess(candidate.sourceFen);
  if (prePuzzle.isGameOver()) throw new Error('Source position is already terminal.');
  uciToMove(prePuzzle, candidate.sourceMoves[0]);
  const puzzleFen = prePuzzle.fen();
  if (prePuzzle.isGameOver()) throw new Error('Puzzle position is already terminal.');

  const solutionBoard = new Chess(puzzleFen);
  const solutionMoves = [];
  const solutionUci = candidate.sourceMoves.slice(1);
  for (const uci of solutionUci) {
    if (solutionBoard.isGameOver()) throw new Error('The solution continues after a terminal position.');
    solutionMoves.push(uciToMove(solutionBoard, uci).san);
  }
  if (!solutionMoves.length) throw new Error('Puzzle solution is empty.');

  const isMateTheme = candidate.themes.some((theme) => /^mate(?:In[2-8])?$/.test(theme));
  if (isMateTheme && !solutionBoard.isCheckmate()) {
    throw new Error('Mate-tagged solution does not end in checkmate.');
  }

  const sourceUrl = `https://lichess.org/training/${encodeURIComponent(candidate.sourceId)}`;
  const record = {
    id: uuidV5(`${SOURCE_NAME}:${candidate.sourceId}`),
    fen: puzzleFen,
    solution_moves: solutionMoves,
    solution_uci: solutionUci,
    rating: candidate.rating,
    category: isMateTheme ? 'Checkmate' : 'Tactical',
    difficulty: candidate.difficulty,
    themes: candidate.themes,
    explanation: sourceExplanation(candidate.themes, solutionMoves),
    source: SOURCE_NAME,
    source_id: candidate.sourceId,
    source_url: sourceUrl,
    source_game_url: candidate.gameUrl,
    source_license: SOURCE_LICENSE,
    attribution: `Lichess open puzzle database, puzzle ${candidate.sourceId} (CC0 1.0)`,
    is_verified: true,
    is_active: true,
    engine_verification: null,
    selectionRank: candidate.rank,
    positionIdentity: puzzlePositionIdentity(puzzleFen),
    primaryTheme: primaryTheme(candidate.themes),
    popularity: candidate.popularity,
    plays: candidate.plays,
    rating_deviation: candidate.deviation,
  };

  const validation = validatePuzzleRecord(record, false);
  if (validation.length) throw new Error(validation.join(' '));
  return record;
}

function validatePuzzleRecord(record, requireEngine = true) {
  const errors = [];
  if (typeof record.fen !== 'string' || !validateFen(record.fen).ok) {
    errors.push('FEN is invalid.');
    return errors;
  }

  let board;
  try {
    board = new Chess(record.fen);
  } catch (error) {
    errors.push(`Position is illegal: ${error instanceof Error ? error.message : String(error)}`);
    return errors;
  }

  if (board.isGameOver()) errors.push('Puzzle position is already terminal.');
  if (!Array.isArray(record.solution_moves) || record.solution_moves.length === 0) {
    errors.push('Solution is empty.');
    return errors;
  }
  if (
    !Array.isArray(record.solution_uci) ||
    record.solution_uci.length !== record.solution_moves.length
  ) {
    errors.push('UCI and SAN solution lengths differ.');
    return errors;
  }

  try {
    for (let index = 0; index < record.solution_uci.length; index += 1) {
      if (board.isGameOver()) {
        errors.push('Solution continues after the game ends.');
        break;
      }
      const move = uciToMove(board, record.solution_uci[index]);
      if (move.san !== record.solution_moves[index]) {
        errors.push(`SAN does not match UCI at ply ${index + 1}.`);
      }
    }
  } catch (error) {
    errors.push(`Solution contains an illegal move: ${error instanceof Error ? error.message : String(error)}`);
  }

  const hasMateTheme = Array.isArray(record.themes)
    && record.themes.some((theme) => /^mate(?:In[2-8])?$/.test(theme));
  if (hasMateTheme && !board.isCheckmate()) errors.push('Mate theme does not end in checkmate.');
  if (!record.is_verified || !record.is_active) errors.push('Puzzle is not active and verified.');
  if (!record.source_id || !record.source_url || !record.source_game_url || !record.attribution) {
    errors.push('Puzzle attribution is incomplete.');
  }
  if (record.source_license !== SOURCE_LICENSE) errors.push('Source license is missing or unexpected.');
  if (!Array.isArray(record.themes) || record.themes.length === 0) errors.push('Puzzle themes are missing.');
  if (typeof record.explanation !== 'string' || !record.explanation.trim()) {
    errors.push('Puzzle explanation is missing.');
  }
  const difficulty = getDifficulty(record.rating);
  if (!Number.isInteger(record.rating) || !difficulty || record.difficulty !== difficulty.name) {
    errors.push('Puzzle rating and difficulty are outside or inconsistent with the configured bands.');
  }
  if (requireEngine && (!record.engine_verification || record.engine_verification.depth < ENGINE_DEPTH)) {
    errors.push('Stockfish verification is missing or too shallow.');
  }
  return errors;
}

async function withTimeout(promise, timeoutMs, message) {
  let timeout;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function createStockfishEngine() {
  const executable = stockfish.findEngine('single');
  const child = spawn(process.execPath, [executable], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buffer = '';
  let readyResolve;
  let readyReject;
  let readiness = new Promise((resolveReady, rejectReady) => {
    readyResolve = resolveReady;
    readyReject = rejectReady;
  });
  let pendingSearch = null;
  let pendingReady = null;
  let closing = false;
  let initialReady = true;
  let stderr = '';
  let engineFailure = null;

  function write(command) {
    if (!child.stdin || child.stdin.destroyed) throw new Error('Stockfish input stream is unavailable.');
    child.stdin.write(`${command}\n`);
  }

  function rejectPendingSearch(error) {
    if (!pendingSearch) return;
    const search = pendingSearch;
    pendingSearch = null;
    clearTimeout(search.timeout);
    if (search.stopTimeout) clearTimeout(search.stopTimeout);
    search.reject(error);
  }

  function handleLine(line) {
    if (line === 'uciok') {
      write('isready');
      return;
    }
    if (line === 'readyok') {
      if (initialReady) {
        initialReady = false;
        readyResolve();
      } else if (pendingReady) {
        const resolveReady = pendingReady;
        pendingReady = null;
        resolveReady();
      }
      return;
    }
    if (line.startsWith('info ') && pendingSearch) {
      const depthMatch = /\bdepth (\d+)\b/.exec(line);
      const cpMatch = /\bscore cp (-?\d+)\b/.exec(line);
      const mateMatch = /\bscore mate (-?\d+)\b/.exec(line);
      if (depthMatch && Number(depthMatch[1]) >= pendingSearch.depth) {
        pendingSearch.completedDepth = Number(depthMatch[1]);
        pendingSearch.scoreCp = cpMatch ? Number(cpMatch[1]) : null;
        pendingSearch.mate = mateMatch ? Number(mateMatch[1]) : null;
      }
      return;
    }
    if (line.startsWith('bestmove ') && pendingSearch) {
      const search = pendingSearch;
      pendingSearch = null;
      clearTimeout(search.timeout);
      if (search.stopTimeout) clearTimeout(search.stopTimeout);
      if (search.timedOut) {
        search.reject(new Error(`Stockfish search timed out at depth ${search.depth}.`));
        return;
      }
      const bestMove = /^bestmove (\S+)/.exec(line)?.[1];
      if (!bestMove || bestMove === '(none)' || search.completedDepth < search.depth) {
        search.reject(new Error(`Stockfish did not complete depth ${search.depth}: ${line}`));
        return;
      }
      search.resolve({
        bestMove: bestMove.toLowerCase(),
        depth: search.completedDepth,
        scoreCp: search.scoreCp,
        mate: search.mate,
      });
    }
  }

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) handleLine(line.trim());
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr = `${stderr}${chunk}`.slice(-2000);
  });
  child.on('error', (error) => {
    engineFailure = error;
    readyReject(error);
    rejectPendingSearch(error);
    pendingReady?.();
  });
  child.on('exit', (code, signal) => {
    if (closing && code === 0) return;
    const error = new Error(`Stockfish exited unexpectedly (${code ?? signal ?? 'unknown'}). ${stderr}`);
    engineFailure = error;
    readyReject(error);
    rejectPendingSearch(error);
    pendingReady?.();
  });

  write('uci');

  return {
    async search(fen, depth) {
      if (engineFailure) throw engineFailure;
      await withTimeout(readiness, 30_000, 'Stockfish initialization timed out.');
      if (engineFailure) throw engineFailure;
      await new Promise((resolveReady, rejectReady) => {
        const timeout = setTimeout(() => {
          pendingReady = null;
          rejectReady(new Error('Stockfish readiness check timed out.'));
        }, 10_000);
        pendingReady = () => {
          clearTimeout(timeout);
          resolveReady();
        };
        write('ucinewgame');
        write('isready');
      });
      if (engineFailure) throw engineFailure;

      return new Promise((resolveSearch, rejectSearch) => {
        const search = {
          depth,
          completedDepth: 0,
          scoreCp: null,
          mate: null,
          resolve: resolveSearch,
          reject: rejectSearch,
          timeout: null,
          stopTimeout: null,
          timedOut: false,
        };
        pendingSearch = search;
        search.timeout = setTimeout(() => {
          if (pendingSearch !== search) return;
          search.timedOut = true;
          try {
            write('stop');
          } catch (error) {
            engineFailure = error;
            rejectPendingSearch(error);
            child.kill();
            return;
          }
          search.stopTimeout = setTimeout(() => {
            if (pendingSearch !== search) return;
            const error = new Error(`Stockfish did not stop after timing out at depth ${depth}.`);
            engineFailure = error;
            rejectPendingSearch(error);
            child.kill();
          }, 5000);
        }, 30_000);
        try {
          write(`position fen ${fen}`);
          write(`go depth ${depth}`);
        } catch (error) {
          engineFailure = error;
          rejectPendingSearch(error);
          child.kill();
        }
      });
    },
    async close() {
      if (child.exitCode !== null || child.killed) return;
      closing = true;
      try {
        write('quit');
      } catch {
        child.kill();
        return;
      }
      try {
        await withTimeout(
          new Promise((resolveExit) => child.once('exit', resolveExit)),
          3000,
          'Stockfish did not exit after quit.'
        );
      } catch {
        child.kill();
      }
    },
  };
}

function verifyRecordWithEngine(record, engine, depth) {
  return engine.search(record.fen, depth).then((result) => {
    const expectedMove = record.solution_uci[0].toLowerCase();
    if (result.bestMove !== expectedMove) {
      throw new Error(`Stockfish prefers ${result.bestMove}; source line begins ${expectedMove}.`);
    }
    record.engine_verification = {
      engine: 'Stockfish 19.0.1 single-threaded',
      depth: result.depth,
      best_move_uci: result.bestMove,
      score_cp: result.scoreCp,
      mate: result.mate,
    };
    return record;
  });
}

function diversify(candidates) {
  const groups = new Map();
  for (const candidate of candidates) {
    const key = primaryTheme(candidate.themes);
    const group = groups.get(key) ?? [];
    group.push(candidate);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    group.sort((left, right) =>
      right.popularity - left.popularity
      || right.plays - left.plays
      || left.selectionRank.localeCompare(right.selectionRank)
    );
  }

  const keys = [...groups.keys()].sort();
  const result = [];
  while (true) {
    let added = false;
    for (const key of keys) {
      const next = groups.get(key).shift();
      if (!next) continue;
      result.push(next);
      added = true;
    }
    if (!added) return result;
  }
}

async function collectSourceCandidates(source) {
  const opened = await openSource(source);
  const reservoirs = new Map(DIFFICULTIES.map(({ name, seed }) => [
    name,
    { count: 0, rows: [], random: makeRandom(seed) },
  ]));
  const lines = createInterface({ input: opened.stream, crlfDelay: Infinity });
  let headers = null;
  let rowsRead = 0;
  let candidatesRejectedByFilters = 0;

  for await (let line of lines) {
    if (!headers) {
      line = line.replace(/^\uFEFF/, '');
      headers = parseCsvRow(line);
      const required = ['PuzzleId', 'FEN', 'Moves', 'Rating', 'RatingDeviation', 'Popularity', 'NbPlays', 'Themes', 'GameUrl'];
      const missing = required.filter((column) => !headers.includes(column));
      if (missing.length) throw new Error(`Puzzle CSV is missing columns: ${missing.join(', ')}`);
      continue;
    }

    if (!line) continue;
    rowsRead += 1;
    const fields = parseCsvRow(line);
    if (fields.length !== headers.length) {
      candidatesRejectedByFilters += 1;
      continue;
    }
    const sourceRow = Object.fromEntries(headers.map((header, index) => [header, fields[index]]));
    const candidate = sourceRowsToCandidate(sourceRow);
    if (!candidate) {
      candidatesRejectedByFilters += 1;
      continue;
    }
    addToReservoir(reservoirs.get(candidate.difficulty), candidate);
    if (rowsRead % 1_000_000 === 0) {
      console.log(`Read ${rowsRead.toLocaleString()} source rows.`);
    }
  }

  const candidates = new Map();
  for (const [difficulty, reservoir] of reservoirs) {
    candidates.set(difficulty, reservoir.rows);
  }
  await opened.completion;
  const metadata = {
    ...opened.metadata,
    sha256: opened.getSha256(),
    rowsRead,
    candidatesRejectedByFilters,
    sampledCandidateCounts: Object.fromEntries(
      [...reservoirs].map(([difficulty, reservoir]) => [difficulty, reservoir.rows.length])
    ),
  };
  return { candidates, metadata };
}

function summarize(dataset) {
  const puzzles = Array.isArray(dataset.puzzles) ? dataset.puzzles : [];
  const difficultyCounts = Object.fromEntries(DIFFICULTIES.map(({ name }) => [name, 0]));
  const seenSourceIds = new Set();
  const seenPositions = new Set();
  let duplicates = 0;
  let invalid = 0;
  let missingAttribution = 0;
  let engineVerified = 0;
  const errors = [];

  for (const puzzle of puzzles) {
    const puzzleErrors = [
      ...validatePuzzleRecord(puzzle),
      ...(Array.isArray(puzzle.validation_errors) ? puzzle.validation_errors : []),
    ];
    if (puzzleErrors.length) {
      invalid += 1;
      errors.push(`${puzzle.source_id ?? puzzle.id}: ${puzzleErrors.join(' ')}`);
    }
    const difficulty = getDifficulty(puzzle.rating);
    if (difficulty && puzzle.difficulty === difficulty.name) difficultyCounts[difficulty.name] += 1;
    const positionIdentity = puzzlePositionIdentity(puzzle.fen ?? '');
    if (seenSourceIds.has(puzzle.source_id) || seenPositions.has(positionIdentity)) duplicates += 1;
    seenSourceIds.add(puzzle.source_id);
    seenPositions.add(positionIdentity);
    if (!puzzle.source_id || !puzzle.source_url || !puzzle.source_game_url || !puzzle.attribution) {
      missingAttribution += 1;
    }
    if (
      puzzle.engine_verification?.engine === 'Stockfish 19.0.1 single-threaded'
      && puzzle.engine_verification?.depth >= ENGINE_DEPTH
      && puzzle.engine_verification?.best_move_uci === puzzle.solution_uci?.[0]
    ) {
      engineVerified += 1;
    }
  }

  return {
    total: puzzles.length,
    ...difficultyCounts,
    valid: puzzles.length - invalid,
    invalid,
    duplicates,
    missingAttribution,
    engineVerified,
    errors,
  };
}

function sqlLiteral(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function puzzleSql(puzzles) {
  const expectedCount = DIFFICULTIES.length * PUZZLES_PER_DIFFICULTY;
  const puzzleIds = new Set(puzzles.map((puzzle) => puzzle.id));
  const sourceIds = new Set(puzzles.map((puzzle) => puzzle.source_id));
  if (
    puzzles.length !== expectedCount
    || puzzleIds.size !== expectedCount
    || sourceIds.size !== expectedCount
    || puzzles.some((puzzle) => puzzle.source !== SOURCE_NAME || !puzzle.is_verified || !puzzle.is_active)
  ) {
    throw new Error(`SQL seed must contain exactly ${expectedCount} unique active, verified ${SOURCE_NAME} records.`);
  }

  const columns = [
    'id',
    'managed_catalog_id',
    'fen',
    'solution_moves',
    'rating',
    'category',
    'difficulty',
    'source',
    'source_id',
    'source_url',
    'source_game_url',
    'source_license',
    'attribution',
    'themes',
    'explanation',
    'source_popularity',
    'source_plays',
    'source_rating_deviation',
    'is_verified',
    'is_active',
    'verified_at',
    'engine_verification',
  ];
  const values = puzzles.map((puzzle) => `  (
    ${sqlLiteral(puzzle.id)},
    ${sqlLiteral(CATALOG_ID)},
    ${sqlLiteral(puzzle.fen)},
    ${sqlLiteral(JSON.stringify(puzzle.solution_moves))}::jsonb,
    ${puzzle.rating},
    ${sqlLiteral(puzzle.category)},
    ${sqlLiteral(puzzle.difficulty)},
    ${sqlLiteral(puzzle.source)},
    ${sqlLiteral(puzzle.source_id)},
    ${sqlLiteral(puzzle.source_url)},
    ${sqlLiteral(puzzle.source_game_url)},
    ${sqlLiteral(puzzle.source_license)},
    ${sqlLiteral(puzzle.attribution)},
    ARRAY[${puzzle.themes.map(sqlLiteral).join(', ')}]::text[],
    ${sqlLiteral(puzzle.explanation)},
    ${puzzle.popularity},
    ${puzzle.plays},
    ${puzzle.rating_deviation},
    TRUE,
    TRUE,
    ${sqlLiteral(puzzle.verified_at)}::timestamptz,
    ${sqlLiteral(JSON.stringify(puzzle.engine_verification))}::jsonb
  )`);

  return `-- Generated by scripts/puzzle-pipeline.mjs. Do not edit by hand.
-- Source: Lichess open puzzle database (CC0-1.0); see the generated validation report.
-- Preserve existing puzzle rows: conflicts are skipped, never deactivated or overwritten.
ALTER TABLE public.puzzles
    ADD COLUMN IF NOT EXISTS managed_catalog_id TEXT,
  ADD COLUMN IF NOT EXISTS source TEXT,
  ADD COLUMN IF NOT EXISTS source_id TEXT,
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS source_game_url TEXT,
  ADD COLUMN IF NOT EXISTS source_license TEXT,
  ADD COLUMN IF NOT EXISTS attribution TEXT,
  ADD COLUMN IF NOT EXISTS themes TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS explanation TEXT,
  ADD COLUMN IF NOT EXISTS source_popularity INTEGER,
  ADD COLUMN IF NOT EXISTS source_plays INTEGER,
  ADD COLUMN IF NOT EXISTS source_rating_deviation INTEGER,
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS engine_verification JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS puzzles_source_identity_idx
  ON public.puzzles (source, source_id);

INSERT INTO public.puzzles (${columns.join(', ')})
VALUES
${values.join(',\n')}
ON CONFLICT (source, source_id) DO NOTHING;

DO $verify_catalog$
DECLARE
  active_verified_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO active_verified_count
  FROM public.puzzles
  WHERE managed_catalog_id = ${sqlLiteral(CATALOG_ID)}
    AND source = ${sqlLiteral(SOURCE_NAME)}
    AND is_active = TRUE
    AND is_verified = TRUE;

  IF active_verified_count <> ${expectedCount} THEN
    RAISE EXCEPTION 'Expected % active verified puzzles in managed catalog %, found %',
      ${expectedCount}, ${sqlLiteral(CATALOG_ID)}, active_verified_count;
  END IF;
END;
$verify_catalog$;

REVOKE SELECT ON public.puzzles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (solution_moves, explanation, engine_verification)
  ON public.puzzles FROM PUBLIC, anon, authenticated;
`;
}

function markdownReport(dataset, summary, rejected = []) {
  const snapshot = dataset.source_snapshot ?? {};
  const source = snapshot.url ?? snapshot.source ?? 'Lichess puzzle database';
  const themes = new Map();
  for (const puzzle of dataset.puzzles) {
    for (const theme of puzzle.themes) themes.set(theme, (themes.get(theme) ?? 0) + 1);
  }
  const difficultyRows = DIFFICULTIES.map(({ name, minimum, maximum }) =>
    `| ${name} | ${minimum}–${maximum - 1} | ${summary[name]} |`
  ).join('\n');
  const themeRows = [...themes]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([theme, count]) => `| ${theme} | ${count} |`)
    .join('\n');
  const errorList = summary.errors.length
    ? `\n## Validation errors\n\n${summary.errors.map((error) => `- ${error}`).join('\n')}\n`
    : '';

  return `# Verified puzzle catalog validation report

Generated: ${new Date().toISOString()}

## Summary

| Metric | Result |
|---|---:|
| Total active catalog target | ${summary.total} |
| Easy | ${summary.Easy} |
| Medium | ${summary.Medium} |
| Hard | ${summary.Hard} |
| Expert | ${summary.Expert} |
| Valid puzzles | ${summary.valid} |
| Invalid puzzles | ${summary.invalid} |
| Duplicate puzzle IDs or positions | ${summary.duplicates} |
| Missing attribution | ${summary.missingAttribution} |
| Stockfish-confirmed first moves | ${summary.engineVerified} |

Difficulty is derived from the source puzzle rating: Easy 600–1199, Medium 1200–1599, Hard 1600–1999, Expert 2000–3000. The curated set targets 25 puzzles in each band.

## Source and verification

- Dataset: [Lichess open puzzle database](https://database.lichess.org/), ${SOURCE_LICENSE}.
- Dataset file: ${source}
- Last-Modified: ${snapshot.lastModified ?? 'not supplied'}
- ETag: ${snapshot.etag ?? 'not supplied'}
- SHA-256 of compressed/source input: ${snapshot.sha256 ?? 'not recorded'}
- Source rows read: ${snapshot.rowsRead ?? 'not recorded'}
- Puzzle source records contain unique Lichess puzzle IDs, original game URLs, themes, ratings, popularity, and move lines.
- The source dataset does not provide authored coaching explanations. The stored explanation is a deterministic note derived from its theme labels and recorded line; this verifies provenance and sequence, not human-reviewed pedagogical commentary.
- The source documents that its puzzles were re-analyzed with Stockfish and that solver moves are only-moves; mate-in-one puzzles are excluded because they can have multiple acceptable solutions.
- Every curated FEN is parsed and replayed with \`chess.js\`; the original first game move is applied to produce the actual puzzle position, then every expected UCI move is replayed and checked against its stored SAN.
- Stockfish 19.0.1 single-threaded is independently run at depth ${dataset.validation?.engine_depth ?? ENGINE_DEPTH} for every puzzle position. The engine's best move must match the source's first solution move.
- Mate-tagged lines must end in checkmate. Source IDs, source puzzle pages, source game URLs, themes, explanation text, and CC0 attribution are required.
- Candidate filters: source popularity at least 80, at least 100 recorded plays, rating deviation at most 200, no mate-in-one puzzles, and no repeated board positions.
- The seed inserts only missing records for catalog \`${CATALOG_ID}\` and uses \`ON CONFLICT (source, source_id) DO NOTHING\`; it does not deactivate, delete, or overwrite existing puzzle rows. It verifies that exactly 100 active, verified catalog records exist. The seed is a forward migration and was not executed against any database.

## Theme counts

| Theme | Puzzle count |
|---|---:|
${themeRows}
${errorList}
## Reproducibility

Run \`npm run puzzles:curate\` to fetch and curate the current official dataset, or pass a local CSV/CSV.ZST with \`--source <path>\`. The output JSON, SQL seed, and this report are generated only after the 100-record validation gates pass. Run \`npm run puzzles:validate\` to revalidate the checked-in catalog and rerun Stockfish verification.
`;
}

async function writeOutputs(dataset, inputPath, reportPath, sqlPath, summary, rejected = []) {
  const jsonOutput = resolve(inputPath);
  const reportOutput = resolve(reportPath);
  const sqlOutput = resolve(sqlPath);
  await Promise.all([jsonOutput, reportOutput, sqlOutput].map((path) => mkdir(dirname(path), { recursive: true })));
  await Promise.all([
    writeFile(jsonOutput, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8'),
    writeFile(reportOutput, markdownReport(dataset, summary, rejected), 'utf8'),
    writeFile(sqlOutput, puzzleSql(dataset.puzzles), 'utf8'),
  ]);
}

async function validateExisting(inputPath, reportPath, depth) {
  const dataset = JSON.parse(await readFile(resolve(inputPath), 'utf8'));
  if (!Array.isArray(dataset.puzzles)) throw new Error('Input JSON must contain a puzzles array.');
  const engine = createStockfishEngine();
  try {
    for (let index = 0; index < dataset.puzzles.length; index += 1) {
      const puzzle = dataset.puzzles[index];
      puzzle.engine_verification = null;
      delete puzzle.validation_errors;
      const validationErrors = validatePuzzleRecord({
        ...puzzle,
        engine_verification: { engine: 'pending', depth },
      }).filter((error) => !error.startsWith('Stockfish verification'));
      if (validationErrors.length) {
        puzzle.validation_errors = validationErrors;
        continue;
      }
      try {
        await verifyRecordWithEngine(puzzle, engine, depth);
      } catch (error) {
        puzzle.validation_errors = [error instanceof Error ? error.message : String(error)];
      }
      if ((index + 1) % 10 === 0 || index === dataset.puzzles.length - 1) {
        console.log(`Validated ${index + 1}/${dataset.puzzles.length} puzzles.`);
      }
    }
  } finally {
    await engine.close();
  }

  const summary = summarize(dataset);
  await mkdir(dirname(resolve(reportPath)), { recursive: true });
  await writeFile(resolve(reportPath), markdownReport(dataset, summary), 'utf8');
  console.log(
    `Total ${summary.total}; valid ${summary.valid}; invalid ${summary.invalid}; `
    + `duplicates ${summary.duplicates}; missing attribution ${summary.missingAttribution}; `
    + `Stockfish verified ${summary.engineVerified}.`
  );
  if (
    summary.total !== 100 ||
    summary.invalid ||
    summary.duplicates ||
    summary.missingAttribution ||
    summary.engineVerified !== 100 ||
    DIFFICULTIES.some(({ name }) => summary[name] !== PUZZLES_PER_DIFFICULTY)
  ) {
    throw new Error(`Puzzle validation failed. See ${reportPath}.`);
  }
}

async function main() {
  const options = parseArguments(process.argv.slice(2));
  const depth = Number(options['engine-depth'] ?? ENGINE_DEPTH);
  if (!Number.isInteger(depth) || depth < ENGINE_DEPTH || depth > 30) {
    throw new Error(`Stockfish depth must be an integer between ${ENGINE_DEPTH} and 30.`);
  }

  if (options.command === 'curate') {
    const source = options.source ?? DATASET_URL;
    const output = options.output ?? DEFAULT_OUTPUTS.input;
    const report = options.report ?? DEFAULT_OUTPUTS.report;
    const sql = options.sql ?? DEFAULT_OUTPUTS.sql;
    console.log(`Reading puzzle source ${source}.`);
    console.log(`Stockfish verification depth: ${depth}.`);
    const collected = await collectSourceCandidates(source);
    console.log(`Read ${collected.metadata.rowsRead.toLocaleString()} source rows.`);

    const engine = createStockfishEngine();
    const selected = [];
    const rejected = [];
    const selectedCounts = Object.fromEntries(DIFFICULTIES.map(({ name }) => [name, 0]));
    const seenPositions = new Set();
    try {
      for (const difficulty of DIFFICULTIES) {
        const candidates = collected.candidates.get(difficulty.name) ?? [];
        const prepared = [];
        for (const candidate of candidates) {
          try {
            prepared.push(prepareCandidate(candidate));
          } catch (error) {
            rejected.push({ sourceId: candidate.sourceId, reason: error instanceof Error ? error.message : String(error) });
          }
        }

        for (const record of diversify(prepared)) {
          if (selectedCounts[difficulty.name] >= PUZZLES_PER_DIFFICULTY) break;
          if (seenPositions.has(record.positionIdentity)) {
            rejected.push({ sourceId: record.source_id, reason: 'Duplicate position.' });
            continue;
          }
          try {
            await verifyRecordWithEngine(record, engine, depth);
            record.verified_at = new Date().toISOString();
            delete record.selectionRank;
            selected.push(record);
            selectedCounts[difficulty.name] += 1;
            seenPositions.add(record.positionIdentity);
          } catch (error) {
            rejected.push({ sourceId: record.source_id, reason: error instanceof Error ? error.message : String(error) });
          }
        }

        if (selectedCounts[difficulty.name] !== PUZZLES_PER_DIFFICULTY) {
          throw new Error(
            `Unable to curate ${PUZZLES_PER_DIFFICULTY} ${difficulty.name} puzzles; `
            + `verified ${selectedCounts[difficulty.name]} from ${candidates.length} sampled candidates.`
          );
        }
        console.log(`Verified ${selectedCounts[difficulty.name]} ${difficulty.name} puzzles.`);
      }
    } finally {
      await engine.close();
    }

    const dataset = {
      schema_version: 1,
      source_snapshot: collected.metadata,
      validation: {
        engine: 'Stockfish 19.0.1 single-threaded',
        engine_depth: depth,
        lichess_source_note: 'Source database states solver moves are only-moves; mate-in-one puzzles are excluded.',
      },
      puzzles: selected,
    };
    const summary = summarize(dataset);
    if (
      summary.total !== 100 ||
      summary.invalid !== 0 ||
      summary.duplicates !== 0 ||
      summary.missingAttribution !== 0 ||
      summary.engineVerified !== 100 ||
      DIFFICULTIES.some(({ name }) => summary[name] !== PUZZLES_PER_DIFFICULTY)
    ) {
      throw new Error(`Curated data failed validation: ${JSON.stringify(summary)}`);
    }
    await writeOutputs(dataset, output, report, sql, summary, rejected);
    console.log(`Curated ${summary.total} valid puzzles; see ${report}.`);
    return;
  }

  if (options.command === 'validate') {
    await validateExisting(
      options.input ?? DEFAULT_OUTPUTS.input,
      options.report ?? DEFAULT_OUTPUTS.report,
      depth
    );
    return;
  }

  throw new Error('Usage: node scripts/puzzle-pipeline.mjs <curate|validate> [--source path-or-url] [--engine-depth 16]');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
