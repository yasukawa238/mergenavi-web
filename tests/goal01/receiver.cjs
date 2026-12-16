const {launch,openFixture}=require('./browser.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await launch();
 try{
 for(const width of [1280,390]){
  const f=await openFixture(browser,{viewport:{width,height:800}});
  await f.context.addInitScript(()=>{window.__receiverTest=true});
  const page=await f.page();
  const count=await page.evaluate(async()=>{
   const {createQualityMonitor}=await import('/common/quality.mjs');
   const ids=['main','merge'];
   const names=['position','speed','heading','accuracy'];
   const quality={profile:'Custom',
    cyclesS:{acquire:.1,communicate:.1,calculate:.1,display:.1,log:.1},
    policy:{kind:'synthetic',maxAgeS:.5,maxClockOffsetS:.1,maxSpeedMps:50,maxAccuracyM:10,maxJumpM:10},
    participants:ids.map(id=>({id,sources:Object.fromEntries(names.map(k=>[k,id]))})),
    sessionId:'fixture',runId:'current',distanceM:(a,b)=>Math.abs(a.lat-b.lat)*111000};
   const monitor=createQualityMonitor(quality);
   let now=1,checks=0;
   const api=window.installSyntheticReceiver(monitor,()=>now,'current');
   const el=id=>document.getElementById(id);
   const label=()=>el('instruction').textContent;
   function ok(value){if(!value)throw Error('check '+(checks+1));checks++}
   function send(id,n,t=now,runId='current'){
    const values={position:{lat:35,lng:139},speed:5,accuracy:1,heading:0};
    return api.receive({participantId:id,sequence:n,sessionId:'fixture',runId,
     projection:{status:'valid',stationM:20},eta:id==='main'?10:15,
     signals:Object.fromEntries(names.map(k=>[k,{sourceId:id,value:values[k],
      acquiredAtS:t,sentAtS:t,receivedAtS:now,clockOffsetS:0}]))});
   }
   function pair(n){for(const id of ids)ok(send(id,n))}
   function idle(){ok(label()==='WAIT' && el('delta').textContent==='--.- s' &&
     ids.every(id=>el(id+'Eta').textContent==='--.- s'))}
   el('controlRole').value='merge';el('role').value='merge';
   pair(1);idle();ok(api.approve());ok(label()!=='WAIT');
   el('role').value='main';api.tick();ok(label()==='WAIT');
   el('role').value='merge';api.tick();ok(label()!=='WAIT');
   ok(api.schedule({id:'test',dueAtS:1.1}));
   api.connected(false);idle();ok(monitor.events.at(-1).cancelled.includes('test'));
   api.connected(true);ok(!api.reset());now=1.2;pair(2);idle();
   ok(!api.approve());ok(api.reset());idle();ok(api.approve());ok(!api.drain().length);
   ok(!send('main',3,now,'old'));ok(!send('main',2));ok(label()!=='WAIT');
   now=1.71;api.tick();idle();ok(!api.reset());
   now=2;pair(3);ok(api.reset());ok(api.approve());
   now=2.1;ok(!send('main',5));idle();ok(!send('main',4));ok(!api.reset());
   now=3;ok(!send('main',6,2.1));idle();ok(!api.approve());
   const {offsetPosition}=await import('/common/wgs84.mjs');
   const end={lat:35,lng:139};
   const location=(id,m)=>offsetPosition(end,id==='main'?180:270,m,0);
   const paths=Object.fromEntries(ids.map(id=>[id,{points:[location(id,200),end]}]));
   const gps=await window.installGpsReceiver({quality,clock:()=>now,paths,
    policy:{ambiguityM:.1,maxDeviationM:3,headingToleranceDeg:30,maxStationDeltaM:20}});
   function fix(id,n,overrides={},at=now){
    const v={position:location(id,id==='main'?100:150),speed:10,heading:id==='main'?0:90,accuracy:1,...overrides};
    return gps.receive({participantId:id,sequence:n,sessionId:'fixture',runId:'current',
     eta:999,projection:{status:'off-route'},signals:Object.fromEntries(names.map(k=>[k,
       {sourceId:id,value:v[k],acquiredAtS:at,sentAtS:at,receivedAtS:now,clockOffsetS:0}]))});
   }
   now=4;ok(fix('main',1));ok(fix('merge',1));idle();ok(gps.approve());
   ok(el('mainEta').textContent==='10.0 s');ok(el('mergeEta').textContent==='15.0 s');
   ok(el('delta').textContent==='+5.00 s');ok(el('mainDetail').textContent.includes('100 m'));
   el('role').value='main';el('controlRole').value='main';gps.tick();
   ok(el('delta').textContent==='-5.00 s');
   now=4.1;ok(fix('main',2,{position:location('main',95)}));ok(el('mainEta').textContent==='9.5 s');
   now=4.2;ok(!fix('merge',2,{heading:270}));idle();
   now=4.3;ok(fix('main',3));ok(fix('merge',3));ok(gps.reset());idle();ok(gps.approve());
   now=4.4;ok(!fix('merge',4,{speed:0}));idle();
   now=4.5;ok(!fix('main',4,{accuracy:30}));idle();
   now=4.6;ok(!fix('main',5,{speed:null}));idle();
   now=5.3;ok(!fix('merge',5,{},4.7));idle();
   now=5.4;ok(!fix('merge',6,{position:offsetPosition(location('merge',150),0,6,0)}));idle();
   now=5.5;ok(fix('main',6));ok(fix('merge',7));ok(gps.reset());ok(gps.approve());
   now=6.01;gps.tick();idle();ok(!gps.reset());
   return checks;
  });
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.blocked,[]);
  console.log('Receiver PASS',width,count);
  await f.context.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error('Receiver FAIL',String(e.message).split('\n')[0].slice(0,110));process.exitCode=1});
