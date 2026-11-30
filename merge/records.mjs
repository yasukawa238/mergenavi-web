const sections = ['RAW', 'CALC', 'EVENT'];

export function createRecords() {
  const runs = new Map();
  return Object.freeze({
    create(sessionId, runId, plan) {
      if (runs.has(runId)) throw new TypeError('Duplicate Run ID');
      runs.set(runId, { sessionId, runId, plan: structuredClone(plan), RAW: [], CALC: [], EVENT: [], SUMMARY: null });
    },
    append(runId, section, item) {
      const run = runs.get(runId);
      if (!run || run.SUMMARY || !sections.includes(section)) return false;
      run[section].push(structuredClone(item));
      return true;
    },
    finish(runId, item) {
      const run = runs.get(runId);
      if (!run || run.SUMMARY || !['COMPLETE', 'ABORT'].includes(item.state)) return false;
      const arrivals = item.arrivals ?? {};
      const actual = item.state === 'COMPLETE' && ['main', 'merge'].every(id => Number.isFinite(arrivals[id]))
        && Number.isFinite(item.actual?.timeS) && Number.isFinite(item.actual?.distanceM) ? item.actual : null;
      run.SUMMARY = structuredClone({
        ...item, actual, result: actual ? 'complete' : item.state === 'ABORT' ? 'aborted' : 'incomplete',
      });
      return true;
    },
    snapshot: () => structuredClone([...runs.values()]),
  });
}
