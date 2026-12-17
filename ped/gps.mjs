export function reading(position,now){
 const {latitude:lat,longitude:lon,accuracy,speed}=position.coords;
 const t=position.timestamp;
 if(![lat,lon,accuracy,t].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180||accuracy<=0)throw Error('測位値が無効');
 if(now-t>5000||t-now>500)throw Error('測位時刻を確認');
 return {lat,lon,accuracy,t,speed:Number.isFinite(speed)&&speed>=0?speed:null};
}

export function gpsPanel(){
 const $=id=>document.getElementById(id);
 let watch=null,generation=0,timer,role,active=false,transport=null,armed=false,config=null;
 const status=t=>$('gpsState').textContent=t;
 function buttons(){
  $('gpsStart').disabled=active||armed||!$('gpsConsent').checked;
  $('gpsConsent').disabled=active||armed;
  $('gpsStop').disabled=!active&&!armed;
  $('simSend').disabled=!transport||active||armed;
  $('changeRole').disabled=active||armed;
 }
 function stop(reason='取得停止・送信なし'){
  generation++;
  clearTimeout(timer);
  if(watch!==null)navigator.geolocation.clearWatch(watch);
  watch=null;active=false;armed=false;config=null;
  $('gpsConsent').checked=false;
  for(const id of ['gpsPos','gpsSpeed','gpsAccuracy','gpsTime'])$(id).textContent='—';
  status(reason);buttons();
 }
 function show(p){
  $('gpsPos').textContent=p.lat.toFixed(6)+' / '+p.lon.toFixed(6);
  $('gpsAccuracy').textContent='± '+p.accuracy.toFixed(1)+' m';
  $('gpsSpeed').textContent=p.speed===null?'取得不可':role==='car'?(p.speed*3.6).toFixed(1)+' km/h':p.speed.toFixed(2)+' m/s';
  $('gpsTime').textContent=new Date(p.t).toLocaleTimeString('ja-JP',{hour12:false});
 }
 $('gpsConsent').onchange=buttons;
 $('gpsStart').onclick=()=>{
  if(active||armed||!role||!$('gpsConsent').checked||document.hidden)return;
  if(!isSecureContext||!navigator.geolocation)return stop('HTTPSと位置情報対応ブラウザが必要です');
  const key=++generation;
  active=true;buttons();status('許可・測位待ち ｜ 外部送信なし');
  let last=-Infinity;
  try{
   watch=navigator.geolocation.watchPosition(position=>{
    if(key!==generation)return;
    try{
     const p=reading(position,Date.now());
     if(p.t<=last)return;
     last=p.t;
     show(p);status('端末内で測位中 ｜ 外部送信なし');
     clearTimeout(timer);
     timer=setTimeout(()=>stop('更新停止・再取得してください'),5000);
    }catch(e){stop(e.message)}
   },e=>{
    if(key===generation)stop(({1:'位置情報が許可されていません',2:'位置情報を取得できません',3:'測位タイムアウト'})[e.code]||'測位エラー');
   },{enableHighAccuracy:true,maximumAge:0,timeout:10000});
  }catch{stop('位置情報を取得できません')}
 };
 $('gpsStop').onclick=()=>stop();
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||armed))stop('画面非表示のため停止')});
 window.addEventListener('pagehide',()=>stop());
 // Only generated route points can reach the isolated transport.
 $('simSend').onclick=()=>{
  if(!transport||active||armed||document.hidden)return;
  armed=true;buttons();status('合成送信待機 ｜ 次の計測のみ');
  timer=setTimeout(()=>stop('待機期限切れ'),60000);
 };
 function packet(data){
  if(!armed||!transport)return;
  if(data?.kind==='end'&&config?.runId===data.runId)return stop('計測終了・送信停止');
  if(data?.kind!=='config')return;
  if(config)return stop('計測変更・送信停止');
  const route=data.routes?.[role],speed=role==='car'?data.c?.ref/3.6:data.c?.walk;
  if(!route||!(route.l>0)||!Number.isFinite(speed)||speed<=0||!data.runId||
     !Number.isFinite(data.start)||Math.abs(Date.now()-data.start)>3000)return stop('計測条件エラー');
  clearTimeout(timer);config=data;
  const key=++generation,id=crypto.randomUUID();
  let seq=0;
  async function send(){
   if(key!==generation)return;
   if(!transport?.ready()||document.hidden)return stop('通信停止');
   const t=Date.now(),fraction=(t-data.start)*speed/(1000*route.l);
   if(fraction<0||t-data.start>600000)return stop('合成時刻エラー');
   const sample={id,seq:seq++,t,speed,accuracy:0.2};
   for(const k of ['lat','lon'])sample[k]=route.start[k]+fraction*(route.end[k]-route.start[k]);
   show(sample);
   await transport.send({kind:'fix',runId:data.runId,sample,clockMs:0});
   if(key!==generation)return;
   status('合成位置を送信 ｜ '+seq+' 件');
   timer=setTimeout(send,500);
  }
  send().catch(()=>{if(key===generation)stop('送信エラー')});
 }
 return {
  reset(next){role=['car','ped'].includes(next)?next:null;transport=null;stop()},
  connect(link){transport=link;buttons()},
  packet
 };
}
