const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { get } = require('node:http');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { test, before, after } = require('node:test');
const { mkdir } = require('node:fs/promises');
const { launch } = require('../goal01/browser.cjs');

let server, origin, browser;
const screens = resolve(__dirname, '../goal01/results/screens');
before(async () => {
  server = spawn('python3', ['tools/merge_preview.py', '--port', '0'], {
    cwd: resolve(__dirname, '../..'), stdio: ['ignore', 'pipe', 'ignore'],
  });
  const [first] = await once(server.stdout, 'data');
  origin = new URL(first.toString().trim()).origin;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  browser = await launch();
  await mkdir(screens, { recursive: true });
});
after(async () => { try { await browser?.close(); } finally { server?.kill(); } });

function request(url) {
  return new Promise((resolve, reject) => {
    get(url, async response => {
      try {
        const chunks = [];
        for await (const chunk of response) chunks.push(chunk);
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks) });
      } catch (error) { reject(error); }
    }).on('error', reject);
  });
}

async function preview(viewport, callback) {
  const context = await browser.newContext({ viewport, offline: true, serviceWorkers: 'block' });
  const blocked = [];
  const errors = [];
  try {
    await context.route('**/*', async route => {
      const address = new URL(route.request().url());
      if (address.origin !== origin || route.request().method() !== 'GET') {
        blocked.push(address.origin);
        return route.abort();
      }
      return route.fulfill(await request(address));
    });
    await context.routeWebSocket('**/*', socket => { blocked.push('websocket'); return socket.close(); });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    await page.goto(origin + '/');
    await page.waitForFunction(() => document.querySelector('#version').textContent.includes('GOAL 03'));
    await callback(page);
    assert.deepEqual(errors, []);
    assert.deepEqual(blocked, [], 'CSP rejected unauthorized requests before network dispatch');
  } finally { await context.close(); }
}
const state = page => page.locator('#state').textContent();
const click = (page, id) => page.locator('#' + id).click();
async function start(page, scenario) {
  await page.locator('#scenario').selectOption(scenario);
  await click(page, 'prepare');
  assert.equal(await state(page), 'READY');
  await click(page, 'arm');
  assert.equal(await state(page), 'ARMED');
  await click(page, 'start');
  assert.equal(await state(page), 'RUNNING');
  assert.equal(await page.locator('#master').isDisabled(), true);
}

test('M07 desktop preview completes both vehicles and preserves synthetic-only network policy', { timeout: 25000 }, async () => {
  await preview({ width: 1260, height: 900 }, async page => {
    assert.equal((await request(origin + '/supabase-config.js')).status, 404);
    const response = await request(origin + '/');
    assert.match(response.headers['content-security-policy'], /connect-src 'none'/);
    const denied = await page.evaluate(() => fetch('https://outside.fixture.invalid/').then(() => false, () => true));
    assert.equal(denied, true);
    await start(page, 'both-moving');
    await page.screenshot({ path: resolve(screens, 'M07-desktop.png'), fullPage: true });
    await page.clock.runFor(13000);
    assert.equal(await state(page), 'COMPLETE');
    assert.match(await page.locator('#notice').textContent(), /実績.*目標偏差/);
    await page.screenshot({ path: resolve(screens, 'M07-complete.png'), fullPage: true });
  });
});

test('M08 mobile waiting scenarios suppress notices on disconnect and require fresh approval', { timeout: 25000 }, async () => {
  await preview({ width: 390, height: 844 }, async page => {
    await page.locator('#master').selectOption('merge');
    await start(page, 'main-waiting');
    assert.match(await page.locator('#notice').textContent(), /模擬発車まで/);
    await page.screenshot({ path: resolve(screens, 'M08-mobile.png'), fullPage: true });
    await page.locator('#link').uncheck();
    assert.equal(await state(page), 'ABORT');
    assert.equal(await page.locator('#notice').textContent(), '');
    await page.screenshot({ path: resolve(screens, 'M08-abort.png'), fullPage: true });
    await page.locator('#link').check();
    await page.clock.runFor(5000);
    assert.equal(await state(page), 'ABORT');
    await click(page, 'reset');
    await start(page, 'merge-waiting');
    await page.clock.runFor(13000);
    assert.equal(await state(page), 'COMPLETE');
  });
});
