// Exercise optional browser outputs only after an explicit local preflight.
export function createOutputs(device, channels) {
  const checked = new Set();
  const enabled = channel => channels()[channel] === true;
  const names = ['screen', 'sound', 'vibration'];
  let generation = 0;
  const supported = channel => device[channel]?.supported === true;
  function cancel() {
    generation++;
    for (const channel of names) {
      try { device[channel]?.stop?.(); } catch { /* continue clearing remaining channels */ }
    }
  }
  const ready = () => names.every(name =>
    !enabled(name) || supported(name) && (name === 'screen' || checked.has(name)));
  return Object.freeze({
    checklist: () => names.map(name => ({ name, enabled: enabled(name), supported: supported(name),
      checked: checked.has(name) || (name === 'screen' && supported(name)) })),
    clearChecks() { cancel(); checked.clear(); },
    async test() {
      const version = ++generation;
      const selected = names.filter(enabled);
      checked.clear();
      for (const channel of selected) {
        if (version !== generation || !supported(channel)) { cancel(); return false; }
        try {
          if (await device[channel].test(() => version === generation) === false) { cancel(); return false; }
        } catch { cancel(); return false; }
      }
      if (version !== generation) return false;
      for (const channel of selected) checked.add(channel);
      return true;
    },
    ready,
    deliver() {
      if (!ready()) { cancel(); return false; }
      try {
        for (const channel of names) {
          if (enabled(channel) && device[channel].emit() === false) { cancel(); return false; }
        }
        return true;
      } catch { cancel(); return false; }
    },
    cancel,
  });
}

export function browserOutputs(onScreen, clearScreen) {
  let context;
  let tone;
  const Audio = globalThis.AudioContext;
  function stopTone() {
    if (tone) {
      const active = tone;
      tone = null;
      try { active.stop(); } catch { /* already ended */ }
    }
  }
  function beep() {
    if (context?.state !== 'running') return false;
    stopTone();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.value = .12;
    oscillator.frequency.value = 660;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + .2);
    tone = oscillator;
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      if (tone === oscillator) tone = null;
    };
    return true;
  }
  const vibrate = globalThis.navigator?.vibrate?.bind(globalThis.navigator);
  return {
    screen: { supported: true, test: onScreen, emit: onScreen, stop: clearScreen },
    sound: {
      supported: typeof Audio === 'function', emit: beep, stop: stopTone,
      async test(active) { context ??= new Audio(); await context.resume(); return active() && beep(); },
    },
    vibration: { supported: Boolean(vibrate), test: () => vibrate(180), emit: () => vibrate(180),
      stop: () => { if (vibrate) vibrate(0); } },
  };
}
