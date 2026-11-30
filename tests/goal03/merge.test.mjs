import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRoute, project } from '../../common/route.mjs';
import { horizontalDistance, wgs84Enu } from '../../common/wgs84.mjs';
import { buildProfile, profileEta } from '../../common/profile.mjs';
import { makeTelemetry } from '../../common/telemetry.mjs';
import { correctedFix, departureAt, mergeGap, mergeSettings } from '../../merge/settings.mjs';
import { createPassageTracker } from '../../merge/passage.mjs';
import { createMergeSession } from '../../merge/session.mjs';

const independent = JSON.parse(readFileSync(new URL('../../reports/goal03/reference_distances.json', import.meta.url)));
const policy = { maxDeviationM: 25, headingToleranceDeg: 35, maxStationDeltaM: 80, ambiguityM: 2 };
const point = (lat, lng) => ({ lat, lng });
const basic = {
  scenario: 'merge-waiting', adjusted: 'merge', referenceMps: 10, goal: { position: 'behind', unit: 'time', magnitude: 2 },
  terminals: [{ id: 'a', role: 'MASTER', vehicle: 'merge' }, { id: 'b', role: 'FOLLOWER', vehicle: 'main' },
    { id: 'c', role: 'SETUP' }],
};

test('M01 WGS84 route lengths against PROJ and query-independent length', t => {
  for (const fixture of independent.routes) {
    const route = buildRoute(fixture.points, wgs84Enu);
    const distance = route.lengthM;
    const errorM = distance - fixture.lengthM;
    const allowance = Math.max(.01, fixture.lengthM * .00001);
    assert.equal(project(route, fixture.points[0], policy).status, 'valid');
    assert.equal(project(route, point(-30, -80), policy).status, 'off-route');
    assert.equal(route.lengthM, distance);
    assert.ok(Math.abs(errorM) <= allowance, fixture.name);
    t.diagnostic(JSON.stringify({ route: fixture.name, referenceM: fixture.lengthM, distance, errorM, candidateM: allowance }));
  }
});

test('M02 independent ENU station and deviation, ambiguous crossing and off-route', t => {
  const ref = independent.projection;
  const route = buildRoute(ref.points, wgs84Enu);
  const projected = project(route, ref.query, policy);
  assert.equal(projected.status, 'valid');
  const stationErrorM = projected.stationM - ref.stationM;
  const deviationErrorM = projected.deviationM - ref.deviationM;
  assert.ok(Math.abs(stationErrorM) <= .01);
  assert.ok(Math.abs(deviationErrorM) <= .01);
  const cross = buildRoute([point(-.001, -.001), point(.001, .001), point(.001, -.001), point(-.001, .001)], wgs84Enu);
  assert.equal(project(cross, point(0, 0), policy).status, 'ambiguous');
  assert.equal(project(cross, point(0, 0), policy, { headingDeg: 45 }).segment, 0);
  assert.equal(project(route, point(.1, .1), policy).status, 'off-route');
  t.diagnostic(JSON.stringify({ stationErrorM, deviationErrorM, candidateM: .01 }));
});

test('M03 vehicle geometry, role independence and signed merge settings', () => {
  const settings = mergeSettings({ ...basic, geometry: {
    merge: { lengthM: 4.5, widthM: 2, antenna: { forwardM: -1 }, measurementPoint: { forwardM: 1 } },
  } });
  assert.equal(settings.adjusted, 'merge');
  assert.equal(settings.reference, 'main');
  assert.equal(settings.waiting, 'merge');
  assert.equal(settings.terminals.find(t => t.role === 'MASTER').vehicle, 'merge');
  assert.equal(mergeSettings({ ...basic, scenario: 'main-waiting',
    goal: { position: 'front', unit: 'distance', magnitude: 20 } }).goalGapS, -2);
  assert.throws(() => mergeSettings({ ...basic, terminals: [...basic.terminals, { id: 'd', role: 'MASTER', vehicle: 'main' }] }));
  const fix = correctedFix({ lat: 0, lng: 0, altitudeM: 510 }, 90, settings.geometry.merge);
  assert.ok(Math.abs(horizontalDistance(fix.raw, fix.corrected) - 2) < .01);
  assert.equal(fix.corrected.altitudeM, 510);
  assert.equal(buildRoute([fix.raw, fix.corrected], wgs84Enu).points[1].altitudeM, 510);
  assert.equal(makeTelemetry({ participantId: 'merge', sessionId: 'sim', runId: '1',
    signals: { position: { value: fix.corrected, sourceId: 'sim' } } }).signals.position.value.altitudeM, 510);
});

test('M04 plan ETA C across acceleration, stop and transition; target GAP and departure', () => {
  const plan = buildProfile({ lengthM: 100, initialMps: 10, limits: { accelMps2: 3, decelMps2: 3 }, sectors: [
    { id: 'brake', startM: 0, endM: 25, mode: 'Acceleration', accelerationMps2: -2, limitMps: 10 },
    { id: 'hold', startM: 25, endM: 25, mode: 'Stop', dwellS: 3 },
    { id: 'go', startM: 25, endM: 50, mode: 'Acceleration', accelerationMps2: 2, limitMps: 10 },
    { id: 'cap', startM: 50, endM: 100, mode: 'Speed Limit', limitMps: 10 },
  ] });
  const c = { measuredMps: 8, transition: 'constant-acceleration-candidate' };
  assert.ok(Math.abs(profileEta(plan, 0, 100, c).seconds - 19.25) <= .001);
  assert.equal(profileEta(plan, 0, 100, { ...c, measuredMps: 11 }).status, 'invalid');
  assert.deepEqual(mergeGap(12, 10, 10), { timeS: 2, distanceM: 20 });
  assert.deepEqual(mergeGap(8, 10, 10), { timeS: -2, distanceM: -20 });
  assert.equal(departureAt({ peerArrivalS: 20, waitingTravelS: 7, goalGapS: 2, waitingIsAdjusted: true }), 15);
  assert.equal(departureAt({ peerArrivalS: 20, waitingTravelS: 7, goalGapS: 2, waitingIsAdjusted: false }), 11);
});

