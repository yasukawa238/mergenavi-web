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


const desk={width:1150,height:900};
for(const [scenario,due] of [['main-waiting','2.50'],['merge-waiting','1.50']]){
 test('Signed forecast '+scenario,async()=>preview(desk,async page=>{
  await page.selectOption('#position','behind');
  await page.fill('#magnitude','0.5');
  await start(page,scenario);
  assert.ok((await page.textContent('#departure-plan')).includes('T+'+due+' s'));
  await page.clock.runFor(4000);
  assert.match(await page.textContent('#output-banner'),/模擬/);
  await page.clock.runFor(11000);
  assert.equal(await state(page),'COMPLETE');
  assert.equal(await page.textContent('#output-banner'),'');
 }));
}
test('No channel blocks arm',async()=>preview(desk,async page=>{
 await page.locator('#settings summary').first().click();
 await page.uncheck('#screen-channel');
 await page.selectOption('#scenario','main-waiting');
 await click(page,'prepare');
 assert.equal(await state(page),'READY');
 assert(await page.isDisabled('#arm'));
 assert.match(await page.textContent('#departure-plan'),/1つ以上/);
}));
test('Past due is fail closed',async()=>preview(desk,async page=>{
 await page.selectOption('#scenario','merge-waiting');await page.selectOption('#position','front');
 await page.fill('#magnitude','5');
 for(const id of ['prepare','arm','start'])await click(page,id);
 assert.equal(await state(page),'ABORT');await page.clock.runFor(4000);
 assert.equal(await page.textContent('#output-banner'),'');
}));
test('Release trajectory follows braking, dwell and acceleration',async()=>preview(desk,async page=>{
 await page.selectOption('#adjusted','main');await page.selectOption('#position','behind');
 await page.fill('#magnitude','5');
 await page.locator('#route-settings summary').last().click();
 const acc=(id,startM,endM,accelerationMps2)=>({id,startM,endM,mode:'Acceleration',accelerationMps2});
 await page.fill('#sector-json',JSON.stringify([acc('in',0,21,-2),
  {id:'approach',mode:'Constant',startM:21,endM:60},acc('brake',60,64,-2),
  {id:'hold',mode:'Stop',startM:64,endM:64,dwellS:1},acc('go',64,80,2)]));
 await page.locator('#sector-json').blur();
 await start(page,'main-waiting');
 assert.match(await page.textContent('#departure-plan'),/13\.25 s.*2\.75 s/);
 await page.clock.runFor(18000);
 assert.equal(await state(page),'COMPLETE');
 const actual=await page.textContent('#notice');
 assert.match(actual,/目標偏差/);
 assert(Math.abs(parseFloat(actual.split('目標偏差')[1]))<.21);
}));
test('Disconnect cancels pending cue',async()=>preview(desk,async page=>{
 await start(page,'main-waiting');
 await page.uncheck('#link');await page.check('#link');await page.clock.runFor(6000);
 assert.equal(await state(page),'ABORT');assert(await page.isHidden('#departure-plan'));
 assert.equal(await page.textContent('#output-banner'),'');
 assert.equal(await page.textContent('#notice'),'');
}));
