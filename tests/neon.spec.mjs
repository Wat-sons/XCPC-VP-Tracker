import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

const STORAGE_KEY = 'xcpc-vp-tracker-v2';
const SOUND_KEY = 'xcpc-vp-sound-v1';

async function openFresh(page) {
  await page.goto('/');
  await page.waitForFunction(() => !document.getElementById('boot'));
  await expect(page.locator('.neon-brand')).toBeVisible();
  await expect(page.locator('#s-contest')).toHaveText('160');
}

async function readState(page, key = STORAGE_KEY) {
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
}

async function writeState(page, state, key = STORAGE_KEY) {
  await page.evaluate(({ k, v }) => localStorage.setItem(k, JSON.stringify(v)), {
    k: key,
    v: state,
  });
  await page.reload();
}

async function clickCardToggle(page, id) {
  const card = page.locator(`.card[data-id="${id}"]`);
  const toggle = card.locator('.title-toggle');
  await toggle.click();
  return card;
}

test('renders the NEON ARENA shell with real baseline telemetry', async ({ page }) => {
  await openFresh(page);

  await expect(page).toHaveTitle(/NEON ARENA/);
  await expect(page.locator('#player-name')).toHaveText('QUCHEN_');
  await expect(page.locator('#player-level')).toHaveText(/^LV\. \d{2}$/);
  await expect(page.locator('#player-rank')).not.toBeEmpty();
  await expect(page.locator('#exp-text')).toHaveText(/^\d{1,3}% EXP$/);
  await expect(page.locator('.hud-metric')).toHaveCount(4);
  await expect(page.locator('#sys-date')).toHaveText(/^\d{4}\.\d{2}\.\d{2}$/);
  await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-pressed', 'false');

  const totalProblems = Number(await page.locator('#s-prob').textContent());
  await expect(page.locator('.p')).toHaveCount(totalProblems);
  expect(totalProblems).toBeGreaterThan(1000);

  const contestCards = page.locator('.card');
  await expect(contestCards).toHaveCount(160);
  await expect(page.locator('.year-group')).toHaveCount(7);
  await expect(page.locator('.year-group').first()).toHaveAttribute('data-year', '2020');
  await expect(page.locator('.card.open')).toHaveCount(0);
  await expect(page.locator('#achievements-list')).toBeVisible();
  const saved = await readState(page);
  expect(saved).toHaveProperty('vp');
  expect(saved).toHaveProperty('prob');
  expect(saved).toHaveProperty('open');
  expect(Array.isArray(saved.seeded.repo)).toBe(true);
  expect(Array.isArray(saved.seeded.cf)).toBe(true);
  expect(Object.values(saved.vp).some((v) => v && v.on && v.src === 'cf')).toBe(true);

  const unlocked = page.locator('.achievement.is-unlocked');
  await expect(unlocked).toHaveCount(3);
  for (const id of ['first-blood', 'perfect-run', 'archivist']) {
    await expect(page.locator(`.achievement[data-achievement="${id}"]`)).toHaveClass(/is-unlocked/);
  }
  await expect(page.locator('#achievement-count')).toHaveText('3 / 6');
  await expect(page.locator('[data-achievement="problem-hunter"]')).toHaveClass(/is-locked/);
  await expect(page.locator('[data-achievement="problem-hunter"]')).toContainText('585 / 1000');
  await expect(page.locator('[data-achievement="vp-veteran"]')).toHaveClass(/is-locked/);
  await expect(page.locator('[data-achievement="vp-veteran"]')).toContainText('40 / 100');
  const ghost = page.locator('[data-achievement="ghost-protocol"]');
  await expect(ghost).toHaveClass(/is-hidden/);
  await expect(ghost.locator('.achievement__title')).toHaveText('???');
  await expect(ghost.locator('.achievement__desc')).not.toContainText('1344');
  await expect(ghost.locator('.achievement__desc')).not.toContainText('全部');
  await expect(page.locator('[data-achievement="night-owl"]')).toHaveCount(0);
  await expect(page.locator('.ach-footnote')).toContainText('不显示解锁日期');
});

