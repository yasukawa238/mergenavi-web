import { nonnegative, validPosition } from './telemetry.mjs';

const radians = Math.PI / 180;
const earthRadius = 6371000;
const longitudeDelta = (a, b) => (a - b + 540) % 360 - 180;
const magnitude = ({ x, y }) => Math.hypot(x, y);
const bearingDiff = (a, b) => Math.abs((a - b + 540) % 360 - 180);

// Candidate local model for isolated evaluation. Sites or callers supply the selected model.
export const localPlane = Object.freeze({
  name: 'local-equirectangular-candidate',
  xy(point, origin) {
    return {
      x: earthRadius * radians * longitudeDelta(point.lng, origin.lng) * Math.cos(origin.lat * radians),
      y: earthRadius * radians * (point.lat - origin.lat),
    };
  },
});

export function buildRoute(points, model) {
  if (!Array.isArray(points) || points.length < 2 || !points.every(validPosition) ||
      !model || typeof model.xy !== 'function') throw new TypeError('Route needs valid points and an explicit model');
  const coordinates = Object.freeze(points.map(({ lat, lng, altitudeM }) => Object.freeze({ lat, lng, ...(Number.isFinite(altitudeM) ? { altitudeM } : {}) })));
  let lengthM = 0;
  const segments = coordinates.slice(1).map((end, i) => {
    const start = coordinates[i];
    const { x, y } = model.xy(end, start);
    const distanceM = model.distance ? model.distance(start, end) : magnitude({ x, y });
    if (!Number.isFinite(distanceM) || distanceM <= 0) throw new RangeError('Degenerate route segment');
    const headingDeg = (Math.atan2(x, y) / radians + 360) % 360;
    const segment = Object.freeze({ start, end, x, y, distanceM, stationM: lengthM, headingDeg });
    lengthM += distanceM;
    return segment;
  });
  return Object.freeze({ points: coordinates, model, segments: Object.freeze(segments), lengthM });
}

export function project(route, position, policy = {}, hint = {}) {
  const { ambiguityM, maxDeviationM, headingToleranceDeg, maxStationDeltaM } = policy;
  if (!validPosition(position) || ![ambiguityM, maxDeviationM, headingToleranceDeg, maxStationDeltaM].every(nonnegative) ||
      headingToleranceDeg > 180 || (hint.headingDeg != null && (!nonnegative(hint.headingDeg) || hint.headingDeg >= 360)) ||
      (hint.previousStationM != null && (!nonnegative(hint.previousStationM) || hint.previousStationM > route.lengthM))) {
    return { status: 'invalid', stationM: null };
  }
  const candidates = route.segments.map((segment, index) => {
    if (route.model.projectSegment) {
      const { offsetM, deviationM, headingDeg } = route.model.projectSegment(position, segment);
      return { segment: index, stationM: segment.stationM + offsetM, deviationM, headingDeg };
    }
    const p = route.model.xy(position, segment.start);
    const t = Math.max(0, Math.min(1, (p.x * segment.x + p.y * segment.y) / segment.distanceM ** 2));
    return {
      segment: index,
      stationM: segment.stationM + t * segment.distanceM,
      deviationM: Math.hypot(p.x - t * segment.x, p.y - t * segment.y),
      headingDeg: segment.headingDeg,
    };
  }).sort((a, b) => a.deviationM - b.deviationM);

  const nearest = candidates[0].deviationM;
  if (!Number.isFinite(nearest) || nearest > maxDeviationM) {
    return { status: 'off-route', stationM: null, deviationM: nearest };
  }
  const eligible = candidates.filter(candidate =>
    candidate.deviationM <= maxDeviationM && candidate.deviationM <= nearest + ambiguityM &&
    (hint.headingDeg == null || bearingDiff(candidate.headingDeg, hint.headingDeg) <= headingToleranceDeg) &&
    (hint.previousStationM == null || Math.abs(candidate.stationM - hint.previousStationM) <= maxStationDeltaM));
  if (!eligible.length) return { status: 'inconsistent', stationM: null, deviationM: nearest };
  const best = eligible[0];
  // Adjacent segments meeting at one station describe the same position.
  if (eligible.some(candidate => Math.abs(candidate.stationM - best.stationM) > (route.model.stationResolutionM ?? 1e-6))) {
    return { status: 'ambiguous', stationM: null, deviationM: nearest };
  }
  return { status: 'valid', route, ...best };
}

