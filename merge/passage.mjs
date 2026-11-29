import { nonnegative } from '../common/telemetry.mjs';

export function createPassageTracker({ runId, target, maxIntervalS }) {
  if (typeof runId !== 'string' || !runId || !target?.route || !nonnegative(target.stationM) ||
      target.stationM > target.route.lengthM || !Number.isFinite(maxIntervalS) || maxIntervalS <= 0) {
    throw new TypeError('Passage needs a run, route reference and an explicit maximum interval');
  }
  const route = target.route;
  const stationM = target.stationM;
  const records = new Map();
  const previous = new Map();
  return Object.freeze({
    record: participantId => records.get(participantId) ?? null,
    observe({ runId: sampleRun, participantId, timeS, projection, normal }) {
      if (sampleRun !== runId || typeof participantId !== 'string' || !participantId) return null;
      if (records.has(participantId)) return records.get(participantId);
      const station = projection?.stationM;
      const prior = previous.get(participantId);
      if (normal !== true || !nonnegative(timeS) || projection?.status !== 'valid' ||
          projection.route !== route || !nonnegative(station) || station > route.lengthM ||
          (prior && timeS <= prior.timeS)) {
        previous.delete(participantId);
        return null;
      }
      previous.set(participantId, { timeS, station });
      if (!prior || timeS - prior.timeS > maxIntervalS || prior.station >= stationM || station < stationM) return null;
      const crossingS = prior.timeS + (timeS - prior.timeS) * (stationM - prior.station) / (station - prior.station);
      const result = Object.freeze({ runId, participantId, timeS: crossingS });
      records.set(participantId, result);
      return result;
    },
  });
}
