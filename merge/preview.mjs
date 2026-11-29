import revision from './version.mjs';
import { wgs84Enu, horizontalDistance, offsetPosition } from '../common/wgs84.mjs';
import { buildRoute, project } from '../common/route.mjs';
import { buildProfile, profileEta } from '../common/profile.mjs';
import { createCommonRuntime } from '../common/runtime.mjs';
import { correctedFix, departureAt, mergeGap, vehicles } from './settings.mjs';
import { createPassageTracker } from './passage.mjs';
import { createMergeSession } from './session.mjs';

const el = id => document.getElementById(id);
const controller = 'setup-desk';
const headings = { main: 90, merge: 0 };
const targetMeters = { main: 90, merge: 110 };
const center = { lat: 0, lng: 0 };
const projectionPolicy = { ambiguityM: 0.03, maxDeviationM: 4, headingToleranceDeg: 45, maxStationDeltaM: 12 };
const starts = new Map(vehicles.map(id => [id, offsetPosition(center, headings[id] + 180, targetMeters[id], 0)]));
const routePosition = (id, stationM) => offsetPosition(starts.get(id), headings[id], stationM, 0);
const routes = new Map(vehicles.map(id => [id, buildRoute(
  [starts.get(id), center, routePosition(id, targetMeters[id] + 30)], wgs84Enu)]));
const targets = new Map(vehicles.map(id => [id, { route: routes.get(id), stationM: routes.get(id).segments[0].distanceM }]));
const syntheticSpeed = 10;
const transition = 'constant-acceleration-candidate';
const channels = ['position', 'speed', 'heading', 'accuracy'];
const plans = new Map(vehicles.map(id => {
  const { route, stationM } = targets.get(id);
  return [id, buildProfile({ lengthM: route.lengthM, initialMps: syntheticSpeed, limits: { accelMps2: 2, decelMps2: 2 },
    sectors: [{ id: 'approach', mode: 'Constant', startM: 0, endM: stationM, etaMethod: 'C' }] })];
}));
let runNumber = 0;
let runId;
let clock = 0;
let started = null;
let released = null;
let trackers = new Map();
let readings = new Map();
let departureMessage = '';
let plannedDeparture = null;
const connected = () => el('link').checked;
const visible = () => document.visibilityState === 'visible';

function addGeometryFields() {
  const fields = [
    ['length', '全長 (m)'], ['width', '全幅 (m)'],
    ['antennaForward', 'アンテナ前後 (m)'], ['antennaRight', 'アンテナ左右 (m)'],
    ['pointForward', '測位点前後 (m)'], ['pointRight', '測位点左右 (m)'],
  ];
  for (const car of vehicles) {
    for (const [name, text] of fields) {
      const label = document.createElement('label');
      label.textContent = (car === 'main' ? '本線 ' : '合流 ') + text;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      input.id = car + '-' + name;
      label.append(input);
      el('geometry').append(label);
    }
  }
}
addGeometryFields();

function config() {
  const actuator = el('master').value;
  const number = id => el(id).value === '' ? null : Number(el(id).value);
  const geometry = Object.fromEntries(vehicles.map(car => [car, {
    lengthM: number(car + '-length'), widthM: number(car + '-width'),
    antenna: { forwardM: number(car + '-antennaForward') ?? 0, rightM: number(car + '-antennaRight') ?? 0 },
    measurementPoint: { forwardM: number(car + '-pointForward') ?? 0, rightM: number(car + '-pointRight') ?? 0 },
  }]));
  return {
    adjusted: el('adjusted').value, scenario: el('scenario').value, referenceMps: number('reference'),
    goal: { position: el('position').value, unit: el('unit').value, magnitude: number('magnitude') },
    geometry, terminals: [...vehicles.map(vehicle => ({
      id: vehicle, vehicle, role: vehicle === actuator ? 'MASTER' : 'FOLLOWER',
    })), { id: controller, role: 'SETUP' }],
  };
}

