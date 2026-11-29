const assert = require('node:assert/strict');
const { mkdir, readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { after, before, test } = require('node:test');
const { launch, openFixture, responseFor } = require('./browser.cjs');

let browser;
before(async () => { browser = await launch(); });
after(async () => { await browser?.close(); });

function scenario(id, name, run, options) {
  test(id + ' ' + name, { timeout: 25000 }, async () => {
    const fixture = await openFixture(browser, options);
    try {
      await run(fixture);
      assert.deepEqual(fixture.errors, []);
      if (id !== 'I01') assert.deepEqual(fixture.blocked, []);
    } finally {
      await fixture.context.close();
    }
  });
}

async function capture(page, id) {
  const directory = resolve(__dirname, 'results/screens');
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: resolve(directory, id + '.png'), animations: 'disabled' });
}

const click = (page, id) => page.locator('#' + id).click();
const text = (page, id, expected) => page.waitForFunction(
  ({ id, expected }) => document.getElementById(id).textContent.includes(expected), { id, expected },
);
const role = (page, value) => page.locator('#role').selectOption(value);

scenario('I01', 'deny unknown network, production configuration and WebSocket', async fixture => {
  const page = await fixture.page();
  const config = await readFile(resolve(__dirname, '../../supabase-config.js'), 'utf8');
  const endpoint = config.match(/SUPABASE_URL\s*=\s*["']([^"']+)["']/)[1];
  assert.equal(await responseFor('GET', new URL('/rest/v1/probe', endpoint).href), undefined);
  assert.equal(await responseFor('POST', new URL('/rest/v1/probe', endpoint).href), undefined);
  const rejected = await page.evaluate(async () => {
    const outcomes = await Promise.all([
      fetch('https://outside.fixture.invalid/rest/v1/probe').then(() => false, () => true),
      fetch('/app.js', { method: 'POST' }).then(() => false, () => true),
      new Promise(resolve => {
        const ws = new WebSocket('wss://outside.fixture.invalid/realtime/v1/websocket');
        ws.onopen = () => resolve(false);
        ws.onclose = () => resolve(true);
      }),
    ]);
    const testConfig = await import('/supabase-config.js');
    return outcomes.every(Boolean) && testConfig.SUPABASE_URL === 'https://supabase.fixture.invalid';
  });
  assert.equal(rejected, true);
  assert.deepEqual(fixture.blocked.toSorted(), ['GET', 'POST', 'WebSocket'].toSorted());
});

scenario('I02', 'session-scoped Presence and channel error', async fixture => {
  const master = await fixture.page();
  const follower = await fixture.page();
  const other = await fixture.page('SEPARATE');
  await role(master, 'main');
  await Promise.all([master, follower, other].map(page => click(page, 'joinBtn')));
  await Promise.all([master, follower].map(page => text(page, 'presenceCount', '2台')));
  await text(other, 'presenceCount', '1台');
  await master.locator('#targetPosition').selectOption('front');
  await follower.waitForFunction(() => document.querySelector('#targetPosition').value === 'front');
  assert.equal(await other.locator('#targetPosition').inputValue(), 'same');
  const setup = await fixture.page();
  await role(setup, 'setup');
  await click(setup, 'joinBtn');
  await text(master, 'presenceCount', '3台');
  assert.equal(await master.locator('#targetPosition').isDisabled(), true);
  assert.equal(await setup.locator('#gpsBtn').isDisabled(), true);
  await setup.locator('#targetPosition').selectOption('behind');
  await master.waitForFunction(() => document.querySelector('#targetPosition').value === 'behind');
  await follower.evaluate(() => window.__fixture.disconnect());
  await text(follower, 'cloudBadge', 'CHANNEL_ERROR');
});

scenario('I03', 'synthetic GPS, CSV and in-memory log storage', async fixture => {
  const page = await fixture.page();
  await click(page, 'gpsBtn');
  await click(page, 'logStartBtn');
  await page.evaluate(() => {
    window.__fixture.position(35.2281, 138.8980);
    window.__fixture.position(35.2281, 138.8984);
  });
  await text(page, 'speed', '36.0 km/h');
  await text(page, 'logCount', '2');
  await click(page, 'logStopBtn');
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'logCsvBtn')]);
  const csv = await readFile(await download.path(), 'utf8');
  assert.equal(csv.trim().split('\n').length, 3);
  assert.match(csv, /"35.2281","138.8984","36"/);
  await click(page, 'logRouteBtn');
  await text(page, 'toast', '経路生成: 2点');
  await click(page, 'logSaveBtn');
  await click(page, 'cloudLogRefreshBtn');
  await text(page, 'cloudLogInfo', '1件');
  await click(page, 'gpsBtn');
  await text(page, 'gpsStatus', '停止中');
  await page.evaluate(() => window.__fixture.position(36, 139));
  await text(page, 'gpsStatus', '停止中');
  await click(page, 'gpsBtn');
  await page.evaluate(() => window.__fixture.position(35.2281, 138.8983, null));
  await text(page, 'speed', '-- km/h');
});

