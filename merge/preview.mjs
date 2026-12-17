import revision from './version.mjs';
import { wgs84Enu, horizontalDistance, offsetPosition, alongRoute } from '../common/wgs84.mjs';
import { buildRoute, project } from '../common/route.mjs';
import { profileEta, profileAtTime, intervalKinematics, buildProfile } from '../common/profile.mjs';
import { createCommonRuntime } from '../common/runtime.mjs';
import { correctedFix, departureAt, gapGaugeLimitS, mergeGap, vehicles } from './settings.mjs';
import { createPassageTracker } from './passage.mjs';
import { createMergeSession } from './session.mjs';
import { browserOutputs, createOutputs } from './outputs.mjs';
import { createRecords } from './records.mjs';
import { createWorkspace, download } from './workspace.mjs';

const el = id => document.getElementById(id);
const controller = 'setup-desk';
const headings = { main: 90, merge: 0 };
const targetMeters = { main: 90, merge: 110 };
const center = document.body.dataset.gsiMap === 'true' ? { lat: 36.1045, lng: 140.0853 } : { lat: 0, lng: 0 };
const projectionPolicy = { ambiguityM: 0.03, maxDeviationM: 4, headingToleranceDeg: 45, maxStationDeltaM: 12 };
const starts = new Map(vehicles.map(id => [id, offsetPosition(center, headings[id] + 180, targetMeters[id], 0)]));
const routePosition = (id, stationM) => offsetPosition(starts.get(id), headings[id], stationM, 0);
const routes = new Map(vehicles.map(id => [id, buildRoute(
  [starts.get(id), center, routePosition(id, targetMeters[id] + 30)], wgs84Enu)]));
const targets = new Map(vehicles.map(id => [id, { route: routes.get(id), stationM: routes.get(id).segments[0].distanceM }]));
const syntheticSpeed = 10;
const transition = 'constant-acceleration-candidate';
const channels = ['position', 'speed', 'heading', 'accuracy'];
const plans = new Map();
const workspace = createWorkspace(routes, message => { el('route-error').textContent = message; });
const records = createRecords();
const outputOptions = () => Object.fromEntries(['screen', 'sound', 'vibration'].map(id => [id, el(id + '-channel').checked]));
const channelOutputs = createOutputs(browserOutputs(
  () => { el('output-banner').textContent = en() ? 'Simulated timing cue. Check surroundings yourself.' : '模擬タイミング通知。安全確認はご自身で。'; },
  () => { el('output-banner').textContent = ''; },
), outputOptions);
const en = () => el('lang').value === 'en';
let sessionId = 'LOCAL';
const runPrefix = globalThis.crypto.randomUUID();
let sectorEnabled = true;
let recordedEvents = 0;
let recordedStart = null;
let finalizedRunId = null;
let endPassages = {};
const actor = () => el('terminal').value;
const noFault = () => el('fault').value === '';
let runNumber = 0;
let runId;
let clock = 0;
let started = null;
let released = null;
let trackers = new Map();
let readings = new Map();
let departureMessage = '';
let plannedDeparture = null;
let launchPlan = null;
let launchForecast = null;
const hasCue = () => Object.values(outputOptions()).some(Boolean);
const cueReady = () => channelOutputs.ready() && (!session.settings.waiting || hasCue());

// Re-anchor only the first remaining interval to a stationary synthetic vehicle.
// Later speed limits, braking intervals and dwell times come from the same plan as ETA.
function motionPlan(plan, startM) {
  const segments = plan.segments.filter(s => s.endM > startM);
  const first = segments[0];
  if (!first || first.mode === 'Stop') return null;
  const ramp = intervalKinematics(first.endM - startM, 0, first.exitMps);
  if (!ramp || ramp.accelerationMps2 > first.maxAccel || first.exitMps > first.cap) return null;
  segments[0] = { ...first, ...ramp, startM, entryMps: 0 };
  return { status: 'valid', lengthM: plan.lengthM, segments };
}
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
      const nameLabel = document.createElement('span');
      nameLabel.textContent = (car === 'main' ? '本線 ' : '合流 ') + text;
      nameLabel.dataset.en = (car === 'main' ? 'Main ' : 'Merge ') + ({
        length: 'length (m)', width: 'width (m)', antennaForward: 'antenna forward offset (m)',
        antennaRight: 'antenna right offset (m)', pointForward: 'reference forward offset (m)',
        pointRight: 'reference right offset (m)',
      })[name];
      label.append(nameLabel);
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
    gapGaugeBandS: number('gap-gauge-band'),
    geometry, terminals: [...vehicles.map(vehicle => ({
      id: vehicle, vehicle, role: vehicle === actuator ? 'MASTER' : 'FOLLOWER',
    })), { id: controller, role: 'SETUP' }],
  };
}

