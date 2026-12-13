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
  server = spawn('python3', ['tools/merge_preview.py', '--port', '0', '--gsi-map', '--gsi-tile-access-confirmed'], {
    cwd: resolve(__dirname, '../..'), stdio: ['ignore', 'pipe', 'ignore'],
  });
  const [first] = await once(server.stdout, 'data');
  origin = new URL(first.toString().split('\n')[0].trim()).origin;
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

async function preview(viewport, callback, initialize, options = {}) {
  const context = await browser.newContext({ viewport, offline: true, serviceWorkers: 'block', ...options.device });
  const blocked = [];
  const errors = [];
  try {
    await context.route('**/*', async route => {
      const address = new URL(route.request().url());
      if (options.tile && route.request().method() === 'GET' && /^https:\/\/maps\.gsi\.go\.jp\/xyz\/(std|seamlessphoto)\/\d+\/\d+\/\d+\.(png|jpg)$/.test(address.href)) {
        return options.tile(route, address);
      }
      if (address.origin !== origin || route.request().method() !== 'GET') {
        blocked.push(address.origin);
        return route.abort();
      }
      return route.fulfill(await request(address));
    });
    await context.routeWebSocket('**/*', socket => { blocked.push('websocket'); return socket.close(); });
    if (initialize) await context.addInitScript(initialize);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    await page.goto(origin + (options.path ?? '/'));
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

test('M11 ETA compare, sector OFF and exclusive adjusted-terminal HMI', { timeout: 25000 }, async () => {
  await preview({ width: 1100, height: 840 }, async page => {
    await start(page, 'both-moving');
    assert.match(await page.locator('#predictions').textContent(), /main A: [\d.]+ s \/ B: [\d.]+ s \/ C: [\d.]+ s/);
    await page.locator('#terminal').selectOption('main');
    assert.equal(await page.locator('#instruction').textContent(), '');
    await page.locator('#terminal').selectOption('merge');
    assert.equal(await page.locator('#instruction').textContent(), 'SPEED UP');
    await click(page, 'abort');
    assert.equal(await state(page), 'ABORT');
    assert.equal(await page.locator('#instruction').textContent(), '');
    assert.equal(await page.locator('#main-eta').textContent(), 'INVALID');
    await page.locator('#terminal').selectOption('setup-desk');
    await click(page, 'reset');
    await page.locator('#settings details summary').click();
    await page.locator('#sectors-enabled').uncheck();
    await start(page, 'both-moving');
    assert.match(await page.locator('#predictions').textContent(), /main A: [\d.]+ s \/ B: — \/ C: —/);
    assert.match(await page.locator('#main-eta').textContent(), /^\d/);
  });
});

test('M12 injected faults, invalid ETA, reason, cancellation and controlled recovery', { timeout: 35000 }, async () => {
  await preview({ width: 840, height: 720 }, async page => {
    for (const [fault, reason] of [
      ['stale', 'stale'], ['accuracy', 'accuracy'], ['missing', 'missing'], ['clock', 'clock'],
      ['off-route', 'off-route'], ['projection', 'projection-invalid'], ['notification', 'notification'],
    ]) {
      await start(page, 'main-waiting');
      await page.locator('#fault').selectOption(fault);
      await page.clock.runFor(fault === 'stale' ? 1400 : 250);
      assert.equal(await state(page), 'ABORT', fault);
      assert.match(await page.locator('#status').textContent(), new RegExp('INVALID / ' + reason));
      assert.equal(await page.locator('#notice').textContent(), '');
      assert.equal(await page.locator('#reset').isDisabled(), true);
      await page.locator('#fault').selectOption('');
      assert.equal(await state(page), 'ABORT');
      await click(page, 'reset');
      assert.equal(await state(page), 'SETUP');
    }
    await start(page, 'main-waiting');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await state(page), 'ABORT');
    assert.match(await page.locator('#status').textContent(), /hidden/);
  });
});

test('M13 landscape route editing, import/export, chart, locale and theme', { timeout: 25000 }, async () => {
  await preview({ width: 844, height: 390 }, async page => {
    await page.locator('#lang').selectOption('en');
    await page.locator('#theme').selectOption('light');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    assert.equal(await page.locator('h1').textContent(), 'Merge test preview');
    await page.locator('#route-settings summary').first().click();
    const original = await page.locator('#route-summary').textContent();
    await page.locator('#route-text').fill('lat,lng\n0,0\n0,0.001\n0,0.002\n');
    await click(page, 'route-import');
    assert.notEqual(await page.locator('#route-summary').textContent(), original);
    await click(page, 'route-undo');
    assert.equal(await page.locator('#route-summary').textContent(), original);
    await click(page, 'route-redo');
    await click(page, 'route-reverse');
    await click(page, 'route-move');
    await page.locator('#point-lat').fill('0.00001');
    await page.locator('#point-lng').fill('.0015');
    await click(page, 'route-add');
    assert.equal(await page.locator('#route-point option').count(), 4);
    await click(page, 'route-remove');
    assert.equal(await page.locator('#route-point option').count(), 3);
    await click(page, 'route-undo');
    assert.equal(await page.locator('#route-point option').count(), 4);
    await page.locator('#route-format').selectOption('gpx');
    const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'route-export')]);
    assert.equal(file.suggestedFilename(), 'route.gpx');
    assert.match(await page.locator('#route-text').inputValue(), /<gpx /);
    await page.locator('#map-style').selectOption('aerial');
    await click(page, 'locate');
    assert.match(await page.locator('#location').textContent(), /\d+\.\d+,/);
    await page.locator('#axis').selectOption('time');
    await page.locator('#route-settings summary').last().click();
    await page.locator('#sector-json').fill('[{"id":"c","mode":"Constant","startM":0,"endM":30}]');
    await page.locator('#sector-json').blur();
    assert.equal(await page.locator('#route-error').textContent(), '');
    await page.screenshot({ path: resolve(screens, 'M13-editor.png'), fullPage: true });
  });
});