test('M05 passage requires trusted contiguous forward observations in the same run', () => {
  const route = buildRoute(independent.projection.points, wgs84Enu);
  const tracker = createPassageTracker({ runId: 'r1', target: { route, stationM: 30 }, maxIntervalS: 1 });
  const sample = (stationM, timeS, normal = true, runId = 'r1') => tracker.observe({
    participantId: 'main', runId, timeS, projection: { route, stationM, status: 'valid' }, normal,
  });
  assert.equal(sample(40, 1), null, 'Already beyond target does not establish passage');
  assert.equal(sample(20, 2), null);
  assert.equal(sample(31, 2.5, false), null);
  assert.equal(sample(35, 3), null);
  assert.equal(sample(20, 4), null);
  assert.equal(sample(40, 4.6, true, 'other-run'), null);
  const result = sample(40, 5);
  assert.equal(result.timeS, 4.5);
  assert.equal(sample(50, 6), result);
  assert.equal(tracker.record('merge'), null);
});

test('M06 settings lock, role permissions, fault suppression and distinct run reset', () => {
  let pending = [];
  let health = true;
  const factory = () => ({
    events: [], state: 'ready', approve: (now, connected, confirmed) => connected && confirmed, tick: () => health,
    ingest: () => true, schedule: event => Boolean(pending.push(event.id)), drain: () => pending.splice(0),
    suppress: () => { pending = []; }, evaluate: () => ({ selected: { seconds: 1 } }),
  });
  const session = createMergeSession(basic, factory);
  assert.equal(session.prepare('r1', 0, 'a'), false);
  assert.equal(session.prepare('r1', 0, 'c'), true);
  assert.equal(session.arm(0, 'c', { confirmed: false, connected: true, visible: true }), false);
  assert.equal(session.arm(0, 'c', { confirmed: true, connected: true, visible: true }), true);
  assert.equal(session.configure(basic, 'c'), false);
  assert.equal(session.start(0, 'c', true, true), true);
  assert.equal(session.reserve({ id: 'pending', dueAtS: 1 }, 0, true, true), true);
  assert.equal(session.tick(1, false, true), false);
  assert.equal(session.state, 'ABORT');
  assert.deepEqual(pending, []);
  assert.equal(session.evaluate('main', null, {}, 2, true, true), null);
  assert.equal(session.start(2, 'c', true, true), false);
  assert.equal(session.reset(2, 'c'), true);
  assert.equal(session.prepare('r1', 2, 'c'), false);
  assert.equal(session.prepare('r2', 2, 'c'), true);
  assert.equal(session.arm(2, 'c', { confirmed: true, connected: true, visible: true }), true);
  assert.equal(session.abort(2, 'b'), true);
  assert.deepEqual(session.events.map(e => e.state), ['READY', 'ARMED', 'RUNNING', 'ABORT', 'SETUP', 'READY', 'ARMED', 'ABORT']);
});

test('M09 optional notifications require support and preflight; failure stops all channels', async () => {
  const { createOutputs } = await import('../../merge/outputs.mjs');
  const signals = [];
  const selection = { screen: true, sound: true, vibration: false };
  const fake = name => ({
    supported: name !== 'vibration',
    test: () => signals.push('test-' + name),
    emit: () => { signals.push('emit-' + name); return name !== 'sound'; },
    stop: () => signals.push('stop-' + name),
  });
  const output = createOutputs(Object.fromEntries(['screen', 'sound', 'vibration'].map(name => [name, fake(name)])), () => selection);
  assert.equal(output.ready(), false);
  assert.equal(await output.test(), true);
  assert.equal(output.ready(), true);
  assert.equal(output.deliver(), false);
  assert.deepEqual(signals, ['test-screen', 'test-sound', 'emit-screen', 'emit-sound', 'stop-screen', 'stop-sound', 'stop-vibration']);
  selection.vibration = true;
  output.clearChecks();
  assert.equal(await output.test(), false);
  assert.equal(output.ready(), false);
});

test('M10 recording export separates immutable RAW, CALC and EVENT, and rejects incomplete success', async () => {
  const { createRecords } = await import('../../merge/records.mjs');
  const journal = createRecords();
  journal.create('SESSION', 'first', { goalGapS: 1 });
  const raw = { participantId: 'main', position: { lat: 5 } };
  journal.append('first', 'RAW', raw);
  raw.position.lat = 9;
  journal.append('first', 'CALC', { etaS: 3 });
  journal.append('first', 'EVENT', { reason: 'missing' });
  journal.finish('first', { state: 'ABORT', actual: { timeS: 0, distanceM: 0 } });
  journal.create('SESSION', 'second', { goalGapS: 1 });
  journal.finish('second', { state: 'COMPLETE', arrivals: { main: 12 }, actual: { timeS: 0, distanceM: 0 } });
  assert.equal(journal.append('first', 'RAW', raw), false);
  const [first, second] = journal.snapshot();
  assert.equal(first.RAW[0].position.lat, 5);
  assert.equal(first.CALC[0].etaS, 3);
  assert.equal(first.EVENT[0].reason, 'missing');
  assert.equal(first.SUMMARY.result, 'aborted');
  assert.equal(first.SUMMARY.actual, null);
  assert.equal(second.SUMMARY.result, 'incomplete');
});