function terminalRuntime(id) {
  return createCommonRuntime({
    routes, projectionPolicy, flags: { sectors: sectorEnabled },
    quality: { profile: 'Standard', cyclesS: { acquire: .2, communicate: .2, calculate: .2, display: .2, log: .2 },
      policy: { kind: 'synthetic', maxAgeS: 1, maxClockOffsetS: .1, maxSpeedMps: 20, maxAccuracyM: 2, maxJumpM: 80 },
      participants: vehicles.map(vehicle => ({ id: vehicle,
        sources: Object.fromEntries(channels.map(channel => [channel, 'simulated-' + vehicle])),
      })),
      sessionId, runId: id, distanceM: horizontalDistance,
    },
  });
}
function localRuntime(id, settings) {
  const endpoints = settings.terminals.map(() => terminalRuntime(id));
  const primary = endpoints[0];
  const all = (method, args) => endpoints.map(endpoint => endpoint[method](...args)).every(Boolean);
  return {
    get state() { return primary.state; },
    get events() { return primary.events; },
    ingest: (...args) => all('ingest', args),
    approve: (...args) => all('approve', args),
    tick: (...args) => all('tick', args),
    suppress: (...args) => endpoints.forEach(endpoint => endpoint.suppress(...args)),
    evaluate: (...args) => primary.evaluate(...args),
    schedule: (...args) => primary.schedule(...args),
    drain: (...args) => primary.drain(...args),
  };
}
const session = createMergeSession(config(), localRuntime, () => connected() && visible() && noFault());

const seconds = value => value == null ? '—' : value.toFixed(2) + ' s';

function pose(id) {
  const elapsedS = started === null ? 0 : clock - started;
  if (id !== session.settings.waiting) return { stationM: elapsedS * syntheticSpeed, speed: syntheticSpeed };
  const startM = targets.get(id).stationM - 40;
  const motionS = released === null ? 0 : Math.max(0, clock - released);
  if (released === null || !launchPlan) return { stationM: startM, speed: 0 };
  const sample = profileAtTime(launchPlan, motionS);
  return sample ? { stationM: sample.stationM, speed: sample.speedMps }
    : { stationM: launchPlan.lengthM, speed: 0 };
}

function ingest() {
  const fault = el('fault').value;
  if (!connected() || fault === 'stale') return;
  for (const id of vehicles) {
    const { stationM, speed } = pose(id);
    const bounded = Math.min(stationM, routes.get(id).lengthM - 0.01);
    const samplePose = alongRoute(routes.get(id), bounded);
    const activeFault = id === session.settings.adjusted ? fault : '';
    const heading = (samplePose.headingDeg + (activeFault === 'projection' ? 180 : 0)) % 360;
    const input = activeFault === 'off-route' ? offsetPosition(samplePose.position, heading, 0, 20) : samplePose.position;
    const { raw, corrected } = correctedFix(input, heading, session.settings.geometry[id]);
    const sample = value => ({ sourceId: 'simulated-' + id, value, acquiredAtS: clock, sentAtS: clock,
      receivedAtS: clock, clockOffsetS: activeFault === 'clock' ? 2 : 0 });
    const signals = { position: sample(corrected), speed: sample(activeFault === 'missing' ? null : speed),
      heading: sample(heading), accuracy: sample(activeFault === 'accuracy' ? 30 : .2) };
    const frame = { participantId: id, runId, sessionId, signals };
    records.append(runId, 'RAW', { ...frame, raw, corrected });
    if (!session.ingest(frame, clock)) return;
    readings.set(id, { raw, corrected, heading, speed, stationM: bounded });
  }
}

