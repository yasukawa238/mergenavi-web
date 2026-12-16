const { readFile } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { chromium } = require('playwright');

const root = resolve(__dirname, '../..');
const appOrigin = 'https://app.fixture.invalid';
const fixtureDir = join(root, 'fixtures/goal01');
const appFiles = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/style.css', ['style.css', 'text/css']],
  ...['telemetry', 'route', 'route-io', 'profile', 'eta', 'quality', 'runtime', 'wgs84', 'vendor/geographiclib-geodesic'].map(name =>
    ['/common/' + name + '.mjs', ['common/' + name + '.mjs', 'text/javascript']]),
]);
const leafFiles = new Map([
  ['leaflet.js', 'text/javascript'],
  ['leaflet.css', 'text/css'],
  ['images/layers.png', 'image/png'],
  ['images/layers-2x.png', 'image/png'],
  ['images/marker-icon.png', 'image/png'],
  ['images/marker-icon-2x.png', 'image/png'],
  ['images/marker-shadow.png', 'image/png'],
]);
const leafPrefix = 'https://unpkg.com/leaflet@1.9.4/dist/';
const sdk = 'https://esm.sh/@supabase/supabase-js@2.57.4';
const tile = /^(?:https:\/\/cyberjapandata\.gsi\.go\.jp\/xyz\/seamlessphoto\/\d+\/\d+\/\d+\.jpg|https:\/\/[abc]\.tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png|https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+)$/;
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1EAAAAASUVORK5CYII=', 'base64');

async function responseFor(method, address) {
  if (method !== 'GET') return;
  const url = new URL(address);
  if (url.origin === appOrigin) {
    if (url.pathname === '/supabase-config.js') {
      return { contentType: 'text/javascript', body: `
        export const SUPABASE_URL = 'https://supabase.fixture.invalid';
        export const SUPABASE_PUBLISHABLE_KEY = 'fixture-only';
      ` };
    }
    const file = appFiles.get(url.pathname);
    if (file) return { contentType: file[1], body: await readFile(join(root, file[0])) };
  }
  if (address === sdk) {
    return { contentType: 'text/javascript', body: await readFile(join(fixtureDir, 'supabase.mjs')) };
  }
  if (address.startsWith(leafPrefix)) {
    const file = address.slice(leafPrefix.length);
    const contentType = leafFiles.get(file);
    if (contentType) {
      const dist = resolve(require.resolve('leaflet'), '..');
      return { contentType, body: await readFile(join(dist, file)) };
    }
  }
  if (tile.test(address)) return { contentType: 'image/png', body: pixel };
}

async function launch() {
  return chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    proxy: { server: 'http://127.0.0.1:9', bypass: '<-loopback>' },
    args: [
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
      '--disable-background-networking',
      '--disable-quic',
    ],
  });
}

async function openFixture(browser, options = {}) {
  const context = await browser.newContext({ ...options, offline: true, serviceWorkers: 'block' });
  context.setDefaultTimeout(3500);
  const sent = [];
  const blocked = [];
  const errors = [];
  await context.addInitScript({ path: join(fixtureDir, 'browser-init.js') });
  await context.routeWebSocket('**/*', socket => {
    blocked.push('WebSocket');
    return socket.close({ code: 1008, reason: 'fixture offline policy' });
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const address = request.url();
    const response = await responseFor(request.method(), address);
    if (!response) {
      blocked.push(request.method());
      return route.abort('blockedbyclient');
    }
    sent.push(address);
    return route.fulfill({ ...response, headers: { 'access-control-allow-origin': '*' } });
  });
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  return {
    context, sent, blocked, errors,
    async page(session = 'GOAL01') {
      const page = await context.newPage();
      await page.goto(appOrigin + '/?session=' + encodeURIComponent(session));
      await page.waitForFunction(() => document.querySelector('#newSessionBtn').onclick !== null);
      return page;
    },
  };
}

module.exports = { launch, openFixture, responseFor };
