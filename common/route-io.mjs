import { buildRoute } from './route.mjs';
import { validPosition } from './telemetry.mjs';

const number = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
function point(lat, lng) {
  if (![lat, lng].every(value => typeof value === 'string' && number.test(value.trim()))) {
    throw new TypeError('Invalid route coordinate');
  }
  const result = { lat: Number(lat), lng: Number(lng) };
  if (!validPosition(result)) throw new RangeError('Coordinate out of range');
  return result;
}

export function importRoute(text, format, model, Parser = globalThis.DOMParser) {
  if (typeof text !== 'string') throw new TypeError('Route text required');
  if (format === 'csv') {
    const [header, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    if (!/^lat\s*,\s*lng$/i.test(header.trim())) throw new TypeError('Expected lat,lng CSV header');
    return buildRoute(lines.map(line => {
      const fields = line.split(',');
      if (fields.length !== 2) throw new TypeError('Expected two CSV fields');
      return point(...fields);
    }), model);
  }
  if (!['gpx', 'kml'].includes(format) || !Parser || /<!DOCTYPE|<!ENTITY/i.test(text)) {
    throw new TypeError('Unsupported route format or XML declaration');
  }
  const doc = new Parser().parseFromString(text, 'application/xml');
  const elements = name => [...doc.getElementsByTagNameNS('*', name)];
  if (elements('parsererror').length || doc.documentElement.localName !== format) throw new TypeError('Invalid route XML');
  if (format === 'gpx') {
    const segments = elements('trkseg');
    const routes = elements('rte');
    if (segments.length + routes.length !== 1) throw new TypeError('Expected one continuous GPX track or route');
    const parent = segments[0] ?? routes[0];
    const names = segments.length ? 'trkpt' : 'rtept';
    return buildRoute([...parent.children].filter(node => node.localName === names)
      .map(node => point(node.getAttribute('lat'), node.getAttribute('lon'))), model);
  }
  const lines = elements('LineString');
  const coords = elements('coordinates').filter(node => node.parentNode === lines[0]);
  if (lines.length !== 1 || coords.length !== 1) throw new TypeError('Expected one KML LineString');
  return buildRoute(coords[0].textContent.trim().split(/\s+/).map(tuple => {
    const [lng, lat, ...altitude] = tuple.split(',');
    if (altitude.length > 1 || altitude.some(value => !number.test(value))) throw new TypeError('Invalid KML tuple');
    return point(lat, lng);
  }), model);
}

export function exportRoute(route, format) {
  const { points } = route;
  if (format === 'csv') return 'lat,lng\n' + points.map(p => p.lat + ',' + p.lng).join('\n') + '\n';
  if (format === 'gpx') {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="MargeNavi"><trk><trkseg>' +
      points.map(p => `<trkpt lat="${p.lat}" lon="${p.lng}"/>`).join('') + '</trkseg></trk></gpx>';
  }
  if (format === 'kml') {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><LineString><coordinates>' +
      points.map(p => p.lng + ',' + p.lat).join(' ') + '</coordinates></LineString></Placemark></kml>';
  }
  throw new TypeError('Unsupported route format');
}