test('M14 Run ID continuity, record export and restore settings without authorization', { timeout: 25000 }, async () => {
  const { readFile } = require('node:fs/promises');
  await preview({ width: 1040, height: 880 }, async page => {
    await page.locator('#session-id').fill('TRIAL-12');
    await page.locator('#settings details summary').click();
    await page.locator('#method').selectOption('A');
    await click(page, 'save-settings');
    await start(page, 'both-moving');
    await page.clock.runFor(13000);
    assert.equal(await state(page), 'COMPLETE');
    await click(page, 'reset');
    await start(page, 'main-waiting');
    await click(page, 'abort');
    const [file] = await Promise.all([page.waitForEvent('download'), click(page, 'download-records')]);
    const [finished, aborted] = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(finished.sessionId, 'TRIAL-12');
    assert.equal(aborted.sessionId, 'TRIAL-12');
    assert.notEqual(finished.runId, aborted.runId);
    assert.equal(finished.SUMMARY.result, 'complete');
    assert.ok(Math.abs(finished.SUMMARY.actual.timeS - 2) <= .001);
    assert.equal(aborted.SUMMARY.result, 'aborted');
    assert.equal(aborted.SUMMARY.actual, null);
    assert.ok(finished.RAW.some(row => row.participantId === 'main'));
    assert.ok(finished.CALC.length > 0 && finished.EVENT.length > 0);
    await page.reload();
    await page.locator('#settings details summary').click();
    await click(page, 'restore-settings');
    assert.equal(await state(page), 'SETUP');
    assert.equal(await page.locator('#start').isDisabled(), true);
    assert.equal(await page.locator('#session-id').inputValue(), 'TRIAL-12');
    assert.equal(await page.locator('#method').inputValue(), 'A');
  });
});