function evaluate(id, method = el('method').value) {
  if (trackers.get(id)?.record(id)) return null;
  const waiting = id === session.settings.waiting && released === null;
  return session.evaluate(id, targets.get(id), {
    state: waiting ? 'awaiting-start' : readings.get(id)?.speed === 0 ? 'stopped' : 'running',
    method, automaticMethod: 'C', cTransition: transition, profile: plans.get(id), profileRoute: routes.get(id),
  }, clock, connected(), visible());
}
const etaSeconds = value => value?.selected?.seconds ?? null;

function prepareDeparture() {
  const waiting = session.settings.waiting;
  if (!waiting) return;
  const peer = vehicles.find(id => id !== waiting);
  const peerEtaS = etaSeconds(evaluate(peer));
  const targetM = targets.get(waiting).stationM;
  const startM = pose(waiting).stationM;
  const plan = sectorEnabled ? plans.get(waiting) : buildProfile({
    initialMps: syntheticSpeed, lengthM: routes.get(waiting).lengthM,
    limits: { accelMps2: 2, decelMps2: 2 },
    sectors: [{id:'baseline',mode:'Constant',startM:0,endM:targetM}]
  });
  const travel = profileEta(plan, startM, targetM, { measuredMps: 0, transition });
  launchPlan = motionPlan(plan, startM);
  const due = departureAt({ peerArrivalS: peerEtaS === null ? null : clock + peerEtaS,
    waitingTravelS: travel.seconds, goalGapS: session.settings.goalGapS,
    waitingIsAdjusted: waiting === session.settings.adjusted });
  if (!launchPlan || !cueReady() || readings.get(waiting)?.speed !== 0 ||
      due === null || due < clock - 1e-6 ||
      !session.reserve({ id: 'departure', dueAtS: Math.max(clock,due) }, clock, connected(), visible())) {
    session.externalFault(clock,'notification');
    el('error').textContent = en() ? 'No valid departure window. Check plan and GAP.' : '発車予約不可。速度計画・目標GAP・通知設定を確認してください。';
    return;
  }
  plannedDeparture = Math.max(clock,due);
  launchForecast = { waiting, peerEtaS, travelS: travel.seconds, delayS: plannedDeparture-clock };
  records.append(runId,'EVENT',{kind:'departure-reserved',atS:clock,dueAtS:plannedDeparture,...launchForecast});
}

function collectPassages() {
  if (!session.tick(clock, connected(), visible())) return;
  const passages = {};
  for (const id of vehicles) {
    const tracker = trackers.get(id);
    const current = project(routes.get(id), readings.get(id).corrected, projectionPolicy, { headingDeg: readings.get(id).heading });
    passages[id] = tracker.observe({ runId, participantId: id, timeS: clock, projection: current, normal: true });
  }
  endPassages = Object.fromEntries(Object.entries(passages).filter(([, info]) => info));
  if (session.complete(clock, controller, connected(), visible(), passages)) {
    const { adjusted, reference, goalGapS, referenceMps } = session.settings;
    channelOutputs.cancel();
    const actual = mergeGap(passages[adjusted].timeS, passages[reference].timeS, referenceMps);
    departureMessage = `実績 ${seconds(actual.timeS)} / ${actual.distanceM.toFixed(2)} m · 目標偏差 ${seconds(actual.timeS - goalGapS)}`;
  }
}

function pushRecord() {
  const events = session.events;
  for (const event of events.slice(recordedEvents)) if (event.runId) records.append(event.runId, 'EVENT', event);
  recordedEvents = events.length;
  if ((session.state === 'COMPLETE' || session.state === 'ABORT') && finalizedRunId !== runId) {
    finalizedRunId = runId;
    const { adjusted, reference, referenceMps, goalGapS } = session.settings;
    const arrivals = Object.fromEntries(vehicles.map(id => [id, endPassages[id]?.timeS ?? null]));
    const actual = mergeGap(arrivals[adjusted], arrivals[reference], referenceMps);
    if (session.state === 'ABORT') channelOutputs.cancel();
    for (const event of session.qualityEvents) records.append(runId, 'EVENT', { kind: 'quality', ...event });
    records.finish(runId, { state: session.state, startedAtS: recordedStart, endedAtS: clock,
      abortedAtS: session.state === 'ABORT' ? clock : null, reason: events.at(-1)?.reason,
      arrivals, actual, targetErrorS: actual ? actual.timeS - goalGapS : null });
  }
}

