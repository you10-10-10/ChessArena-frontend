# Verified puzzle catalog validation report

Generated: 2026-12-14T22:39:03.134Z

## Summary

| Metric | Result |
|---|---:|
| Total active catalog target | 100 |
| Easy | 25 |
| Medium | 25 |
| Hard | 25 |
| Expert | 25 |
| Valid puzzles | 100 |
| Invalid puzzles | 0 |
| Duplicate puzzle IDs or positions | 0 |
| Missing attribution | 0 |
| Stockfish-confirmed first moves | 100 |

Difficulty is derived from the source puzzle rating: Easy 600–1199, Medium 1200–1599, Hard 1600–1999, Expert 2000–3000. The curated set targets 25 puzzles in each band.

## Source and verification

- Dataset: [Lichess open puzzle database](https://database.lichess.org/), CC0-1.0.
- Dataset file: https://database.lichess.org/lichess_db_puzzle.csv.zst
- Last-Modified: Tue, 01 Dec 2026 20:55:29 GMT
- ETag: "6b0f3441-128994a6"
- SHA-256 of compressed/source input: 5ca83388981ff2f480ebc2e18f532bef820ec89312ec0583cd5c19a9d52ef12a
- Source rows read: 6217718
- Puzzle source records contain unique Lichess puzzle IDs, original game URLs, themes, ratings, popularity, and move lines.
- The source dataset does not provide authored coaching explanations. The stored explanation is a deterministic note derived from its theme labels and recorded line; this verifies provenance and sequence, not human-reviewed pedagogical commentary.
- The source documents that its puzzles were re-analyzed with Stockfish and that solver moves are only-moves; mate-in-one puzzles are excluded because they can have multiple acceptable solutions.
- Every curated FEN is parsed and replayed with `chess.js`; the original first game move is applied to produce the actual puzzle position, then every expected UCI move is replayed and checked against its stored SAN.
- Stockfish 19.0.1 single-threaded is independently run at depth 16 for every puzzle position. The engine's best move must match the source's first solution move.
- Mate-tagged lines must end in checkmate. Source IDs, source puzzle pages, source game URLs, themes, explanation text, and CC0 attribution are required.
- Candidate filters: source popularity at least 80, at least 100 recorded plays, rating deviation at most 200, no mate-in-one puzzles, and no repeated board positions.
- The seed inserts only missing records for catalog `verified_lichess_100_v1` and uses `ON CONFLICT (source, source_id) DO NOTHING`; it does not deactivate, delete, or overwrite existing puzzle rows. It verifies that exactly 100 active, verified catalog records exist. The seed is a forward migration and was not executed against any database.

## Theme counts

| Theme | Puzzle count |
|---|---:|
| advancedPawn | 12 |
| advantage | 45 |
| attackingF2F7 | 1 |
| attraction | 8 |
| backRankMate | 1 |
| bishopEndgame | 2 |
| capturingDefender | 8 |
| clearance | 9 |
| crushing | 51 |
| defensiveMove | 9 |
| deflection | 9 |
| discoveredAttack | 5 |
| discoveredCheck | 2 |
| doubleCheck | 4 |
| endgame | 50 |
| enPassant | 2 |
| exposedKing | 9 |
| fork | 5 |
| hangingPiece | 5 |
| interference | 5 |
| intermezzo | 5 |
| kingsideAttack | 10 |
| knightEndgame | 2 |
| long | 42 |
| master | 14 |
| mate | 4 |
| mateIn2 | 2 |
| mateIn3 | 1 |
| mateIn5 | 1 |
| middlegame | 44 |
| opening | 6 |
| pawnEndgame | 12 |
| pin | 4 |
| promotion | 6 |
| queensideAttack | 2 |
| quietMove | 8 |
| rookEndgame | 5 |
| sacrifice | 14 |
| short | 42 |
| skewer | 4 |
| trappedPiece | 4 |
| veryLong | 16 |
| xRayAttack | 4 |
| zugzwang | 7 |

## Reproducibility

Run `npm run puzzles:curate` to fetch and curate the current official dataset, or pass a local CSV/CSV.ZST with `--source <path>`. The output JSON, SQL seed, and this report are generated only after the 100-record validation gates pass. Run `npm run puzzles:validate` to revalidate the checked-in catalog and rerun Stockfish verification.
