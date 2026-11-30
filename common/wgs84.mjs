import library from './vendor/geographiclib-geodesic.mjs';

const geodesic = library.Geodesic.WGS84;
const radians = Math.PI / 180;
const equatorialRadiusM = 6378137;
const flattening = 1 / 298.257223563;
const eccentricitySquared = flattening * (2 - flattening);

export function horizontalDistance(a, b) {
  return geodesic.Inverse(a.lat, a.lng, b.lat, b.lng).s12;
}

function surface({ lat, lng }) {
  const sinLat = Math.sin(lat * radians);
  const cosLat = Math.cos(lat * radians);
  const sinLng = Math.sin(lng * radians);
  const cosLng = Math.cos(lng * radians);
  const radius = equatorialRadiusM / Math.sqrt(1 - eccentricitySquared * sinLat ** 2);
  return { x: radius * cosLat * cosLng, y: radius * cosLat * sinLng,
    z: radius * (1 - eccentricitySquared) * sinLat, sinLat, cosLat, sinLng, cosLng };
}

function localFrame(origin) {
  const o = surface(origin);
  return point => {
    const p = surface(point);
    const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z;
    const east = -o.sinLng * dx + o.cosLng * dy;
    const north = -o.sinLat * (o.cosLng * dx + o.sinLng * dy) + o.cosLat * dz;
    const hemisphere = o.sinLat * p.sinLat + o.cosLat * p.cosLat *
      (o.cosLng * p.cosLng + o.sinLng * p.sinLng);
    return { x: east, y: north, visible: hemisphere > 0 };
  };
}

function projectSegment(point, segment) {
  const enu = localFrame(point);
  const line = geodesic.InverseLine(segment.start.lat, segment.start.lng, segment.end.lat, segment.end.lng);
  if (!enu(segment.start).visible || !enu(segment.end).visible) {
    return { offsetM: 0, deviationM: Infinity, headingDeg: segment.headingDeg };
  }
  const at = offsetM => {
    const p = line.Position(offsetM);
    const { x, y } = enu({ lat: p.lat2, lng: p.lon2 });
    return { offsetM, deviationM: Math.hypot(x, y), headingDeg: (p.azi2 + 360) % 360 };
  };
  let low = 0;
  let high = segment.distanceM;
  // Narrow the minimum of horizontal ENU residual on the finite geodesic segment.
  while (high - low > 0.00001) {
    const left = (2 * low + high) / 3;
    const right = (low + 2 * high) / 3;
    if (at(left).deviationM <= at(right).deviationM) high = right;
    else low = left;
  }
  return [at(0), at(segment.distanceM), at((low + high) / 2)]
    .reduce((best, candidate) => candidate.deviationM < best.deviationM ? candidate : best);
}

export function offsetPosition(point, headingDeg, forwardM, rightM) {
  const distanceM = Math.hypot(forwardM, rightM);
  if (distanceM === 0) return { ...point };
  const angle = headingDeg + Math.atan2(rightM, forwardM) / radians;
  const corrected = geodesic.Direct(point.lat, point.lng, angle, distanceM);
  return { ...point, lat: corrected.lat2, lng: corrected.lon2 };
}

export const wgs84Enu = Object.freeze({
  name: 'wgs84-geodesic-local-enu',
  stationResolutionM: 0.00001,
  distance: horizontalDistance,
  xy: (point, origin) => localFrame(origin)(point),
  projectSegment,
});

export function alongRoute(route, stationM) {
  const station = Math.max(0, Math.min(route.lengthM, stationM));
  const segment = route.segments.find(s => station < s.stationM + s.distanceM) ?? route.segments.at(-1);
  const line = geodesic.InverseLine(segment.start.lat, segment.start.lng, segment.end.lat, segment.end.lng);
  const p = line.Position(station - segment.stationM);
  return { position: { lat: p.lat2, lng: p.lon2 }, headingDeg: (p.azi2 + 360) % 360 };
}
