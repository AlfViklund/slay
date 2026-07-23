# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e-multiplayer.spec.ts >> SLAY Co-op Platform Multi-Context Playwright E2E Tests >> Host & Player 2 Join Lobby, Sync Presence, Launch & Interact in 3 Co-op Games with Visual Screenshots
- Location: tests/e2e-multiplayer.spec.ts:14:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('text=2 участников')
Expected: visible
Timeout: 20000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 20000ms
  - waiting for locator('text=2 участников')

```

```yaml
- alert
- navigation:
  - link "Co-op Play":
    - /url: /
  - text: GU Guest_e46fe75f Гость
  - button "Сохранить аккаунт"
  - button "Войти"
- button "Покинуть лобби"
- heading "Лобби Комната" [level=1]
- text: В ожидании
- paragraph: Создано 09:13 PM
- text: "Код: SLAY01"
- button "Копировать код"
- button "Поделиться"
- heading "Выбор Игры" [level=2]
- paragraph: Вы лидер комнаты. Выберите игру из списка ниже.
- text: Квантовый Лабиринт
- heading "Квантовый Лабиринт" [level=3]
- paragraph: Головоломка с асимметрией информации
- text: 2-4 чел. Выбрано
- heading "Орбитальный Синдикат" [level=3]
- paragraph: Симулятор выживания падающей космической станции
- text: 2-4 чел.
- heading "Синхронная Алхимия" [level=3]
- paragraph: Аркада на реакцию и ритм с синхронным сбросом
- text: "2-4 чел. Выбран режим:"
- strong: Квантовый Лабиринт
- button "Начать игру"
- heading "Игроки в комнате" [level=3]
- text: 1 участников GU Guest_e46fe75f (Вы) Лидер Realtime WebSocket Active
- paragraph: Все участники комнаты отслеживаются через Supabase Presence & Postgres Broadcast.
```

# Test source

```ts
  1   | import { test, expect, BrowserContext, Page } from '@playwright/test';
  2   | import path from 'path';
  3   | import fs from 'fs';
  4   | 
  5   | test.describe('SLAY Co-op Platform Multi-Context Playwright E2E Tests', () => {
  6   |   const screenshotsDir = path.join(__dirname, 'screenshots');
  7   | 
  8   |   test.beforeAll(() => {
  9   |     if (!fs.existsSync(screenshotsDir)) {
  10  |       fs.mkdirSync(screenshotsDir, { recursive: true });
  11  |     }
  12  |   });
  13  | 
  14  |   test('Host & Player 2 Join Lobby, Sync Presence, Launch & Interact in 3 Co-op Games with Visual Screenshots', async ({ browser }) => {
  15  |     test.setTimeout(120000);
  16  | 
  17  |     // 1. Create two isolated browser contexts for Host and Player 2
  18  |     const hostContext: BrowserContext = await browser.newContext({
  19  |       viewport: { width: 1280, height: 800 },
  20  |     });
  21  |     const player2Context: BrowserContext = await browser.newContext({
  22  |       viewport: { width: 1280, height: 800 },
  23  |     });
  24  | 
  25  |     const hostPage: Page = await hostContext.newPage();
  26  |     const player2Page: Page = await player2Context.newPage();
  27  | 
  28  |     hostPage.on('console', (msg) => console.log('[HOST CONSOLE]', msg.type(), msg.text()));
  29  |     player2Page.on('console', (msg) => console.log('[PLAYER2 CONSOLE]', msg.type(), msg.text()));
  30  | 
  31  |     try {
  32  |       // --- STEP 1: HOST CREATES LOBBY ---
  33  |       console.log('STEP 1: Host creating lobby...');
  34  |       await hostPage.goto('http://localhost:3000');
  35  |       await hostPage.waitForLoadState('networkidle');
  36  | 
  37  |       const createBtn = hostPage.getByRole('button', { name: /Создать лобби/i });
  38  |       await expect(createBtn).toBeVisible({ timeout: 15000 });
  39  |       await expect(createBtn).toBeEnabled({ timeout: 15000 });
  40  |       await createBtn.click();
  41  | 
  42  |       // Wait for redirect to /lobby/[id]
  43  |       await hostPage.waitForURL(/\/lobby\/[a-f0-9-]+/i, { timeout: 20000 });
  44  |       const lobbyUrl = hostPage.url();
  45  |       console.log(`[E2E] Host created lobby URL: ${lobbyUrl}`);
  46  | 
  47  |       await expect(hostPage.getByRole('heading', { name: /Лобби/i })).toBeVisible({ timeout: 20000 });
  48  | 
  49  |       // --- STEP 2: PLAYER 2 JOINS LOBBY ---
  50  |       console.log('STEP 2: Player 2 joining lobby...');
  51  |       await player2Page.goto(lobbyUrl);
  52  |       await player2Page.waitForLoadState('networkidle');
  53  | 
  54  |       await expect(player2Page.getByRole('heading', { name: /Лобби/i })).toBeVisible({ timeout: 20000 });
  55  | 
  56  |       // Verify both pages see 2 members
> 57  |       await expect(hostPage.locator('text=2 участников')).toBeVisible({ timeout: 20000 });
      |                                                           ^ Error: expect(locator).toBeVisible() failed
  58  |       await expect(player2Page.locator('text=2 участников')).toBeVisible({ timeout: 20000 });
  59  | 
  60  |       // Save Screenshot 1 & 2: Lobby Waiting State
  61  |       await hostPage.screenshot({ path: path.join(screenshotsDir, '01_lobby_waiting_host.png'), fullPage: true });
  62  |       await player2Page.screenshot({ path: path.join(screenshotsDir, '02_lobby_waiting_player2.png'), fullPage: true });
  63  |       console.log('Saved lobby waiting screenshots.');
  64  | 
  65  |       // --- STEP 3: GAME 1 - QUANTUM MAZE ---
  66  |       console.log('STEP 3: Testing Game 1 - Quantum Maze...');
  67  |       // Host selects Quantum Maze
  68  |       const qMazeCard = hostPage.locator('h3', { hasText: 'Квантовый Лабиринт' });
  69  |       await qMazeCard.click();
  70  |       await expect(player2Page.locator('span', { hasText: 'Квантовый Лабиринт' })).toBeVisible({ timeout: 10000 });
  71  | 
  72  |       // Player 2 clicks Ready
  73  |       const readyBtn1 = player2Page.getByRole('button', { name: /Я готов!/i });
  74  |       await readyBtn1.click();
  75  |       await expect(player2Page.locator('text=● Готов')).toBeVisible({ timeout: 10000 });
  76  | 
  77  |       // Host starts game
  78  |       const startBtn1 = hostPage.getByRole('button', { name: /Начать игру/i });
  79  |       await expect(startBtn1).toBeEnabled({ timeout: 10000 });
  80  |       await startBtn1.click();
  81  | 
  82  |       // Wait for iframe on both pages
  83  |       const iframeHost1 = hostPage.frameLocator('iframe[src="/games/quantum-maze/index.html"]');
  84  |       const iframeP21 = player2Page.frameLocator('iframe[src="/games/quantum-maze/index.html"]');
  85  | 
  86  |       await expect(iframeHost1.locator('h1')).toHaveText('КВАНТОВЫЙ ЛАБИРИНТ', { timeout: 15000 });
  87  |       await expect(iframeP21.locator('h1')).toHaveText('КВАНТОВЫЙ ЛАБИРИНТ', { timeout: 15000 });
  88  | 
  89  |       // Verify Live WebSockets / SDK roles
  90  |       await expect(iframeHost1.locator('#status-role')).toContainText('Игрок A', { timeout: 15000 });
  91  |       await expect(iframeP21.locator('#status-role')).toContainText('Игрок B', { timeout: 15000 });
  92  | 
  93  |       // Simulate keyboard movements
  94  |       await hostPage.keyboard.press('ArrowRight');
  95  |       await player2Page.keyboard.press('ArrowUp');
  96  |       await hostPage.waitForTimeout(1000);
  97  | 
  98  |       // Save Screenshots 3 & 4: Quantum Maze
  99  |       await hostPage.screenshot({ path: path.join(screenshotsDir, '03_quantum_maze_host.png') });
  100 |       await player2Page.screenshot({ path: path.join(screenshotsDir, '04_quantum_maze_player2.png') });
  101 |       console.log('Saved Quantum Maze screenshots.');
  102 | 
  103 |       // End Game 1 Session
  104 |       const endBtn1 = hostPage.getByRole('button', { name: /Завершить игру/i });
  105 |       await endBtn1.click();
  106 |       await expect(hostPage.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });
  107 |       await expect(player2Page.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });
  108 | 
  109 |       // --- STEP 4: GAME 2 - ORBITAL SYNDICATE ---
  110 |       console.log('STEP 4: Testing Game 2 - Orbital Syndicate...');
  111 |       // Host selects Orbital Syndicate
  112 |       const orbitalCard = hostPage.locator('h3', { hasText: 'Орбитальный Синдикат' });
  113 |       await orbitalCard.click();
  114 | 
  115 |       // Player 2 clicks Ready
  116 |       const readyBtn2 = player2Page.getByRole('button', { name: /Я готов!/i });
  117 |       await readyBtn2.click();
  118 | 
  119 |       // Host starts game
  120 |       const startBtn2 = hostPage.getByRole('button', { name: /Начать игру/i });
  121 |       await expect(startBtn2).toBeEnabled({ timeout: 10000 });
  122 |       await startBtn2.click();
  123 | 
  124 |       // Wait for iframe on both pages
  125 |       const iframeHost2 = hostPage.frameLocator('iframe[src="/games/orbital-syndicate/index.html"]');
  126 |       const iframeP22 = player2Page.frameLocator('iframe[src="/games/orbital-syndicate/index.html"]');
  127 | 
  128 |       await expect(iframeHost2.locator('.game-title')).toHaveText('Орбитальный Синдикат', { timeout: 15000 });
  129 |       await expect(iframeP22.locator('.game-title')).toHaveText('Орбитальный Синдикат', { timeout: 15000 });
  130 | 
  131 |       // Verify Live WebSockets / SDK init logs
  132 |       await expect(iframeHost2.locator('#log-box')).toContainText('Сессия инициализирована', { timeout: 15000 });
  133 |       await expect(iframeP22.locator('#log-box')).toContainText('Сессия инициализирована', { timeout: 15000 });
  134 | 
  135 |       await hostPage.waitForTimeout(1000);
  136 | 
  137 |       // Save Screenshots 5 & 6: Orbital Syndicate
  138 |       await hostPage.screenshot({ path: path.join(screenshotsDir, '05_orbital_syndicate_host.png') });
  139 |       await player2Page.screenshot({ path: path.join(screenshotsDir, '06_orbital_syndicate_player2.png') });
  140 |       console.log('Saved Orbital Syndicate screenshots.');
  141 | 
  142 |       // End Game 2 Session
  143 |       const endBtn2 = hostPage.getByRole('button', { name: /Завершить игру/i });
  144 |       await endBtn2.click();
  145 |       await expect(hostPage.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });
  146 |       await expect(player2Page.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });
  147 | 
  148 |       // --- STEP 5: GAME 3 - SYNCHRONOUS ALCHEMY ---
  149 |       console.log('STEP 5: Testing Game 3 - Synchronous Alchemy...');
  150 |       // Host selects Synchronous Alchemy
  151 |       const alchemyCard = hostPage.locator('h3', { hasText: 'Синхронная Алхимия' });
  152 |       await alchemyCard.click();
  153 | 
  154 |       // Player 2 clicks Ready
  155 |       const readyBtn3 = player2Page.getByRole('button', { name: /Я готов!/i });
  156 |       await readyBtn3.click();
  157 | 
```