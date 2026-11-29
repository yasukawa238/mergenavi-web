import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeTelemetry, kmhToMps, mpsToKmh } from '../../common/telemetry.mjs';
import { areaContains, buildRoute, checkBindings, createRouteEditor, localPlane, project, remainingDistance } from '../../common/route.mjs';
import { exportRoute, importRoute } from '../../common/route-io.mjs';
import { buildProfile, intervalKinematics, profileEta, profileTimeline, profileAtTime } from '../../common/profile.mjs';
import { applyDelayCorrection, calculateEta, calculateGap, legacyEta } from '../../common/eta.mjs';
import { createCommonRuntime } from '../../common/runtime.mjs';
import { createQualityMonitor } from '../../common/quality.mjs';

const point = (lat, lng) => ({ lat, lng });
const qualityPolicy = { ambiguityM: 4, maxDeviationM: 20, headingToleranceDeg: 35, maxStationDeltaM: 50 };
const targetRoute = buildRoute([point(0, 0), point(0, .001)], localPlane);
const target = { route: targetRoute, stationM: 100 };
const limits = { accelMps2: 3, decelMps2: 3 };
const motionPolicy = 'constant-acceleration-candidate';
const sector = (id, mode, startM, endM, extra) => ({ id, mode, startM, endM, ...extra });
const near = (actual, expected, tolerance = .001) => {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, `actual ${actual}, expected ${expected} ± ${tolerance}`);
};
const report = (t, measurements) => t.diagnostic(JSON.stringify(measurements));
function observation(time = 10, changes = {}) {
  const sample = (sourceId, value) => ({ sourceId, value, acquiredAtS: time, sentAtS: time, receivedAtS: time, clockOffsetS: 0 });
  return { participantId: 'p1', sessionId: 'synthetic', runId: 'trial', signals: {
    position: sample('gps', point(0, 0)), speed: sample('speed-sim', 10),
    heading: sample('gps', 90), accuracy: sample('gps', 0), ...changes,
  } };
}
const participant = id => ({ id, sources: { position: 'gps', speed: 'speed-sim', heading: 'gps', accuracy: 'gps' } });
const performance = {
  profile: 'Standard', cyclesS: { acquire: .1, communicate: .2, calculate: .3, display: .4, log: .05 },
  policy: { kind: 'synthetic', maxAgeS: 2, maxClockOffsetS: .5, maxSpeedMps: 50, maxAccuracyM: 15, maxJumpM: 30 },
  participants: [participant('p1')], sessionId: 'synthetic', runId: 'trial',
  distanceM: (a, b) => { const { x, y } = localPlane.xy(b, a); return Math.hypot(x, y); },
};
const runtime = (flags, quality = performance) => createCommonRuntime({
  quality, routes: quality.participants.map(({ id }) => [id, targetRoute]), projectionPolicy: qualityPolicy, flags,
});

test('D01 SI units, signal-specific sources and missing versus zero', t => {
  const speed = kmhToMps(53);
  near(speed, 14.722222222, .000001);
  near(mpsToKmh(speed), 53, .000001);
  assert.equal(kmhToMps(null), null);
  const input = observation();
  input.signals.speed.value = 0;
  const frame = makeTelemetry(input);
  input.signals.position.value.lat = 3;
  assert.equal(frame.signals.position.value.lat, 0);
  assert.equal(frame.signals.speed.value, 0);
  assert.equal(frame.signals.speed.sourceId, 'speed-sim');
  assert.equal(frame.signals.accuracy.value, 0);
  assert.equal(frame.signals.acceleration, null);
  assert.throws(() => makeTelemetry(observation(10, { heading: { sourceId: 'gps', value: 360 } })));
  report(t, { speedMps: speed, zero: frame.signals.speed.value, missing: frame.signals.acceleration });
});

