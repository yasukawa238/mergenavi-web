import { nonnegative } from './telemetry.mjs';

export const modes = Object.freeze(['Reference', 'Speed Limit', 'Constant', 'Acceleration', 'Stop']);
const issue = (code, sector, suggestedAction) => ({ code, sectorId: sector?.id ?? null, suggestedAction });
const unavailable = (status, reason) => ({ status, reason, seconds: null });

// Reuses the departure prototype's distance integral for a constant acceleration interval.
export function intervalKinematics(distanceM, entryMps, exitMps) {
  if (!Number.isFinite(distanceM) || distanceM <= 0 || ![entryMps, exitMps].every(nonnegative)) return null;
  const meanMps = entryMps / 2 + exitMps / 2;
  const accelerationMps2 = (exitMps - entryMps) * (meanMps / distanceM);
  const seconds = distanceM / meanMps;
  return Number.isFinite(accelerationMps2) && Number.isFinite(seconds) && seconds > 0
    ? { accelerationMps2, seconds } : null;
}

export function buildProfile({ lengthM, initialMps, referenceMps, limits, sectors }) {
  if (!nonnegative(lengthM) || lengthM === 0 || !nonnegative(initialMps) ||
      !nonnegative(limits?.accelMps2) || !nonnegative(limits?.decelMps2) || !Array.isArray(sectors)) {
    return { status: 'invalid', issues: [issue('configuration', null, 'supply length, initial speed and participant limits')] };
  }
  const issues = [];
  const ids = new Set();
  for (const sector of sectors) {
    if (!sector || typeof sector.id !== 'string' || !sector.id.trim() || ids.has(sector.id) ||
        !modes.includes(sector.mode) || ![sector.startM, sector.endM].every(nonnegative) ||
        (sector.etaMethod != null && !['A', 'B', 'C'].includes(sector.etaMethod)) ||
        sector.endM > lengthM || (sector.mode === 'Stop' ? sector.startM !== sector.endM : sector.startM >= sector.endM)) {
      issues.push(issue('sector-range-or-identity', sector, 'correct ID, mode or range; Stop is a station'));
    }
    ids.add(sector?.id);
  }
  if (issues.length) return { status: 'invalid', issues };
  const ordered = [...sectors].sort((a, b) => a.startM - b.startM || a.endM - b.endM);
  const segments = [];
  let stationM = 0;
  let speedMps = initialMps;
  const stops = new Set();

  function add(sector) {
    const { mode, startM, endM } = sector;
    if (mode === 'Stop') {
      if (stops.has(startM)) return issue('overlap', sector, 'remove duplicate Stop');
      if (speedMps !== 0) return issue('moving-at-stop', sector, 'add braking before the Stop');
      if (sector.dwellS != null && !nonnegative(sector.dwellS)) return issue('invalid-dwell', sector, 'provide a nonnegative dwell');
      stops.add(startM);
      segments.push({ mode, id: sector.id, startM, endM, dwellS: sector.dwellS ?? null, etaMethod: sector.etaMethod ?? null, entryMps: 0, exitMps: 0 });
      return null;
    }
    const maxAccel = Math.min(limits.accelMps2, sector.accelMps2 ?? limits.accelMps2);
    const maxDecel = Math.min(limits.decelMps2, sector.decelMps2 ?? limits.decelMps2);
    const cap = sector.limitMps ?? Infinity;
    if ((sector.limitMps != null && !nonnegative(sector.limitMps)) ||
        (mode === 'Speed Limit' && sector.limitMps == null) ||
        (sector.accelMps2 != null && !nonnegative(sector.accelMps2)) ||
        (sector.decelMps2 != null && !nonnegative(sector.decelMps2))) {
      return issue('invalid-limit', sector, 'provide nonnegative limits');
    }
    const distanceM = endM - startM;
    let exitMps = speedMps;
    if (mode === 'Acceleration') {
      const a = sector.accelerationMps2;
      const square = speedMps ** 2 + 2 * a * distanceM;
      if (!Number.isFinite(a) || !Number.isFinite(square) || square < 0) {
        return issue('unreachable', sector, 'correct the signed acceleration or shorten the sector');
      }
      exitMps = Math.sqrt(square);
    }
    const requested = mode === 'Reference' ? (sector.speedMps ?? referenceMps) : sector.speedMps;
    if (mode === 'Reference' || (mode === 'Constant' && requested !== undefined)) {
      if (!nonnegative(requested)) return issue('missing-speed', sector, 'provide the planning speed');
      if (requested !== speedMps) return issue('discontinuity', sector, 'add an Acceleration sector before this speed');
    }
    if (Math.max(speedMps, exitMps) > cap) return issue('speed-limit', sector, 'brake before this sector or revise the plan');
    const result = intervalKinematics(distanceM, speedMps, exitMps);
    if (!result || result.accelerationMps2 > maxAccel || result.accelerationMps2 < -maxDecel) {
      return issue('acceleration-limit-or-no-progress', sector, 'revise sector length, entry speed or acceleration');
    }
    segments.push({ mode, id: sector.id, auto: Boolean(sector.auto), startM, endM, entryMps: speedMps,
      exitMps, cap, maxAccel, maxDecel, etaMethod: sector.etaMethod ?? null, ...result });
    speedMps = exitMps;
    stationM = endM;
    return null;
  }

  for (const sector of [...ordered, { startM: lengthM, sentinel: true }]) {
    if (sector.startM < stationM) {
      issues.push(issue('overlap', sector, 'separate sector ranges and split intervals at a Stop'));
      break;
    }
    if (stationM < sector.startM) {
      const problem = add({ id: null, mode: 'Constant', startM: stationM, endM: sector.startM, auto: true });
      if (problem) { issues.push(problem); break; }
    }
    if (!sector.sentinel) {
      const problem = add(sector);
      if (problem) { issues.push(problem); break; }
    }
  }
  if (issues.length) return { status: 'invalid', issues };
  return Object.freeze({ status: 'valid', lengthM, segments: Object.freeze(segments.map(Object.freeze)) });
}

