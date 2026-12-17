import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Session} from './session.mjs';
import {course,project} from './core.mjs';
import {offsetPosition} from '../common/wgs84.mjs';
const point=(r,x,y=0)=>{
 const {lat,lng}=offsetPosition({lat:0,lng:0},90,x,(r==='ped'?60:0)+y);
 return {lat,lon:lng};
};
const routes=Object.fromEntries(['car','ped'].map(r=>[r,course(point(r,0),point(r,9))]));
const c={ref:15,walk:1.2,tol:.5,offset:1,age:3,cross:5,accuracy:5};
const session=()=>new Session({c,routes},0);
const fix=(r,i,x)=>({...point(r,x),id:r,seq:i,t:i*1000,accuracy:.2});
test('WGS84 and line',()=>{
 assert.ok(Math.abs(routes.car.l-9)<1e-6);
 assert.ok(Math.abs(project(point('car',6),routes.car).d-3)<1e-6);
 assert.throws(()=>new Session({c,routes:{car:routes.car,ped:routes.car}},0));
 assert.throws(()=>new Session({c:{...c,offset:.01},routes},0));
});
for(const sign of [-1,0,1])test('PED minus CAR '+sign,()=>{
 const s=session();
 for(let i=0;i<=6;i++)for(const r of ['car','ped']){
  const x=i*9/(4.5+(r==='ped'?sign:0));
  s.receive(r,fix(r,i,x),i*1000,0);
 }
 assert.equal(s.phase,'COMPLETE');
 const result=s.log.SUMMARY[0];
 assert.ok(Math.abs(result.delta-sign)<1e-6);
 assert.ok(Math.abs(result.error-sign+1)<1e-6);
 assert.equal(result.within,sign===1);
 assert.equal(s.log.EVENT.length,3);
});
for(const [key,v] of Object.entries({accuracy:10,id:'other',seq:4,lat:.001,t:9999,lon:.004})){
 test('abort '+key,()=>{
 const s=session();s.receive('car',fix('car',0,0),0,0);
 s.receive('car',{...fix('car',1,1),[key]:v},1000,0);
 s.receive('car',fix('car',2,2),2000,0);
 assert.equal(s.phase,'STOP');assert.deepEqual(s.log.SUMMARY[0].valid,false);
 });
}
test('clock and timeout',()=>{
 for(const clock of [null,501,0]){
 const s=session();s.receive('ped',fix('ped',0,0),0,clock);
 if(clock===0)s.tick(3001);
 assert.equal(s.phase,'STOP');
 }
});
import {peer} from './room.mjs';
test('three private topics, shared settings, two sources, isolated rooms and disconnect',async()=>{
 const listeners=[],seen=[],faults=[];
 const client={
  channel(name,opts){
   assert.equal(opts.config.private,true);
   const ch={name,on(type,filter,f){this.receive=f;return this},subscribe(f){this.state=f;f('SUBSCRIBED')},
    async send(packet){for(const dst of listeners)if(dst.name===name&&dst!==this)dst.receive(structuredClone(packet));return 'ok'}};
   listeners.push(ch);return ch;
  },
  removeChannel(ch){listeners.splice(listeners.indexOf(ch),1)}
 };
 const connect=(role,id='synthetic001')=>peer(client,id,role,(source,data)=>seen.push([role,source,data]),reason=>faults.push(reason));
 const m=connect('monitor'),a=connect('car'),b=connect('ped'),outside=connect('monitor','synthetic002');
 await m.send(c);await a.send(fix('car',0,0));await b.send(fix('ped',0,0));
 assert.equal(seen.length,4);
 assert.deepEqual(seen[0],['car','monitor',c]);
 assert.deepEqual(seen[1],['ped','monitor',c]);
 assert.deepEqual(seen.filter(x=>x[0]==='monitor').map(x=>x[1]),['car','ped']);
 listeners[0].state('CLOSED');assert.equal(m.ready(),false);assert.equal(faults.length,1);
 await Promise.all([m,a,b,outside].map(x=>x.close()));assert.equal(listeners.length,0);
});
import {monitor} from './monitor.mjs';
test('run boundary, delayed callbacks, invalid id and timeout',async()=>{
 const channels=[];
 const client={channel(name){
  const ch={name,on(t,f,handler){this.packet=handler;return this},subscribe(fn){this.status=fn;fn('SUBSCRIBED')},async send(packet){this.config=packet.payload.data;return 'ok'}};
  channels.push(ch);return ch;
 },async removeChannel(){}};
 let now=0,changes=0;
 const open=async id=>{
  const s=session();s.runId=id;s.ignored=0;
  const m=monitor(client,'synthetic001',s,()=>changes++,()=>now);
  await m.open();assert.equal(channels.at(-3).config.runId,id);
  return {s,m,car:channels.at(-2)};
 };
 const send=(ch,runId)=>ch.packet({payload:{room:'synthetic001',source:'car',data:{kind:'fix',runId,clockMs:0,sample:fix('car',0,0)}}});
 const old=await open('old');
 old.s.abort('manual');await old.m.close();
 const fresh=await open('new');
 old.car.status('CLOSED');send(old.car,'new');old.m.tick();
 assert.equal(changes,0);
 for(const id of ['old',undefined,null])send(fresh.car,id);
 assert.equal(fresh.s.ignored,3);assert.equal(fresh.s.log.RAW.length,0);
 send(fresh.car,'new');assert.equal(fresh.s.log.RAW.length,1);
 now=3001;fresh.m.tick();assert.equal(fresh.s.phase,'STOP');
 assert.equal(fresh.s.log.SUMMARY[0].valid,false);
 await fresh.m.close();
});
import {reading} from './gps.mjs';
test('GPS missing signals, age and coordinates',()=>{
 const p={timestamp:1000,coords:{latitude:0,longitude:0,accuracy:3,speed:null}};
 assert.equal(reading(p,1100).speed,null);
 p.coords.speed=0;assert.equal(reading(p,1100).speed,0);
 assert.throws(()=>reading(p,6001));
 assert.throws(()=>reading(p,499));
 p.coords.latitude=91;assert.throws(()=>reading(p,1000));
});