function localRuntime(id) {
  return createCommonRuntime({
    routes, projectionPolicy, flags: { sectors: true },
    quality: { profile: 'Standard', cyclesS: { acquire: .2, communicate: .2, calculate: .2, display: .2, log: .2 },
      policy: { kind: 'synthetic', maxAgeS: 1, maxClockOffsetS: .1, maxSpeedMps: 20, maxAccuracyM: 2, maxJumpM: 8 },
      participants: vehicles.map(vehicle => ({ id: vehicle,
        sources: Object.fromEntries(channels.map(channel => [channel, 'simulated-' + vehicle])),
      })),
      sessionId: 'preview', runId: id, distanceM: horizontalDistance,
    },
  });
}
const session = createMergeSession(config(), localRuntime);
const seconds = value => value == null ? '—' : value.toFixed(2) + ' s';

function pose(id) {
  const elapsedS = started === null ? 0 : clock - started;
  if (id !== session.settings.waiting) return { stationM: elapsedS * syntheticSpeed, speed: syntheticSpeed };
  const startM = targets.get(id).stationM - 40;
  const motionS = released === null ? 0 : Math.max(0, clock - released);
  const rampS = 8;
  const acceleratingS = Math.min(rampS, motionS);
  return {
    stationM: startM + 0.625 * acceleratingS ** 2 + Math.max(0, motionS - rampS) * syntheticSpeed,
    speed: 1.25 * acceleratingS,
  };
}

function ingest() {
  if (!connected()) return;
  for (const id of vehicles) {
    const { stationM, speed } = pose(id);
    const bounded = Math.min(stationM, routes.get(id).lengthM - 0.01);
    const heading = headings[id];
    const { raw, corrected } = correctedFix(routePosition(id, bounded), heading, session.settings.geometry[id]);
    const sample = value => ({ sourceId: 'simulated-' + id, value, acquiredAtS: clock, sentAtS: clock,
      receivedAtS: clock, clockOffsetS: 0 });
    const signals = { position: sample(corrected), speed: sample(speed), heading: sample(heading), accuracy: sample(.2) };
    session.ingest({ participantId: id, runId, sessionId: 'preview', signals }, clock);
    readings.set(id, { raw, corrected });
  }
}

function evaluate(id) {
  if (trackers.get(id)?.record(id)) return null;
  if (id === session.settings.waiting && released === null) return null;
  return session.evaluate(id, targets.get(id), {
    state: 'running', method: 'C', cTransition: transition, profile: plans.get(id), profileRoute: routes.get(id),
  }, clock, connected(), visible())?.selected?.seconds ?? null;
}

function prepareDeparture() {
  const waiting = session.settings.waiting;
  if (!waiting) return;
  const peer = vehicles.find(id => id !== waiting);
  const peerEtaS = evaluate(peer);
  const travel = profileEta(plans.get(waiting), pose(waiting).stationM,
    targets.get(waiting).stationM, { measuredMps: 0, transition });
  plannedDeparture = departureAt({ peerArrivalS: peerEtaS === null ? null : clock + peerEtaS,
    waitingTravelS: travel.seconds, goalGapS: session.settings.goalGapS,
    waitingIsAdjusted: waiting === session.settings.adjusted });
  if (plannedDeparture === null || !session.reserve({ id: 'departure', dueAtS: plannedDeparture }, clock, connected(), visible())) {
    plannedDeparture = null;
    departureMessage = '合成発車時刻を確定できません。';
  }
}

function collectPassages() {
  if (!session.tick(clock, connected(), visible())) return;
  const passages = {};
  for (const id of vehicles) {
    const tracker = trackers.get(id);
    const current = project(routes.get(id), readings.get(id).corrected, projectionPolicy, { headingDeg: headings[id] });
    passages[id] = tracker.observe({ runId, participantId: id, timeS: clock, projection: current, normal: true });
  }
  if (session.complete(clock, controller, connected(), visible(), passages)) {
    const { adjusted, reference, goalGapS, referenceMps } = session.settings;
    const actual = mergeGap(passages[adjusted].timeS, passages[reference].timeS, referenceMps);
    departureMessage = `実績 ${seconds(actual.timeS)} / ${actual.distanceM.toFixed(2)} m · 目標偏差 ${seconds(actual.timeS - goalGapS)}`;
  }
}

