import {validPoint,course,separation} from './core.mjs';
import {world,geo,relative,fromScreen,arrivalLine,fitPoints,MAX_LAT} from './map-core.mjs';
export function createCourseMap({getPoints,setPoint,getMode,getPhase,getLatest,getAccuracy}){
 const $=id=>document.getElementById(id), surface=$('mapSurface'), tiles=$('mapTiles'), svg=$('mapOverlay');
 const colors={car:'#60a5fa',ped:'#34d399'},names={cars:'車両 開始',care:'車両 到達',peds:'歩行者 開始',pede:'歩行者 到達'};
 let center={lat:36.2,lon:138.2},zoom=6,base='grid',fix=null,request=0,drag=null,tilesKey='',tileFailures=0,previousMode=null;
 const size=()=>({w:surface.clientWidth,h:surface.clientHeight});
 const say=t=>$('mapStatus').textContent=t;
 const valid=p=>validPoint(p)&&Math.abs(p.lat)<=MAX_LAT;
 const locked=()=>getPhase()==='RUNNING';
 const fmt=p=>`${p.lat.toFixed(7)}, ${p.lon.toFixed(7)}`;
 function drawTiles(){const {w,h}=size();if(!w||!h)return;const key=[base,zoom,center.lat,center.lon,w,h].join('|');if(key===tilesKey)return;tilesKey=key;tiles.replaceChildren();tileFailures=0;if(base==='grid')return;
  const z=Math.min(18,zoom),scale=2**(zoom-z),px=256*scale,cp=world(center,z),left=cp.x*scale-w/2,top=cp.y*scale-h/2,n=2**z;
  for(let y=Math.floor(top/px);y<=Math.floor((top+h)/px);y++)for(let x=Math.floor(left/px);x<=Math.floor((left+w)/px);x++){
   if(y<0||y>=n)continue;const im=document.createElement('img');im.alt='';im.draggable=false;im.referrerPolicy='no-referrer';im.style.cssText=`position:absolute;left:${x*px-left}px;top:${y*px-top}px;width:${px+0.4}px;height:${px+0.4}px;pointer-events:none`;im.onerror=()=>{if(tilesKey===key){tileFailures++;$('tileStatus').textContent=`地図画像取得失敗 ${tileFailures} 枚。通信・範囲を確認（設定点は保持）。`;}};const tx=((x%n)+n)%n;im.src=`https://cyberjapandata.gsi.go.jp/xyz/${base==='std'?'std':'seamlessphoto'}/${z}/${tx}/${y}.${base==='std'?'png':'jpg'}`;tiles.append(im);
  }$('tileStatus').textContent=zoom>18?'Z18画像を拡大表示（測量精度は向上しません）':'地理院タイル / オンライン';
 }
 function el(tag,attrs={},text=''){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);if(text)e.textContent=text;svg.append(e);return e;}
 function drawOverlay(){const {w,h}=size();if(!w||!h)return;svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.replaceChildren();const pts=getPoints(),sp=p=>relative(p,center,zoom,w,h);
  const line=(a,b,col,extra={})=>{const p=sp(a),q=sp(b);el('line',{x1:p.x,y1:p.y,x2:q.x,y2:q.y,stroke:col,'stroke-width':3,'stroke-linecap':'round',...extra});};
  const dot=(p,col,label,shape='circle')=>{const q=sp(p);if(q.x<-100||q.x>w+100||q.y<-50||q.y>h+50)return;if(shape==='square')el('rect',{x:q.x-5,y:q.y-5,width:10,height:10,fill:col,stroke:'#10151d','stroke-width':2});else el('circle',{cx:q.x,cy:q.y,r:6,fill:col,stroke:'#10151d','stroke-width':2});el('text',{x:q.x+10,y:q.y-10,fill:'#fff',stroke:'#10151d','stroke-width':3,'paint-order':'stroke','font-size':12,'font-weight':700},label);};
  let routes={};for(const r of ['car','ped']){let a=pts[r+'s'],b=pts[r+'e'];if(valid(a)&&valid(b)){line(a,b,colors[r],{'stroke-dasharray':'7 4'});try{routes[r]=course(a,b);let ends=arrivalLine(a,b);line(ends[0],ends[1],colors[r],{'stroke-width':5});}catch{}}if(valid(a))dot(a,colors[r],names[r+'s']);if(valid(b))dot(b,colors[r],names[r+'e'],'square');}
  for(const r of ['car','ped']){const p=getLatest()[r];if(valid(p)){const age=(Date.now()-p.t)/1000;dot(p,age<=3?colors[r]:'#9ca3af',`${r.toUpperCase()} GPS ${age<=3?'':'(古い)'}`);}}
  if(fix&&valid(fix)){const q=sp(fix),mpp=2*Math.PI*6371008.8*Math.cos(fix.lat*Math.PI/180)/(256*2**zoom);el('circle',{cx:q.x,cy:q.y,r:Math.min(10000,fix.accuracy/mpp),fill:'#fbbf24','fill-opacity':.12,stroke:'#fbbf24','stroke-dasharray':'4 3'});dot(fix,'#fbbf24','現在地');}
  const n=Object.values(pts).filter(valid).length;let txt=`設定 ${n}/4 点`;for(const r of ['car','ped'])if(routes[r])txt+=` ｜ ${r.toUpperCase()} ${routes[r].l.toFixed(1)} m`;if(routes.car&&routes.ped){const gap=separation(routes.car,routes.ped);txt+=` ｜ 中心線間隔 ${gap.toFixed(1)} m${gap<10?'（設定不可）':''}`;}$('mapSummary').textContent=txt;$('mapZoom').textContent=`Z${zoom}${zoom>18?'（拡大）':''}`;
 }
 function render(){if(!surface.clientWidth)return;if(!drag)drawTiles();drawOverlay();}
 function fit(){const {w,h}=size(),f=fitPoints(Object.values(getPoints()),w,h);if(f){center=f.center;zoom=f.zoom;render();}else say('設定点がありません。');}
 function setBase(v){base=v;tilesKey='';$('mapBase').value=v;$('tileStatus').textContent=v==='grid'?'外部地図 OFF / オフライン座標グリッド':'';render();}
 function syncMode(){const m=getMode();if(m!==previousMode){previousMode=m;++request;fix=null;center={lat:36.2,lon:138.2};zoom=6;setBase('grid');$('mapTarget').value='';say(m==='demo'?'合成座標。実際の場所ではありません。':'設定対象を選択し地図をタップ。外部地図は任意で有効化。');if(m==='demo')fit();}const l=locked();$('mapTarget').disabled=l;$('mapUseFix').disabled=l||!fix||Date.now()-fix.t>30000||fix.accuracy>getAccuracy();$('mapClear').disabled=l;$('mapHere').disabled=true;render();}
 function assign(p){const key=$('mapTarget').value;if(locked()||!key||!valid(p))return false;setPoint(key,p);say(`${names[key]} を設定：${fmt(p)}`);drawOverlay();return true;}
 $('mapBase').onchange=()=>setBase($('mapBase').value);$('mapFit').onclick=fit;
 $('mapPlus').onclick=()=>{zoom=Math.min(22,zoom+1);render();};$('mapMinus').onclick=()=>{zoom=Math.max(2,zoom-1);render();};
 $('mapClear').onclick=()=>{if(locked())return;const key=$('mapTarget').value;if(!key)return say('消去する設定対象を選択してください。');setPoint(key,null);say(`${names[key]} を消去`);render();};

 $('mapUseFix').onclick=()=>{if(fix&&Date.now()-fix.t<=30000&&fix.accuracy<=getAccuracy()&&!locked()){if(!assign(fix))say('設定対象を選択してください。');}else say('現在地の精度・取得時刻を確認し再取得してください。');};
 function coords(e){const b=surface.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};}
 surface.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;const p=coords(e);drag={id:e.pointerId,p,center:{...center},moved:false};surface.setPointerCapture(e.pointerId);});
 surface.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const p=coords(e),dx=p.x-drag.p.x,dy=p.y-drag.p.y;if(Math.hypot(dx,dy)>7)drag.moved=true;if(drag.moved){const {w,h}=size();center=fromScreen({x:w/2-dx,y:h/2-dy},drag.center,zoom,w,h);drawOverlay();tiles.style.transform=`translate(${dx}px,${dy}px)`;}});
 function finish(e,cancel=false){if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;tiles.style.transform='';if(!cancel&&!d.moved&&!locked()){const {w,h}=size();assign(fromScreen(coords(e),center,zoom,w,h));}render();}
 surface.addEventListener('pointerup',e=>finish(e));surface.addEventListener('pointercancel',e=>finish(e,true));surface.addEventListener('lostpointercapture',e=>finish(e,true));
 surface.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(2,Math.min(22,zoom+(e.deltaY<0?1:-1)));render();},{passive:false});
 new ResizeObserver(render).observe(surface);
 return {render,syncMode,fit};
}