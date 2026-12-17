import {createServer} from 'node:http'
import {chromium} from 'playwright-core'
import {createClient} from '@supabase/supabase-js'
import {peer} from './ped/room.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
const d=JSON.parse(readFileSync(0,'utf8'))
const root=new URL('.',import.meta.url)
const api='http://127.0.0.1:54321'
const base='http://127.0.0.1:8123'
const settings={},links={},faults=[]
let browser
async function until(fn){
 for(let i=0;i<120;i++){if(await fn())return;await wait(40)}
 throw Error()
}
async function main(){
 browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:1280,height:900}})
 page.setDefaultTimeout(5500)
 page.on('pageerror',()=>console.log('PAGEERROR'))
 const server=createServer((req,res)=>{
  const u=new URL(req.url,base)
  if(u.pathname==='/favicon.ico')return res.writeHead(204).end();if(u.origin!==base)return res.writeHead(404).end()
  const html=u.pathname==='/ped/index.html'
  let file=u.pathname.slice(1)
  if(file==='sdk.js')file='node_modules/@supabase/supabase-js/dist/umd/supabase.js'
  else if(!html&&!/^(ped|common)\/(vendor\/)?[\w.-]+\.mjs$/.test(file))return res.writeHead(404).end()
  let body=readFileSync(new URL(file,root),'utf8')
  if(html)body=body.replace("connect-src 'none'","connect-src ws://127.0.0.1:54321")
  res.writeHead(200,{'Content-Type':html?'text/html; charset=utf-8':'text/javascript; charset=utf-8'}).end(body)
 })
 await new Promise(done=>server.listen(8123,'127.0.0.1',done))
 const diag=[]
 page.on('websocket',ws=>{
  diag.push('SOCKET')
  ws.on('socketerror',()=>diag.push('SOCKETERR'))
  ws.on('framereceived',({payload})=>{
    if(typeof payload==='string')diag.push(payload.includes('"status":"ok"')?'OK':'FRAME')
  })
 })
 page.on('console',m=>{if(m.type()==='error'){
    const t=m.text()
    diag.push(/Content Security|violates|Refused/.test(t)?'CSP':/WebSocket/.test(t)?'WSFAIL':/network access/i.test(t)?'NETFAIL':'CONSOLE')
 }})
 await page.goto(base+'/ped/index.html')
 await page.click('[data-role="monitor"]')
 await page.addScriptTag({url:base+'/sdk.js'})
 await page.evaluate(async({api,key,token})=>{
  const client=window.supabase.createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>token})
  await client.realtime.setAuth(token)
  const app=await import('/ped/app.mjs')
  app.attachSyntheticMonitor(client)
 },{api,key:d.key,token:d.a.token})
 console.log('BROWSER')
 await page.click('#invitePanel summary')
 await page.click('#issue')
 const url=await page.inputValue('#inviteUrl')
 assert.match(url,/#ped=[a-f0-9]{32}$/)
 const guests=[]
 for(const [role,keyName] of [['car','b'],['ped','c']]){
  const guest=await browser.newPage({viewport:{width:390,height:844}})
  guest.setDefaultTimeout(7500)
  await guest.goto(url)
  await guest.click('[data-role="'+role+'"]')
  await guest.addScriptTag({url:base+'/sdk.js'})
  await guest.evaluate(async({api,key,token})=>{
   const client=window.supabase.createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>token})
   await client.realtime.setAuth(token)
   const app=await import('/ped/app.mjs')
   app.attachSyntheticParticipant(client)
  },{api,key:d.key,token:d[keyName].token})
  await guest.click('#join')
  await guest.waitForFunction(()=>document.querySelector('#joinStatus').textContent.includes('参加応答あり'))
  assert.ok((await guest.innerText('#joinStatus')).includes(url.split('=')[1].slice(0,8)))
  await guest.click('#simSend')
  guests.push(guest)
 }
 console.log('QRJOIN')
 await page.click('#invitePanel summary')
 await wait(2300)
 for(const [role,id] of [['car','b'],['ped','c']]){
  const client=createClient(api,d.key,{accessToken:async()=>d[id].token,auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  await client.realtime.setAuth(d[id].token)
  links[role]=peer(client,'synthetic001',role,(from,data)=>{if(from==='monitor'&&data.kind==='config')settings[role]=data},()=>faults.push(role))
  await until(()=>links[role].ready())
 }
 async function start(){
  await page.check('#safe')
  await page.click('#start')
  try{await until(()=>settings.car&&settings.ped)}catch(e){
   const state=await page.innerText('#state'),err=await page.innerText('#err')
   for(const marker of diag.slice(-15))console.log(marker)
   for(const [pattern,label] of [[/更新停止/,'STALE'],[/通信異常/,'CHANNEL'],[/設定/,'SETUP'],[/接続期限/,'EXPIRED'],[/計測中/,'RUNNING'],[/待機/,'IDLE']])if(pattern.test(state))console.log(label)
   if(err)console.log('ERR')
   throw e
  }
  assert.deepEqual(settings.car,settings.ped)
  return settings.car
 }
 await page.fill('#carelon','0.000135')
 const first=await start()
 for(const guest of guests)await guest.waitForFunction(()=>document.querySelector('#gpsState').textContent.includes('合成位置を送信'))
 await until(async()=>await page.evaluate(()=>['car','ped'].every(r=>document.getElementById(r+'dist').textContent.includes(' m'))))
 console.log('GPSUI')
 await page.click('#stop')
 for(const guest of guests){
  await guest.waitForFunction(()=>document.querySelector('#gpsState').textContent.includes('計測終了'))
  await guest.close()
 }
 await page.click('#reset')
 delete settings.car;delete settings.ped
 const next=await start()
 assert.notEqual(first.runId,next.runId)
 console.log('NEWID')
 for(const role of ['car','ped']){
  await links[role].send({kind:'fix',runId:first.runId,clockMs:0,sample:{accuracy:99}})
 }
 await until(async()=> (await page.innerText('#sessionInfo')).includes('対象外 2 件'))
 assert.equal(await page.innerText('#state'),'計測中')
 console.log('REPLAY')
 for(let i=0;i<=6;i++){
  const t=Date.now()
  for(const role of ['car','ped']){
   const r=next.routes[role],f=i/(role==='car'?4.5:5.5)
   const sample={id:role,seq:i,t,accuracy:.2}
   for(const k of ['lat','lon'])sample[k]=r.start[k]+f*(r.end[k]-r.start[k])
   await links[role].send({kind:'fix',runId:next.runId,clockMs:0,sample})
  }
  await wait(550)
 }
 assert.equal(await page.innerText('#state'),'計測完了')
 const dl=page.waitForEvent('download')
 await page.click('#json')
 const result=JSON.parse(readFileSync(await (await dl).path(),'utf8'))
 assert.equal(result.runId,next.runId)
 assert.equal(result.ignored,2)
 assert.equal(result.RAW.length,14)
 assert.ok(result.SUMMARY[0].valid&&result.SUMMARY[0].delta>0)
 assert.deepEqual(faults,[])
 console.log('CLEANLOG')
 await Promise.all(Object.values(links).map(x=>x.close()))
}
main().then(async()=>{await browser.close();process.exit(0)}).catch(async e=>{
 for(const m of e.stack.matchAll(/browser\.mjs:(\d+):/g))console.log('TRACE'+m[1])
 await browser?.close()
 process.exit(1)
})
