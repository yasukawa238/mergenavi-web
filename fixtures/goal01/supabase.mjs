const preset = {
  id: '101',
  created_at: '2026-01-01T00:00:00Z',
  preset_name: 'Synthetic course',
  main_route: [{ lat: 35.2281, lng: 138.8974 }, { lat: 35.2281, lng: 138.8994 }],
  merge_route: [{ lat: 35.2261, lng: 138.8994 }, { lat: 35.2281, lng: 138.8994 }],
  merge_point: { lat: 35.2281, lng: 138.8994 },
  settings: { targetPosition: 'same' },
};
const rows = { course_presets: [preset], drive_logs: [] };
const callbacks = new Set();

export function createClient(url, key) {
  if (url !== 'https://supabase.fixture.invalid' || key !== 'fixture-only') {
    throw new Error('Only the synthetic Supabase configuration is permitted');
  }
  return {
    channel(topic, options) {
      const wire = new BroadcastChannel(topic);
      const id = options.config.presence.key;
      const roster = {};
      const handlers = [];
      let ownPresence;
      const emit = (type, event, value) => {
        for (const entry of handlers) {
          if (entry.type === type && entry.event === event) entry.callback(value);
        }
      };
      wire.onmessage = ({ data }) => {
        if (data.type === 'presence') {
          if (data.value) roster[data.id] = [data.value];
          else delete roster[data.id];
          if (data.reply && ownPresence) wire.postMessage({ type: 'presence', id, value: ownPresence });
          emit('presence', 'sync');
        }
        if (data.type === 'broadcast') emit(data.type, data.event, { payload: data.payload });
      };
      return {
        on(type, { event }, callback) { handlers.push({ type, event, callback }); return this; },
        subscribe(callback) {
          callbacks.add(callback);
          this.dispose = () => { callbacks.delete(callback); wire.close(); };
          queueMicrotask(() => callback('SUBSCRIBED'));
          return this;
        },
        async track(value) {
          ownPresence = value;
          roster[id] = [value];
          wire.postMessage({ type: 'presence', id, value, reply: true });
          emit('presence', 'sync');
        },
        async untrack() {
          ownPresence = null;
          delete roster[id];
          wire.postMessage({ type: 'presence', id });
        },
        presenceState: () => roster,
        async send(message) { wire.postMessage(message); return 'ok'; },
      };
    },
    async removeChannel(channel) { channel.dispose(); },
    from(table) {
      if (!Object.hasOwn(rows, table)) throw new Error('Unexpected fixture table');
      let filter = () => true;
      return {
        select() { return this; },
        order() { return this; },
        eq(key, value) { filter = row => row[key] === value; return this; },
        async limit(count) { return { data: rows[table].filter(filter).slice(0, count), error: null }; },
        async insert(value) {
          rows[table].push({ ...value, id: String(rows[table].length + 200), created_at: '2026-01-01T00:00:00Z' });
          return { error: null };
        },
      };
    },
  };
}
window.__fixture.disconnect = () => { for (const callback of callbacks) callback('CHANNEL_ERROR'); };
