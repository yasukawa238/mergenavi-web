import { alongRoute } from '../common/wgs84.mjs';

const layers = {
  std: { ext: 'png', maxNativeZoom: 18, title: '標準地図' },
  seamlessphoto: { ext: 'jpg', maxNativeZoom: 18, title: '全国最新写真（シームレス）' },
};
const latLng = point => [point.lat, point.lng];
const origin = 'https://maps.gsi.go.jp/xyz';
const source = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener noreferrer">出典：国土地理院</a>';

export function createGsiMap(selectPoint) {
  if (document.body.dataset.gsiMap !== 'true') return null;
  const get = id => document.getElementById(id);
  const L = globalThis.L;
  get('gsi-controls').hidden = false;
  const show = message => { get('gsi-status').textContent = message; };
  if (!L) { show('地図表示を初期化できません。合成図と経路編集は利用できます。'); return null; }

  const enable = get('gsi-enable');
  const selector = get('gsi-layer');
  const tileAccess = document.body.dataset.gsiTileAccess === 'true';
  const container = get('gsi-map');
  const map = L.map(container, { maxZoom: 20, attributionControl: true }).setView([36.1045, 140.0853], 16);
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width && entry.contentRect.height) map.invalidateSize({ animate: false });
  }).observe(container);
  map.attributionControl.setPrefix(false).addAttribution(source);
  map.on('click', event => selectPoint(event.latlng.wrap()));
  const overlays = L.layerGroup().addTo(map);
  let tiles;
  let lastDrawing;
  function offline() {
    show('通信が切断されました。合成図と経路編集は利用できます。');
  }
  function chooseLayer() {
    if (tiles) { map.removeLayer(tiles); tiles = null; }
    if (!tileAccess) { show('利用条件の確認待ちです。外部タイルは取得しません。'); return; }
    if (!enable.checked) { show('外部タイルは停止中です。'); return; }
    if (!navigator.onLine) { offline(); return; }
    if (!Object.hasOwn(layers, selector.value)) {
      show('許可されていない配信先です。');
      return;
    }
    const { ext, maxNativeZoom, title } = layers[selector.value];
    let failed = false;
    tiles = L.tileLayer(`${origin}/${selector.value}/{z}/{x}/{y}.${ext}`, {
      maxNativeZoom, maxZoom: 20, noWrap: true,
      attribution: title, referrerPolicy: 'no-referrer',
    });
    tiles.on('loading', () => { failed = false; show('地理院タイルを読み込み中'); });
    tiles.on('tileerror', () => {
      failed = true;
      show('一部の地理院タイルを表示できません。合成図と経路編集は利用できます。');
    });
    tiles.on('load', () => { if (!failed) show('地理院タイルを表示中'); });
    tiles.addTo(map);
  }
  enable.checked = false;
  enable.disabled = !tileAccess;
  enable.onchange = selector.onchange = chooseLayer;
  // Stop tile fetching when offline. An explicit off/on toggle is needed to resume.
  addEventListener('offline', () => {
    if (!enable.checked) return;
    enable.checked = false;
    chooseLayer();
    offline();
  });
  chooseLayer();
  return {
    draw(vehicles, adjusted) {
      const drawing = JSON.stringify([vehicles.map(({ id, route, sectors, reading }) => [id, route.points, sectors, reading]), adjusted]);
      if (drawing === lastDrawing) return;
      lastDrawing = drawing;
      overlays.clearLayers();
      for (const { id, route, sectors, reading } of vehicles) {
        const color = id === 'main' ? '#087b71' : '#995200';
        L.polyline(route.points.map(latLng), { color, weight: 5, interactive: false }).addTo(overlays);
        for (const sector of sectors) {
          if (!sector || !Number.isFinite(sector.startM) || !Number.isFinite(sector.endM) ||
              sector.startM < 0 || sector.startM > sector.endM || sector.endM > route.lengthM) continue;
          const vertices = route.segments.filter(s => sector.startM < s.stationM && s.stationM < sector.endM)
            .map(s => s.start);
          const first = alongRoute(route, sector.startM).position;
          const end = alongRoute(route, sector.endM).position;
          if (sector.startM === sector.endM) {
            L.circleMarker(latLng(first), { color, radius: 4, interactive: false }).addTo(overlays);
          } else {
            L.polyline([first, ...vertices, end].map(latLng),
              { color: '#441ea0', dashArray: '6 5', weight: 3, interactive: false }).addTo(overlays);
          }
        }
        const targetM = route.points.length > 2 ? route.segments[0].distanceM : route.lengthM * .75;
        L.circleMarker(latLng(alongRoute(route, targetM).position),
          { color: '#222', radius: 5, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(overlays);
        L.circleMarker(latLng(reading ?? route.points[0]),
          { color: id === adjusted ? '#222' : color, radius: 8, fillColor: color, fillOpacity: 1,
            dashArray: id === adjusted ? '3 2' : null, interactive: false }).addTo(overlays);
      }
    },
  };
}
