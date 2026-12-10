/**
 * Content Security Policy of every code frame (script host and HTML widgets):
 * local blob/data modules and http(s) resources; no frames, objects, forms
 * or base URL changes. Same policy as before the script host.
 */
export const CODE_FRAME_CSP =
  "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https: http: blob: data:; style-src 'unsafe-inline' https: http: data:; img-src https: http: data: blob:; font-src https: http: data: blob:; connect-src https: http: data: blob:; media-src https: http: data: blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"

/** postMessage channel of the script host. */
export const SCRIPT_HOST_CHANNEL = 'fine-script'

/**
 * Hidden frame (opaque origin, `sandbox="allow-scripts"`) that runs the
 * scripts of one screen. Every script module is created and imported once;
 * each run gets a fresh `ctx` whose writes go to the page as messages.
 *
 * A run that registers listeners (`onTagChange`, `every`, `after`,
 * `onClose`) stays open as a session until they are all gone or the screen
 * closes; its `ctx` keeps working and `readTag` sees live values.
 *
 * Messages in: `load {modules}`, `run {callId, assetId, fn, ctx}`,
 * `reply {replyId, value, error}`, `tags {callId, tags}` (changed values of
 * a session), `end {callId}` (its widget is gone), `close` (screen closes),
 * `ping`. Out: `ready`, `result {callId, error, durationMs, keep}`,
 * `call {callId, replyId, op, args}` (writeTag, getVar, setVar, login, widgetValue, api),
 * `notify {callId, op, args}` (navigate, openPopup, closePopup, setText,
 * widget, log), `error {callId, error}` (a listener failed), `ended {callId}`,
 * `closed`, `pong` and `log {level, args}` (console of the frame).
 */