const faultLabels = {
  disconnected: '疑似通信の切断', stale: 'データの鮮度超過', accuracy: '測位精度の異常',
  missing: '入力の欠損', clock: '時計ずれ', 'off-route': '経路からの逸脱',
  'projection-invalid': '経路上の位置を特定できません', notification: '通知の異常',
  hidden: '画面が非表示', 'manual-abort': '中断操作',
};

function renderDriver({ state, terminal, instruction, reason, delta, eta, countdown }) {
  const action = state === 'ABORT' ? 'ABORT' : instruction || 'WAIT';
  const car = terminal?.vehicle;
  const adjusted = car && car === session.settings.adjusted;
  const role = car === 'main' ? (en() ? 'Main' : '本線車') : car === 'merge' ? (en() ? 'Merge' : '合流車') : 'SETUP';
  const put = (id, value) => { if (el(id).textContent !== value) el(id).textContent = value; };
  el('driver-hmi').dataset.state = state;
  el('driver-display').dataset.action = action;
  el('driver-role').dataset.vehicle = car ?? '';
  put('driver-state', state);
  put('driver-role', [role, car && terminal.role, adjusted && (en() ? 'Adjusted' : '調整対象')].filter(Boolean).join(' · '));
  put('driver-action', action);
  put('driver-arrow', { 'SPEED UP': '↑', 'SLOW DOWN': '↓', KEEP: '→', WAIT: '—', ABORT: '!' }[action]);
  // ETA error is positive for a late arrival. Express it from this driver's side.
  const gapError = state === 'RUNNING' && car && Number.isFinite(delta) ? (adjusted ? delta : -delta) : null;
  const gauge = el('driver-gauge');
  const bandS = session.settings.gapGaugeBandS;
  gauge.style.setProperty('--band-half', (50 * bandS / gapGaugeLimitS) + '%');
  put('driver-gauge-band', '±' + bandS.toFixed(1) + ' s');
  gauge.dataset.zone = gapError === null ? 'unavailable' : Math.abs(gapError) <= bandS ? 'target' : gapError < 0 ? 'early' : 'late';
  const marker = el('driver-gauge-marker');
  marker.hidden = gapError === null;
  gauge.dataset.available = String(gapError !== null);
  if (gapError !== null) marker.style.top = (50 + 50 * Math.max(-1, Math.min(1, gapError / gapGaugeLimitS))) + '%';
  else marker.style.removeProperty('top');
  const direction = gapError > 0 ? (en() ? ' late' : ' 遅い') :
    gapError < 0 ? (en() ? ' early' : ' 早い') : '';
  put('driver-gap', state === 'ABORT' ? 'INVALID' : gapError === null ? '—' :
    (gapError > 0 ? '+' : '') + seconds(gapError) + direction);
  put('driver-eta-label', car ? role + ' ETA' : 'ETA');
  put('driver-eta', state === 'ABORT' ? 'INVALID' : seconds(eta));
  el('driver-reason').hidden = state !== 'ABORT';
  put('driver-reason', state === 'ABORT' ? (en() ? reason : faultLabels[reason] ?? reason) : '');
  el('driver-countdown').hidden = countdown === null;
  put('driver-seconds', countdown === null ? '' : seconds(countdown));
}

el('driver-details').onclick = () => {
  const open = document.body.classList.toggle('driver-details-open');
  el('driver-details').setAttribute('aria-expanded', String(open));
};

