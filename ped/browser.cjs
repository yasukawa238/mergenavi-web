const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {launch}=require('../tests/goal01/browser.cjs');
test('PED offline mobile + PC',async()=>{
 const b=await launch();
 try{
 for(const width of [390,1280]){
 const context=await b.newContext({viewport:{width,height:844}});
 const p=await context.newPage();
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='https://ped.invalid'||!/^\/(ped|common)\/(vendor\/)?[\w.-]+\.(html|mjs)$/.test(u.pathname)){
   errors.push(u.pathname);return route.abort();
  }
  return route.fulfill({body:fs.readFileSync(path.join(__dirname,'..',u.pathname)),contentType:u.pathname.endsWith('.html')?'text/html':'text/javascript'});
 });
 await p.clock.install();
 await p.goto('https://ped.invalid/ped/index.html');
 assert.deepEqual(errors,[]);
 assert.ok(await p.isVisible('#pick'));
 await p.evaluate(()=>{
  Object.defineProperty(navigator,'geolocation',{value:{
   watchPosition(good,bad){window.ok=good;window.bad=bad;return 0},
   clearWatch(id){window.stopped=id}
  }});
 });
 for(const role of ['car','ped']){
  await p.click('[data-role="'+role+'"]');
  assert.ok((await p.innerText('#roleTitle')).includes(role.toUpperCase()));
  assert.match(await p.innerText('#device'),/未接続/);
  assert.equal(await p.isVisible('#start'),false);
  assert.equal(await p.isVisible('#load'),false);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await p.isDisabled('#gpsStart'));
  await p.check('#gpsConsent');await p.click('#gpsStart');
  await p.evaluate(()=>ok({timestamp:Date.now(),coords:{latitude:0,longitude:0,accuracy:3,speed:2}}));
  assert.equal(await p.innerText('#gpsSpeed'),role==='car'?'7.2 km/h':'2.00 m/s');
  assert.ok(await p.isDisabled('#changeRole'));
  assert.ok(await p.isDisabled('#simSend'));
  await p.click('#gpsStop');
  assert.equal(await p.evaluate(()=>window.stopped),0);
  await p.evaluate(()=>ok({timestamp:Date.now(),coords:{latitude:1,longitude:1,accuracy:1}}));
  assert.equal(await p.innerText('#gpsPos'),'—');
  await p.check('#gpsConsent');await p.click('#gpsStart');
  await p.evaluate(()=>bad({code:1}));
  assert.match(await p.innerText('#gpsState'),/許可/);
  await p.check('#gpsConsent');await p.click('#gpsStart');
  await p.evaluate(()=>ok({timestamp:Date.now(),coords:{latitude:0,longitude:0,accuracy:3,speed:null}}));
  assert.equal(await p.innerText('#gpsSpeed'),'取得不可');
  await p.clock.runFor(5100);
  assert.match(await p.innerText('#gpsState'),/更新停止/);
  await p.click('#changeRole');
 }
 await p.click('[data-role="monitor"]');
 await p.click('#invitePanel summary');
 await p.click('#issue');
 const url=await p.inputValue('#inviteUrl');
 assert.match(url,/^https:\/\/ped\.invalid\/ped\/index\.html#ped=[a-f0-9]{32}$/);
 assert.ok(await p.isVisible('#qr canvas'));
 for(const role of ['car','ped']){
  const guest=await context.newPage();
  guest.on('pageerror',e=>errors.push(e.message));
  await guest.goto(url);
  await guest.click('[data-role="'+role+'"]');
  assert.equal(await guest.inputValue('#joinUrl'),url);
  await guest.click('#join');
  await guest.waitForFunction(()=>document.querySelector('#joinStatus').textContent.includes('参加応答あり'),null,{timeout:3500});
  await guest.fill('#joinUrl','https://other.invalid/ped/index.html#ped='+'a'.repeat(32));
  await guest.click('#join');
  assert.match(await guest.innerText('#joinStatus'),/確認してください/);
  await guest.close();
 }
 await p.click('#issue');
 assert.notEqual(await p.inputValue('#inviteUrl'),url);
 await p.click('#invitePanel summary');
 await p.click('#save');
 await p.fill('#offset','1');
 await p.click('#load');
 assert.equal(await p.inputValue('#offset'),'0');
 await p.check('#safe');await p.click('#start');
 assert.equal(await p.innerText('#state'),'計測中',await p.innerText('#err'));
 assert.ok(await p.isDisabled('#changeRole'));
 await p.evaluate(()=>document.querySelector('#changeRole').click());
 assert.ok(await p.isVisible('#station'));
 await p.clock.runFor(8000);
 assert.match(await p.innerText('#detail'),/予測/);
 assert.ok(await p.isVisible('#needle'));
 for(const r of ['car','ped']){
  assert.match(await p.innerText('#'+r+'progress'),/ %/);
  assert.match(await p.innerText('#'+r+'quality'),/GPS.*更新/);
  assert.match(await p.innerText('#'+r+'eta'),/到達予測/);
 }
 await p.evaluate(()=>{document.documentElement.requestFullscreen=async()=>{throw Error('unsupported')}});
 await p.click('#share');
 assert.equal(await p.isVisible('#config'),false);
 if(width===1280){
  for(const [w,h] of [[1280,720],[1920,1080],[1024,768]]){
   await p.setViewportSize({width:w,height:h});
   assert.ok(await p.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect();
    return rect('boardHead').top>=0&&rect('tracks').bottom<=rect('boardFoot').top&&
     rect('stop').bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth;
   }), 'share '+w);
  }
  await p.setViewportSize({width,height:844});
 }
 await p.clock.runFor(5500);
 assert.match(await p.innerText('#detail'),/実績/);
 await p.click('#share');
 assert.equal(await p.innerText('#state'),'計測完了');
 assert.match(await p.innerText('#errorValue'),/許容内/);
 const dl=p.waitForEvent('download');await p.click('#zip');
 const file=await dl;assert.match(file.suggestedFilename(),/zip$/);
 const buf=fs.readFileSync(await file.path());
 for(const name of ['demo.xlsx','demo.kml','demo.gpx','demo.json','summary.html','RAW.csv','CALC.csv','EVENT.csv','SUMMARY.csv'])assert.ok(buf.includes(name));
 await p.click('#reset');await p.check('#safe');await p.click('#start');
 await p.click('#share');
 await p.click('#stop');
 assert.equal(await p.isVisible('#needle'),false);
 assert.equal(await p.innerText('#cardist'),'—');
 assert.equal(await p.innerText('#pedspeed'),'—');
 await p.click('#share');
 assert.match(await p.innerText('#state'),/中止/);
 assert.equal(await p.innerText('#diff'),'—');
 assert.deepEqual(errors,[]);
 await p.click('#changeRole');
 await p.click('[data-role="ped"]');
 assert.equal(await p.isVisible('#json'),false);
 await p.reload();
 assert.ok(await p.isVisible('#pick'));
 assert.deepEqual(errors,[]);
 await context.close();
 }
 }finally{await b.close()}
});
