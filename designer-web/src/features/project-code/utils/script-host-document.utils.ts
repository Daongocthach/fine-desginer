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
 * Messages in: `load {modules}`, `run {callId, assetId, fn, ctx}`,
 * `reply {replyId, value, error}`. Out: `ready`, `result {callId, error,
 * durationMs}`, `call {callId, replyId, op, args}` (writeTag, getVar,
 * setVar), `notify {callId, op, args}` (navigate, openPopup, closePopup,
 * setText, log) and `log {level, args}` (console of the frame).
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
  async function run(message) {
    const { callId, assetId, fn, ctx: data } = message;
    const started = performance.now();
    try {
      const exports = await moduleOf(assetId);
      if (typeof exports[fn] !== 'function') throw new Error('Function "' + fn + '" is not exported');
      const tags = data.tags || {};
      const ctx = Object.freeze({
        event: data.event || { type: '' },
        args: data.args || {},
        values: data.values || {},
        widget: data.widget,
        screen: data.screen,
        readTag: (tagId) => tags[String(tagId)],
        writeTag: (tagId, value) => call(callId, 'writeTag', [String(tagId), clone(value)]),
        getVar: (name) => call(callId, 'getVar', [String(name)]),
        setVar: (name, value) => call(callId, 'setVar', [String(name), clone(value)]),
        navigate: (screenId) => post({ type: 'notify', callId, op: 'navigate', args: [String(screenId)] }),
        openPopup: (popupId) => post({ type: 'notify', callId, op: 'openPopup', args: [String(popupId)] }),
        closePopup: () => post({ type: 'notify', callId, op: 'closePopup', args: [] }),
        setText: (text) => post({ type: 'notify', callId, op: 'setText', args: [String(text).slice(0, 10000)] }),
        log: (...args) => post({ type: 'notify', callId, op: 'log', args: args.map((arg) => format(arg).slice(0, 2000)) }),
      });
      await exports[fn](ctx);
      post({ type: 'result', callId, durationMs: Math.round(performance.now() - started) });
    } catch (error) {
      post({ type: 'result', callId, error: String((error && error.message) || error).slice(0, 500), durationMs: Math.round(performance.now() - started) });
    }
  }
  window.addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== parent || !message || message.channel !== CHANNEL) return;
    if (message.type === 'load') load(message.modules || []);
    if (message.type === 'run') void run(message);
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
