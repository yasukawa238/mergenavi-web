import { makeTelemetry, nonnegative, signalNames } from './telemetry.mjs';

export const performanceProfiles = Object.freeze(['Standard', 'Precision', 'Custom']);
export const cycleNames = Object.freeze(['acquire', 'communicate', 'calculate', 'display', 'log']);
const mandatory = ['position', 'speed', 'heading', 'accuracy'];

export function createQualityMonitor({ profile, cyclesS, policy, participants, sessionId, runId, distanceM }) {
  if (!performanceProfiles.includes(profile) || !cycleNames.every(name => nonnegative(cyclesS?.[name]) && cyclesS[name] > 0) ||
      !['synthetic', 'operational'].includes(policy?.kind) ||
      !['maxAgeS', 'maxClockOffsetS', 'maxSpeedMps', 'maxAccuracyM', 'maxJumpM'].every(key => nonnegative(policy[key])) ||
      typeof distanceM !== 'function' || !sessionId || !runId ||
      !Array.isArray(participants) || !participants.length ||
      new Set(participants.map(p => p.id)).size !== participants.length ||
      participants.some(p => typeof p.id !== 'string' || !p.id || mandatory.some(name =>
        typeof p.sources?.[name] !== 'string' || !p.sources[name]) ||
        Object.entries(p.sources).some(([name, source]) => !signalNames.includes(name) || typeof source !== 'string' || !source))) {
    throw new TypeError('Explicit cycles, thresholds and source bindings are required');
  }
  const thresholds = Object.freeze({ ...policy });
  const members = new Map(participants.map(p => [p.id, new Map(Object.entries(p.sources))]));
  const latest = new Map([...members.keys()].map(id => [id, new Map()]));
  const rejected = new Map([...members.keys()].map(id => [id, new Map()]));
  const events = [];
  const pending = new Map();
  let state = 'ready';
  let lastTick = null;
  let activeFault = null;

  function fault(reason, nowS, participantId = null, signal = null) {
    if (activeFault !== reason || state !== 'latched') {
      events.push(Object.freeze({ reason, atS: nowS, participantId, signal, cancelled: Object.freeze([...pending.keys()]) }));
    }
    activeFault = reason;
    pending.clear();
    state = 'latched';
    return false;
  }

  function sampleProblem(name, sample, nowS) {
    const { acquiredAtS, sentAtS, receivedAtS, clockOffsetS } = sample;
    if (sample.value === null || [acquiredAtS, sentAtS, receivedAtS, clockOffsetS].some(value => value === null)) return 'missing';
    if (Math.abs(clockOffsetS) > thresholds.maxClockOffsetS || sentAtS < acquiredAtS ||
        sentAtS + clockOffsetS > receivedAtS || receivedAtS > nowS) return 'clock';
    const ageS = nowS - (acquiredAtS + clockOffsetS);
    if (ageS < 0) return 'clock';
    if (ageS > thresholds.maxAgeS) return 'stale';
    if (name === 'accuracy' && sample.value > thresholds.maxAccuracyM) return 'accuracy';
    if (name === 'speed' && sample.value > thresholds.maxSpeedMps) return 'speed';
    return null;
  }

  function inspect(nowS, connected, routing) {
    if (!nonnegative(nowS) || (lastTick !== null && nowS < lastTick)) return ['local-clock'];
    lastTick = nowS;
    if (connected !== true) return ['disconnected'];
    for (const [id, bindings] of members) {
      const projection = routing?.get(id);
      if (projection?.status !== 'valid' || !nonnegative(projection.stationM)) {
        return [projection?.status === 'off-route' ? 'off-route' : 'projection-invalid', id];
      }
      for (const name of bindings.keys()) {
        const priorRejection = rejected.get(id).get(name);
        if (priorRejection) return [priorRejection, id, name];
        const sample = latest.get(id).get(name);
        if (!sample) return ['missing', id, name];
        const problem = sampleProblem(name, sample, nowS);
        if (problem) return [problem, id, name];
      }
    }
    return null;
  }

  function check({ nowS, connected, routing }) {
    const problem = inspect(nowS, connected, routing);
    if (problem) return fault(problem[0], nowS, problem[1], problem[2]);
    return state === 'armed';
  }

  return Object.freeze({
    profile,
    cyclesS: Object.freeze({ ...cyclesS }),
    get state() { return state; },
    get events() { return [...events]; },
    ingest(input, nowS) {
      let frame;
      try { frame = makeTelemetry(input); } catch { return fault('invalid-input', nowS); }
      const id = frame.participantId;
      if (frame.sessionId !== sessionId || frame.runId !== runId || !members.has(id)) {
        return fault('unexpected-identity', nowS, id);
      }
      if (!nonnegative(nowS) || (lastTick !== null && nowS < lastTick)) return fault('local-clock', nowS, id);
      lastTick = nowS;
      const samples = latest.get(id);
      const badSignals = rejected.get(id);
      const reject = (reason, name) => {
        badSignals.set(name, reason);
        return fault(reason, nowS, id, name);
      };
      const updates = [];
      for (const [name, source] of members.get(id)) {
        const sample = frame.signals[name];
        if (!sample) continue; // Other sources may use independent acquisition cycles.
        if (sample.sourceId !== source) return reject('unexpected-source', name);
        const problem = sampleProblem(name, sample, nowS);
        if (problem) return reject(problem, name);
        const previous = samples.get(name);
        if (previous) {
          if (sample.acquiredAtS === previous.acquiredAtS) return reject('duplicate', name);
          if (sample.acquiredAtS < previous.acquiredAtS) return reject('out-of-order', name);
          if (name === 'position') {
            const jumpM = distanceM(previous.value, sample.value);
            if (!nonnegative(jumpM) || jumpM > thresholds.maxJumpM) return reject('position-jump', name);
          }
        }
        updates.push([name, sample]);
      }
      for (const [name, sample] of updates) {
        samples.set(name, sample);
        badSignals.delete(name);
      }
      return true;
    },
    sample: (participantId, name) => latest.get(participantId)?.get(name) ?? null,
    check,
    suppress(nowS, reason) { return fault(reason, nowS); },
    reset(input) {
      if (state !== 'latched' || inspect(input.nowS, input.connected, input.routing)) return false;
      activeFault = null;
      state = 'ready';
      return true;
    },
    approve(input, confirmation) {
      if (state !== 'ready' || confirmation !== true || thresholds.kind !== 'synthetic') return false;
      const problem = inspect(input.nowS, input.connected, input.routing);
      if (problem) return fault(problem[0], input.nowS, problem[1], problem[2]);
      state = 'armed';
      return true;
    },
    schedule({ id, dueAtS }, input) {
      if (!check(input) || typeof id !== 'string' || !id || !nonnegative(dueAtS) || dueAtS < input.nowS || pending.has(id)) {
        return false;
      }
      pending.set(id, dueAtS);
      return true;
    },
    drain(input) {
      if (!check(input)) return [];
      const due = [];
      for (const [id, dueAtS] of pending) {
        if (dueAtS <= input.nowS) {
          pending.delete(id);
          due.push(id);
        }
      }
      return due;
    },
  });
}