test('archives contests by year and keeps the first mission close to the first screen', async ({ page }) => {
  await openFresh(page);
  const years = await page.locator('.year-group').evaluateAll((nodes) => nodes.map((node) => node.dataset.year));
  expect(years).toEqual(['2020', '2021', '2022', '2023', '2024', '2025', '2026']);
  await expect(page.locator('.year-group[data-year="2020"] .card')).toHaveCount(11);
  await expect(page.locator('.year-group[data-year="2025"] .card')).toHaveCount(60);

  const desktop = await page.evaluate(() => {
    const archive = document.querySelector('.archive-zone').getBoundingClientRect();
    const firstCard = document.querySelector('.card').getBoundingClientRect();
    return { archiveTop: Math.round(archive.top + scrollY), firstCardTop: Math.round(firstCard.top + scrollY) };
  });
  expect(desktop.archiveTop).toBeLessThan(850);
  expect(desktop.firstCardTop).toBeLessThan(1000);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForFunction(() => !document.getElementById('boot'));
  const mobile = await page.evaluate(() => {
    const archive = document.querySelector('.archive-zone').getBoundingClientRect();
    const firstCard = document.querySelector('.card').getBoundingClientRect();
    return {
      archiveTop: Math.round(archive.top + scrollY),
      firstCardTop: Math.round(firstCard.top + scrollY),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(mobile.archiveTop).toBeLessThan(1500);
  expect(mobile.firstCardTop).toBeLessThan(1650);
  expect(mobile.overflow).toBeLessThanOrEqual(1);
});

test('keeps the original search, filters, count and expand/collapse behaviour', async ({ page }) => {
  await openFresh(page);
  const cards = page.locator('.card');

  await page.locator('#q').fill('南京');
  await expect(cards).toHaveCount(6);
  expect(await page.locator('.year-group').count()).toBeGreaterThan(0);
  await expect(page.locator('#result-count')).toContainText('6');
  await page.locator('#q').fill('Nanjing');
  await expect(cards).toHaveCount(6);
  await page.locator('#q').fill('guilin');
  await expect(cards).toHaveCount(3);
  await page.locator('#q').fill('no-such-contest-xyz');
  await expect(page.locator('.archive-empty')).toBeVisible();
  await page.locator('#clear-filters').click();
  await expect(cards).toHaveCount(160);

  await page.locator('#f-series').selectOption('CCPC');
  await expect(cards).toHaveCount(34);
  await page.locator('#f-series').selectOption('');
  await page.locator('#f-cat').selectOption('online');
  await expect(cards).toHaveCount(12);
  await page.locator('#f-cat').selectOption('');
  await page.locator('#f-year').selectOption('2020');
  await expect(cards).toHaveCount(11);
  await expect(page.locator('.year-group')).toHaveCount(1);
  await page.locator('#f-year').selectOption('');
  await page.locator('#f-status').selectOption('has');
  await expect(cards).toHaveCount(18);
  await page.locator('#f-status').selectOption('');
  await page.locator('#f-sort').selectOption('unsolved');
  await expect(page.locator('.year-group')).toHaveCount(7);
  await expect(page.locator('.year-group').first()).toHaveAttribute('data-year', '2020');
  await page.locator('#f-sort').selectOption('year');

  await page.locator('#b-collapse').click();
  await expect(page.locator('.card.open')).toHaveCount(0);
  await page.locator('#b-expand').click();
  await expect(page.locator('.card.open')).toHaveCount(160);
  await page.locator('#b-collapse').click();

  const firstCard = cards.first();
  await firstCard.locator('.title-toggle').click();
  await expect(firstCard).toHaveClass(/open/);
  await expect(firstCard.locator('.title-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(firstCard.locator('.card__body')).toBeVisible();
  await firstCard.locator('.title-toggle').click();
  await expect(firstCard).not.toHaveClass(/open/);
  await expect(firstCard.locator('.title-toggle')).toHaveAttribute('aria-expanded', 'false');
});

test('cycles problem states, clears by right click, and persists across reloads', async ({ page }) => {
  await openFresh(page);
  const saved = await readState(page);
  saved.prob['c066/A'] = { st: 0, src: 'me' };
  await writeState(page, saved);

  await clickCardToggle(page, 'c066');
  const chip = page.locator('.card[data-id="c066"] .p[data-p="A"]');
  await expect(chip).toHaveAttribute('data-state', 'none');

  await chip.click();
  await expect(chip).toHaveAttribute('data-state', 'solved');
  await expect(chip).toHaveClass(/state-solved/);
  await page.reload();
  await expect(page.locator('.card[data-id="c066"] .p[data-p="A"]')).toHaveAttribute('data-state', 'solved');
  expect((await readState(page)).prob['c066/A']).toMatchObject({ st: 1, src: 'me' });

  const reloadedChip = page.locator('.card[data-id="c066"] .p[data-p="A"]');
  await reloadedChip.click();
  await expect(reloadedChip).toHaveAttribute('data-state', 'review');
  await expect(reloadedChip).toHaveClass(/state-review/);
  await reloadedChip.click();
  await expect(reloadedChip).toHaveAttribute('data-state', 'none');

  await reloadedChip.click();
  await expect(reloadedChip).toHaveAttribute('data-state', 'solved');
  await reloadedChip.click({ button: 'right' });
  await expect(reloadedChip).toHaveAttribute('data-state', 'none');
  expect((await readState(page)).prob['c066/A']).toMatchObject({ st: 0, src: 'me' });

  await reloadedChip.click();
  await expect(reloadedChip).toHaveAttribute('data-state', 'solved');
  await reloadedChip.press('Delete');
  await expect(reloadedChip).toHaveAttribute('data-state', 'none');

  const expandAll = await page.locator('#b-expand').click();
  await expect(page.locator('.card.open')).toHaveCount(160);
  await page.locator('#b-collapse').click();
});

test('reads the legacy numeric/boolean archive shape without losing progress', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'xcpc-vp-tracker-v2',
      JSON.stringify({
        vp: { c066: true },
        prob: { 'c066/A': 1, 'c066/B': 2, 'c066/C': 0 },
        open: { c066: true },
        seeded: [],
      }),
    );
  });
  await page.goto('/');
  await expect(page.locator('.neon-brand')).toBeVisible();
  const card = page.locator('.card[data-id="c066"]');
  await expect(card).toHaveClass(/open/);
  await expect(card.locator('.vp')).toHaveAttribute('aria-pressed', 'true');
  await expect(card.locator('.p[data-p="A"]')).toHaveAttribute('data-state', 'solved');
  await expect(card.locator('.p[data-p="B"]')).toHaveAttribute('data-state', 'review');
  await expect(card.locator('.p[data-p="C"]')).toHaveAttribute('data-state', 'none');

  const saved = await readState(page);
  expect(saved.vp.c066).toBe(true);
  expect(saved.prob['c066/A']).toBe(1);
  expect(saved.prob['c066/B']).toBe(2);
  expect(saved.seeded).toHaveProperty('repo');
  expect(saved.seeded).toHaveProperty('cf');
});

test('manual edits are never overwritten by repository or CF seeding', async ({ page }) => {
  await openFresh(page);
  const before = await readState(page);
  const seededKey = Object.keys(before.prob).find((key) => {
    const value = before.prob[key];
    return value && value.st === 1 && (value.src === 'repo' || value.src === 'cf');
  });
  expect(seededKey).toBeTruthy();
  const [cid, pid] = seededKey.split('/');

  before.prob[seededKey] = { st: 2, src: 'me' };
  const cfVp = Object.keys(before.vp).find((id) => before.vp[id] && before.vp[id].on);
  before.vp[cfVp] = { on: false, src: 'me' };
  await writeState(page, before);
  await page.reload();

  const after = await readState(page);
  expect(after.prob[seededKey]).toMatchObject({ st: 2, src: 'me' });
  expect(after.vp[cfVp]).toMatchObject({ on: false, src: 'me' });
  if (!(await page.locator(`.card[data-id="${cid}"]`).evaluate((el) => el.classList.contains('open')))) {
    await clickCardToggle(page, cid);
  }
  await expect(page.locator(`.card[data-id="${cid}"] .p[data-p="${pid.replace(/"/g, '\\"')}"]`)).toHaveAttribute(
    'data-state',
    'review',
  );
});

test('toggles whole-contest VP and unlocks data-backed achievements', async ({ page }) => {
  await openFresh(page);
  const state = await readState(page);
  // Clear every seeded VP first so FIRST BLOOD and PERFECT RUN are genuinely locked.
  Object.keys(state.vp).forEach((id) => {
    state.vp[id] = { on: false, src: 'me' };
  });
  state.vp.c066 = { on: false, src: 'me' };
  const problemIds = await page
    .locator('.card[data-id="c066"] .p')
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.p));
  expect(problemIds.length).toBeGreaterThan(0);
  problemIds.forEach((pid) => {
    state.prob[`c066/${pid}`] = { st: 1, src: 'me' };
  });
  await writeState(page, state);

  const card = page.locator('.card[data-id="c066"]');
  const vp = card.locator('.vp');
  await expect(vp).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-achievement="first-blood"]')).not.toHaveClass(/is-unlocked/);
  await expect(page.locator('[data-achievement="perfect-run"]')).not.toHaveClass(/is-unlocked/);
  await vp.click();
  await expect(page.locator('.card[data-id="c066"] .vp')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#achievement-toast')).toBeVisible();
  await expect(page.locator('#achievement-toast')).toContainText(/PERFECT RUN|FIRST BLOOD/);
  await expect(page.locator('[data-achievement="first-blood"]')).toHaveClass(/is-unlocked/);
  await expect(page.locator('[data-achievement="perfect-run"]')).toHaveClass(/is-unlocked/);
  expect((await readState(page)).vp.c066).toMatchObject({ on: true, src: 'me' });
  await page.reload();
  await expect(page.locator('.card[data-id="c066"] .vp')).toHaveAttribute('aria-pressed', 'true');
});