function render() {
  if (['ARMED', 'RUNNING'].includes(session.state)) session.tick(clock, connected(), visible());
  const state = session.state;
  if(state==='ABORT' && plannedDeparture!==null){
    if(released===null)records.append(runId,'EVENT',{kind:'departure-cancelled',atS:clock,dueAtS:plannedDeparture});
    plannedDeparture=null;
    channelOutputs.cancel();
  }
  const terminal = session.settings.terminals.find(t => t.id === actor());
  el('state').value = state;
  el('state').dataset.state = state;
  el('settings').disabled = state !== 'SETUP';
  el('route-settings').disabled = state !== 'SETUP';
  el('prepare').disabled = state !== 'SETUP' || actor() !== controller;
  el('arm').disabled = state !== 'READY' || !cueReady() || !connected() || !noFault() || actor() !== controller;
  el('start').disabled = state !== 'ARMED' || actor() !== controller;
  el('abort').disabled = !['ARMED', 'RUNNING'].includes(state);
  el('driver-abort').disabled = el('abort').disabled;
  el('reset').disabled = !['ABORT', 'COMPLETE'].includes(state) || !connected() || !noFault() || actor() !== controller;
  el('test-output').disabled = !['SETUP', 'READY'].includes(state);
  el('run-identity').textContent = `Session ${sessionId} · Run ${state === 'SETUP' ? '—' : runId} · ${terminal?.role ?? '—'}`;
  const ja = {SETUP:'設定を確認して「準備」を押してください。', READY:'設定と疑似通信を確認し、合成試験を承認してください。',
    ARMED:'承認済み。開始操作を待っています。', RUNNING:'疑似走行中', ABORT:'異常停止。原因解消後にリセットと再承認が必要です。',
    COMPLETE:'両車の基準点通過を記録しました。'};
  const english = {SETUP:'Review settings and prepare.', READY:'Check the simulated link and approve.',
    ARMED:'Approved. Waiting for start.', RUNNING:'Simulating vehicles.', ABORT:'Aborted. Clear the cause, reset and approve again.',
    COMPLETE:'Both reference-point passages recorded.'};
  el('status').textContent = (en() ? english : ja)[state] + (state === 'ABORT' ? ' INVALID / ' + session.events.at(-1)?.reason : '');
  const comparisons = new Map(vehicles.map(id => [id, state === 'RUNNING' ? evaluate(id) : null]));
  const selected = id => etaSeconds(comparisons.get(id));
  const gap = mergeGap(selected(session.settings.adjusted), selected(session.settings.reference), session.settings.referenceMps);
  const text = value => state === 'ABORT' ? 'INVALID' : seconds(value);
  el('main-eta').textContent = text(selected('main'));
  el('merge-eta').textContent = text(selected('merge'));
  el('gap').textContent = gap ? `${seconds(gap.timeS)} / ${gap.distanceM.toFixed(2)} m` : state === 'ABORT' ? 'INVALID' : '—';
  el('gap-target').textContent = (en() ? 'Target: ' : '目標：') + seconds(session.settings.goalGapS);
  const delta = gap ? gap.timeS - session.settings.goalGapS : null;
  el('gap-error').textContent = (en() ? 'Prediction error: ' : '予測偏差：') + text(delta);
  el('predictions').textContent = vehicles.map(id => {
    const values = comparisons.get(id);
    return id + ' ' + ['A', 'B', 'C'].map(method => method + ': ' + text(values?.[method]?.seconds)).join(' / ');
  }).join(' · ');
  el('instruction').textContent = state === 'RUNNING' && terminal?.vehicle === session.settings.adjusted && delta !== null ?
    Math.abs(delta) <= session.settings.gapGaugeBandS ? 'KEEP' : delta > 0 ? 'SPEED UP' : 'SLOW DOWN' : '';
  el('vehicle-states').textContent = vehicles.map(id => id + ': ' + (endPassages[id] ? 'PASSED' :
    state !== 'RUNNING' ? '—' : id === session.settings.waiting && released === null ? 'WAITING' :
      readings.get(id)?.speed === 0 ? 'STOPPED' : 'MOVING')).join(' · ');
  const info=el('departure-plan');
  info.hidden=!(state==='READY' && session.settings.waiting && !hasCue()) &&
    !(state==='RUNNING' && launchForecast && actor()===controller);
  info.textContent=info.hidden ? '' : state==='READY' ?
    (en()?'Select at least one cue channel.':'発車待ちは通知を1つ以上選択してください。') :
    [launchForecast.waiting==='main'?(en()?'Main':'本線車'):(en()?'Merge':'合流車'),
      (en()?'Peer ETA ':'相手ETA ')+seconds(launchForecast.peerEtaS),
      (en()?'Travel ':'発車後所要 ')+seconds(launchForecast.travelS),
      (en()?'Cue at T+':'通知予定 T+')+seconds(launchForecast.delayS)].join(' · ');
  el('notice').textContent = state === 'ABORT' ? '' : (state === 'RUNNING' && plannedDeparture !== null && released === null && outputOptions().screen
    ? (en() ? 'Simulated departure in ' : '模擬発車まで ') + seconds(Math.max(0, plannedDeparture - clock)) : departureMessage);
  const demo = el('demo-clock');
  demo.hidden = !(session.settings.waiting && outputOptions().screen && (actor()===controller || terminal?.vehicle===session.settings.waiting) &&
    (state==='ARMED' || (state==='RUNNING' && plannedDeparture!==null)));
  if(!demo.hidden){
    demo.firstElementChild.textContent = '合成試験 ｜ '+(session.settings.waiting==='merge'?'合流車':'本線車')+(released===null?' ・ 模擬発車まで':'');
    el('demo-time').textContent=state==='ARMED'?'開始待ち':released!==null?'通知済み':Math.ceil(Math.max(0,plannedDeparture-clock)*10)/10+' 秒';
  }
  const countdown = state === 'RUNNING' && plannedDeparture !== null && released === null &&
    terminal?.vehicle === session.settings.waiting && outputOptions().screen ? Math.max(0, plannedDeparture - clock) : null;
  renderDriver({ state, terminal, instruction: el('instruction').textContent, reason: session.events.at(-1)?.reason ?? '',
    delta, eta: terminal?.vehicle ? selected(terminal.vehicle) : null, countdown });
  const checks = [
    ['Link', connected()], ['Input', noFault()],
    ...channelOutputs.checklist().map(item => [item.name, item.enabled ? item.supported && item.checked : null]),
  ];
  el('checklist').replaceChildren(...checks.map(([name, ok]) => {
    const row = document.createElement('li');
    row.textContent = name + ': ' + (ok === null ? 'OFF' : ok ? 'OK' : 'CHECK');
    return row;
  }));
  el('events').replaceChildren(...session.events.map(event => {
    const row = document.createElement('li');
    row.textContent = `${event.state} · ${event.reason} · ${event.runId ?? '—'}`;
    return row;
  }));
  if (state === 'RUNNING') records.append(runId, 'CALC', { atS: clock, forecasts: Object.fromEntries(comparisons),
    forecastDepartureAtS: plannedDeparture, gap, errorS: delta });
  pushRecord();
  workspace.draw(state === 'SETUP' ? new Map() : readings, state === 'SETUP' ? null : plans.get(workspace.vehicle()),
    Math.max(0, clock - (started ?? clock)), state === 'SETUP' ? el('adjusted').value : session.settings.adjusted);
}

