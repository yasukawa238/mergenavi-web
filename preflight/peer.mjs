import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const d=JSON.parse(readFileSync(0,'utf8'))
const topic='realtime:peer-test'
let seq=0
const watchdog=setTimeout(()=>process.exit(1),30000)
async function until(fn){
  for(let i=0;i<200;i++){if(fn())return;await delay(25)}
  throw Error()
}
async function join(name,allowed=true){
  const url=new URL('ws://127.0.0.1:54321/realtime/v1/websocket')
  url.searchParams.set('apikey',d.key)
  url.searchParams.set('vsn','1.0.0')
  const ws=new WebSocket(url), replies=new Map(), inbox=[]
  ws.onmessage=e=>{
    const m=JSON.parse(e.data)
    if(m.topic!==topic)return
    if(m.event==='phx_reply')replies.set(m.ref,m.payload)
    if(m.event==='broadcast'&&m.payload.event==='peer')inbox.push(m.payload.payload)
  }
  await until(()=>ws.readyState===1)
  async function request(event,payload){
    const ref=String(++seq)
    ws.send(JSON.stringify({topic,event,payload,ref}))
    await until(()=>replies.has(ref))
    return replies.get(ref)
  }
  const r=await request('phx_join',{config:{broadcast:{ack:true,self:false},presence:{key:''},postgres_changes:[],private:true},access_token:d[name].token})
  assert.equal(r.status,allowed?'ok':'error')
  if(!allowed)assert.match(JSON.stringify(r.response),/authoriz|permission|forbidden|not allowed/i)
  return {inbox,ws,send:async id=>{
    const ack=await request('broadcast',{type:'broadcast',event:'peer',payload:id})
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
  clearTimeout(watchdog)
}catch{process.exit(1)}