scenario('U01', 'mobile Session ID, share URL, map layer and Wake Lock', async fixture => {
  const page = await fixture.page('sample-01');
  assert.equal(await page.locator('#sessionId').inputValue(), 'SAMPLE-01');
  await click(page, 'newSessionBtn');
  const session = await page.locator('#sessionId').inputValue();
  assert.match(session, /^MN[A-HJ-NP-Z2-9]{5}$/);
  await click(page, 'copyLinkBtn');
  const url = new URL(await page.evaluate(() => window.__fixture.clipboard()));
  assert.equal(url.searchParams.get('session'), session);
  assert.ok(fixture.sent.some(url => url.startsWith('https://cyberjapandata.gsi.go.jp/')));
  await page.locator('#mobileBaseLayerSelect').selectOption('street');
  await page.waitForFunction(() => [...document.images].some(img => img.complete &&
    img.naturalWidth > 0 && img.src.includes('.tile.openstreetmap.org/')));
  await click(page, 'wakeLockBtn');
  await text(page, 'wakeLockBtn', 'ON');
  await click(page, 'wakeLockBtn');
  await text(page, 'wakeLockBtn', 'OFF');
  await capture(page, 'U01');
}, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

scenario('U02', 'course preset, route layers and indoor start/pause/reset', async fixture => {
  const page = await fixture.page();
  await role(page, 'main');
  await click(page, 'coursePresetRefreshBtn');
  await text(page, 'coursePresetInfo', '1件');
  await page.locator('#coursePresetSelect').selectOption('101');
  await click(page, 'coursePresetApplyBtn');
  await text(page, 'coursePresetInfo', '本線2点・合流2点');
  assert.equal(await page.locator('.leaflet-overlay-pane path').count(), 2);
  await page.locator('#coursePresetName').fill('Fixture copy');
  await click(page, 'coursePresetSaveBtn');
  await text(page, 'coursePresetInfo', '2件');
  await page.locator('.advancedTestPanel summary').click();
  await click(page, 'indoorRouteStartBtn');
  await click(page, 'indoorSimStartBtn');
  await text(page, 'indoorSimStatus', '走行中');
  await page.waitForFunction(() => document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon').length >= 3);
  await click(page, 'indoorSimPauseBtn');
  await text(page, 'indoorSimStatus', '一時停止');
  await click(page, 'indoorSimResetBtn');
  await text(page, 'indoorSimStatus', '一時停止');
  assert.deepEqual(await page.evaluate(() => window.__fixture.outputs), []);
  await capture(page, 'U02');
});

scenario('U03', 'synthetic notification and GPS error hooks', async fixture => {
  const page = await fixture.page();
  await click(page, 'gpsBtn');
  await page.evaluate(() => {
    window.__fixture.positionError();
    new Notification('fixture message');
    navigator.vibrate([10]);
    speechSynthesis.speak({ text: 'fixture speech' });
  });
  await text(page, 'gpsStatus', 'fixture GPS denied');
  assert.deepEqual(await page.evaluate(() => window.__fixture.outputs.map(output => output.type)),
    ['notification', 'vibration', 'speech']);
});

scenario('U04', 'manual merge point, route drawing, undo and clear', async fixture => {
  const page = await fixture.page();
  await role(page, 'main');
  const mapClick = (x, y) => page.locator('#map').click({ position: { x, y }, delay: 30 });
  await click(page, 'mergePointBtn');
  await mapClick(70, 90);
  await text(page, 'toast', '合流点を設定しました');
  await click(page, 'drawRouteBtn');
  await mapClick(90, 100);
  await mapClick(125, 115);
  await click(page, 'undoBtn');
  await mapClick(145, 130);
  await text(page, 'toast', '経路点 2');
  await click(page, 'finishRouteBtn');
  await page.waitForFunction(() => !document.body.classList.contains('route-drawing'));
  assert.equal(await page.locator('.leaflet-overlay-pane path').count(), 1);
  await capture(page, 'U04');
  await click(page, 'clearRouteBtn');
  assert.equal(await page.locator('.leaflet-overlay-pane path').count(), 0);
});
