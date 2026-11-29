import { calculateEta } from './eta.mjs';
import { createQualityMonitor } from './quality.mjs';
import { checkBindings, project } from './route.mjs';

export function createCommonRuntime({ quality, routes, projectionPolicy, flags = {} }) {
  const monitor = createQualityMonitor(quality);
  const routeByParticipant = new Map(routes);
  const routing = new Map();
  const positionHints = new Map();
  const policy = Object.freeze({ ...projectionPolicy });
  const sectorEnabled = flags.sectors === true;
  const status = (nowS, connected) => ({ nowS, connected, routing });

  return Object.freeze({
    get state() { return monitor.state; },
    get events() { return monitor.events; },
    cyclesS: monitor.cyclesS,
    ingest(frame, nowS) {
      if (!monitor.ingest(frame, nowS)) return false;
      const { participantId, signals } = frame;
      const route = routeByParticipant.get(participantId);
      const location = monitor.sample(participantId, 'position');
      if (!route || !location || (!signals?.position && !signals?.heading)) return true;
      const previousStationM = positionHints.get(participantId);
      const projection = project(route, location.value, policy, {
        headingDeg: monitor.sample(participantId, 'heading')?.value,
        previousStationM,
      });
      if (projection.status === 'valid') positionHints.set(participantId, projection.stationM);
      routing.set(participantId, projection);
      return true;
    },
    suppress(nowS, reason) { return monitor.suppress(nowS, reason); },
    tick(nowS, connected) { return monitor.check(status(nowS, connected)); },
    reset(nowS, connected) { return monitor.reset(status(nowS, connected)); },
    approve(nowS, connected, confirmed) { return monitor.approve(status(nowS, connected), confirmed); },
    schedule(notice, nowS, connected) { return monitor.schedule(notice, status(nowS, connected)); },
    drain(nowS, connected) { return monitor.drain(status(nowS, connected)); },
    evaluate(participantId, target, config, nowS, connected) {
      const qualityValid = monitor.check(status(nowS, connected));
      const route = routeByParticipant.get(participantId);
      const stationM = routing.get(participantId)?.stationM;
      const profileMatches = !sectorEnabled || config.profileRoute === route && config.profile?.lengthM === route?.lengthM;
      return calculateEta({ ...config, stationM, targetM: target?.stationM,
        speedMps: monitor.sample(participantId, 'speed')?.value, sectorEnabled,
        qualityValid: Boolean(qualityValid && route && target && profileMatches &&
          !checkBindings(route, [], [target]).length) });
    },
  });
}
