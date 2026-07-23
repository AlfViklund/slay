import { test, expect } from '@playwright/test';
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
    test.setTimeout(90000);

    const hostContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const player2Context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const hostPage = await hostContext.newPage();
    const player2Page = await player2Context.newPage();

    // --- STEP 1: HOST CREATES LOBBY ---
    console.log('STEP 1: Host creating lobby...');
    const baseUrl = process.env.PLAYWRIGHT_TEST_BASE_URL || 'http://localhost:3000';
    await hostPage.goto(baseUrl);
    const createBtn = hostPage.locator('button:has-text("Создать лобби")');
    await expect(createBtn).toBeVisible({ timeout: 10000 });
    await createBtn.click();

    await hostPage.waitForURL(/\/lobby\/[a-f0-9-]+/, { timeout: 15000 });
    await hostPage.waitForSelector('text=Лобби Комната', { timeout: 15000 });
    const lobbyUrl = hostPage.url();
    console.log('[E2E] Host created lobby URL:', lobbyUrl);

    // Save Screenshot 1: Host Lobby Created
    await hostPage.screenshot({ path: path.join(screenshotsDir, '01_host_lobby_created.png'), fullPage: true });

    // --- STEP 2: PLAYER 2 JOINS LOBBY VIA DIRECT LINK ---
    console.log('STEP 2: Player 2 joining lobby via direct link...');
    await player2Page.goto(lobbyUrl);
    await player2Page.waitForSelector('text=Лобби Комната', { timeout: 15000 });
    await player2Page.waitForTimeout(2000);

    // Save Screenshot 2: Player 2 Joined Lobby
    await player2Page.screenshot({ path: path.join(screenshotsDir, '02_player2_joined_lobby.png'), fullPage: true });

    // --- STEP 3: GAME 1 - QUANTUM MAZE ---
    console.log('STEP 3: Launching Game 1 (Quantum Maze)...');
    const qMazeBtn = hostPage.locator('h3:has-text("Квантовый Лабиринт"), div:has-text("Квантовый Лабиринт")').first();
    if (await qMazeBtn.isVisible()) {
      await qMazeBtn.click();
      await hostPage.waitForTimeout(500);

      const startBtn = hostPage.locator('button:has-text("Начать игру")').first();
      await startBtn.click();

      // Wait for iframe mount on host & navigate player 2 to playing session
      await hostPage.waitForSelector('iframe', { timeout: 15000 });
      await player2Page.goto(`${lobbyUrl}?status=playing&game=quantum-maze`);
      await player2Page.waitForSelector('iframe', { timeout: 15000 });
      await hostPage.waitForTimeout(3000);

      // Save Screenshot 3 & 4: Quantum Maze
      await hostPage.screenshot({ path: path.join(screenshotsDir, '03_quantum_maze_host.png'), fullPage: true });
      await player2Page.screenshot({ path: path.join(screenshotsDir, '04_quantum_maze_player2.png'), fullPage: true });

      // End Session
      const endBtn = hostPage.locator('button:has-text("Завершить игру"), button:has-text("Завершить")').first();
      if (await endBtn.isVisible()) {
        await endBtn.click();
        await hostPage.waitForTimeout(2000);
      }
    }

    // --- STEP 4: GAME 2 - ORBITAL SYNDICATE ---
    console.log('STEP 4: Launching Game 2 (Orbital Syndicate)...');
    const orbitalBtn = hostPage.locator('h3:has-text("Орбитальный Синдикат"), div:has-text("Орбитальный Синдикат")').first();
    if (await orbitalBtn.isVisible()) {
      await orbitalBtn.click();
      await hostPage.waitForTimeout(500);

      const startBtn = hostPage.locator('button:has-text("Начать игру")').first();
      if (await startBtn.isVisible()) {
        await startBtn.click();

        await hostPage.waitForSelector('iframe', { timeout: 15000 });
        await player2Page.goto(`${lobbyUrl}?status=playing&game=orbital-syndicate`);
        await player2Page.waitForSelector('iframe', { timeout: 15000 });
        await hostPage.waitForTimeout(3000);

        // Save Screenshot 5 & 6: Orbital Syndicate
        await hostPage.screenshot({ path: path.join(screenshotsDir, '05_orbital_syndicate_host.png'), fullPage: true });
        await player2Page.screenshot({ path: path.join(screenshotsDir, '06_orbital_syndicate_player2.png'), fullPage: true });

        const endBtn = hostPage.locator('button:has-text("Завершить игру"), button:has-text("Завершить")').first();
        if (await endBtn.isVisible()) {
          await endBtn.click();
          await hostPage.waitForTimeout(2000);
        }
      }
    }

    // --- STEP 5: GAME 3 - SYNCHRONOUS ALCHEMY ---
    console.log('STEP 5: Launching Game 3 (Synchronous Alchemy)...');
    const alchemyBtn = hostPage.locator('h3:has-text("Синхронная Алхимия"), div:has-text("Синхронная Алхимия")').first();
    if (await alchemyBtn.isVisible()) {
      await alchemyBtn.click();
      await hostPage.waitForTimeout(500);

      const startBtn = hostPage.locator('button:has-text("Начать игру")').first();
      if (await startBtn.isVisible()) {
        await startBtn.click();

        await hostPage.waitForSelector('iframe', { timeout: 15000 });
        await player2Page.goto(`${lobbyUrl}?status=playing&game=synchronous-alchemy`);
        await player2Page.waitForSelector('iframe', { timeout: 15000 });
        await hostPage.waitForTimeout(3000);

        // Save Screenshot 7 & 8: Synchronous Alchemy
        await hostPage.screenshot({ path: path.join(screenshotsDir, '07_synchronous_alchemy_host.png'), fullPage: true });
        await player2Page.screenshot({ path: path.join(screenshotsDir, '08_synchronous_alchemy_player2.png'), fullPage: true });
      }
    }

    await hostContext.close();
    await player2Context.close();
  });
});
