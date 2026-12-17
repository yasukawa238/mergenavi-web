import {createServer,connect} from 'node:net'
import {active,tests,stopped,msg} from './guard.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const d=JSON.parse(readFileSync(0,'utf8'))

let seq=0
const watchdog=setTimeout(()=>process.exit(1),60000)
async function until(fn){
  for(let i=0;i<200;i++){if(fn())return;await delay(25)}
  throw Error()
}
async function join(name,allowed=true,port=54321,topic="realtime:peer-test"){
  const eventName=topic.startsWith('realtime:ped:')?'measurement':'peer'
  const url=new URL('ws://127.0.0.1:54321/realtime/v1/websocket')
  url.port=String(port)
  url.searchParams.set('apikey',d.key)
  url.searchParams.set('vsn','1.0.0')
  const ws=new WebSocket(url), replies=new Map(), inbox=[]
  ws.onmessage=e=>{
    const m=JSON.parse(e.data)
    if(m.topic!==topic)return
    if(m.event==='phx_reply')replies.set(m.ref,m.payload)
    if(m.event==='broadcast'&&m.payload.event===eventName)inbox.push(m.payload.payload)
  }
  await until(()=>ws.readyState===1)
  async function request(event,payload){
    const ref=String(++seq)
    ws.send(JSON.stringify({topic,event,payload,ref}))
    await until(()=>replies.has(ref))
    return replies.get(ref)
  }
  const r=await request('phx_join',{config:{broadcast:{ack:true,self:false},presence:{key:''},postgres_changes:[],private:true},access_token:d[name].token})
  if(r.status!==(allowed?'ok':'error'))console.log(r.status==='ok'?'EXCESS':'REJECTED')
  assert.equal(r.status,allowed?'ok':'error')
  if(!allowed)assert.match(JSON.stringify(r.response),/authoriz|permission|forbidden|not allowed/i)
  return {inbox,ws,attempt:async data=>request('broadcast',{type:'broadcast',event:eventName,payload:data}),send:async id=>{
    const ack=await request('broadcast',{type:'broadcast',event:eventName,payload:id})
    assert.equal(ack.status,'ok')
  },close:async()=>{ws.close();await until(()=>ws.readyState===3)}}
}
try{
  const a=await join('a'),b=await join('b')
  console.log('JOIN')
  const c=await join('c',false)
  console.log('DENIED')
  await a.send('run1-a1');await b.send('run1-b1')
  await until(()=>a.inbox.length&&b.inbox.length)
  await delay(350)
  assert.deepEqual(a.inbox,['run1-b1']);assert.deepEqual(b.inbox,['run1-a1'])
  console.log('DUPLEX')
  await b.close()
  await a.send('run1-offline');await delay(350)
  assert.deepEqual(b.inbox,['run1-a1'])
  console.log('OFFLINE')
  const next=await join('b')
  console.log('REJOIN')
  await a.send('run2-a1');await next.send('run2-b1')
  await until(()=>next.inbox.length&&a.inbox.length===2)
  await delay(650)
  assert.deepEqual(next.inbox,['run2-a1']);assert.deepEqual(a.inbox,['run1-b1','run2-b1'])
  assert.deepEqual(c.inbox,[]);assert.deepEqual(b.inbox,['run1-a1'])
  await Promise.all([a.close(),next.close(),c.close()])
  console.log('FRESH')
  tests()
  console.log('FAULTS')
  let pair
  const relay=createServer(local=>{
    const upstream=connect(54321,'127.0.0.1')
    pair=[local,upstream]
    for(const s of pair)s.on('error',()=>{})
    local.pipe(upstream).pipe(local)
  })
  await new Promise(ok=>relay.listen(0,'127.0.0.1',ok))
  const sender=await join('a'),receiver=await join('b',true,relay.address().port)
  const g=active()
  receiver.ws.addEventListener('close',e=>{if(!e.wasClean)g.disconnect()})
  await sender.send(msg(3,10));await until(()=>receiver.inbox.length===1)
  assert(g.receive(receiver.inbox[0],10));assert.equal(g.output,3)
  for(const s of pair)s.destroy()
  relay.close()
  await until(()=>!g.online);stopped(g)
  console.log('ABRUPT')
  g.reset(15);g.approve(15);stopped(g)
  const back=await join('b')
  g.online=true
  g.reset(20);g.approve(20);stopped(g)
  async function deliver(p,now){
    const i=back.inbox.length
    await sender.send(p);await until(()=>back.inbox.length===i+1)
    return g.receive(back.inbox[i],now)
  }
  assert(!await deliver(msg(4,20,'previous'),20));stopped(g)
  assert(await deliver(msg(4,30),30));stopped(g)
  g.approve(31);stopped(g)
  console.log('LATCH')
  g.reset(32);assert.equal(g.state,'READY')
  assert(await deliver(msg(5,40),40));assert.equal(g.output,null);assert.deepEqual(g.pending,[])
  g.approve(41);assert.equal(g.output,null)
  assert(await deliver(msg(6,50),50));assert.equal(g.output,6)
  console.log('RECOVER')
  assert(!await deliver(msg(8,60),60));stopped(g)
  assert(await deliver(msg(7,55),70));stopped(g)
  await Promise.all([sender.close(),back.close()])
  console.log('REORDER')
  await delay(2200)
  const open=(who,role,allowed=true,room='synthetic001')=>join(who,allowed,54321,'realtime:ped:'+room+':'+role)
  for(const group of [['b','ped'],['c','car'],['a','monitor',false,'synthetic002']]){
    const denied=await open(group[0],group[1],false,group[3])
    await denied.close()
    console.log('RESTRICTED')
  }
  console.log('PEDACL')
  const [mon,carSub,pedSub,car,carRx,ped,pedRx]=await Promise.all([
    open('a','monitor'),open('b','monitor'),open('c','monitor'),
    open('b','car'),open('a','car'),open('c','ped'),open('a','ped')])
  const envelope=(source,data)=>({room:'synthetic001',source,data})
  const config=envelope('monitor',{run:1,ref:15,walk:1.2,offset:0,tol:0.5})
  await carSub.attempt(envelope('monitor',{invalid:true}))
  await pedSub.attempt(envelope('monitor',{invalid:true}))
  await carRx.attempt(envelope('car',{invalid:true}))
  await pedRx.attempt(envelope('ped',{invalid:true}))
  await delay(350)
  for(const ch of [mon,carSub,pedSub,car,carRx,ped,pedRx])assert.deepEqual(ch.inbox,[])
  console.log('PEDWRITE')
  await mon.send(config)
  await until(()=>carSub.inbox.length&&pedSub.inbox.length)
  for(const ch of [carSub,pedSub])assert.deepEqual(ch.inbox,[config])
  console.log('PEDCONFIG')
  for(const [tx,rx,role] of [[car,carRx,'car'],[ped,pedRx,'ped']]){
    const fix=envelope(role,{id:role,run:1,seq:1,t:1000,lat:0,lon:0,accuracy:0.2})
    await tx.send(fix)
    await until(()=>rx.inbox.length)
    assert.deepEqual(rx.inbox,[fix])
  }
  assert.deepEqual(mon.inbox,[])
  await Promise.all([mon,carSub,pedSub,car,carRx,ped,pedRx].map(x=>x.close()))
  console.log('PEDDATA')
  clearTimeout(watchdog)
}catch(e){for(const m of e.stack.matchAll(/peer\.mjs:(\d+):/g))console.log('TRACE'+m[1]);process.exit(1)}