function render() {
  const state = session.state;
  el('state').value = state;
  el('state').dataset.state = state;
  el('settings').disabled = state !== 'SETUP';
  el('prepare').disabled = state !== 'SETUP';
  el('arm').disabled = state !== 'READY';
  el('start').disabled = state !== 'ARMED';
  el('abort').disabled = !['ARMED', 'RUNNING'].includes(state);
  el('reset').disabled = !['ABORT', 'COMPLETE'].includes(state);
  el('status').textContent = {
    SETUP: '設定を確認して「準備」を押してください。',
    READY: '設定と疑似通信を確認し、合成試験を承認してください。',
    ARMED: '承認済み。開始操作を待っています。',
    RUNNING: session.settings.waiting && released === null ? '片側発車待ち' : '疑似走行中',
    ABORT: '試験を中断しました。再開にはリセットと再承認が必要です。',
    COMPLETE: '両車の基準点通過を記録しました。',
  }[state];
  const main = state === 'RUNNING' ? evaluate('main') : null;
  const merge = state === 'RUNNING' ? evaluate('merge') : null;
  const gap = mergeGap(session.settings.adjusted === 'main' ? main : merge,
    session.settings.adjusted === 'main' ? merge : main, session.settings.referenceMps);
  el('main-eta').textContent = seconds(main);
  el('merge-eta').textContent = seconds(merge);
  el('gap').textContent = gap ? `${seconds(gap.timeS)} / ${gap.distanceM.toFixed(2)} m` : '—';
  el('notice').textContent = state === 'ABORT' ? '' : (state === 'RUNNING' && plannedDeparture !== null && released === null
    ? '模擬発車まで ' + seconds(Math.max(0, plannedDeparture - clock)) : departureMessage);
  const rows = session.events.map(event => {
    const row = document.createElement('li');
    row.textContent = `${event.state} · ${event.reason} · ${event.runId ?? '—'}`;
    return row;
  });
  el('events').replaceChildren(...rows);
}

el('version').textContent = 'GOAL 03 開発版 · ' + revision;
el('prepare').onclick = () => {
  try {
    el('error').textContent = '';
    if (!session.configure(config(), controller)) return;
    runId = 'SIM-' + ++runNumber;
    started = released = plannedDeparture = null;
    departureMessage = '';
    trackers = new Map(vehicles.map(id => [id, createPassageTracker({ runId, target: targets.get(id), maxIntervalS: .5 })]));
    readings = new Map();
    if (session.prepare(runId, clock, controller)) ingest();
  } catch (error) { el('error').textContent = error.message; }
  render();
};
el('arm').onclick = () => { session.arm(clock, controller, { confirmed: true, connected: connected(), visible: visible() }); render(); };
el('start').onclick = () => {
  if (session.start(clock, controller, connected(), visible())) {
    started = clock;
    prepareDeparture();
  }
  render();
};
el('abort').onclick = () => { session.abort(clock, controller); render(); };
el('reset').onclick = () => { session.reset(clock, controller); departureMessage = ''; render(); };
el('link').onchange = () => { if (!connected()) session.tick(clock, false, visible()); render(); };
document.addEventListener('visibilitychange', () => { if (!visible()) session.tick(clock, connected(), false); render(); });
setInterval(() => {
  clock = Math.round((clock + .2) * 5) / 5;
  if (!['READY', 'ARMED', 'RUNNING'].includes(session.state)) return;
  ingest();
  if (session.state === 'RUNNING') {
    if (session.notices(clock, connected(), visible()).includes('departure')) {
      released = clock;
      departureMessage = '発車の目安（模擬）';
    }
    collectPassages();
  } else if (session.state === 'ARMED') {
    session.tick(clock, connected(), visible());
  }
  render();
}, 200);
render();