test('M15 notification preflight, independent channels and successful main-side wait', { timeout: 25000 }, async () => {
  await preview({ width: 1040, height: 880 }, async page => {
    await page.locator('#settings details summary').click();
    await page.locator('#screen-channel').uncheck();
    await page.locator('#sound-channel').check();
    await page.locator('#vibration-channel').check();
    await page.locator('#scenario').selectOption('main-waiting');
    await click(page, 'prepare');
    assert.equal(await page.locator('#arm').isDisabled(), true);
    await click(page, 'test-output');
    await page.waitForFunction(() => !document.querySelector('#arm').disabled);
    await click(page, 'arm');
    await click(page, 'start');
    assert.equal(await page.locator('#notice').textContent(), '');
    await page.clock.runFor(15000);
    assert.equal(await state(page), 'COMPLETE');
    assert.deepEqual(await page.evaluate(() => window.outputCalls.filter(call => call !== 0)), ['beep', 180, 'beep', 180]);
    assert.equal(await page.locator('#output-banner').textContent(), '');
  }, () => {
    window.outputCalls = [];
    window.AudioContext = class {
      state = 'running';
      currentTime = 0;
      destination = {};
      async resume() {}
      createOscillator() { return { frequency: {}, connect: target => target,
        start() { window.outputCalls.push('beep'); }, stop() {} }; }
      createGain() { return { gain: {}, connect() {} }; }
    };
    Object.defineProperty(navigator, 'vibrate', { configurable: true,
      value(value) { window.outputCalls.push(value); return true; },
    });
  });
});

test('M16 desktop monitor and mobile driver view; role, cue and abort remain visible', { timeout: 30000 }, async () => {
  await preview({ width: 1280, height: 900 }, async page => {
    await start(page, 'both-moving');
    assert.equal(await page.locator('#driver-hmi').isVisible(), false);
    assert.equal(await page.locator('#predictions').isVisible(), true);
    assert.equal(await page.locator('#operator-route .route-legend li').count(), 4);
    await page.screenshot({ path: resolve(screens, 'M16-pc-monitor.png'), fullPage: true });
  });
  await preview({ width: 390, height: 844 }, async page => {
    assert.equal(await page.locator('#driver-hmi').isVisible(), true);
    await start(page, 'both-moving');
    await page.locator('#terminal').selectOption('merge');
    assert.match(await page.locator('#driver-role').textContent(), /合流車.*調整対象/);
    assert.equal(await page.locator('#driver-action').textContent(), 'SPEED UP');
    assert.equal(await page.locator('#driver-arrow').textContent(), '↑');
    assert.match(await page.locator('#driver-gap').textContent(), /^\+/);
    assert.match(await page.locator('#driver-eta').textContent(), / s$/);
    assert.equal(await page.locator('#predictions').isVisible(), false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screens, 'M16-mobile-driving.png') });
    await click(page, 'driver-details');
    assert.equal(await page.locator('#predictions').isVisible(), true);
    await click(page, 'driver-details');
    await click(page, 'driver-abort');
    assert.equal(await page.locator('#driver-action').textContent(), 'ABORT');
    assert.equal(await page.locator('#driver-eta').textContent(), 'INVALID');
    assert.match(await page.locator('#driver-reason').textContent(), /中断/);
    await page.screenshot({ path: resolve(screens, 'M16-mobile-abort.png') });
    await page.locator('#terminal').selectOption('setup-desk');
    await click(page, 'reset');
    await start(page, 'merge-waiting');
    await page.locator('#terminal').selectOption('merge');
    assert.equal(await page.locator('#driver-action').textContent(), 'WAIT');
    assert.equal(await page.locator('#driver-countdown').isVisible(), true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screens, 'M16-mobile-wait.png') });
    await page.locator('#link').uncheck();
    assert.equal(await page.locator('#driver-countdown').isVisible(), false);
    assert.match(await page.locator('#driver-reason').textContent(), /切断/);
  });
});