export function remainingDistance(route, projection, target) {
  if (projection.status !== 'valid' || projection.route !== route || target.route !== route ||
      !nonnegative(target.stationM) || target.stationM > route.lengthM ||
      !nonnegative(projection.stationM) || projection.stationM > route.lengthM) return null;
  const signedM = target.stationM - projection.stationM;
  return { signedM, remainingM: Math.max(0, signedM) };
}

export function createRouteEditor(initialRoute) {
  const past = [];
  const future = [];
  let route = initialRoute;
  return Object.freeze({
    current: () => route,
    edit(operation, index, point) {
      const points = [...route.points];
      if (operation === 'reverse') {
        points.reverse();
      } else {
        const maxIndex = operation === 'add' ? points.length : points.length - 1;
        if (!Number.isInteger(index) || index < 0 || index > maxIndex) throw new RangeError('Route point index');
        if (operation === 'add') points.splice(index, 0, point);
        else if (operation === 'move') points[index] = point;
        else if (operation === 'remove') points.splice(index, 1);
        else throw new TypeError('Unknown edit');
      }
      const next = buildRoute(points, route.model);
      past.push(route);
      future.length = 0;
      route = next;
      return route;
    },
    replace(next) {
      if (!next?.points || next.model !== route.model) throw new TypeError('Route model mismatch');
      past.push(route);
      future.length = 0;
      route = next;
      return route;
    },
    undo() {
      if (past.length) {
        future.push(route);
        route = past.pop();
      }
      return route;
    },
    redo() {
      if (future.length) {
        past.push(route);
        route = future.pop();
      }
      return route;
    },
  });
}

export function checkBindings(route, sectors, references) {
  const problems = [];
  for (const binding of [...sectors, ...references]) {
    const start = binding.startM ?? binding.stationM;
    const end = binding.endM ?? start;
    if (binding.route !== route || !nonnegative(start) || !nonnegative(end) || start > end || end > route.lengthM) {
      problems.push({ id: binding.id, reason: 'rebind-or-correct-range' });
    }
  }
  return problems;
}

const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
const between = (a, b, p) => p >= Math.min(a, b) && p <= Math.max(a, b);
const onEdge = (a, b, p) => cross(a, b, p) === 0 && between(a.x, b.x, p.x) && between(a.y, b.y, p.y);
function intersects(a, b, c, d) {
  if (onEdge(a, b, c) || onEdge(a, b, d) || onEdge(c, d, a) || onEdge(c, d, b)) return true;
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}

export function areaContains(vertices, point, model) {
  if (!Array.isArray(vertices) || vertices.length < 3 || !vertices.every(validPosition) || !validPosition(point)) {
    return 'invalid';
  }
  const ring = vertices.map(vertex => model.xy(vertex, vertices[0]));
  const p = model.xy(point, vertices[0]);
  const edges = ring.map((vertex, i) => [vertex, ring[(i + 1) % ring.length]]);
  if (edges.some(([a, b]) => !Number.isFinite(a.x) || !Number.isFinite(a.y) || (a.x === b.x && a.y === b.y)) ||
      edges.reduce((area, [a, b]) => area + a.x * b.y - a.y * b.x, 0) === 0) return 'invalid';
  let inside = false;
  for (const [i, [a, b]] of edges.entries()) {
    if (edges.slice(i + 2).some(([c, d], j) =>
      !(i === 0 && i + 2 + j === edges.length - 1) && intersects(a, b, c, d))) return 'invalid';
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  if (edges.some(([a, b]) => onEdge(a, b, p))) return 'boundary';
  return inside ? 'inside' : 'outside';
}