export function scriptHostDocument(): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CODE_FRAME_CSP}"></head><body><script>
(() => {
  const CHANNEL = ${JSON.stringify(SCRIPT_HOST_CHANNEL)};
  const TOKEN = 'fine-module:';
  const post = (message) => parent.postMessage({ channel: CHANNEL, ...message }, '*');
  const urls = new Map();
  const imports = new Map();
  const replies = new Map();
  let replySeq = 0;
  const format = (value) => {
    if (typeof value === 'string') return value;
    if (value instanceof Error) return value.message;
    try { const text = JSON.stringify(value); return text === undefined ? String(value) : text; } catch { return String(value); }
  };
  const clone = (value) => { try { return value === undefined ? null : JSON.parse(JSON.stringify(value)); } catch { throw new Error('value must be JSON'); } };
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = console[level];
    console[level] = (...args) => { post({ type: 'log', level, args: args.map((arg) => format(arg).slice(0, 2000)) }); original.apply(console, args); };
  }
  function call(callId, op, args) {
    return new Promise((resolve, reject) => {
      const replyId = ++replySeq;
      replies.set(replyId, { resolve, reject });
      post({ type: 'call', callId, replyId, op, args });
    });
  }
  function load(modules) {
    for (const module of modules) {
      if (urls.has(module.id)) continue;
      let source = module.source;
      for (const [id, url] of urls) source = source.split(JSON.stringify(TOKEN + id)).join(JSON.stringify(url));
      urls.set(module.id, URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
    }
  }
  function moduleOf(assetId) {
    if (!imports.has(assetId)) {
      const url = urls.get(assetId);
      if (!url) return Promise.reject(new Error('Script is not loaded'));
      imports.set(assetId, import(url));
    }
    return imports.get(assetId);
  }
  const sessions = new Map();
  const MIN_EVERY_MS = 100;
  const errorText = (error) => String((error && error.message) || error).slice(0, 500);
  function session(callId, tags) {
    const state = { callId, tags, listeners: new Set(), timers: new Set(), closers: [], done: false };
    state.finish = (closing) => {
      if (state.done) return;
      state.done = true;
      sessions.delete(callId);
      state.timers.forEach((timer) => { clearTimeout(timer); clearInterval(timer); });
      state.timers.clear();
      state.listeners.clear();
      const closers = state.closers.splice(0);
      return Promise.all(closers.map((fn) => guard(state, fn))).then(() => { if (!closing) post({ type: 'ended', callId }); });
    };
    // Nothing left that can call back: the session is over.
    state.check = () => {
      if (!state.done && sessions.has(callId) && !state.listeners.size && !state.timers.size && !state.closers.length) state.finish();
    };
    return state;
  }
  async function guard(state, fn, ...args) {
    try { await fn(...args); } catch (error) { post({ type: 'error', callId: state.callId, error: errorText(error) }); }
  }
  function tagIdOf(state, tag) {
    const id = String(tag);
    if (!(id in state.tags)) throw new Error('Tag "' + id + '" is not in the tags this action reads');
    return id;
  }
  function makeCtx(callId, data, state) {
    const notify = (op, args) => post({ type: 'notify', callId, op, args });
    const listen = (fn) => { if (typeof fn !== 'function') throw new Error('A callback function is required'); };
    const widget = (target) => {
      const name = target === undefined || target === null ? '' : String(target);
      const set = (props) => notify('widget', [name, clone(props || {})]);
      return Object.freeze({
        set,
        show: () => set({ visible: true }),
        hide: () => set({ visible: false }),
        enable: () => set({ disabled: false }),
        disable: () => set({ disabled: true }),
        setText: (text) => set({ text: String(text).slice(0, 10000) }),
        reset: () => notify('widget', [name, null]),
        value: () => call(callId, 'widgetValue', [name]),
      });
    };
    // \`ctx.widget\` is also the calling widget (\`ctx.widget.id\`, \`ctx.widget.name\`), as before.
    if (data.widget) {
      Object.defineProperty(widget, 'id', { value: data.widget.id });
      Object.defineProperty(widget, 'name', { value: data.widget.name });
    }
    const wrapFetch = (raw) => Object.freeze({
      ok: Boolean(raw && raw.ok),
      status: Number(raw && raw.status) || 0,
      statusText: String((raw && raw.statusText) || ''),
      headers: new Headers((raw && raw.headers) || {}),
      text: () => Promise.resolve(String((raw && raw.body) || '')),
      json: () => Promise.resolve().then(() => JSON.parse(String((raw && raw.body) || ''))),
    });
    const fetchOpts = (options) => {
      if (!options || typeof options !== 'object') return undefined;
      const headers = options.headers instanceof Headers ? Object.fromEntries(options.headers.entries()) : options.headers;
      return clone({ method: options.method, headers, body: options.body });
    };
    return Object.freeze({
      event: data.event || { type: '' },
      args: data.args || {},
      values: data.values || {},
      widget,
      screen: data.screen,
      readTag: (tagId) => state.tags[String(tagId)],
      writeTag: (tagId, value) => call(callId, 'writeTag', [String(tagId), clone(value)]),
      getVar: (name) => call(callId, 'getVar', [String(name)]),
      setVar: (name, value) => call(callId, 'setVar', [String(name), clone(value)]),
      login: (username, password) => call(callId, 'login', [String(username ?? ''), String(password ?? '')]),
      api: (name, vars) => call(callId, 'api', [String(name), clone(vars ?? {})]),
      fetch: (url, options) => call(callId, 'fetch', [String(url ?? ''), fetchOpts(options)]).then(wrapFetch),
      navigate: (screenId) => notify('navigate', [String(screenId)]),
      openPopup: (popupId) => notify('openPopup', [String(popupId)]),
      closePopup: () => notify('closePopup', []),
      setText: (text) => notify('setText', [String(text).slice(0, 10000)]),
      log: (...args) => notify('log', args.map((arg) => format(arg).slice(0, 2000))),
      onTagChange: (tags, fn) => {
        listen(fn);
        const ids = (Array.isArray(tags) ? tags : [tags]).map((tag) => tagIdOf(state, tag));
        const listener = { ids: new Set(ids), fn };
        state.listeners.add(listener);
        return () => { state.listeners.delete(listener); state.check(); };
      },
      every: (ms, fn) => {
        listen(fn);
        const timer = setInterval(() => guard(state, fn), Math.max(MIN_EVERY_MS, Number(ms) || 0));
        state.timers.add(timer);
        return () => { clearInterval(timer); state.timers.delete(timer); state.check(); };
      },
      after: (ms, fn) => {
        listen(fn);
        const timer = setTimeout(() => { state.timers.delete(timer); guard(state, fn).then(state.check); }, Math.max(0, Number(ms) || 0));
        state.timers.add(timer);
        return () => { clearTimeout(timer); state.timers.delete(timer); state.check(); };
      },
      onClose: (fn) => { listen(fn); state.closers.push(fn); },
    });
  }
  async function run(message) {
    const { callId, assetId, fn, ctx: data } = message;
    const started = performance.now();
    const state = session(callId, { ...(data.tags || {}) });
    sessions.set(callId, state);
    try {
      const exports = await moduleOf(assetId);
      if (typeof exports[fn] !== 'function') throw new Error('Function "' + fn + '" is not exported');
      await exports[fn](makeCtx(callId, data, state));
      const keep = state.listeners.size > 0 || state.timers.size > 0 || state.closers.length > 0;
      if (!keep) sessions.delete(callId);
      post({ type: 'result', callId, keep, durationMs: Math.round(performance.now() - started) });
    } catch (error) {
      state.finish(true);
      post({ type: 'result', callId, error: errorText(error), durationMs: Math.round(performance.now() - started) });
    }
  }
  function changed(message) {
    const state = sessions.get(message.callId);
    if (!state) return;
    const values = message.tags || {};
    for (const [id, value] of Object.entries(values)) {
      const previous = state.tags[id];
      state.tags[id] = value;
      for (const listener of [...state.listeners])
        if (listener.ids.has(id)) guard(state, listener.fn, value, { tag: id, previous });
    }
  }
  function closeAll() {
    Promise.all([...sessions.values()].map((state) => state.finish(true))).then(() => post({ type: 'closed' }));
  }
  window.addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== parent || !message || message.channel !== CHANNEL) return;
    if (message.type === 'load') load(message.modules || []);
    if (message.type === 'run') void run(message);
    if (message.type === 'tags') changed(message);
    if (message.type === 'end') { const state = sessions.get(message.callId); if (state) void state.finish(); }
    if (message.type === 'close') closeAll();
    if (message.type === 'ping') post({ type: 'pong' });
    if (message.type === 'reply') {
      const pending = replies.get(message.replyId);
      if (!pending) return;
      replies.delete(message.replyId);
      if (message.error) pending.reject(new Error(String(message.error))); else pending.resolve(message.value);
    }
  });
  window.addEventListener('error', (event) => post({ type: 'log', level: 'error', args: [String(event.message)] }));
  window.addEventListener('unhandledrejection', (event) => post({ type: 'log', level: 'error', args: [format(event.reason)] }));
  post({ type: 'ready' });
})();
</script></body></html>`
}
