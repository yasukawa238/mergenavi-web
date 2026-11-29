export const signalNames = Object.freeze(['position', 'speed', 'acceleration', 'heading', 'accuracy']);
export const kmhToMps = value => value == null ? null : value / 3.6;
export const mpsToKmh = value => value == null ? null : value * 3.6;
export const nonnegative = value => Number.isFinite(value) && value >= 0;
export const validPosition = point => Boolean(point &&
  Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
  Number.isFinite(point.lng) && Math.abs(point.lng) <= 180 &&
  (point.altitudeM == null || Number.isFinite(point.altitudeM)));
const validSignal = {
  position: validPosition,
  speed: nonnegative,
  acceleration: Number.isFinite,
  heading: value => nonnegative(value) && value < 360,
  accuracy: nonnegative,
};

export function makeTelemetry({ participantId, sessionId, runId, signals }) {
  for (const id of [participantId, sessionId, runId]) {
    if (typeof id !== 'string' || !id.trim()) throw new TypeError('Telemetry identity required');
  }
  const normalized = {};
  for (const name of signalNames) {
    const sample = signals?.[name];
    if (sample == null) {
      normalized[name] = null;
      continue;
    }
    if (typeof sample.sourceId !== 'string' || !sample.sourceId.trim() ||
        (sample.value != null && !validSignal[name](sample.value))) {
      throw new TypeError('Invalid ' + name + ' signal');
    }
    const times = {};
    for (const key of ['acquiredAtS', 'sentAtS', 'receivedAtS', 'clockOffsetS']) {
      const value = sample[key] ?? null;
      if (value !== null && !(key === 'clockOffsetS' ? Number.isFinite(value) : nonnegative(value))) {
        throw new TypeError('Invalid ' + name + ' ' + key);
      }
      times[key] = value;
    }
    const value = sample.value ?? null;
    normalized[name] = Object.freeze({
      sourceId: sample.sourceId,
      value: name === 'position' && value !== null ? Object.freeze({ lat: value.lat, lng: value.lng, ...(value.altitudeM != null ? { altitudeM: value.altitudeM } : {}) }) : value,
      ...times,
    });
  }
  return Object.freeze({ participantId, sessionId, runId, signals: Object.freeze(normalized) });
}