test('D02 route length and relative station consistency, distance and deviation', t => {
  const mid = project(targetRoute, point(.00001, .0005), qualityPolicy);
  assert.equal(mid.status, 'valid');
  assert.ok(mid.deviationM > 0 && mid.deviationM < qualityPolicy.maxDeviationM);
  assert.equal(project(targetRoute, point(.01, .0005), qualityPolicy).status, 'off-route');
  const end = { route: targetRoute, stationM: targetRoute.lengthM };
  const result = remainingDistance(targetRoute, mid, end);
  assert.ok(result.remainingM > 0 && result.remainingM < targetRoute.lengthM);
  assert.equal(remainingDistance(targetRoute, mid, { ...end, stationM: 0 }).remainingM, 0);
  assert.equal(remainingDistance(targetRoute, { status: 'ambiguous' }, end), null);
  assert.throws(() => buildRoute([point(0, 0), point(0, 0)], localPlane));
  const equivalentRoute = buildRoute(targetRoute.points, localPlane);
  assert.equal(remainingDistance(equivalentRoute, mid, { ...end, route: equivalentRoute }), null);
  report(t, { lengthM: targetRoute.lengthM, stationM: mid.stationM, deviationM: mid.deviationM,
    remainingM: result.remainingM, criteria: 'structural only' });
});

test('D03 crossing, parallel ambiguity and direction/station hints', () => {
  const cross = buildRoute([point(-.001, -.001), point(.001, .001), point(.001, -.001), point(-.001, .001)], localPlane);
  const query = point(0, 0);
  assert.equal(project(cross, query, qualityPolicy).status, 'ambiguous');
  const selected = project(cross, query, qualityPolicy, { headingDeg: 45 });
  assert.equal(selected.segment, 0);
  assert.equal(project(cross, query, qualityPolicy, { previousStationM: selected.stationM }).segment, 0);
  assert.equal(project(cross, query, qualityPolicy, { headingDeg: 270 }).status, 'inconsistent');
  const parallel = buildRoute([point(0, 0), point(0, .001), point(.00003, .001), point(.00003, 0)], localPlane);
  assert.equal(project(parallel, point(.000015, .0005), qualityPolicy).status, 'ambiguous');
  assert.equal(project(parallel, point(.000015, .0005), qualityPolicy, { headingDeg: 270 }).segment, 2);
});

test('D04 route editing, reversal and reference binding with arbitrary polygon', () => {
  const editor = createRouteEditor(targetRoute);
  const added = editor.edit('add', 1, point(0, .0004));
  const moved = editor.edit('move', 1, point(.0001, .0004));
  assert.equal(editor.edit('remove', 1).points.length, 2);
  assert.equal(editor.undo(), moved);
  assert.equal(editor.undo(), added);
  assert.equal(editor.redo(), moved);
  const reversed = editor.edit('reverse');
  assert.deepEqual(reversed.points, moved.points.toReversed());
  assert.equal(editor.redo(), reversed);
  const straightReversed = createRouteEditor(targetRoute).edit('reverse');
  assert.equal(project(straightReversed, point(0, .0005), qualityPolicy, { headingDeg: 270 }).status, 'valid');
  assert.equal(project(straightReversed, point(0, .0005), qualityPolicy, { headingDeg: 90 }).status, 'inconsistent');
  assert.deepEqual(checkBindings(reversed, [{ route: moved, startM: 0, endM: 10, id: 's' }], [{ ...target, id: 't' }])
    .map(problem => problem.id), ['s', 't']);
  const area = [point(0, 0), point(0, .01), point(.005, .005), point(.01, .01), point(.01, 0)];
  assert.equal(areaContains(area, point(.005, .002), localPlane), 'inside');
  assert.equal(areaContains(area, point(.005, .009), localPlane), 'outside');
  assert.equal(areaContains(area, point(0, .004), localPlane), 'boundary');
  const bowTie = [point(0, 0), point(.01, .01), point(0, .01), point(.01, 0)];
  assert.equal(areaContains(bowTie, point(.003, .003), localPlane), 'invalid');
});

test('D05 CSV route exchange validates header, values and degenerate input', () => {
  const roundtrip = importRoute(exportRoute(targetRoute, 'csv'), 'csv', localPlane);
  assert.deepEqual(roundtrip.points, targetRoute.points);
  assert.throws(() => importRoute('lat,lng\n,0\n90,0', 'csv', localPlane));
  assert.throws(() => importRoute('lng,lat\n1,2\n3,4', 'csv', localPlane));
});

