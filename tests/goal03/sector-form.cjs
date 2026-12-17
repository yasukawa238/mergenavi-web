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


for (const width of [1280,390]) test('Sector form '+width,{timeout:45000},async()=>{
 await preview({width,height:850},async page=>{
  const field=id=>page.locator('#sp-'+id);
  const set=(id,v)=>field(id).fill(String(v));
  const press=id=>field(id).click();
  const json=async()=>JSON.parse(await page.locator('#sector-json').inputValue()||'[]');
  if(width===390)await click(page,'driver-details');
  await page.locator('#route-settings summary').last().click();
  assert(await field('mode').isVisible());
  assert(await page.evaluate(()=>document.querySelector('#speed-editor').getBoundingClientRect().right<=innerWidth));
  await press('to');
  const map=page.locator('#route-map');
  const box=await map.boundingBox();
  const position={x:box.width*.35,y:box.height*.28};
  if(width===390)await map.tap({position});else await map.click({position});
  assert(Number(await field('end').inputValue())>0);
  await set('end',25);await press('stage');await press('apply');
  assert.equal((await json())[0].speedMps,10);
  await field('list').selectOption('0');await set('end',20);await press('stage');await press('apply');
  assert.equal((await json())[0].endM,20);
  await field('list').selectOption('0');await press('remove');await press('apply');
  assert.equal((await json()).length,0);
  const before=await page.locator('#profile-chart').evaluate(e=>e.toDataURL());
  await field('mode').selectOption('Acceleration');await field('sign').selectOption('-1');
  await set('acc',2);await set('end',25);await press('stage');
  await press('apply');assert.equal(await field('note').getAttribute('data-error'),'true');
  assert.equal((await json()).length,0);
  await field('mode').selectOption('Stop');await set('dwell',3);await press('stage');
  await field('mode').selectOption('Acceleration');await field('sign').selectOption('1');
  await set('acc',2);await set('end',50);await field('method').selectOption('C');await press('stage');
  await press('apply');
  assert.equal(await field('note').getAttribute('data-error'),'false');
  assert.deepEqual((await json()).map(s=>s.mode),['Acceleration','Stop','Acceleration']);
  assert.equal((await json())[2].etaMethod,'C');
  assert.notEqual(await page.locator('#profile-chart').evaluate(e=>e.toDataURL()),before);
  await page.selectOption('#axis','time');
  await page.selectOption('#route-vehicle','merge');assert.equal((await json()).length,0);
  await page.selectOption('#route-vehicle','main');assert.equal((await json()).length,3);
  await page.locator('#settings summary').first().click();
  await page.selectOption('#method','B');
  await start(page,'both-moving');
  assert(await field('apply').isDisabled());
  assert.match(await page.locator('#predictions').textContent(),/main A: [\d.]+ s \/ B: [\d.]+ s \/ C: [\d.]+ s/);
 },null,{device:{hasTouch:width===390,isMobile:width===390}});
});
