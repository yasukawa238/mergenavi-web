import { nonnegative } from './telemetry.mjs';
import { profileEta, profileMethodAt } from './profile.mjs';

const states = ['stopped', 'awaiting-start', 'running', 'passed', 'invalid'];
const methods = ['A', 'B', 'C'];
const result = (status, seconds = null, reason = null) => ({ status, seconds, reason });

// The baseline thresholds are v0.6.4 compatibility behavior only.
export function legacyEta(remainingM, speedMps, indoor = false) {
  return Number.isFinite(speedMps) && speedMps > (indoor ? .01 : .8) && (!indoor || Number.isFinite(remainingM))
    ? remainingM / speedMps : null;
}

export function calculateEta(input) {
  const { state, stationM, targetM, speedMps, profile, qualityValid, sectorEnabled,
    method = 'auto', automaticMethod, cTransition, stopRemainingS } = input;
  if (!states.includes(state) || !['auto', ...methods].includes(method)) throw new TypeError('Unknown ETA mode or state');
  if (qualityValid !== true || state === 'invalid') {
    const invalid = result('invalid', null, 'quality-or-state');
    return { state: 'invalid', selectedMethod: null, selected: invalid, A: invalid, B: invalid, C: invalid };
  }
  const methodSelected = sectorEnabled
    ? (method === 'auto' ? (profileMethodAt(profile, stationM, state === 'stopped') ?? automaticMethod) : method)
    : 'A';
  if (state === 'passed' || state === 'awaiting-start') {
    const status = result(state);
    return { state, selectedMethod: null, selected: status, A: status, B: status, C: status };
  }
  const remainingM = targetM - stationM;
  if (![stationM, targetM].every(nonnegative) || remainingM < 0) {
    const invalid = result('invalid', null, 'station');
    return { state: 'invalid', selectedMethod: null, selected: invalid, A: invalid, B: invalid, C: invalid };
  }
  const timeA = sectorEnabled ? (speedMps > 0 && Number.isFinite(speedMps) ? remainingM / speedMps : null)
    : legacyEta(remainingM, speedMps, input.indoor);
  const A = timeA === null || !Number.isFinite(timeA) ? result('indeterminate', null, 'zero-or-missing-speed')
    : result('valid', timeA);
  const B = sectorEnabled ? profileEta(profile, stationM, targetM) : result('disabled');
  const C = !sectorEnabled ? result('disabled') :
    speedMps == null ? result('indeterminate', null, 'missing-speed') :
      profileEta(profile, stationM, targetM, { measuredMps: speedMps, transition: cTransition, stopRemainingS });
  const choices = { A, B, C };
  return { state, ...choices, selectedMethod: methods.includes(methodSelected) ? methodSelected : null,
    selected: choices[methodSelected] ?? result('indeterminate', null, 'auto-method-unset') };
}

export function applyDelayCorrection(eta, options = {}) {
  const { enabled, elapsedS, maxAgeS } = options;
  const difference = { rawSeconds: eta.seconds, correctionS: null, correctedSeconds: null };
  if (eta.status !== 'valid' || !nonnegative(eta.seconds) || !enabled) return { ...difference, status: 'not-applied' };
  if (![elapsedS, maxAgeS].every(nonnegative) || elapsedS > maxAgeS || elapsedS > eta.seconds) {
    return { ...difference, status: 'expired-or-unavailable' };
  }
  return { ...difference, status: 'applied', correctionS: -elapsedS, correctedSeconds: eta.seconds - elapsedS };
}

export function calculateGap(adjusted, reference, options = {}) {
  if (adjusted?.status !== 'valid' || reference?.status !== 'valid' ||
      ![adjusted.seconds, reference.seconds].every(nonnegative)) return { seconds: null, distanceM: null };
  const seconds = adjusted.seconds - reference.seconds;
  const distanceM = options.distanceModel === 'reference-speed-candidate' &&
    nonnegative(options.referenceMps) && options.referenceMps > 0 ? seconds * options.referenceMps : null;
  return { seconds, distanceM: Number.isFinite(distanceM) ? distanceM : null };
}
