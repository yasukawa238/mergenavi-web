import { offsetPosition } from '../common/wgs84.mjs';
import { nonnegative, validPosition } from '../common/telemetry.mjs';

export const vehicles = Object.freeze(['main', 'merge']);
export const scenarios = Object.freeze(['both-moving', 'main-waiting', 'merge-waiting']);
export const gapGaugeLimitS = 5;
const roles = ['MASTER', 'FOLLOWER', 'SETUP'];

function vehicleGeometry(value = {}) {
  const { lengthM = null, widthM = null, antenna = {}, measurementPoint = {} } = value;
  if ([lengthM, widthM].some(dimension => dimension !== null && !(nonnegative(dimension) && dimension > 0))) {
    throw new TypeError('Vehicle dimensions must be positive');
  }
  const offset = ({ forwardM = 0, rightM = 0 }) => {
    if (![forwardM, rightM].every(Number.isFinite)) throw new TypeError('Vehicle offsets must be finite');
    return Object.freeze({ forwardM, rightM });
  };
  return Object.freeze({ lengthM, widthM, antenna: offset(antenna), measurementPoint: offset(measurementPoint) });
}

export function mergeSettings(input) {
  const { adjusted, scenario, terminals, goal, referenceMps, gapGaugeBandS = .5, geometry = {} } = input;
  if (!vehicles.includes(adjusted) || !scenarios.includes(scenario) || !Array.isArray(terminals) ||
      !nonnegative(referenceMps) || referenceMps === 0 ||
      !['front', 'behind', 'same'].includes(goal?.position) ||
      !['time', 'distance'].includes(goal.unit) || !nonnegative(goal.magnitude) ||
      (goal.position === 'same' && goal.magnitude !== 0)) throw new TypeError('Invalid merge settings');
  if (!nonnegative(gapGaugeBandS) || gapGaugeBandS >= gapGaugeLimitS) throw new RangeError('GAP gauge band must be at least 0 and below 5 s');
  const ids = new Set();
  const assigned = new Set();
  const groups = new Set();
  const connections = terminals.map(({ id, role, vehicle = null }) => {
    if (typeof id !== 'string' || !id.trim() || ids.has(id) || !roles.includes(role) || groups.has(role) ||
        (role === 'SETUP' ? vehicle !== null : (!vehicles.includes(vehicle) || assigned.has(vehicle)))) {
      throw new TypeError('Terminal roles and vehicle assignments must be unique');
    }
    ids.add(id);
    groups.add(role);
    if (vehicle) assigned.add(vehicle);
    return Object.freeze({ id, role, vehicle });
  });
  if (!groups.has('MASTER') || !groups.has('FOLLOWER')) throw new TypeError('Both driving terminals are required');
  const sign = goal.position === 'front' ? -1 : 1;
  const goalGapS = sign * (goal.unit === 'time' ? goal.magnitude : goal.magnitude / referenceMps);
  if (!Number.isFinite(goalGapS)) throw new RangeError('Target GAP overflow');
  return Object.freeze({
    adjusted, reference: vehicles.find(vehicle => vehicle !== adjusted), scenario, referenceMps, goalGapS, gapGaugeBandS,
    goal: Object.freeze({ ...goal }),
    waiting: scenario === 'both-moving' ? null : scenario.split('-')[0],
    terminals: Object.freeze(connections),
    geometry: Object.freeze(Object.fromEntries(vehicles.map(id => [id, vehicleGeometry(geometry[id])]))),
  });
}

export function correctedFix(raw, headingDeg, geometry) {
  if (!validPosition(raw) || !nonnegative(headingDeg) || headingDeg >= 360) return null;
  const { antenna, measurementPoint } = geometry;
  const original = Object.freeze({ ...raw });
  const corrected = offsetPosition(raw, headingDeg,
    measurementPoint.forwardM - antenna.forwardM, measurementPoint.rightM - antenna.rightM);
  return { raw: original, corrected: Object.freeze(corrected) };
}

export function mergeGap(adjustedEtaS, referenceEtaS, referenceMps) {
  if (![adjustedEtaS, referenceEtaS, referenceMps].every(nonnegative) || referenceMps === 0) return null;
  const timeS = adjustedEtaS - referenceEtaS;
  const distanceM = timeS * referenceMps;
  return Number.isFinite(distanceM) ? { timeS, distanceM } : null;
}

// Time relationship from the departure feature. A waiting reference uses the opposite target sign.
export function departureAt({ peerArrivalS, waitingTravelS, goalGapS, waitingIsAdjusted }) {
  if (![peerArrivalS, waitingTravelS].every(nonnegative) || !Number.isFinite(goalGapS) ||
      typeof waitingIsAdjusted !== 'boolean') return null;
  const due = peerArrivalS + (waitingIsAdjusted ? goalGapS : -goalGapS) - waitingTravelS;
  return Number.isFinite(due) ? due : null;
}
