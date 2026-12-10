import { CODE_FRAME_CSP } from './script-host-document.utils'

/** postMessage channel of HTML widget frames. */
export const HTML_FRAME_CHANNEL = 'fine-code'

/**
 * Frame of an HTML widget (opaque origin). The frame fills `[data-value]`
 * elements from the bound values, shows `ctx.setText` texts, and reports clicks
 * (`click {targetId}`) and input changes (`input {value, checked, targetId}`)
 * to the page.
 *
 * Tags named in the HTML (`config.htmlTagRefs`) arrive as `tags {name: value}`:
 * they fill `[data-tag]` elements and feed `window.fine` (`readTag`,
 * `subscribe`, `writeTag`). A write goes to the page as `writeTag {id, name,
 * value}` and is answered with `writeResult {id, ok}`.
 *
 * `fine.api(name, vars)` calls a saved HTTP API of the project (runtime, preview, simulator):
 * it goes to the page as `api {id, name, vars}` and is answered with
 * `apiResult {id, ok, value, error}`; the promise rejects when `ok` is false.
 *
 * The runtime language arrives as `locale`: `fine.locale` reads it, `fine.onLocale(callback)` follows
 * it (called at once when known) and `<html lang>` is set, so the HTML can translate its own texts.
 */
export function htmlFrameDocument(html: string) {
  const json = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c')
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CODE_FRAME_CSP}"><style>html,body,#root{margin:0;min-height:100%;box-sizing:border-box}body{font-family:system-ui}</style></head><body><div id="root"></div><script>
(() => {
  const CHANNEL = ${json(HTML_FRAME_CHANNEL)};
  const root = document.getElementById('root');
  const parsed = new DOMParser().parseFromString(${json(html)}, 'text/html');
  const scripts = Array.from(parsed.querySelectorAll('script'));
  scripts.forEach(node => node.remove());
  parsed.querySelectorAll('link, style').forEach(node => document.head.appendChild(node));
  parsed.querySelectorAll('iframe, object, embed, base').forEach(node => node.remove());
  if (parsed.body) {
    for (const attr of parsed.body.attributes) {
      if (attr.name === 'class') {
        document.body.className = (document.body.className ? document.body.className + ' ' : '') + attr.value;
        root.className = (root.className ? root.className + ' ' : '') + attr.value;
      } else if (attr.name === 'style') {
        document.body.style.cssText += ';' + attr.value;
        root.style.cssText += ';' + attr.value;
      } else {
        root.setAttribute(attr.name, attr.value);
      }
    }
  }
  root.append(...parsed.body.childNodes);
  const samples = new WeakMap(Array.from(root.querySelectorAll('[data-value]'), node => [node, node.textContent]));
  const send = (type, value) => parent.postMessage({ channel: CHANNEL, type, value }, '*');
  const tags = Object.create(null);
  const listeners = new Set();
  const writes = new Map();
  let writeId = 0;
  const apiCalls = new Map();
  let apiId = 0;
  const fetchCalls = new Map();
  let fetchId = 0;
  const wrapFetch = raw => Object.freeze({
    ok: Boolean(raw && raw.ok),
    status: Number(raw && raw.status) || 0,
    statusText: String((raw && raw.statusText) || ''),
    headers: new Headers((raw && raw.headers) || {}),
    text: () => Promise.resolve(String((raw && raw.body) || '')),
    json: () => Promise.resolve().then(() => JSON.parse(String((raw && raw.body) || ''))),
  });
  const fetchOpts = options => {
    if (!options || typeof options !== 'object') return undefined;
    const headers = options.headers instanceof Headers ? Object.fromEntries(options.headers.entries()) : options.headers;
    return JSON.parse(JSON.stringify({ method: options.method, headers, body: options.body }));
  };
  let locale = '';
  const localeListeners = new Set();
  const pick = names => Object.fromEntries(names.map(name => [name, tags[name]]));
  const fail = error => setTimeout(() => { throw error; });
  window.fine = Object.freeze({
    get locale() { return locale; },
    onLocale(callback) {
      localeListeners.add(callback);
      if (locale) try { callback(locale); } catch (error) { fail(error); }
      return () => localeListeners.delete(callback);
    },
    readTag: name => tags[String(name)],
    subscribe(names, callback) {
      const entry = { names: (Array.isArray(names) ? names : [names]).map(String), callback };
      listeners.add(entry);
      if (entry.names.some(name => name in tags)) try { callback(pick(entry.names)); } catch (error) { fail(error); }
      return () => listeners.delete(entry);
    },
    writeTag: (name, value) => new Promise(resolve => {
      const id = ++writeId;
      writes.set(id, resolve);
      send('writeTag', { id, name: String(name), value });
    }),
    api: (name, vars) => new Promise((resolve, reject) => {
      const id = ++apiId;
      apiCalls.set(id, { resolve, reject });
      send('api', { id, name: String(name), vars: vars && typeof vars === 'object' ? JSON.parse(JSON.stringify(vars)) : undefined });
    }),
    fetch: (url, options) => new Promise((resolve, reject) => {
      const id = ++fetchId;
      fetchCalls.set(id, { resolve: raw => resolve(wrapFetch(raw)), reject });
      send('fetch', { id, url: String(url ?? ''), options: fetchOpts(options) });
    }),
  });
  scripts.forEach(oldScript => {
    const newScript = document.createElement('script');
    Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
    if (!oldScript.hasAttribute('async')) newScript.async = false;
    newScript.text = oldScript.innerHTML;
    document.body.appendChild(newScript);
  });
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.channel !== CHANNEL) return;
    if (event.data.type === 'values') {
      const values = event.data.value || {};
      root.querySelectorAll('[data-value]').forEach(node => {
        const key = node.getAttribute('data-value');
        node.textContent = Object.prototype.hasOwnProperty.call(values, key) ? String(values[key] ?? '') : (samples.get(node) ?? '');
      });
    }
    if (event.data.type === 'tags') {
      const next = event.data.value || {};
      const changed = Object.keys(next).filter(name => !(name in tags) || !Object.is(tags[name], next[name]));
      Object.assign(tags, next);
      root.querySelectorAll('[data-tag]').forEach(node => {
        const name = node.getAttribute('data-tag').trim();
        if (name in tags) node.textContent = String(tags[name] ?? '');
      });
      listeners.forEach(entry => {
        if (entry.names.some(name => changed.includes(name))) try { entry.callback(pick(entry.names)); } catch (error) { fail(error); }
      });
    }
    if (event.data.type === 'writeResult') {
      const resolve = writes.get(event.data.value?.id);
      writes.delete(event.data.value?.id);
      resolve?.(event.data.value?.ok === true);
    }
    if (event.data.type === 'apiResult') {
      const result = event.data.value || {};
      const pending = apiCalls.get(result.id);
      apiCalls.delete(result.id);
      if (pending) result.ok === true ? pending.resolve(result.value) : pending.reject(new Error(String(result.error || 'API call failed')));
    }
    if (event.data.type === 'fetchResult') {
      const result = event.data.value || {};
      const pending = fetchCalls.get(result.id);
      fetchCalls.delete(result.id);
      if (pending) result.ok === true ? pending.resolve(result.value) : pending.reject(new Error(String(result.error || 'Fetch failed')));
    }
    if (event.data.type === 'text' && typeof event.data.value === 'string') root.textContent = event.data.value;
    if (event.data.type === 'locale' && typeof event.data.value === 'string' && event.data.value !== locale) {
      locale = event.data.value;
      document.documentElement.lang = locale;
      localeListeners.forEach(callback => { try { callback(locale); } catch (error) { fail(error); } });
    }
  });
  document.addEventListener('click', event => {
    if (event.target.closest('a')) event.preventDefault();
    send('click', { targetId: event.target.id || '' });
  });
  document.addEventListener('submit', event => event.preventDefault());
  document.addEventListener('change', event => send('input', { value: event.target.value, checked: event.target.checked, targetId: event.target.id || '' }));
  send('ready', true);
})();
</script></body></html>`
}