export function profileMethodAt(profile, stationM, stopped = false) {
  if (profile?.status !== 'valid' || !nonnegative(stationM)) return null;
  const segments = profile.segments;
  const stop = stopped ? segments.find(segment => segment.mode === 'Stop' && segment.startM === stationM) : null;
  const travel = segments.find(segment => segment.startM <= stationM && stationM < segment.endM);
  return (stop ?? travel)?.etaMethod ?? null;
}

export function profileTimeline(profile) {
  if (profile?.status !== 'valid') return null;
  let timeS = 0;
  return profile.segments.map(segment => {
    const fromS = timeS;
    const elapsed = segment.mode === 'Stop' ? segment.dwellS : segment.seconds;
    timeS = timeS === null || elapsed === null ? null : timeS + elapsed;
    return { ...segment, fromS, toS: timeS };
  });
}

export function profileAtTime(profile, timeS) {
  if (!nonnegative(timeS)) return null;
  for (const segment of profileTimeline(profile) ?? []) {
    if (segment.toS === null) return null;
    if (timeS > segment.toS) continue;
    if (segment.mode === 'Stop') return { stationM: segment.startM, speedMps: 0 };
    const t = timeS - segment.fromS;
    return {
      stationM: Math.min(segment.endM, segment.startM + segment.entryMps * t + segment.accelerationMps2 * t ** 2 / 2),
      speedMps: Math.max(0, segment.entryMps + segment.accelerationMps2 * t),
    };
  }
  return null;
}

function speedAt(segment, stationM) {
  if (stationM === segment.startM) return segment.entryMps;
  if (stationM === segment.endM) return segment.exitMps;
  const weight = (stationM - segment.startM) / (segment.endM - segment.startM);
  return Math.hypot(Math.sqrt(1 - weight) * segment.entryMps, Math.sqrt(weight) * segment.exitMps);
}

export function profileEta(profile, fromM, toM, options = {}) {
  if (profile?.status !== 'valid' || ![fromM, toM].every(nonnegative) || fromM > toM || toM > profile.lengthM) {
    return unavailable('invalid', 'profile-or-station');
  }
  const measured = options.measuredMps;
  if (measured !== undefined && (!nonnegative(measured) || options.transition !== 'constant-acceleration-candidate')) {
    return unavailable('invalid', 'measured-speed-or-transition-policy');
  }
  let seconds = 0;
  let first = true;
  for (const segment of profile.segments) {
    const { startM, endM, mode } = segment;
    if (mode === 'Stop') {
      if (fromM <= startM && startM < toM) {
        if (startM === fromM && measured != null && measured !== 0) return unavailable('invalid', 'moving-at-stop');
        const dwellS = startM === fromM && measured !== undefined ? options.stopRemainingS : segment.dwellS;
        if (!nonnegative(dwellS)) return unavailable('indeterminate', 'stop-duration');
        seconds += dwellS;
      }
      continue;
    }
    const start = Math.max(fromM, startM);
    const end = Math.min(toM, endM);
    if (start >= end) continue;
    if (first && measured !== undefined) {
      // Re-anchor the first remaining segment, then rejoin the plan at its endpoint.
      const transition = intervalKinematics(endM - start, measured, segment.exitMps);
      if (!transition || measured > segment.cap || transition.accelerationMps2 > segment.maxAccel ||
          transition.accelerationMps2 < -segment.maxDecel) return unavailable('invalid', 'unreachable-plan-transition');
      const speed = speedAt({ startM: start, endM, entryMps: measured, exitMps: segment.exitMps }, end);
      const partial = intervalKinematics(end - start, measured, speed);
      if (!partial) return unavailable('invalid', 'nonfinite-time');
      seconds += partial.seconds;
    } else {
      const partial = intervalKinematics(end - start, speedAt(segment, start), speedAt(segment, end));
      if (!partial) return unavailable('invalid', 'nonfinite-time');
      seconds += partial.seconds;
    }
    first = false;
  }
  return Number.isFinite(seconds) ? { status: 'valid', seconds } : unavailable('invalid', 'nonfinite-time');
}
