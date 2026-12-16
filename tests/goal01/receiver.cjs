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
   const monitor=createQualityMonitor({profile:'Custom',
    cyclesS:{acquire:.1,communicate:.1,calculate:.1,display:.1,log:.1},
    policy:{kind:'synthetic',maxAgeS:.5,maxClockOffsetS:.1,maxSpeedMps:50,maxAccuracyM:10,maxJumpM:10},
    participants:ids.map(id=>({id,sources:Object.fromEntries(names.map(k=>[k,id]))})),
    sessionId:'fixture',runId:'current',distanceM:(a,b)=>Math.abs(a.lat-b.lat)*111000});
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
   return checks;
  });
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.blocked,[]);
  console.log('Receiver PASS',width,count);
  await f.context.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error('Receiver FAIL',String(e.message).split('\n')[0].slice(0,110));process.exitCode=1});