test('exports the legacy JSON schema and imports both old and current payloads', async ({ page }) => {
  await openFresh(page);
  const state = await readState(page);
  state.vp.c099 = { on: true, src: 'me' };
  state.prob['c099/A'] = { st: 2, src: 'me' };
  await writeState(page, state);

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#b-export').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^xcpc-vp-progress-\d{8}-\d{4}\.json$/);
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(Object.keys(exported).sort()).toEqual(['app', 'exportedAt', 'prob', 'seeded', 'version', 'vp'].sort());
  expect(exported.app).toBe('xcpc-vp-tracker');
  expect(exported.version).toBe(1);
  expect(exported.vp.c099).toMatchObject({ on: true, src: 'me' });
  expect(exported.prob['c099/A']).toMatchObject({ st: 2, src: 'me' });
  expect(Array.isArray(exported.seeded.repo)).toBe(true);

  const importData = {
    app: 'xcpc-vp-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    vp: { c024: { on: true, src: 'me' } },
    prob: { 'c024/A': { st: 2, src: 'me' } },
    seeded: [],
  };
  const chooserPromise = page.waitForEvent('filechooser');
  const dialogPromise = page.waitForEvent('dialog').then((dialog) => dialog.accept());
  await page.locator('#b-import').click();
  const chooser = await chooserPromise;
  await chooser.setFiles({
    name: 'xcpc-progress-legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(importData)),
  });
  await dialogPromise;
  await expect(page.locator('#toast')).toContainText('已导入进度');
  const imported = await readState(page);
  expect(imported.vp.c024).toMatchObject({ on: true, src: 'me' });
  expect(imported.prob['c024/A']).toMatchObject({ st: 2, src: 'me' });
  expect(imported.seeded).toEqual({ repo: [], cf: [] });
  await expect(page.locator('.card[data-id="c024"] .vp')).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(page.locator('.card[data-id="c024"] .vp')).toHaveAttribute('aria-pressed', 'true');
});