test('D06 five modes, automatic Constant, timeline and approved acceleration tolerance', t => {
  const plan = buildProfile({ lengthM: 150, initialMps: 10, referenceMps: 10, limits, sectors: [
    sector('ref', 'Reference', 10, 20), sector('cap', 'Speed Limit', 20, 30, { limitMps: 12 }),
    sector('brake', 'Acceleration', 30, 55, { accelerationMps2: -2 }),
    sector('stop', 'Stop', 55, 55, { dwellS: 3 }),
    sector('go', 'Acceleration', 55, 80, { accelerationMps2: 2 }),
    sector('set', 'Constant', 120, 150, { speedMps: 10 }),
  ] });
  assert.equal(plan.status, 'valid');
  assert.deepEqual(plan.segments.filter(segment => segment.auto).map(s => [s.startM, s.endM, s.entryMps]), [[0, 10, 10], [80, 120, 10]]);
  const actual = intervalKinematics(25, 0, 10);
  near(actual.accelerationMps2, 2);
  near(actual.seconds, 5);
  near(profileEta(plan, 0, 150).seconds, 23);
  near(profileTimeline(plan).find(s => s.mode === 'Stop').toS, 11);
  assert.deepEqual(profileAtTime(plan, 10), { stationM: 55, speedMps: 0 });
  near(profileAtTime(plan, 14).stationM, 64);
  near(profileAtTime(plan, 14).speedMps, 6);
  report(t, actual);
});

test('D07 detect overlap, missing values, discontinuity and speed/accel/decel constraints', () => {
  const validate = sectors => buildProfile({ lengthM: 100, initialMps: 10, limits, sectors });
  const cases = [
    ['overlap', [sector('a', 'Constant', 0, 50), sector('b', 'Constant', 40, 70)]],
    ['missing-speed', [sector('a', 'Reference', 0, 50)]],
    ['discontinuity', [sector('a', 'Constant', 0, 50, { speedMps: 12 })]],
    ['speed-limit', [sector('a', 'Speed Limit', 0, 20, { limitMps: 8 })]],
    ['acceleration-limit-or-no-progress', [sector('a', 'Acceleration', 0, 20, { accelerationMps2: 2, accelMps2: 1 })]],
    ['acceleration-limit-or-no-progress', [sector('a', 'Acceleration', 0, 20, { accelerationMps2: -2, decelMps2: 1 })]],
    ['moving-at-stop', [sector('a', 'Stop', 0, 0)]],
  ];
  for (const [code, input] of cases) {
    const original = structuredClone(input);
    const result = validate(input);
    assert.equal(result.status, 'invalid', code);
    assert.equal(result.issues[0].code, code);
    assert.ok(result.issues[0].suggestedAction);
    assert.deepEqual(input, original);
  }
});

