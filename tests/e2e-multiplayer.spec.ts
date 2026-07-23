import { test, expect, BrowserContext, Page } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.describe('SLAY Co-op Platform Multi-Context Playwright E2E Tests', () => {
  const screenshotsDir = path.join(__dirname, 'screenshots');

  test.beforeAll(() => {
    if (!fs.existsSync(screenshotsDir)) {
      fs.mkdirSync(screenshotsDir, { recursive: true });
    }
  });

  test('Host & Player 2 Join Lobby, Sync Presence, Launch & Interact in 3 Co-op Games with Visual Screenshots', async ({ browser }) => {
    test.setTimeout(120000);

    // 1. Create two isolated browser contexts for Host and Player 2
    const hostContext: BrowserContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const player2Context: BrowserContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });

    const hostPage: Page = await hostContext.newPage();
    const player2Page: Page = await player2Context.newPage();

    hostPage.on('console', (msg) => console.log('[HOST CONSOLE]', msg.type(), msg.text()));
    player2Page.on('console', (msg) => console.log('[PLAYER2 CONSOLE]', msg.type(), msg.text()));

    try {
      // --- STEP 1: HOST CREATES LOBBY ---
      console.log('STEP 1: Host creating lobby...');
      await hostPage.goto('http://localhost:3000');
      await hostPage.waitForLoadState('networkidle');

      const createBtn = hostPage.getByRole('button', { name: /Создать лобби/i });
      await expect(createBtn).toBeVisible({ timeout: 15000 });
      await expect(createBtn).toBeEnabled({ timeout: 15000 });
      await createBtn.click();

      // Wait for redirect to /lobby/[id]
      await hostPage.waitForURL(/\/lobby\/[a-f0-9-]+/i, { timeout: 20000 });
      const lobbyUrl = hostPage.url();
      console.log(`[E2E] Host created lobby URL: ${lobbyUrl}`);

      await expect(hostPage.getByRole('heading', { name: /Лобби/i })).toBeVisible({ timeout: 20000 });

      // --- STEP 2: PLAYER 2 JOINS LOBBY ---
      console.log('STEP 2: Player 2 joining lobby...');
      await player2Page.goto(lobbyUrl);
      await player2Page.waitForLoadState('networkidle');

      await expect(player2Page.getByRole('heading', { name: /Лобби/i })).toBeVisible({ timeout: 20000 });

      // Verify both pages see 2 members
      await expect(hostPage.locator('text=2 участников')).toBeVisible({ timeout: 20000 });
      await expect(player2Page.locator('text=2 участников')).toBeVisible({ timeout: 20000 });

      // Save Screenshot 1 & 2: Lobby Waiting State
      await hostPage.screenshot({ path: path.join(screenshotsDir, '01_lobby_waiting_host.png'), fullPage: true });
      await player2Page.screenshot({ path: path.join(screenshotsDir, '02_lobby_waiting_player2.png'), fullPage: true });
      console.log('Saved lobby waiting screenshots.');

      // --- STEP 3: GAME 1 - QUANTUM MAZE ---
      console.log('STEP 3: Testing Game 1 - Quantum Maze...');
      // Host selects Quantum Maze
      const qMazeCard = hostPage.locator('h3', { hasText: 'Квантовый Лабиринт' });
      await qMazeCard.click();
      await expect(player2Page.locator('span', { hasText: 'Квантовый Лабиринт' })).toBeVisible({ timeout: 10000 });

      // Player 2 clicks Ready
      const readyBtn1 = player2Page.getByRole('button', { name: /Я готов!/i });
      await readyBtn1.click();
      await expect(player2Page.locator('text=● Готов')).toBeVisible({ timeout: 10000 });

      // Host starts game
      const startBtn1 = hostPage.getByRole('button', { name: /Начать игру/i });
      await expect(startBtn1).toBeEnabled({ timeout: 10000 });
      await startBtn1.click();

      // Wait for iframe on both pages
      const iframeHost1 = hostPage.frameLocator('iframe[src="/games/quantum-maze/index.html"]');
      const iframeP21 = player2Page.frameLocator('iframe[src="/games/quantum-maze/index.html"]');

      await expect(iframeHost1.locator('h1')).toHaveText('КВАНТОВЫЙ ЛАБИРИНТ', { timeout: 15000 });
      await expect(iframeP21.locator('h1')).toHaveText('КВАНТОВЫЙ ЛАБИРИНТ', { timeout: 15000 });

      // Verify Live WebSockets / SDK roles
      await expect(iframeHost1.locator('#status-role')).toContainText('Игрок A', { timeout: 15000 });
      await expect(iframeP21.locator('#status-role')).toContainText('Игрок B', { timeout: 15000 });

      // Simulate keyboard movements
      await hostPage.keyboard.press('ArrowRight');
      await player2Page.keyboard.press('ArrowUp');
      await hostPage.waitForTimeout(1000);

      // Save Screenshots 3 & 4: Quantum Maze
      await hostPage.screenshot({ path: path.join(screenshotsDir, '03_quantum_maze_host.png') });
      await player2Page.screenshot({ path: path.join(screenshotsDir, '04_quantum_maze_player2.png') });
      console.log('Saved Quantum Maze screenshots.');

      // End Game 1 Session
      const endBtn1 = hostPage.getByRole('button', { name: /Завершить игру/i });
      await endBtn1.click();
      await expect(hostPage.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });
      await expect(player2Page.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });

      // --- STEP 4: GAME 2 - ORBITAL SYNDICATE ---
      console.log('STEP 4: Testing Game 2 - Orbital Syndicate...');
      // Host selects Orbital Syndicate
      const orbitalCard = hostPage.locator('h3', { hasText: 'Орбитальный Синдикат' });
      await orbitalCard.click();

      // Player 2 clicks Ready
      const readyBtn2 = player2Page.getByRole('button', { name: /Я готов!/i });
      await readyBtn2.click();

      // Host starts game
      const startBtn2 = hostPage.getByRole('button', { name: /Начать игру/i });
      await expect(startBtn2).toBeEnabled({ timeout: 10000 });
      await startBtn2.click();

      // Wait for iframe on both pages
      const iframeHost2 = hostPage.frameLocator('iframe[src="/games/orbital-syndicate/index.html"]');
      const iframeP22 = player2Page.frameLocator('iframe[src="/games/orbital-syndicate/index.html"]');

      await expect(iframeHost2.locator('.game-title')).toHaveText('Орбитальный Синдикат', { timeout: 15000 });
      await expect(iframeP22.locator('.game-title')).toHaveText('Орбитальный Синдикат', { timeout: 15000 });

      // Verify Live WebSockets / SDK init logs
      await expect(iframeHost2.locator('#log-box')).toContainText('Сессия инициализирована', { timeout: 15000 });
      await expect(iframeP22.locator('#log-box')).toContainText('Сессия инициализирована', { timeout: 15000 });

      await hostPage.waitForTimeout(1000);

      // Save Screenshots 5 & 6: Orbital Syndicate
      await hostPage.screenshot({ path: path.join(screenshotsDir, '05_orbital_syndicate_host.png') });
      await player2Page.screenshot({ path: path.join(screenshotsDir, '06_orbital_syndicate_player2.png') });
      console.log('Saved Orbital Syndicate screenshots.');

      // End Game 2 Session
      const endBtn2 = hostPage.getByRole('button', { name: /Завершить игру/i });
      await endBtn2.click();
      await expect(hostPage.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });
      await expect(player2Page.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });

      // --- STEP 5: GAME 3 - SYNCHRONOUS ALCHEMY ---
      console.log('STEP 5: Testing Game 3 - Synchronous Alchemy...');
      // Host selects Synchronous Alchemy
      const alchemyCard = hostPage.locator('h3', { hasText: 'Синхронная Алхимия' });
      await alchemyCard.click();

      // Player 2 clicks Ready
      const readyBtn3 = player2Page.getByRole('button', { name: /Я готов!/i });
      await readyBtn3.click();

      // Host starts game
      const startBtn3 = hostPage.getByRole('button', { name: /Начать игру/i });
      await expect(startBtn3).toBeEnabled({ timeout: 10000 });
      await startBtn3.click();

      // Wait for iframe on both pages
      const iframeHost3 = hostPage.frameLocator('iframe[src="/games/synchronous-alchemy/index.html"]');
      const iframeP23 = player2Page.frameLocator('iframe[src="/games/synchronous-alchemy/index.html"]');

      await expect(iframeHost3.locator('#recipe-display')).toBeVisible({ timeout: 15000 });
      await expect(iframeP23.locator('#recipe-display')).toBeVisible({ timeout: 15000 });

      // Interact with ingredient drop buttons if enabled
      const btnDropHost = iframeHost3.locator('#btn-drop');
      const btnDropP2 = iframeP23.locator('#btn-drop');

      if (await btnDropHost.isEnabled()) {
        await btnDropHost.click();
      }
      if (await btnDropP2.isEnabled()) {
        await btnDropP2.click();
      }

      await hostPage.waitForTimeout(1000);

      // Save Screenshots 7 & 8: Synchronous Alchemy
      await hostPage.screenshot({ path: path.join(screenshotsDir, '07_synchronous_alchemy_host.png') });
      await player2Page.screenshot({ path: path.join(screenshotsDir, '08_synchronous_alchemy_player2.png') });
      console.log('Saved Synchronous Alchemy screenshots.');

      // End Game 3 Session
      const endBtn3 = hostPage.getByRole('button', { name: /Завершить игру/i });
      await endBtn3.click();
      await expect(hostPage.locator('text=Выбор Игры')).toBeVisible({ timeout: 10000 });

      console.log('SUCCESS: All 3 games tested in multi-context E2E setup!');
    } finally {
      await hostContext.close();
      await player2Context.close();
    }
  });
});
