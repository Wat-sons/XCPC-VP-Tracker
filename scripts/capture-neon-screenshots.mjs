import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PORT = 4318;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const OUT = new URL('../docs/evidence/', import.meta.url);
const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: new URL('..', import.meta.url),
  stdio: 'ignore',
});

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch(ORIGIN);
      if (response.ok) return;
    } catch {
      /* server still starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Preview server did not start at ${ORIGIN}`);
}

try {
  await mkdir(OUT, { recursive: true });
  await waitForServer();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();
  await page.goto(ORIGIN);
  await page.waitForFunction(() => !document.getElementById('boot'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: fileURLToPath(new URL('neon-arena-desktop.png', OUT)) });

  await page.locator('.card[data-id="c066"] .title-toggle').click();
  await page.locator('.archive__head').evaluate((node) => node.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: fileURLToPath(new URL('neon-arena-archive.png', OUT)) });
  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(ORIGIN);
  await mobilePage.waitForFunction(() => !document.getElementById('boot'));
  await mobilePage.waitForTimeout(500);
  await mobilePage.screenshot({ path: fileURLToPath(new URL('neon-arena-mobile.png', OUT)) });
  await mobilePage.locator('.card[data-id="c066"] .title-toggle').click();
  await mobilePage.locator('.archive__head').evaluate((node) => node.scrollIntoView({ block: 'start' }));
  await mobilePage.waitForTimeout(500);
  await mobilePage.screenshot({ path: fileURLToPath(new URL('neon-arena-mobile-archive.png', OUT)) });
  await mobile.close();

  await browser.close();
  console.log('NEON ARENA screenshots saved in docs/evidence/');
} finally {
  server.kill();
}