test('D08 ETA A/B/C independently, automatic/manual, gap and delay expiry', t => {
  const profile = buildProfile({ lengthM: 100, initialMps: 10, limits, sectors: [] });
  const input = { state: 'running', stationM: 0, targetM: 100, speedMps: 5, profile, qualityValid: true,
    sectorEnabled: true, automaticMethod: 'B', cTransition: motionPolicy };
  const compare = calculateEta(input);
  near(compare.A.seconds, 20);
  near(compare.B.seconds, 10);
  near(compare.C.seconds, 100 / 7.5);
  assert.equal(compare.selectedMethod, 'B');
  assert.equal(calculateEta({ ...input, method: 'C' }).selectedMethod, 'C');
  const automaticProfile = buildProfile({ lengthM: 100, initialMps: 10, limits, sectors: [
    sector('auto-a', 'Constant', 0, 50, { etaMethod: 'A' }),
    sector('auto-c', 'Constant', 50, 100, { etaMethod: 'C' }),
  ] });
  assert.equal(calculateEta({ ...input, profile: automaticProfile }).selectedMethod, 'A');
  assert.equal(calculateEta({ ...input, stationM: 50, profile: automaticProfile }).selectedMethod, 'C');
  assert.equal(calculateEta({ ...input, stationM: 50, profile: automaticProfile, method: 'B' }).selectedMethod, 'B');
  assert.equal(calculateEta({ ...input, automaticMethod: undefined }).selected.status, 'indeterminate');
  const gap = calculateGap({ status: 'valid', seconds: 12 }, compare.B,
    { distanceModel: 'reference-speed-candidate', referenceMps: 5 });
  near(gap.seconds, 2);
  near(gap.distanceM, 10);
  near(calculateGap(compare.B, { status: 'valid', seconds: 12 }).seconds, -2);
  assert.equal(calculateGap(compare.A, compare.B).distanceM, null);
  const delay = applyDelayCorrection(compare.B, { enabled: true, elapsedS: 1, maxAgeS: 1 });
  near(delay.correctedSeconds, 9);
  assert.deepEqual([delay.rawSeconds, delay.correctionS], [10, -1]);
  assert.equal(applyDelayCorrection(compare.B, { enabled: true, elapsedS: 2, maxAgeS: 1 }).status, 'expired-or-unavailable');
  assert.equal(applyDelayCorrection(compare.B, { enabled: false }).status, 'not-applied');
  report(t, { A: compare.A.seconds, B: compare.B.seconds, C: compare.C.seconds, gap, delay });
});

test('D09 distinguish stop, waiting, pass, missing and unavailable plan time', () => {
  const profile = buildProfile({ lengthM: 25, initialMps: 0, limits, sectors: [
    sector('hold', 'Stop', 0, 0), sector('go', 'Acceleration', 0, 25, { accelerationMps2: 2 }),
  ] });
  const input = { state: 'stopped', stationM: 0, targetM: 25, speedMps: 0, profile,
    qualityValid: true, sectorEnabled: true, cTransition: motionPolicy };
  const result = calculateEta(input);
  assert.equal(result.state, 'stopped');
  assert.equal(result.A.seconds, null);
  assert.equal(result.B.status, 'indeterminate');
  assert.equal(result.C.status, 'indeterminate');
  near(calculateEta({ ...input, stopRemainingS: 3 }).C.seconds, 8);
  assert.equal(profileTimeline(profile).at(-1).toS, null);
  assert.equal(calculateEta({ ...input, state: 'awaiting-start' }).selected.status, 'awaiting-start');
  assert.equal(calculateEta({ ...input, state: 'passed' }).selected.status, 'passed');
  assert.equal(calculateEta({ ...input, speedMps: null }).C.reason, 'missing-speed');
  assert.equal(calculateEta({ ...input, qualityValid: false }).selected.status, 'invalid');
  assert.equal(calculateEta({ ...input, stationM: 26 }).state, 'invalid');
});

test('D10 quality freshness, clock, duplication, order, missing and source binding', () => {
  const cases = [
    ['duplicate', observation(), 10],
    ['out-of-order', observation(9), 10],
    ['clock', observation(11, { speed: { ...observation(11).signals.speed, clockOffsetS: 1 } }), 11],
    ['missing', observation(11, { speed: { ...observation(11).signals.speed, value: null } }), 11],
    ['unexpected-source', observation(11, { speed: { ...observation(11).signals.speed, sourceId: 'other' } }), 11],
    ['accuracy', observation(11, { accuracy: { ...observation(11).signals.accuracy, value: 20 } }), 11],
  ];
  for (const [reason, frame, now] of cases) {
    const system = runtime();
    assert.equal(system.ingest(observation(), 10), true);
    assert.equal(system.approve(10, true, true), true);
    assert.equal(system.ingest(frame, now), false, reason);
    assert.equal(system.events.at(-1).reason, reason);
    assert.equal(system.reset(now, true), false, 'Faulty signal must be refreshed before reset');
    assert.equal(system.ingest(observation(now + 1), now + 1), true);
    assert.equal(system.reset(now + 1, true), true);
  }
  const system = runtime();
  const shifted = observation();
  shifted.signals.speed = { sourceId: 'speed-sim', value: 10, acquiredAtS: 9.7, sentAtS: 9.8,
    receivedAtS: 10, clockOffsetS: .1 };
  assert.equal(system.ingest(shifted, 10), true);
  assert.equal(system.approve(10, true, true), true);
  assert.equal(system.tick(13, true), false);
  assert.equal(system.events.at(-1).reason, 'stale');
});

