import { nonnegative } from '../common/telemetry.mjs';
import { mergeSettings } from './settings.mjs';

// The owner supplies one local quality runtime per run. This controller only exposes simulation.
export function createMergeSession(initialSettings, makeRuntime, canReset = () => true) {
  let settings = mergeSettings(initialSettings);
  let state = 'SETUP';
  let run = null;
  const usedRunIds = new Set();
  const events = [];
  const locked = () => state === 'ARMED' || state === 'RUNNING';
  const owner = () => settings.terminals.find(terminal => terminal.role === 'SETUP') ??
    settings.terminals.find(terminal => terminal.role === 'MASTER');
  const inControl = id => id === owner().id;
  const hasTerminal = id => settings.terminals.some(terminal => terminal.id === id);
  function transition(next, nowS, reason) {
    const event = Object.freeze({ state: next, atS: nowS, reason, runId: run?.id ?? null });
    state = next;
    events.push(event);
    return true;
  }
  const abort = (nowS, reason) => {
    if (reason === 'quality') reason = run?.runtime.events.at(-1)?.reason ?? 'quality';
    else run?.runtime.suppress(nowS, reason);
    return transition('ABORT', nowS, reason);
  };
  function healthy(nowS, connected, visible) {
    if (!locked()) return false;
    if (visible !== true || connected !== true) {
      abort(nowS, visible !== true ? 'hidden' : 'disconnected');
      return false;
    }
    if (!run.runtime.tick(nowS, true)) {
      abort(nowS, 'quality');
      return false;
    }
    return true;
  }
  return Object.freeze({
    get state() { return state; },
    get settings() { return settings; },
    get events() { return [...events]; },
    get qualityEvents() { return run?.runtime.events ?? []; },
    configure(next, actor) {
      if (!inControl(actor) || !['SETUP', 'READY'].includes(state)) return false;
      settings = mergeSettings(next);
      state = 'SETUP';
      return true;
    },
    prepare(id, nowS, actor) {
      if (state !== 'SETUP' || !inControl(actor) || !nonnegative(nowS) ||
          typeof id !== 'string' || !id || usedRunIds.has(id)) return false;
      const runtime = makeRuntime(id, settings);
      run = { id, runtime };
      usedRunIds.add(id);
      return transition('READY', nowS, 'prepared');
    },
    ingest(frame, nowS) {
      if (!run || !['READY', 'ARMED', 'RUNNING'].includes(state) || frame.runId !== run.id) return false;
      if (run.runtime.ingest(frame, nowS)) return true;
      if (locked() || run.runtime.state === 'latched') abort(nowS, 'quality');
      return false;
    },
    arm(nowS, actor, { confirmed, connected, visible }) {
      if (state !== 'READY' || !inControl(actor) || !nonnegative(nowS) || connected !== true || visible !== true) return false;
      if (!run.runtime.approve(nowS, connected, confirmed)) {
        if (run.runtime.state === 'latched') abort(nowS, 'quality');
        return false;
      }
      return transition('ARMED', nowS, 'explicit-approval');
    },
    start(nowS, actor, connected, visible) {
      if (state !== 'ARMED' || !inControl(actor) || !healthy(nowS, connected, visible)) return false;
      return transition('RUNNING', nowS, 'manual-start');
    },
    tick(nowS, connected, visible) { return healthy(nowS, connected, visible); },
    evaluate(participant, target, config, nowS, connected, visible) {
      if (state !== 'RUNNING' || !healthy(nowS, connected, visible)) return null;
      return run.runtime.evaluate(participant, target, config, nowS, connected);
    },
    reserve(notice, nowS, connected, visible) {
      if (state !== 'RUNNING' || !healthy(nowS, connected, visible)) return false;
      return run.runtime.schedule(notice, nowS, true);
    },
    notices(nowS, connected, visible) {
      if (state !== 'RUNNING' || !healthy(nowS, connected, visible)) return [];
      return run.runtime.drain(nowS, true);
    },
    externalFault(nowS, reason) {
      return locked() && ['notification', 'missing', 'disconnected', 'hidden'].includes(reason) && abort(nowS, reason);
    },
    abort(nowS, actor) { return locked() && hasTerminal(actor) && abort(nowS, 'manual-abort'); },
    complete(nowS, actor, connected, visible, passages) {
      if (state !== 'RUNNING' || !inControl(actor) || !healthy(nowS, connected, visible) ||
          !['main', 'merge'].every(vehicle => passages?.[vehicle]?.runId === run.id &&
            passages[vehicle].participantId === vehicle && nonnegative(passages[vehicle].timeS) &&
            passages[vehicle].timeS <= nowS)) return false;
      run.runtime.suppress(nowS, 'run-complete');
      return transition('COMPLETE', nowS, 'confirmed-passages');
    },
    reset(nowS, actor) {
      if (!['ABORT', 'COMPLETE'].includes(state) || !inControl(actor) || !nonnegative(nowS) || !canReset()) return false;
      run = null;
      return transition('SETUP', nowS, 'manual-reset');
    },
  });
}
