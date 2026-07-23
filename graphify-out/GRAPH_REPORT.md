# Graph Report - slay  (2026-07-23)

## Corpus Check
- 35 files · ~45,504 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 252 nodes · 345 edges · 17 communities (13 shown, 4 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 2 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `353dfb82`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- game.js
- page.tsx
- compilerOptions
- types.ts
- game.js
- dependencies
- devDependencies
- game.js
- Architectural Specification: Co-op Browser Game Platform
- README.md
- AGENTS.md
- eslint.config.mjs
- next.config.ts
- postcss.config.mjs

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 16 edges
2. `createClient()` - 14 edges
3. `useAuthStore` - 13 edges
4. `CoopSDK` - 10 edges
5. `processDropForLeader()` - 7 edges
6. `include` - 7 edges
7. `Profile` - 7 edges
8. `startLeadershipLoop()` - 6 edges
9. `scripts` - 5 edges
10. `playSound()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `LobbyMemberDetail` --references--> `Profile`  [EXTRACTED]
  src/app/lobby/[id]/page.tsx → types.ts
- `AuthState` --references--> `Profile`  [EXTRACTED]
  src/store/useAuthStore.ts → types.ts
- `LobbyDetail` --references--> `Game`  [EXTRACTED]
  src/app/lobby/[id]/page.tsx → types.ts
- `LobbyDetail` --references--> `Profile`  [EXTRACTED]
  src/app/lobby/[id]/page.tsx → types.ts
- `GameWrapperProps` --references--> `PlayerInfo`  [EXTRACTED]
  src/components/game/GameWrapper.tsx → types.ts

## Import Cycles
- None detected.

## Communities (17 total, 4 thin omitted)

### Community 0 - "game.js"
Cohesion: 0.05
Nodes (46): activeDrops, assignedIngredients, audioCtx, clearDropSlots(), commitCurrentState(), currentRecipe, elBtnDrop, elCauldronBubbles (+38 more)

### Community 1 - "page.tsx"
Cohesion: 0.13
Nodes (25): geistMono, geistSans, metadata, defaultGamesList, LobbyDetail, LobbyMemberDetail, LobbyPage(), Home() (+17 more)

### Community 2 - "compilerOptions"
Cohesion: 0.07
Nodes (28): dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+20 more)

### Community 3 - "types.ts"
Cohesion: 0.09
Nodes (25): POST(), config, middleware(), updateSession(), createClient(), BroadcastReqPayload, CommitStatePayload, Database (+17 more)

### Community 4 - "game.js"
Cohesion: 0.09
Nodes (18): CoopSDK, canvas, checkCollision(), ctx, draw(), grid, handleKeyChange(), inputs (+10 more)

### Community 5 - "dependencies"
Cohesion: 0.08
Nodes (23): lucide-react, next, dependencies, lucide-react, next, react, react-dom, @supabase/ssr (+15 more)

### Community 6 - "devDependencies"
Cohesion: 0.11
Nodes (19): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, @playwright/test, tailwindcss, @tailwindcss/postcss (+11 more)

### Community 7 - "game.js"
Cohesion: 0.26
Nodes (15): addLog(), applyPlayerAction(), assignedRoles, commitGameState(), fireLocalAction(), gameState, initializeSession(), players (+7 more)

### Community 8 - "Architectural Specification: Co-op Browser Game Platform"
Cohesion: 0.33
Nodes (5): Architectural Specification: Co-op Browser Game Platform, Feature 1: Multi-tenant Database Isolation & RLS Security, Feature 2: Shadow Email Authentication Conversion, Feature 3: Realtime Lobby & Member Synchronization, Feature 4: Sandboxed Game Iframe, PostMessage Bridge & Coop SDK

### Community 10 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

## Knowledge Gaps
- **128 isolated node(s):** `eslintConfig`, `nextConfig`, `name`, `version`, `private` (+123 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `processDropForLeader()` connect `game.js` to `game.js`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Why does `handleDropAction()` connect `game.js` to `game.js`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **What connects `eslintConfig`, `nextConfig`, `name` to the rest of the system?**
  _128 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `game.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05230496453900709 - nodes in this community are weakly interconnected._
- **Should `page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12762762762762764 - nodes in this community are weakly interconnected._
- **Should `compilerOptions` be split into smaller, more focused modules?**
  _Cohesion score 0.06896551724137931 - nodes in this community are weakly interconnected._
- **Should `types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08505747126436781 - nodes in this community are weakly interconnected._