el('version').textContent = 'GOAL 03 開発版 · ' + revision;
el('prepare').onclick = () => {
  try {
    el('error').textContent = '';
    const chosenSession = el('session-id').value.trim();
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(chosenSession)) throw new TypeError('Invalid Session ID');
    if (!el('gap-gauge-band').reportValidity()) return;
    const snapshot = workspace.snapshot();
    if (!session.configure(config(), actor())) return;
    if (session.settings.waiting && snapshot.get(session.settings.waiting).targetM < 40) {
      throw new TypeError('Synthetic waiting trajectory needs 40 m before the reference point');
    }
    for (const [id, { route, plan, targetM }] of snapshot) {
      routes.set(id, route);
      plans.set(id, plan);
      targets.set(id, { route, stationM: targetM });
    }
    sessionId = chosenSession;
    sectorEnabled = el('sectors-enabled').checked;
    runId = runPrefix + '-' + ++runNumber;
    launchPlan = launchForecast = null;
    started = released = plannedDeparture = recordedStart = null;
    endPassages = {};
    departureMessage = '';
    trackers = new Map(vehicles.map(id => [id, createPassageTracker({ runId, target: targets.get(id), maxIntervalS: .5 })]));
    readings = new Map();
    if (session.prepare(runId, clock, actor())) {
      records.create(sessionId, runId, { settings: session.settings, sectorsEnabled: sectorEnabled,
        routes: Object.fromEntries([...routes].map(([id, route]) => [id, route.points])),
        planned: Object.fromEntries(plans) });
      ingest();
    }
  } catch (error) { el('error').textContent = error.message; }
  render();
};
el('arm').onclick = () => {
  if (noFault() && cueReady()) session.arm(clock, actor(), { confirmed: true, connected: connected(), visible: visible() });
  render();
};
el('start').onclick = () => {
  if (session.start(clock, actor(), connected(), visible())) { started = recordedStart = clock; prepareDeparture(); }
  render();
};
el('abort').onclick = el('driver-abort').onclick = () => { session.abort(clock, actor()); render(); };
el('reset').onclick = () => {
  if (session.reset(clock, actor())) {
    departureMessage = '';
    channelOutputs.clearChecks();
  }
  render();
};
el('link').onchange = () => { if (!connected()) session.tick(clock, false, visible()); render(); };
el('terminal').onchange = render;
el('adjusted').onchange = render;
el('fault').onchange = () => {
  if (el('fault').value === 'notification') session.externalFault(clock, 'notification');
  render();
};
el('test-output').onclick = async () => {
  const good = await channelOutputs.test();
  el('error').textContent = good ? '' : en() ? 'Notification preflight failed.' : '通知の動作確認に失敗しました。';
  render();
};
for (const id of ['screen', 'sound', 'vibration']) el(id + '-channel').onchange = () => { channelOutputs.clearChecks(); render(); };
document.addEventListener('visibilitychange', () => {
  if (!visible()) { channelOutputs.clearChecks(); session.tick(clock, connected(), false); }
  render();
});
el('locate').onclick = () => {
  const id = workspace.vehicle();
  const fix = readings.get(id)?.corrected ?? alongRoute(routes.get(id), 0).position;
  el('location').textContent = fix.lat.toFixed(6) + ', ' + fix.lng.toFixed(6);
};
el('download-records').onclick = () => download('merge-records.json', 'application/json', JSON.stringify(records.snapshot(), null, 2));
const storeFields = () => [...el('settings').querySelectorAll('input[id], select[id]')];
el('save-settings').onclick = () => {
  try {
    const fields = Object.fromEntries(storeFields().map(input =>
      [input.id, input.type === 'checkbox' ? input.checked : input.value]));
    localStorage.setItem('merge-simulation-settings-v2', JSON.stringify({ fields, routes: workspace.persist() }));
  } catch (error) { el('error').textContent = error.message; }
};
el('restore-settings').onclick = () => {
  if (session.state !== 'SETUP') return;
  try {
    const saved = JSON.parse(localStorage.getItem('merge-simulation-settings-v2') ?? '{}');
    if (saved.routes) workspace.restore(saved.routes);
    for (const input of storeFields()) {
      const value = saved.fields?.[input.id];
      if (input.type === 'checkbox' && typeof value === 'boolean') input.checked = value;
      if (input.type !== 'checkbox' && typeof value === 'string') input.value = value;
    }
    channelOutputs.clearChecks();
  } catch (error) { el('error').textContent = error.message; }
  render();
};
const textNodes = [...document.querySelectorAll('[data-en]')].map(node => [node, node.textContent]);
el('lang').onchange = () => {
  document.documentElement.lang = en() ? 'en' : 'ja';
  for (const [node, ja] of textNodes) node.textContent = en() ? node.dataset.en : ja;
  render();
};
const theme = () => { document.documentElement.dataset.theme = el('theme').value === 'auto' ?
  (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : el('theme').value; };
el('theme').onchange = theme;
matchMedia('(prefers-color-scheme: light)').addEventListener('change', theme);
theme();
setInterval(() => {
  clock = Math.round((clock + .2) * 5) / 5;
  if (!['READY', 'ARMED', 'RUNNING'].includes(session.state)) return;
  ingest();
  if (session.state === 'RUNNING') {
    if (session.notices(clock, connected(), visible()).includes('departure')) {
      const stopped = readings.get(session.settings.waiting)?.speed === 0;
      const delivered = stopped && noFault() && cueReady() && released===null &&
        plannedDeparture!==null && channelOutputs.deliver();
      records.append(runId, 'EVENT', { kind: 'timing-cue', participantId: session.settings.waiting,
        scheduledAtS: plannedDeparture, apiCallAtS: delivered ? clock : null, physicalOutputAtS: null, channels: outputOptions(), accepted: delivered });
      if (!delivered) session.externalFault(clock, 'notification');
      else {
        released = clock;
        if (outputOptions().screen) departureMessage = en() ? 'Simulated timing cue' : '発車の目安（模擬）';
      }
    }
    collectPassages();
  } else if (session.state === 'ARMED') {
    session.tick(clock, connected(), visible());
  }
  render();
}, 200);
render();
