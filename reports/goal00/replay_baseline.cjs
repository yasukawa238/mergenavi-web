const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');
const { test } = require('node:test');

const feature = '2847408d36ac61eadff81337df4e0f00818aa5ce';
const main = '984eab05c7afedd698a4991ab5b74d302caab7c3';
const phase = '3927d785c2b82f03b647f0f08a65f6fa8c0fc451';
const read = (ref, file) => execFileSync('git', ['show', ref + ':' + file], { encoding: 'utf8' });
const source = read(phase, 'app.js');
const prediction = read(feature, 'departure-prediction.js');
const fields = {
  testMode: { checked: true },
  testMainSpeed: { value: '36' },
  testMainRemaining: { value: '100' },
  targetGapM: { value: '20' },
  mergeReferenceSpeed: { value: '36' },
  targetPosition: { value: 'front' },
  controlRole: { value: 'main' },
};
const context = vm.createContext({ fields }, { codeGeneration: { strings: false, wasm: false } });

function extract(name) {
  const lines = source.split('\n');
  const start = lines.findIndex(line => line.startsWith('function ' + name + '('));
  assert.ok(start >= 0, name);
  if (lines[start].endsWith('}')) return lines[start];
  const end = lines.findIndex((line, index) => index > start && line === '}');
  assert.ok(end > start, name);
  return lines.slice(start, end + 1).join('\n');
}

const baselineFunctions = [
  'getConfiguredTestRemaining', 'getTestValues', 'calcForRole', 'toXY',
  'projectPointToRoute', 'targetGapSeconds', 'currentControlGap', 'refreshDashboard',
  'randomSession', 'sanitizeSession', 'targetGapText',
];
vm.runInContext(`
  const $ = id => fields[id];
  const indoorSim = { initialized: false };
  const routes = { main: [{lat: 0, lng: 0}, {lat: 0, lng: 0.002}] };
  const mergePoint = routes.main[1];
  const telemetry = { main: { eta: 10 }, merge: { eta: 12 } };
  const renderVehicle = () => {};
  const updateVehicleMapMarker = () => {};
  ${baselineFunctions.map(extract).join('\n')}
`, context);
vm.runInContext(prediction.replace(/^export /gm, ''), context);
const evaluate = code => vm.runInContext(code, context, { timeout: 1000 });

test('B01 source parity and ES module syntax', () => {
  for (const file of ['index.html', 'app.js', 'style.css', 'supabase-config.js']) {
    assert.equal(read(main, file), read(phase, file), file);
  }
  for (const [ref, files] of [
    [phase, ['app.js', 'supabase-config.js']],
    [feature, ['app.js', 'departure-prediction.js']],
  ]) {
    for (const file of files) {
      execFileSync(process.execPath, ['--input-type=module', '--check'], { input: read(ref, file) });
    }
  }
});

test('B02 indoor ETA 100m at 36km/h = 10s, zero speed unavailable', () => {
  assert.equal(evaluate("calcForRole('main', null, null).eta"), 10);
  fields.testMainSpeed.value = '0';
  assert.equal(evaluate("calcForRole('main', null, null).eta"), null);
});

test('B03 route projection and ETA with synthetic equatorial coordinates', () => {
  fields.testMode.checked = false;
  const actual = evaluate("calcForRole('main', {lat: 0, lng: 0.001}, 10).eta");
  assert.equal(actual.toFixed(4), '11.1195');
  assert.equal(evaluate("calcForRole('main', {lat: 0, lng: 0.001}, 0).eta"), null);
});

test('B04 GAP polarity, target sign and HMI selection', () => {
  assert.equal(evaluate('currentControlGap({eta: 10}, {eta: 12})'), -2);
  assert.equal(evaluate('targetGapSeconds()'), -2);
  fields.instruction = {};
  fields.delta = {};
  fields.tolerance = { value: '0.5' };
  for (const [position, role, expected] of [
    ['front', 'main', 'KEEP'], ['same', 'main', 'SLOW DOWN'], ['same', 'merge', 'SPEED UP'],
  ]) {
    fields.targetPosition.value = position;
    fields.controlRole.value = role;
    evaluate('refreshDashboard()');
    assert.match(fields.instruction.innerHTML, new RegExp(expected));
  }
  evaluate('telemetry.merge = null; refreshDashboard()');
  assert.match(fields.instruction.innerHTML, /WAIT/);
});

test('B05 generated session format and sanitation', () => {
  assert.match(evaluate('randomSession()'), /^MN[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(evaluate("sanitizeSession('a b!*_-2')"), 'AB_-2');
});

test('F01 profile traversal and invalid profile rejection', () => {
  assert.equal(evaluate("profileTravelTime(parseSpeedProfile('0,36\\n100,36'), 0, 100)"), 10);
  assert.equal(evaluate("profileTravelTime(parseSpeedProfile('0,0\\n100,36'), 0, 100)"), 20);
  assert.throws(() => evaluate("parseSpeedProfile('0,0\\n100,0')"), /0 km/);
  assert.throws(() => evaluate("parseSpeedProfile('0,36\\n0,36')"), /昇順/);
});

test('F02 motion estimate, insufficient samples and correction fallback', () => {
  assert.equal(evaluate('estimateMotion([])'), null);
  assert.equal(evaluate('estimateMotion([{timestamp:0,speed:0},{timestamp:500,speed:1},{timestamp:1000,speed:2}]).acceleration'), 2);
  assert.equal(evaluate("predictMovingArrival(parseSpeedProfile('0,36\\n100,36'), 0, 100, 10, {acceleration:-20,jerk:0}).correction"), null);
});

test('F03 stable countdown, signal, missed window and no valid schedule', () => {
  assert.equal(evaluate('departureTime(20000, 2, 10)'), 12000);
  assert.equal(evaluate('updateDepartureSchedule(null, 12000, 10000).status'), 'countdown');
  assert.equal(evaluate('updateDepartureSchedule({anchor:12000,since:10000}, 12000, 12000).status'), 'signal');
  assert.equal(evaluate('updateDepartureSchedule({anchor:12000,since:10000}, 12000, 13000).status'), 'missed');
  assert.equal(evaluate('updateDepartureSchedule(null, NaN, 12000).status'), 'unavailable');
});