test('D11 cut simulated instructions and cancel notices, then reset and explicitly approve', () => {
  const system = runtime({ sectors: false });
  const config = { state: 'running' };
  system.ingest(observation(), 10);
  assert.equal(system.approve(10, true, true), true);
  near(system.evaluate('p1', target, config, 10, true).selected.seconds, 10);
  assert.equal(system.schedule({ id: 'pending', dueAtS: 11 }, 10, true), true);
  assert.equal(system.evaluate('p1', target, config, 10.5, false).selected.status, 'invalid');
  assert.deepEqual(system.events.at(-1).cancelled, ['pending']);
  assert.deepEqual(system.drain(11, true), []);
  assert.equal(system.approve(11, true, true), false);
  assert.equal(system.reset(11, true), true);
  assert.equal(system.approve(11, true, false), false);
  assert.equal(system.tick(11, true), false);
  assert.equal(system.approve(11, true, true), true);
  assert.equal(system.schedule({ id: 'fresh', dueAtS: 12 }, 11, true), true);
  assert.deepEqual(system.drain(12, true), ['fresh']);
  assert.deepEqual(system.drain(12, true), []);
});

test('D12 independent profile cycles, third participant and unapproved operational start', () => {
  for (const profile of ['Standard', 'Precision', 'Custom']) {
    const quality = { ...performance, profile, participants: ['p1', 'p2', 'p3'].map(participant) };
    const system = runtime({ sectors: false }, quality);
    for (const participantId of ['p1', 'p2', 'p3']) assert.equal(system.ingest({ ...observation(), participantId }, 10), true);
    assert.deepEqual(system.cyclesS, performance.cyclesS);
    assert.equal(system.approve(10, true, true), true);
  }
  const unapproved = createQualityMonitor({ ...performance,
    policy: { ...performance.policy, kind: 'operational', approved: true } });
  assert.equal(unapproved.approve({ nowS: 10, connected: true, routing: new Map() }, true), false);
});

test('D13 sector flag OFF legacy thresholds and routing failure with flag ON', () => {
  assert.equal(legacyEta(100, .8), null);
  assert.equal(legacyEta(100, .01, true), null);
  near(legacyEta(100, 10), 10);
  const config = { state: 'running', method: 'B' };
  const off = runtime();
  off.ingest(observation(), 10);
  off.approve(10, true, true);
  const disabled = off.evaluate('p1', target, config, 10, true);
  assert.equal(disabled.selectedMethod, 'A');
  assert.equal(disabled.B.status, 'disabled');
  const on = runtime({ sectors: true }, { ...performance, policy: { ...performance.policy, maxJumpM: 1000 } });
  const profile = buildProfile({ lengthM: targetRoute.lengthM, initialMps: 10, limits, sectors: [] });
  on.ingest(observation(), 10);
  on.approve(10, true, true);
  near(on.evaluate('p1', target, { ...config, profile, profileRoute: targetRoute }, 10, true).selected.seconds, 10);
  assert.equal(on.evaluate('p1', target, { ...config, profile }, 10, true).selected.status, 'invalid');
  assert.equal(on.schedule({ id: 'off-route-notice', dueAtS: 11 }, 10, true), true);
  on.ingest(observation(11, { position: { ...observation(11).signals.position, value: point(.005, 0) } }), 11);
  assert.equal(on.evaluate('p1', target, { ...config, profile, profileRoute: targetRoute }, 11, true).selected.status, 'invalid');
  assert.equal(on.events.at(-1).reason, 'off-route');
  assert.deepEqual(on.events.at(-1).cancelled, ['off-route-notice']);
});
