import {invitations} from './invite.mjs';
const invite=invitations();
import {monitor,monitorRoom} from './monitor.mjs';
let shared=null,fixture=null,link=null,closing=false;
// Only the isolated harness supplies an authenticated synthetic client.
// No credentials, endpoint, query string or storage-based activation.
export function attachSyntheticMonitor(client){
  if(role!=='monitor'||run||fixture||closing||!client?.channel)throw Error('接続状態を確認');
  invite.attach(client);
  shared=monitorRoom(client,'synthetic001',invite.accept);
  fixture=client;
  window.addEventListener('pagehide',()=>{
    stop('画面終了');
    shared.close().catch(()=>{});
  },{once:true});
  refresh();
}
import {archive} from './archive.mjs';
import {R,finite,course,separation,project,check,newTrack,add,estimate,difference,validSample} from './core.mjs';
import {Session} from './session.mjs';
import {createCourseMap} from './map.mjs';
const $=id=>document.getElementById(id),roles=['car','ped'],title={car:'CAR / 車両',ped:'PED / 歩行者'},ms=Date.now;
let mode='demo',phase='SETUP',cfg,tracks={},latest={},run,timer,wake;
let role=null;
function selectRole(next){
  if(phase==='RUNNING'||closing||fixture)return;
  if(next&&role)return;
  const previous=role;
  role=next;
  invite.select(role);
  $('safe').checked=false;
  $('pick').hidden=!!role;
  $('roleBar').hidden=!role;
  $('device').hidden=!roles.includes(role);
  $('station').hidden=role!=='monitor';
  if(!role){
    document.body.classList.remove('share');
    $('share').textContent='Teams共有表示';
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    document.querySelector('[data-role="'+previous+'"]')?.focus();
    return;
  }
  $('roleTitle').textContent=role==='monitor'?'MONITOR ／ 監視':title[role];
  $('deviceName').textContent=role==='car'?'車両の位置送信端末':role==='ped'?'歩行者の位置送信端末':'';
  if(role==='monitor'){refresh();courseMap.fit()}
  $('roleTitle').focus();
}
for(const el of document.querySelectorAll('#cards button'))el.onclick=()=>selectRole(el.dataset.role);
$('changeRole').onclick=()=>selectRole(null);
const inputKeys=['walk','tol','ref','offset','accuracy','cross','age',...roles.flatMap(r=>['slat','slon','elat','elon'].map(k=>r+k))];
for(const r of roles){const el=document.createElement('div');el.className='course';el.innerHTML=`<h3>${title[r]}</h3><div class="grid">${[['slat','開始緯度'],['slon','開始経度'],['elat','到達緯度'],['elon','到達経度']].map(([k,v])=>`<label>${v}<input id="${r+k}" type="number" step="any" placeholder="十進度"></label>`).join('')}</div>`;$('courses').append(el);const card=document.createElement('div');card.className='metric';card.innerHTML=`
<div class="trackHead"><b>${title[r]}</b><span id="${r}progress">—</span></div>
<div class="trackValues"><div><span class="label">残距離</span><strong id="${r}dist">—</strong></div>
<div><span class="label">速度</span><strong id="${r}speed">—</strong></div></div>
<div class="lane" aria-hidden="true"><div class="fill" id="${r}fill"></div><i class="dot" id="${r}dot" hidden></i></div>
<div class="scale"><span>開始点</span><span>到達線</span></div>
<div class="quality" id="${r}quality"></div><div class="label" id="${r}eta"></div>`;$('tracks').append(card)}
const getPoints=()=>Object.fromEntries(roles.flatMap(r=>['s','e'].map(k=>[r+k,{lat:$(r+k+'lat').valueAsNumber,lon:$(r+k+'lon').valueAsNumber}])));
const courseMap=createCourseMap({getPoints,setPoint:(k,p)=>{if(phase==='RUNNING')return;$(k+'lat').value=p?p.lat.toFixed(8):'';$(k+'lon').value=p?p.lon.toFixed(8):'';$('safe').checked=false;},getMode:()=>mode,getPhase:()=>phase,getLatest:()=>latest,getAccuracy:()=>$('accuracy').valueAsNumber});
for(const k of inputKeys)$(k).addEventListener('input',()=>{$('safe').checked=false;courseMap.render();});
for(const key of ['offset','tol'])$(key).addEventListener('input',()=>{if(!run)render()});
const msg=t=>$('msg').textContent=t, err=t=>$('err').textContent=t, signed=x=>(x>0?'+':'')+x.toFixed(1)+' s';
function configure(){const val=k=>{let e=$(k),v=e.valueAsNumber;if(!finite(v)||!e.validity.valid||(e.min!==''&&v<Number(e.min))||(e.max!==''&&v>Number(e.max)))throw Error('設定値を確認: '+e.parentElement.textContent.trim());return v};const c={walk:val('walk'),tol:val('tol'),ref:val('ref'),offset:val('offset'),accuracy:val('accuracy'),cross:val('cross'),age:val('age')};const routes=Object.fromEntries(roles.map(r=>[r,course({lat:val(r+'slat'),lon:val(r+'slon')},{lat:val(r+'elat'),lon:val(r+'elon')})]));if(separation(routes.car,routes.ped)<10)throw Error('コース中心線の間隔が10 m未満／交差。別コースを設定してください。');return {c,routes};}
function render(){
  courseMap.syncMode();
  const board=$('board'),valid=phase==='RUNNING'||phase==='COMPLETE',now=ms(),est={};
  board.dataset.phase=phase;
  $('modeLabel').textContent='合成試験専用';
  $('state').textContent={SETUP:'待機',RUNNING:'計測中',COMPLETE:'計測完了',STOP:'中止'}[phase];
  for(const r of roles){
    const tr=tracks[r],p=valid?tr?.last:null;
    const prediction=valid?estimate(tr,now,cfg,r):null;
    est[r]=prediction;
    const v=prediction?.v??tr?.finish?.speed;
    $(r+'dist').textContent=!p?'—':tr.finish?'到達線通過':Math.max(0,p.d).toFixed(1)+' m';
    $(r+'speed').textContent=p&&finite(v)?(r==='car'?(v*3.6).toFixed(1)+' km/h':v.toFixed(2)+' m/s'):'—';
    const ratio=p?(tr.finish?100:Math.min(100,Math.max(0,100*p.s/run.routes[r].l))):0;
    $(r+'progress').textContent=p?(tr.finish?100:Math.min(99,Math.floor(ratio)))+' %':'—';
    $(r+'fill').style.width=ratio+'%';
    $(r+'dot').hidden=!p;
    $(r+'dot').style.left=ratio+'%';
    const age=p?Math.max(0,(now-p.t)/1000):0;
    $(r+'quality').textContent=phase==='STOP'?'計測無効':!p?'未受信':
      'GPS ±'+p.accuracy.toFixed(1)+' m　｜　'+(phase==='COMPLETE'?'記録確定':'更新 '+age.toFixed(1)+' 秒前');
    $(r+'eta').textContent=finite(prediction?.t)?
      (prediction.actual?'通過 ':'到達予測 ')+new Date(prediction.t).toISOString().slice(11,23)+' UTC':
      prediction?.error??'到達時刻 —';
  }
  const offset=run?cfg.offset:$('offset').valueAsNumber;
  const tol=run?cfg.tol:$('tol').valueAsNumber;
  const dif=valid?difference(est.car,est.ped,offset):null;
  const within=dif&&Math.abs(dif.error)<=tol+1e-9;
  board.dataset.zone=!dif?'none':within?'within':'outside';
  $('goalLabel').textContent='目標からの偏差　｜　目標 '+(finite(offset)?signed(offset):'—');
  $('tolerance').textContent=finite(tol)?'許容帯 ±'+tol.toFixed(1)+' 秒（暫定）':'許容帯 —';
  $('diff').textContent=dif?signed(dif.delta):'—';
  $('detail').textContent=dif?(dif.actual?'実績（通過補間）':'予測（参考）')+' ｜ '+
    (dif.delta<0?'歩行者が先':dif.delta>0?'車両が先':'同時'):phase==='STOP'?'無効・計測中止':valid?'速度計測待ち':'計測開始前';
  $('errorValue').textContent=dif?signed(dif.error)+(within?' 許容内':dif.error>0?' 歩行者が遅い':' 歩行者が早い'):'—';
  $('uncertainty').textContent=dif?'参考誤差 約 ±'+dif.u.toFixed(1)+' 秒（時計差除く）':'';
  $('needle').hidden=!dif;
  $('band').hidden=!finite(tol)||tol<=0||phase==='STOP';
  const range=Math.max(2,tol*2);
  $('band').style.width=100*tol/range+'%';
  if(dif)$('needle').style.left=(50+50*Math.max(-1,Math.min(1,dif.error/range)))+'%';
}
function refresh(){
  phase=run?.phase??'SETUP';
  tracks=run?.tracks??{};
  latest=Object.fromEntries(roles.map(r=>[r,tracks[r]?.last]));
  const running=phase==='RUNNING';
  for(const k of [...inputKeys,'load','safe'])$(k).disabled=running;
  $('issue').disabled=running;
  $('reset').disabled=running;
  $('start').disabled=!!run||closing;
  $('changeRole').disabled=running||closing||!!fixture;
  $('sessionInfo').textContent=(fixture?'隔離通信・合成 MONITOR':'端末内・合成')+
    (run?' ｜ Run '+run.runId.slice(0,8)+' ｜ 対象外 '+run.ignored+' 件':'');
  $('stop').disabled=!running;
  if(!running){
    clearInterval(timer);
    if(link){
      const old=link;
      link=null;
      closing=true;
      $('changeRole').disabled=true;
      $('start').disabled=true;
      old.close().then(()=>{closing=false;refresh()},()=>err('切断処理失敗。再読込してください'));
    }
    wake?.release().catch(()=>{});
    wake=null;
    $('safe').checked=false;
  }
  render();
  if(run?.reason)$('state').textContent='中止・無効 ｜ '+run.reason;
}
function step(){
  const now=ms(),elapsed=(now-run.start)/1000;
  for(const r of roles){
    const route=run.routes[r],speed=r==='car'?cfg.ref/3.6:cfg.walk;
    const f=Math.max(0,elapsed-(r==='car'?0:4))*speed/route.l;
    const p={t:now,id:'demo-'+r,seq:run.tracks[r].seq+1,accuracy:0.2};
    for(const k of ['lat','lon'])p[k]=route.start[k]+f*(route.end[k]-route.start[k]);
    run.receive(r,p,now,0);
  }
  refresh();
}
$('start').onclick=async()=>{
  if(role!=='monitor'||run||closing)return;
  let started;
  try{
    if(!$('safe').checked)throw Error('分離条件を確認してください');
    started=run=new Session(configure(),ms());
    run.runId=crypto.randomUUID();
    run.ignored=0;
    cfg=run.cfg;
    err('');
    const current=run;
    if(fixture){
      link=monitor(fixture,'synthetic001',current,()=>{if(run===current)refresh()},ms,shared);
      const active=link;
      refresh();
      timer=setInterval(()=>active.tick(),250);
      await active.open();
      if(run!==current||phase!=='RUNNING')return;
    }else{
      timer=setInterval(()=>{if(run===current&&phase==='RUNNING')step()},500);
      step();
    }
    const lock=await navigator.wakeLock?.request('screen').catch(()=>null);
    if(current===run&&phase==='RUNNING')wake=lock;
    else lock?.release();
    if(!lock)msg('画面スリープ抑止は未取得');
  }catch(e){if(started&&run!==started)return;run?.abort('設定異常');refresh();err(e.message)}
};
function stop(reason){run?.abort(reason);refresh()}
$('stop').onclick=()=>stop('手動中止');
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('画面非表示')});
$('reset').onclick=()=>{run=null;err('');refresh()};
$('fit').onclick=courseMap.fit;
$('save').onclick=()=>{
  try{configure();localStorage.setItem('ped.demo.v1',JSON.stringify(inputKeys.map(k=>$(k).value)));msg('この端末に条件保存済み')}
  catch(e){err(e.message)}
};
$('load').onclick=()=>{
  try{
    const a=JSON.parse(localStorage.getItem('ped.demo.v1'));
    if(!Array.isArray(a)||a.length!==inputKeys.length)throw Error('保存条件なし');
    inputKeys.forEach((k,i)=>$(k).value=a[i]);
    $('safe').checked=false;
    configure();courseMap.fit();msg('条件読込済み');
  }catch(e){err(e.message)}
};
$('share').onclick=async()=>{
  const on=document.body.classList.toggle('share');
  if(on)window.scrollTo(0,0);else requestAnimationFrame(()=>$('board').scrollIntoView());
  $('share').textContent=on?'設定画面へ':'Teams共有表示';
  try{if(on)await document.documentElement.requestFullscreen?.();else if(document.fullscreenElement)await document.exitFullscreen()}catch{}
};
for(const format of ['csv','json','zip'])$(format).onclick=()=>{
  if(!run||phase==='RUNNING')return err('計測終了後に保存できます');
  const data={runId:run.runId,ignored:run.ignored,mode:'DEMO',cfg,routes:run.routes,...run.log};
  const rows=Object.entries(run.log).flatMap(([type,a])=>a.map(v=>[type,JSON.stringify(v)]));
  const body=format==='zip'?archive(data):format==='json'?JSON.stringify(data):'\ufeffrun_id,type,payload_json\r\n'+rows.map(([k,v])=>run.runId+','+k+',"'+v.replaceAll('"','""')+'"').join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([body]));a.download='PED-demo-'+run.start+'.'+format;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
const deg=m=>m/R*180/Math.PI;
for(const [k,v] of Object.entries({carslat:0,carslon:0,carelat:0,carelon:deg(50),pedslat:deg(60),pedslon:0,pedelat:deg(60),pedelon:deg(9.6)}))$(k).value=v;
refresh();courseMap.fit();

export function attachSyntheticParticipant(client){
  if(!roles.includes(role)||fixture||!client?.channel)throw Error('端末を確認してください');
  invite.attach(client);
}