test('reset clears manual and seeded progress only after confirmation', async ({ page }) => {
  await openFresh(page);
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('#b-reset').click();
  await expect(page.locator('#s-vp')).not.toHaveText('0');

  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#b-reset').click();
  await expect(page.locator('#s-vp')).toHaveText('0');
  await expect(page.locator('#s-doing')).toHaveText('0');
  await expect(page.locator('#s-solved')).toHaveText('0');
  await expect(page.locator('#toast')).toContainText('已重置');
  const state = await readState(page);
  expect(state.vp).toEqual({});
  expect(state.prob).toEqual({});
  expect(state.seeded).toEqual({ repo: [], cf: [] });
});

test('respects sound preference, reduced motion and corrupt local storage safely', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('xcpc-vp-tracker-v2', '{broken json');
    localStorage.setItem('xcpc-vp-sound-v1', '1');
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.neon-brand')).toBeVisible();
  await expect(page.locator('#s-contest')).toHaveText('160');
  await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#boot')).toBeHidden();
  const animation = await page.locator('.neon-brand').evaluate((el) => getComputedStyle(el).animationName);
  expect(animation).toBe('none');
  await page.locator('#sound-toggle').click();
  await expect(page.locator('#sound-toggle')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate((key) => localStorage.getItem(key), SOUND_KEY)).toBe('0');
});

test('mobile layout has no horizontal overflow and keeps controls/taps usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFresh(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.locator('#q')).toBeVisible();
  await expect(page.locator('#b-export')).toBeVisible();
  await expect(page.locator('#achievements-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#achievements-list')).toBeHidden();
  await page.locator('#achievements-toggle').click();
  await expect(page.locator('#achievements-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#achievements-list')).toBeVisible();

  const first = page.locator('.card').first();
  await first.locator('.title-toggle').click();
  const chip = first.locator('.p').first();
  await chip.scrollIntoViewIfNeeded();
  const box = await chip.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await chip.click();
  await expect(chip).toHaveAttribute('data-state', /solved|review/);

  await page.setViewportSize({ width: 768, height: 900 });
  await page.reload();
  await expect(page.locator('.neon-brand')).toBeVisible();
  await expect(page.locator('#achievements-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#achievements-list')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
});

test('has no serious or critical accessibility violations', async ({ page }) => {
  await openFresh(page);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const blocking = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  expect(
    blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => n.target) })),
  ).toEqual([]);
});
