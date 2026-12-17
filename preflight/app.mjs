import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {createClient} from '@supabase/supabase-js'
import {peer} from './ped/room.mjs'
import {Session} from './ped/session.mjs'
import {course} from './ped/core.mjs'
import {offsetPosition} from './common/wgs84.mjs'
const d=JSON.parse(readFileSync(0,'utf8'))
const point=(r,x)=>{
 const {lat,lng}=offsetPosition({lat:0,lng:0},90,x,r==='ped'?60:0)
 return {lat,lon:lng}
}
const roles=['car','ped']
const routes=Object.fromEntries(roles.map(r=>[r,course(point(r,0),point(r,9))]))
const c={ref:15,walk:1.2,tol:.5,offset:1,age:3,cross:5,accuracy:5}
const clients={},links={},settings={},faults=[]
let run,clock=0
async function until(fn){
 for(let i=0;i<250;i++){if(fn())return;await delay(25)}
 throw Error()
}
async function test(){
 for(const [role,name] of [['monitor','a'],['car','b'],['ped','c']]){
  const client=createClient('http://127.0.0.1:54321',d.key,{
   auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
   accessToken:async()=>d[name].token
  })
  clients[role]=client
  await client.realtime.setAuth(d[name].token)
  links[role]=peer(client,'synthetic001',role,(from,data)=>{
   if(role==='monitor')run.receive(from,data,clock,0)
   else if(from==='monitor')settings[role]=data
  },reason=>{faults.push(role);run?.abort(reason)})
  await until(()=>links[role].ready())
 }
 console.log('JOIN')
 const config={c,routes}
 await links.monitor.send(config)
 await until(()=>roles.every(r=>settings[r]))
 for(const r of roles)assert.deepEqual(settings[r],config)
 console.log('CONFIG')
 run=new Session(config,0)
 for(let i=0;i<=6;i++){
  clock=i*1000
  for(const r of roles){
   const x=i*9/(r==='car'?4.5:5.5)
   await links[r].send({...point(r,x),t:clock,id:r,seq:i,accuracy:.2})
   await until(()=>run.tracks[r].seq===i)
  }
 }
 assert.equal(run.phase,'COMPLETE')
 const [result]=run.log.SUMMARY
 assert.equal(run.log.RAW.length,14)
 assert.ok(result.valid&&result.within&&Math.abs(result.delta-1)<1e-6&&Math.abs(result.error)<1e-6)
 assert.equal(run.log.EVENT.filter(e=>e.event==='ARRIVAL').length,2)
 assert.deepEqual(faults,[])
 console.log('RESULT')
 run=new Session(config,0)
 clock=0
 await links.car.send({...point('car',0),id:'car',seq:0,t:0,accuracy:12})
 await until(()=>run.phase==='STOP')
 assert.equal(run.log.SUMMARY[0].valid,false)
 console.log('INVALID')
 run=new Session(config,0)
 await clients.monitor.removeAllChannels()
 await until(()=>faults.includes('monitor'))
 assert.equal(run.phase,'STOP')
 assert.equal(links.monitor.ready(),false)
 assert.equal(run.log.SUMMARY[0].valid,false)
 console.log('DISCONNECT')
 await Promise.all(Object.values(links).map(link=>link.close()))
}
test().then(()=>process.exit(0)).catch(e=>{
 for(const m of e.stack.matchAll(/app\.mjs:(\d+):/g))console.log('TRACE'+m[1])
 process.exit(1)
})
