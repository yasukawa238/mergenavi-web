import { project, buildRoute, createRouteEditor } from '../common/route.mjs';
import { importRoute, exportRoute } from '../common/route-io.mjs';
import { alongRoute, wgs84Enu } from '../common/wgs84.mjs';
import { createGsiMap } from './gsi-map.mjs';
import { buildProfile, profileAtTime, profileTimeline } from '../common/profile.mjs';

const get = id => document.getElementById(id);
const value = id => get(id).value;
export function download(name, type, data) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createWorkspace(initial, onError) {
  const editors = new Map();
  const savedSectors = {};
  const originRoutes = new Map(initial);
  for (const [id, route] of initial) editors.set(id, createRouteEditor(route));
  const editor = () => editors.get(value('route-vehicle'));
  let shownVehicle = value('route-vehicle');
  const format = () => value('route-format');
  const inputs = () => ({ lat: Number(value('point-lat')), lng: Number(value('point-lng')) });
  const select = get('route-point');
  const axes = get('axis');
  const ui = name => get('sp-' + name);
  const tr = (ja,en) => document.documentElement.lang === 'en' ? en : ja;
  let draft=[], dirty=false, pick=null, onCanvas=null;
  const note=(message,error=false)=>{
    ui('note').textContent=message;
    ui('note').dataset.error=String(error);
  };
  const modeChanged=()=>{
    const m=ui('mode').value;
    for(const [key,show] of Object.entries({end:m!=='Stop',speed:['Reference','Constant','Speed Limit'].includes(m),
      sign:m==='Acceleration',acc:m==='Acceleration',dwell:m==='Stop'}))ui(key+'-box').hidden=!show;
    ui('to').hidden=m==='Stop';
    pick=null;
  };
  const loadRow=()=>{
    const item=draft[Number(ui('list').value)];
    ui('remove').disabled=!item;
    ui('start').value=item?.startM??Math.max(0,...draft.map(s=>s.endM));
    ui('end').value=item?.endM??'';
    ui('mode').value=item?.mode??'Constant';
    ui('speed').value=item ? (item.mode==='Speed Limit'?item.limitMps:item.speedMps)!=null ?
      (item.mode==='Speed Limit'?item.limitMps:item.speedMps)*3.6 : '' : '36';
    ui('acc').value=Math.abs(item?.accelerationMps2??1);
    ui('sign').value=item?.accelerationMps2<0?'-1':'1';
    ui('dwell').value=item?item.dwellS??'':3;
    ui('method').value=item?.etaMethod??'';
    modeChanged();
  };
  const list=()=>{
    ui('list').replaceChildren(new Option(tr('＋ 新規区間','+ New sector'),'-1'));
    ui('rows').replaceChildren();
    draft.forEach((s,i)=>{
      const line=s.mode==='Stop'?s.startM+' m · Stop '+(s.dwellS??'?')+' s':
        s.startM+'–'+s.endM+' m · '+s.mode+(s.accelerationMps2!=null?' '+s.accelerationMps2+' m/s²':
        (s.speedMps??s.limitMps)!=null?' '+Number(((s.speedMps??s.limitMps)*3.6).toFixed(2))+' km/h':'');
      ui('list').add(new Option(line,String(i)));
      const li=document.createElement('li');li.textContent=line;ui('rows').append(li);
    });
    loadRow();
  };
  const sync=()=>{
    dirty=false;pick=null;
    try{
      const data=JSON.parse(value('sector-json').trim()||'[]');
      if(!Array.isArray(data)||data.some(s=>!s||typeof s!=='object'))throw Error();
      draft=data;list();note('');
    }catch{draft=[];list();note(tr('JSONを確認してください','Check JSON'),true)}
  };
  const field=name=>{
    const input=ui(name);
    if(!input.value.trim()||!input.validity.valid||!Number.isFinite(input.valueAsNumber))throw Error(tr('数値を確認してください','Check numeric fields'));
    return input.valueAsNumber;
  };
  const changed=()=>{dirty=true;list();note(tr('未適用 · 全区間の登録後に計画を適用してください','Draft · Apply after all sectors are set'))};
  ui('mode').onchange=modeChanged;
  ui('list').onchange=loadRow;
  ui('stage').onclick=()=>{
    try{
      const i=Number(ui('list').value), old=draft[i], mode=ui('mode').value;
      const startM=field('start'),endM=mode==='Stop'?startM:field('end');
      if(endM>editor().current().lengthM || (mode!=='Stop'&&endM<=startM))throw Error(tr('経路長と区間の順序を確認してください','Check range and route length'));
      let serial=1;while(draft.some(s=>s.id==='s'+serial))serial++;
      const s={id:old?.id??'s'+serial,mode,startM,endM};
      if(old?.mode===mode)for(const k of ['limitMps','accelMps2','decelMps2'])if(old[k]!=null)s[k]=old[k];
      if(mode==='Stop')s.dwellS=field('dwell');
      else if(mode==='Acceleration')s.accelerationMps2=Number(ui('sign').value)*field('acc');
      else if(mode==='Speed Limit')s.limitMps=field('speed')/3.6;
      else if(mode==='Reference'||ui('speed').value!=='')s.speedMps=field('speed')/3.6;
      if(ui('method').value)s.etaMethod=ui('method').value;
      if(i<0)draft.push(s);else draft[i]=s;
      draft.sort((a,b)=>a.startM-b.startM||a.endM-b.endM);changed();
    }catch(e){note(e.message,true)}
  };
  ui('remove').onclick=()=>{const i=Number(ui('list').value);if(i>=0){draft.splice(i,1);changed()}};
  ui('cancel').onclick=sync;
  ui('apply').onclick=()=>{
    const route=editor().current();
    const plan=buildProfile({lengthM:route.lengthM,initialMps:10,limits:{accelMps2:2,decelMps2:2},sectors:draft});
    if(plan.status!=='valid'){note(tr('適用できません · ','Not applied · ')+plan.issues.map(x=>x.code).join(', '),true);return}
    savedSectors[shownVehicle]=get('sector-json').value=JSON.stringify(draft);
    dirty=false;pick=null;draw();onError('');note(tr('適用済み · ','Applied · ')+draft.length+tr(' 区間',' sectors'));
  };
  const choose=which=>{
    pick=pick===which?null:which;
    note(pick?tr('編集中の経路をタップ','Tap edited route'):'');
    if(pick)get('route-map').scrollIntoView({block:'center'});
  };
  ui('from').onclick=()=>choose('start');
  ui('to').onclick=()=>choose('end');
  const accept=station=>{
    if(!pick||get('route-settings').disabled)return;
    if(!Number.isFinite(station)){note(tr('経路の近くを選択してください','Choose a point near the route'),true);return}
    ui(pick).value=Math.min(editor().current().lengthM,Math.round(station*10)/10);
    note(tr('選択位置 ','Selected ')+ui(pick).value+' m');pick=null;
    ui('mode').scrollIntoView({block:'center'});
  };
  get('route-map').onclick=e=>{if(pick)onCanvas?.(e)};
  const gsi = createGsiMap(point => {
    if (get('route-settings').disabled) return;
    if(pick){
      const hit=project(editor().current(),point,{ambiguityM:.05,maxDeviationM:12,headingToleranceDeg:180,maxStationDeltaM:1e6});
      accept(hit.status==='valid'?hit.stationM:null);return;
    }
    get('point-lat').value = point.lat.toFixed(8);
    get('point-lng').value = point.lng.toFixed(8);
  });
  const attempted = action => () => {
    try { action(); onError(''); } catch (error) { onError(error.message); }
  };
  const refresh = () => {
    const route = editor().current();
    const active = Math.min(Number(select.value), route.points.length - 1);
    select.replaceChildren(...route.points.map((p, index) => {
      const option = document.createElement('option');
      option.value = index;
      option.textContent = `${index + 1}. ${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`;
      return option;
    }));
    select.value = active;
    get('point-lat').value = route.points[active].lat;
    get('point-lng').value = route.points[active].lng;
    get('route-summary').textContent = route.lengthM.toFixed(2) + ' m';
    draw();
  };
  const buildPlan = (id, route, targetM) => {
    const text = savedSectors[id]?.trim();
    const sectors = text ? JSON.parse(text) : [{ id: 'approach', mode: 'Constant', startM: 0, endM: targetM }];
    const plan = buildProfile({ lengthM: route.lengthM, initialMps: 10,
      limits: { accelMps2: 2, decelMps2: 2 }, sectors });
    if (plan.status !== 'valid') throw new TypeError(plan.issues.map(x => x.code + ': ' + x.suggestedAction).join(' / '));
    return plan;
  };

  function draw(readings = new Map(), plan = null, clock = 0, adjusted = value('adjusted')) {
    const map = get('route-map');
    const ctx = map.getContext('2d');
    ctx.fillStyle = value('map-style') === 'aerial' ? '#364838' : '#152632';
    ctx.fillRect(0, 0, map.width, map.height);
    const points = [...editors.values()].flatMap(item => item.current().points);
    const minLng = Math.min(...points.map(p => p.lng)), maxLng = Math.max(...points.map(p => p.lng));
    const minLat = Math.min(...points.map(p => p.lat)), maxLat = Math.max(...points.map(p => p.lat));
    const x = p => 31 + (map.width - 62) * (maxLng === minLng ? .5 : (p.lng - minLng) / (maxLng - minLng));
    const y = p => 24 + (map.height - 48) * (maxLat === minLat ? .5 : (maxLat - p.lat) / (maxLat - minLat));
    onCanvas=event=>{
      const box=map.getBoundingClientRect();
      const px=(event.clientX-box.left)*map.width/box.width,py=(event.clientY-box.top)*map.height/box.height;
      let best=24*map.width/box.width,station=null;
      for(const seg of editor().current().segments){
        const ax=x(seg.start),ay=y(seg.start),dx=x(seg.end)-ax,dy=y(seg.end)-ay;
        const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));
        const d=Math.hypot(px-ax-t*dx,py-ay-t*dy);
        if(d<best){best=d;station=seg.stationM+t*seg.distanceM}
      }
      accept(station);
    };
    const symbols = [];
    const references = [];
    for (const [id, item] of editors) {
      const route = item.current();
      const color = id === 'main' ? '#84dfd8' : '#ffd78c';
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      route.points.forEach((p, i) => i ? ctx.lineTo(x(p), y(p)) : ctx.moveTo(x(p), y(p)));
      ctx.stroke();
      // Use a route-aligned arrow so the key still works when the route is reversed.
      const [from, to] = route.points;
      const angle = Math.atan2(y(to) - y(from), x(to) - x(from));
      ctx.save();
      ctx.translate((x(to) + x(from)) / 2, (y(to) + y(from)) / 2);
      ctx.rotate(angle);
      ctx.beginPath(); ctx.moveTo(-9, -7); ctx.lineTo(9, 0); ctx.lineTo(-9, 7); ctx.fill();
      ctx.restore();
      const targetM = route.points.length > 2 ? route.segments[0].distanceM : route.lengthM * .75;
      const target = alongRoute(route, targetM).position;
      if (!references.some(p => Math.hypot(x(p) - x(target), y(p) - y(target)) < 4)) references.push(target);
      symbols.push({ id, color, point: readings.get(id)?.corrected ?? route.points[0] });
    }
    for (const point of references) {
      ctx.save();
      ctx.translate(x(point), y(point));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#152632';
      ctx.lineWidth = 2;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    }
    const [first, second] = symbols;
    const overlap = Math.hypot(x(first.point) - x(second.point), y(first.point) - y(second.point)) < 30;
    for (const { id, color, point } of symbols) {
      const mx = x(point) + (overlap ? (id === 'main' ? -13 : 13) : 0);
      const my = y(point);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#152632';
      ctx.lineWidth = 2;
      if (id === 'main') {
        ctx.beginPath(); ctx.arc(mx, my, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillRect(mx - 9, my - 9, 18, 18); ctx.strokeRect(mx - 9, my - 9, 18, 18);
      }
      if (id === adjusted) {
        ctx.save();
        ctx.strokeStyle = '#fff'; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(mx, my, 14, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    const driverMap = get('driver-map');
    driverMap.getContext('2d').drawImage(map, 0, 0);
    gsi?.draw([...editors].map(([id, item]) => {
      const route = item.current();
      let sectors = [];
      try { sectors = JSON.parse(savedSectors[id]?.trim() || '[]'); } catch { /* Editor reports invalid JSON. */ }
      if (!Array.isArray(sectors)) sectors = [];
      return { id, route, sectors, reading: readings.get(id)?.corrected };
    }), adjusted);
    const chart = get('profile-chart');
    const plot = chart.getContext('2d');
    plot.fillStyle = '#152632';
    plot.fillRect(0, 0, chart.width, chart.height);
    if (!plan) {
      try { plan = buildPlan(shownVehicle, editor().current(), editor().current().segments[0].distanceM); } catch { return; }
    }
    const time = axes.value === 'time';
    const domain = time ? profileTimeline(plan)?.at(-1)?.toS : plan.lengthM;
    if (!(domain > 0)) return;
    const samples = Array.from({ length: 101 }, (_, i) => {
      const u = domain * i / 100;
      if (time) return profileAtTime(plan, u)?.speedMps;
      const segment = plan.segments.find(s => s.startM <= u && u <= s.endM && s.endM > s.startM);
      return segment && Math.sqrt(Math.max(0, segment.entryMps ** 2 + 2 * segment.accelerationMps2 * (u - segment.startM)));
    });
    const ceiling = Math.max(1, ...samples.filter(Number.isFinite), readings.get(shownVehicle)?.speed ?? 0);
    const sy = speed => chart.height - 10 - (chart.height - 20) * speed / ceiling;
    plot.strokeStyle = '#84dfd8';
    plot.beginPath();
    samples.forEach((speed, i) => {
      if (Number.isFinite(speed)) { if (i) plot.lineTo(i * chart.width / 100, sy(speed)); else plot.moveTo(0, sy(speed)); }
    });
    plot.stroke();
    plot.font='bold 19px system-ui';
    plot.fillStyle='#ebf6ff';
    plot.fillText((ceiling*3.6).toFixed(1)+' km/h',8,25);
    plot.textAlign='right';
    plot.fillText(domain.toFixed(1)+(time?' s':' m'),chart.width-8,chart.height-17);
    plot.textAlign='left';
    if(!time)for(const segment of plan.segments){
      const x0=segment.startM/domain*chart.width;
      plot.fillStyle=segment.mode==='Stop'?'#ff9769':'#7299ac';
      plot.fillRect(x0,32,segment.mode==='Stop'?5:1,chart.height-39);
    }
    const observed = readings.get(shownVehicle);
    if (observed && Number.isFinite(observed.speed)) {
      plot.fillStyle = '#ffd78c';
      const u = time ? clock : observed.stationM;
      plot.fillRect(Math.min(chart.width - 8, Math.max(0, u / domain * chart.width - 4)), sy(observed.speed) - 4, 8, 8);
    }
  }

  get('route-vehicle').onchange = () => {
    if(dirty){get('route-vehicle').value=shownVehicle;note(tr('適用または破棄してください','Apply or discard changes'),true);return}
    savedSectors[shownVehicle] = value('sector-json');
    shownVehicle = value('route-vehicle');
    get('sector-json').value = savedSectors[shownVehicle] ?? '';
    sync();refresh();
  };
  select.onchange = refresh;
  for (const action of ['add', 'move', 'remove', 'reverse']) {
    get('route-' + action).onclick = attempted(() => {
      if (['add', 'move'].includes(action) && (value('point-lat') === '' || value('point-lng') === '')) {
        throw new TypeError('Latitude and longitude are required');
      }
      editor().edit(action, Number(select.value) + (action === 'add' ? 1 : 0), inputs());
      refresh();
    });
  }
  for (const action of ['undo', 'redo']) get('route-' + action).onclick = () => { editor()[action](); refresh(); };
  get('route-export').onclick = () => {
    const result = exportRoute(editor().current(), format());
    get('route-text').value = result;
    download('route.' + format(), 'text/plain;charset=utf-8', result);
  };
  get('route-import').onclick = attempted(() => {
    const route = importRoute(value('route-text'), format(), wgs84Enu);
    editor().replace(route);
    refresh();
  });
  get('route-file').onchange = async event => {
    const file = event.target.files[0];
    if (file && file.size <= 1024 * 1024) get('route-text').value = await file.text();
    else if (file) onError('Route file exceeds 1 MB');
  };
  get('map-style').onchange = () => draw();
  axes.onchange = () => draw();
  get('sector-json').onchange = attempted(() => {
    sync();
    savedSectors[shownVehicle] = value('sector-json');
    const route = editor().current();
    buildPlan(shownVehicle, route, route.segments[0].distanceM);
    draw();
  });
  sync();refresh();
  return { draw, vehicle: () => shownVehicle,
    persist() {
      if(dirty)throw Error(tr('速度計画を適用または破棄してください','Apply or discard speed plan'));
      savedSectors[shownVehicle] = value('sector-json');
      return Object.fromEntries([...editors].map(([id, instance]) =>
        [id, { points: instance.current().points, sectors: savedSectors[id] ?? '' }]));
    },
    restore(data) {
      const restored = [...originRoutes].map(([id, fallback]) => [id, data[id] ?
        buildRoute(data[id].points, wgs84Enu) : fallback]);
      for (const [id, route] of restored) {
        editors.set(id, createRouteEditor(route));
        savedSectors[id] = typeof data[id]?.sectors === 'string' ? data[id].sectors : '';
      }
      get('sector-json').value = savedSectors[shownVehicle];sync();
      refresh();
    },
    snapshot() {
      if(dirty)throw Error(tr('速度計画を適用または破棄してください','Apply or discard speed plan'));
    savedSectors[shownVehicle] = value('sector-json');
    return new Map([...editors].map(([id, item]) => {
      const route = item.current();
      const targetM = route.points.length > 2 ? route.segments[0].distanceM : route.lengthM * .75;
      return [id, { route, targetM, plan: buildPlan(id, route, targetM) }];
    }));
  } };
}
