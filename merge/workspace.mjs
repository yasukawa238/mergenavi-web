import { buildRoute, createRouteEditor } from '../common/route.mjs';
import { importRoute, exportRoute } from '../common/route-io.mjs';
import { wgs84Enu } from '../common/wgs84.mjs';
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

  function draw(readings = new Map(), plan = null, clock = 0) {
    const map = get('route-map');
    const ctx = map.getContext('2d');
    ctx.fillStyle = value('map-style') === 'aerial' ? '#364838' : '#152632';
    ctx.fillRect(0, 0, map.width, map.height);
    const points = [...editors.values()].flatMap(item => item.current().points);
    const minLng = Math.min(...points.map(p => p.lng)), maxLng = Math.max(...points.map(p => p.lng));
    const minLat = Math.min(...points.map(p => p.lat)), maxLat = Math.max(...points.map(p => p.lat));
    const x = p => 18 + (map.width - 36) * (maxLng === minLng ? .5 : (p.lng - minLng) / (maxLng - minLng));
    const y = p => 18 + (map.height - 36) * (maxLat === minLat ? .5 : (maxLat - p.lat) / (maxLat - minLat));
    for (const [id, item] of editors) {
      ctx.strokeStyle = ctx.fillStyle = id === 'main' ? '#84dfd8' : '#ffd78c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      item.current().points.forEach((p, i) => i ? ctx.lineTo(x(p), y(p)) : ctx.moveTo(x(p), y(p)));
      ctx.stroke();
      const position = readings.get(id)?.corrected;
      if (position) { ctx.beginPath(); ctx.arc(x(position), y(position), 5, 0, Math.PI * 2); ctx.fill(); }
    }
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
    const observed = readings.get(shownVehicle);
    if (observed && Number.isFinite(observed.speed)) {
      plot.fillStyle = '#ffd78c';
      const u = time ? clock : observed.stationM;
      plot.fillRect(Math.min(chart.width - 8, Math.max(0, u / domain * chart.width - 4)), sy(observed.speed) - 4, 8, 8);
    }
  }

  get('route-vehicle').onchange = () => {
    savedSectors[shownVehicle] = value('sector-json');
    shownVehicle = value('route-vehicle');
    get('sector-json').value = savedSectors[shownVehicle] ?? '';
    refresh();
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
    savedSectors[shownVehicle] = value('sector-json');
    const route = editor().current();
    buildPlan(shownVehicle, route, route.segments[0].distanceM);
    draw();
  });
  refresh();
  return { draw, vehicle: () => shownVehicle,
    persist() {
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
      get('sector-json').value = savedSectors[shownVehicle];
      refresh();
    },
    snapshot() {
    savedSectors[shownVehicle] = value('sector-json');
    return new Map([...editors].map(([id, item]) => {
      const route = item.current();
      const targetM = route.points.length > 2 ? route.segments[0].distanceM : route.lengthM * .75;
      return [id, { route, targetM, plan: buildPlan(id, route, targetM) }];
    }));
  } };
}
