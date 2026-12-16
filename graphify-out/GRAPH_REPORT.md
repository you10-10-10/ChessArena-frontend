# Graph Report - chess  (2026-11-21)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 444 nodes · 922 edges · 27 communities (20 shown, 7 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 20
- Community 21
- Community 22
- Community 23

## God Nodes (most connected - your core abstractions)
1. `GameEngine` - 37 edges
2. `next` - 37 edges
3. `useAuth()` - 33 edges
4. `react` - 32 edges
5. `useI18n()` - 19 edges
6. `lucide-react` - 19 edges
7. `PlayContent()` - 17 edges
8. `ChessBoard()` - 17 edges
9. `compilerOptions` - 17 edges
10. `createServerClient()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `PlayBotsPage()` --calls--> `useI18n()`  [EXTRACTED]
  src/app/play/bots/page.tsx → src/lib/i18n/context.tsx
- `ChessBoardProps` --references--> `GameEngine`  [EXTRACTED]
  src/components/ChessBoard.tsx → src/lib/chess/game.ts
- `BotGameHistoryContent()` --calls--> `ChessBoard()`  [EXTRACTED]
  src/app/play/bots/history/page.tsx → src/components/ChessBoard.tsx
- `BotGameHistoryContent()` --calls--> `useI18n()`  [EXTRACTED]
  src/app/play/bots/history/page.tsx → src/lib/i18n/context.tsx
- `rebuildGame()` --calls--> `createGame()`  [EXTRACTED]
  src/app/play/bots/history/page.tsx → src/lib/chess/game.ts

## Import Cycles
- None detected.

## Communities (27 total, 7 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (61): BotEmptyState(), BotGameHistoryContent(), BotGameHistoryPage(), FORMAT_KEYS, rebuildGame(), ResultFilter, FORMAT_KEYS, PlayBotsPage() (+53 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (42): AdminDashboardPage(), LoginPage(), ResetPasswordPage(), SignUpPage(), UpdatePasswordPage(), Club, ClubsPage(), GameHistoryItem (+34 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (22): @testing-library/react@^16.3.0, @testing-library/react, VirtualClassroomPage(), GamePage(), GameResponse, ALL_40_LESSONS_DATA, LessonContent, LessonDetailPage() (+14 more)

### Community 3 - "Community 3"
Cohesion: 0.10
Nodes (24): inter, metadata, RootLayout(), ALL_40_LESSONS, LearnAcademyPage(), LessonMeta, LiveBroadcastsPage(), LiveStream (+16 more)

### Community 4 - "Community 4"
Cohesion: 0.15
Nodes (23): next@^16.4.5, next, gameActionErrorResponse(), GET(), getPlayer(), POST(), RouteContext, GET() (+15 more)

### Community 5 - "Community 5"
Cohesion: 0.11
Nodes (12): { Chess }, { createClient }, GameState, gameStates, http, io, matchmakingQueue, parseTimeControl() (+4 more)

### Community 6 - "Community 6"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 7 - "Community 7"
Cohesion: 0.11
Nodes (19): dependencies, chess.js@^1.0.0-beta.9, date-fns@^3.3.0, pg@^8.11.3, socket.io@^4.7.0, socket.io-client@^4.7.0, stockfish@19.0.1, @supabase/ssr@^0.6.1 (+11 more)

### Community 8 - "Community 8"
Cohesion: 0.11
Nodes (19): devDependencies, autoprefixer@^10.4.0, jest@^29.7.0, jest-environment-jsdom@^29.7.0, postcss@^8.4.0, tailwindcss@^3.4.0, @types/jest@^29.5.14, @types/node@^20.11.0 (+11 more)

### Community 9 - "Community 9"
Cohesion: 0.29
Nodes (3): BotProfile, StockfishClient, StockfishWorker

### Community 10 - "Community 10"
Cohesion: 0.17
Nodes (11): clsx@^2.1.0, react-chessboard@^5.12.1, react-dom@^19.2.0, @types/react@^19.2.0, name, private, version, clsx (+3 more)

### Community 11 - "Community 11"
Cohesion: 0.18
Nodes (6): outputDirectory, packageDirectory, { Client }, fs, { loadEnvConfig }, path

### Community 12 - "Community 12"
Cohesion: 0.20
Nodes (10): scripts, build, db:migrate, dev, lint, postinstall, prebuild, socket (+2 more)

### Community 13 - "Community 13"
Cohesion: 0.36
Nodes (8): LeaderboardEntry, LeaderboardPage(), CardSkeleton(), LeaderboardSkeleton(), PageSkeleton(), Skeleton(), SkeletonProps, TableSkeleton()

### Community 14 - "Community 14"
Cohesion: 0.29
Nodes (4): lucide-react@^1.69.0, react@^19.2.0, lucide-react, react

### Community 15 - "Community 15"
Cohesion: 0.46
Nodes (6): BotDifficulty, BotMove, chooseBotMove(), chooseBotMoveAsync(), getMoveScore(), getPromotion()

### Community 16 - "Community 16"
Cohesion: 0.25
Nodes (7): Game, GameMove, LeaderboardEntry, Profile, Puzzle, PuzzleProgress, User

### Community 17 - "Community 17"
Cohesion: 0.40
Nodes (4): eslint@^9.39.1, eslint-config-next@^16.4.5, eslint, eslint-config-next

### Community 18 - "Community 18"
Cohesion: 0.60
Nodes (3): applyFixedRating(), getRatingFormat(), RatingFormat

### Community 23 - "Community 23"
Cohesion: 0.67
Nodes (3): overrides, @typescript-eslint/typescript-estree, minimatch

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Community 4` to `Community 0`, `Community 1`, `Community 2`, `Community 3`, `Community 10`, `Community 13`, `Community 14`?**
  _High betweenness centrality (0.185) - this node is a cross-community bridge._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.0684931506849315 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Community 14` to `Community 0`, `Community 1`, `Community 2`, `Community 3`, `Community 10`, `Community 13`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.06487434248977206 - nodes in this community are weakly interconnected._
- **Why does `chess.js` connect `Community 7` to `Community 0`, `Community 2`, `Community 4`, `Community 5`, `Community 10`, `Community 15`?**
  _High betweenness centrality (0.093) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.06359189378057302 - nodes in this community are weakly interconnected._
- **Should `Community 3` be split into smaller, more focused modules?**
  _Cohesion score 0.09982174688057041 - nodes in this community are weakly interconnected._