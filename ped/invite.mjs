import {gpsPanel} from './gps.mjs';
import {matrix} from './qr-code.mjs';
import {peer} from './room.mjs';
const $=id=>document.getElementById(id);
const fresh=()=>crypto.randomUUID().replaceAll('-','');
export function parseInvite(value,base){
 const page=new URL(base);
 const link=new URL(value);
 if(!['https:','http:'].includes(page.protocol)||page.origin!==link.origin||
    link.username||link.password||link.search||link.pathname!==page.pathname||
    !/^#ped=[a-f0-9]{32}$/.test(link.hash))throw Error('参加リンクを確認してください');
 return link.hash.slice(5);
}
export function invitations(){
 const gps=gpsPanel();
 let role=null,id='',channel=null,pending=null,deadline=0,client=null,remote=null;
 const mode=()=>client?'隔離通信':'同じブラウザ内の合成試験';
 const status=t=>$('joinStatus').textContent=t;
 function clear(){
  gps.reset(role);
  clearTimeout(deadline);
  pending=null;
  channel?.close();
  channel=null;
  remote?.close().catch(()=>{});
  remote=null;
  $('join').disabled=false;
  $('invitePanel').open=false;
  $('qr').replaceChildren();
  $('inviteUrl').value='';
  $('members').textContent='';
  status('未接続');
 }
 function accept(from,data,reply){
  if(role!=='monitor'||!id||Date.now()>deadlineAt||data?.session!==id||
   data.kind!=='join'||!['car','ped'].includes(from)||!/^[a-f0-9]{32}$/.test(data.nonce))return;
  reply({kind:'ack',session:id,nonce:data.nonce,role:from});
  $('members').textContent=from.toUpperCase()+' に参加応答を送信';
 }
 let deadlineAt=0;
 function draw(){
  const url=new URL(location.origin+location.pathname);
  url.hash='ped='+id;
  const rows=matrix(url.href);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=(rows.length+8)*6;
  canvas.setAttribute('aria-label','セッション参加用QRコード');
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='black';
  rows.forEach((row,y)=>row.forEach((on,x)=>{if(on)ctx.fillRect(6*(x+4),6*(y+4),6,6)}));
  $('qr').replaceChildren(canvas);
  $('inviteUrl').value=url.href;
  $('inviteLabel').textContent=mode()+' ｜ '+id.slice(0,8)+' ｜ 発行から10分間有効';
 }
 $('issue').onclick=()=>{
  if(role!=='monitor')return;
  clear();$('invitePanel').open=true;
  id=fresh();deadlineAt=Date.now()+600000;
  try{
   if(!client){
    channel=new BroadcastChannel('ped-'+id);
    channel.onmessage=({data})=>accept(data?.role,data,p=>channel?.postMessage(p));
   }
   draw();
   deadline=setTimeout(()=>{clear();id='';$('inviteLabel').textContent='期限切れ。再発行してください'},600000);
  }catch{clear();id='';$('inviteLabel').textContent='この環境では発行できません'}
 };
 function receive(p){
  if(p?.kind==='config'||p?.kind==='end')return gps.packet(p);
  if(!pending||p?.kind!=='ack'||p.session!==id||p.role!==role||p.nonce!==pending)return;
  clearTimeout(deadline);pending=null;
  if(remote)gps.connect(remote);
  status('参加応答あり ｜ '+id.slice(0,8));
  $('joinNote').textContent=mode()+'・実位置の送信なし';
 }
 $('join').onclick=async()=>{
  if(!['car','ped'].includes(role))return;
  clear();
  try{
   id=parseInvite($('joinUrl').value.trim(),location.href);
   const nonce=pending=fresh();
   const msg={kind:'join',role,session:id,nonce};
   $('join').disabled=true;
   status('応答待ち');
   deadline=setTimeout(()=>{clear();status('応答なし・参加未確認')},6000);
   if(client){
    const link=remote=peer(client,'synthetic001',role,(from,p)=>{if(from==='monitor'&&remote===link)receive(p)},()=>{
     if(remote===link){clear();status('通信切断')}
    });
    while(pending===nonce&&!link.ready())await new Promise(r=>setTimeout(r,50));
    if(pending===nonce)await link.send(msg);
   }else{
    channel=new BroadcastChannel('ped-'+id);
    channel.onmessage=({data})=>receive(data);
    channel.postMessage(msg);
   }
  }catch{clear();status('参加リンクを確認してください')}
 };
 $('joinUrl').oninput=clear;
 if(location.hash){
  try{
   const session=parseInvite(location.href,location.href);
   $('joinUrl').value=location.href;
   $('arrival').textContent='参加先 '+session.slice(0,8)+' ｜ CAR または PED を選択後、参加を押してください';
   history.replaceState(null,'',location.pathname+location.search);
  }catch{$('arrival').textContent='参加リンクが無効です'}
 }
 window.addEventListener('pagehide',clear);
 return {accept,select(next){
  role=next;clear();id='';client=null;
  $('inviteLabel').textContent='同じブラウザの別タブで参加できます。実端末間は未接続です。';
  $('joinNote').textContent='同じブラウザ内の合成試験専用。別端末からは参加できません。';
 },attach(c){clear();client=c;id='';$('joinNote').textContent='隔離通信・合成試験専用'}};
}