test('M17 mobile GAP gauge follows the driver perspective and clears on abort', { timeout: 25000 }, async () => {
  await preview({ width: 390, height: 844 }, async page => {
    const marker = page.locator('#driver-gauge-marker');
    assert.equal(await marker.isVisible(), false);
    await start(page, 'both-moving');
    await page.locator('#terminal').selectOption('merge');
    assert.equal(await marker.isVisible(), true);
    const top = () => marker.evaluate(node => parseFloat(node.style.top));
    assert.ok(await top() > 50);
    assert.match(await page.locator('#driver-gap').textContent(), /遅い/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screens, 'M17-mobile-gap.png') });
    await page.locator('#terminal').selectOption('main');
    assert.ok(await top() < 50);
    assert.match(await page.locator('#driver-gap').textContent(), /早い/);
    await click(page, 'driver-abort');
    assert.equal(await marker.isVisible(), false);
    assert.equal(await page.locator('#driver-gap').textContent(), 'INVALID');
  });
});

test('M18 mobile gauge and KEEP use the same configurable tolerance', { timeout: 25000 }, async () => {
  await preview({ width: 390, height: 844 }, async page => {
    await page.locator('#settings summary').click();
    assert.equal(await page.locator('#gap-gauge-band').inputValue(), '0.5');
    await page.locator('#gap-gauge-band').fill('2.5');
    await start(page, 'both-moving');
    assert.equal(await page.locator('#gap-gauge-band').isDisabled(), true);
    await page.locator('#terminal').selectOption('merge');
    assert.equal(await page.locator('#driver-gauge').getAttribute('data-zone'), 'target');
    assert.equal(await page.locator('#driver-gauge-band').textContent(), '±2.5 s');
    const panel = page.locator('#driver-display');
    assert.equal(await panel.locator('#driver-action').textContent(), 'KEEP');
    assert.equal(await panel.locator('#driver-gauge').isVisible(), true);
    const [gauge, gap, eta, abort] = await Promise.all([
      panel.locator('#driver-gauge'), panel.locator('#driver-gap'), panel.locator('#driver-eta'), page.locator('#driver-abort'),
    ].map(locator => locator.boundingBox()));
    assert.equal(gap.y, eta.y);
    assert.ok(gap.x < eta.x && gauge.y + gauge.height <= gap.y && eta.y + eta.height <= abort.y);
    assert.ok(gauge.width > gap.width + eta.width);
    const track = panel.locator('.driver-gauge-track');
    const labels = track.locator('.driver-gauge-labels');
    assert.equal(await labels.isVisible(), true);
    assert.ok((await track.boundingBox()).width >= gauge.width * .9);
    const background = () => panel.evaluate(node => getComputedStyle(node).backgroundColor);
    assert.equal(await background(), 'rgb(93, 227, 131)');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: resolve(screens, 'M18-mobile-green-band.png') });
    await click(page, 'driver-abort');
    assert.equal(await background(), 'rgb(255, 136, 142)');
    assert.equal(await panel.locator('#driver-gauge-marker').isVisible(), false);
  });
});

const tilePixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1EAAAAASUVORK5CYII=', 'base64');

