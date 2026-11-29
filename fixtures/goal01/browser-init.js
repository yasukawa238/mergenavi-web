// Browser-only doubles. These expose synthetic inputs without sensors or native outputs.
const watches = new Map();
let watchId = 0;
let clipboardValue = '';
const outputs = [];
const install = (target, name, value) => Object.defineProperty(target, name, { configurable: true, value });

install(navigator, 'geolocation', {
  watchPosition(success, error) {
    watches.set(++watchId, { success, error });
    return watchId;
  },
  clearWatch(id) { watches.delete(id); },
});
install(navigator, 'clipboard', { writeText: async value => { clipboardValue = value; } });
install(navigator, 'wakeLock', {
  async request() {
    const sentinel = new EventTarget();
    sentinel.release = async () => sentinel.dispatchEvent(new Event('release'));
    return sentinel;
  },
});
install(navigator, 'vibrate', pattern => { outputs.push({ type: 'vibration', pattern }); return true; });
install(window, 'Notification', class {
  static permission = 'granted';
  static async requestPermission() { return 'granted'; }
  constructor(title) { outputs.push({ type: 'notification', title }); }
});
install(window, 'speechSynthesis', {
  speak(utterance) { outputs.push({ type: 'speech', text: utterance.text }); },
  cancel() { outputs.push({ type: 'speech-cancelled' }); },
});
window.__fixture = {
  position(latitude, longitude, speed = 10) {
    for (const { success } of watches.values()) {
      success({ coords: { latitude, longitude, speed, accuracy: 2, heading: 90 }, timestamp: Date.now() });
    }
  },
  positionError() {
    for (const { error } of watches.values()) error({ message: 'fixture GPS denied' });
  },
  clipboard: () => clipboardValue,
  outputs,
};