test('T01 B01 GSI layers, map controls and editable route at desktop and touch widths', { timeout: 30000 }, async () => {
  for (const [viewport, device, name] of [
    [{ width: 1200, height: 900 }, {}, 'pc'],
    [{ width: 390, height: 844 }, { hasTouch: true, isMobile: true }, 'mobile'],
  ]) {
    const tiles = [];
    await preview(viewport, async page => {
      if (device.isMobile) await click(page, 'driver-details');
      assert.equal(tiles.length, 0, 'No tiles before explicit consent');
      await page.locator('#gsi-enable').check();
      await page.waitForFunction(() => document.querySelector('#gsi-status').textContent.includes('表示中'));
      assert.ok(tiles.some(url => url.pathname.includes('/std/')));
      await page.locator('#gsi-layer').selectOption('seamlessphoto');
      await page.waitForFunction(() => document.querySelector('.leaflet-tile-loaded[src*="seamlessphoto"]'));
      assert.ok(tiles.some(url => url.pathname.includes('/seamlessphoto/')));
      await page.waitForFunction(() => {
        const map = document.querySelector('#gsi-map').getBoundingClientRect();
        return [...document.querySelectorAll('#gsi-map .leaflet-overlay-pane path')].some(path => {
          const route = path.getBoundingClientRect();
          return route.width > 0 && route.left >= map.left && route.right <= map.right &&
            route.top >= map.top && route.bottom <= map.bottom;
        });
      });
      await page.locator('#gsi-controls').screenshot({ path: resolve(screens, 'T01-map-' + name + '.png') });
      await page.locator('.leaflet-control-zoom-in').click();
      assert.ok(tiles.length > 0);
      const zoomed = await page.locator('#gsi-map').boundingBox();
      assert.ok(zoomed.width > 220);
      await page.clock.runFor(500);
      const pane = page.locator('#gsi-map .leaflet-map-pane');
      const offset = () => pane.evaluate(element => element.style.transform);
      const previous = await offset();
      const x = Math.floor(zoomed.x + zoomed.width / 2);
      const y = Math.floor(zoomed.y + 90);
      if (device.hasTouch) {
        const cdp = await page.context().newCDPSession(page);
        try {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          for (const delta of [12, 30, 55]) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + delta, y }] });
            await page.clock.runFor(30);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } finally { await cdp.detach(); }
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 55, y, { steps: 6 });
        await page.mouse.up();
      }
      await page.clock.runFor(500);
      assert.notEqual(await offset(), previous, 'Drag pans the map');
      await page.locator('#route-settings summary').first().click();
      const original = await page.locator('#point-lat').inputValue();
      if (device.hasTouch) await page.locator('#gsi-map').tap({ position: { x: 95, y: 90 } });
      else await page.locator('#gsi-map').click({ position: { x: 95, y: 90 } });
      assert.notEqual(await page.locator('#point-lat').inputValue(), original);
      await click(page, 'route-add');
      assert.equal(await page.locator('#route-point option').count(), 4);
      await click(page, 'route-undo');
      assert.equal(await page.locator('#route-point option').count(), 3);
      await click(page, 'route-redo');
      await click(page, 'route-reverse');
      await page.locator('#route-settings summary').last().click();
      await page.locator('#sector-json').fill('[{"id":"map-c","mode":"Constant","startM":0,"endM":20}]');
      await page.locator('#sector-json').blur();
      assert.ok(await page.locator('#gsi-map path[stroke-dasharray="6 5"]').count());
      assert.match(await page.locator('.leaflet-control-attribution').textContent(), /国土地理院/);
    }, () => Object.defineProperty(navigator, 'onLine', { get: () => true }), {
      path: '/map', device, tile(route, address) {
        tiles.push(address);
        assert.equal(route.request().headers().referer, undefined);
        return route.fulfill({ status: 200, contentType: 'image/png', body: tilePixel });
      },
    });
  }
});

test('T02 B02 tile failure and offline events preserve isolated controls and run records', { timeout: 25000 }, async () => {
  await preview({ width: 1180, height: 900 }, async page => {
    await page.locator('#gsi-enable').check();
    await page.waitForFunction(() => document.querySelector('#gsi-status').textContent.includes('表示できません'));
    await page.evaluate(() => {
      const select = document.querySelector('#gsi-layer');
      select.add(new Option('Forbidden', 'https://not-allowed.invalid'));
      select.value = 'https://not-allowed.invalid';
      select.dispatchEvent(new Event('change'));
    });
    assert.match(await page.locator('#gsi-status').textContent(), /許可されていない/);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    assert.equal(await page.locator('#gsi-enable').isChecked(), false);
    assert.match(await page.locator('#gsi-status').textContent(), /切断/);
    await start(page, 'both-moving');
    await click(page, 'abort');
    assert.equal(await state(page), 'ABORT');
    const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'download-records')]);
    assert.equal(download.suggestedFilename(), 'merge-records.json');
    assert.equal((await request(origin + '/supabase-config.js')).status, 404);
  }, () => Object.defineProperty(navigator, 'onLine', { get: () => true }), {
    path: '/map', tile: route => route.fulfill({ status: 503 }),
  });
});
