/**
 * The frame has an opaque origin. Only this bootstrap and local modules may run.
 * `missingExportMessage` is reported when the script does not export `functionName`.
 */
export function sandboxDocument(
  html: string,
  source: string,
  functionName: string,
  eventName: string,
  missingExportMessage: string,
) {
  const json = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c')
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https: http: blob: data:; style-src 'unsafe-inline' https: http: data:; img-src https: http: data: blob:; font-src https: http: data: blob:; connect-src https: http: data: blob:; media-src https: http: data: blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><style>html,body,#root{margin:0;min-height:100%;box-sizing:border-box}body{font-family:system-ui}</style></head><body><div id="root"></div><script>
(() => {
  const root = document.getElementById('root');
  const parsed = new DOMParser().parseFromString(${json(html)}, 'text/html');
  const scripts = Array.from(parsed.querySelectorAll('script'));
  scripts.forEach(node => node.remove());
  parsed.querySelectorAll('link, style').forEach(node => {
    document.head.appendChild(node);
  });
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
  scripts.forEach(oldScript => {
    const newScript = document.createElement('script');
    Array.from(oldScript.attributes).forEach(attr => {
      newScript.setAttribute(attr.name, attr.value);
    });
    if (!oldScript.hasAttribute('async')) {
      newScript.async = false;
    }
    newScript.text = oldScript.innerHTML;
    document.body.appendChild(newScript);
  });
  const send = (type, value) => parent.postMessage({ channel: 'fine-code', type, value }, '*');
  const source = ${json(source)};
  const functionName = ${json(functionName)};
  const eventName = ${json(eventName)};
  let values = {}, loaded = false, busy = false;
  let modulePromise;
  let variableSeq = 0;
  const variableCalls = new Map();
  // Writes an internal variable of the project; resolves once the server stored it.
  function setVar(name, value) {
    return new Promise((resolve, reject) => {
      let payload;
      try { payload = value === undefined ? null : JSON.parse(JSON.stringify(value)); }
      catch (error) { reject(new Error('setVar: value must be JSON')); return; }
      const id = ++variableSeq;
      variableCalls.set(id, { resolve, reject });
      send('setVar', { id, name: String(name), value: payload });
    });
  }
  function module() {
    if (!modulePromise) {
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      modulePromise = import(url).finally(() => URL.revokeObjectURL(url));
    }
    return modulePromise;
  }
  async function run(event) {
    if (!source || !functionName || busy) return;
    busy = true;
    try {
      const exports = await module();
      if (typeof exports[functionName] !== 'function') throw new Error(${json(missingExportMessage)});
      await exports[functionName]({ values: structuredClone(values), event,
        setText: text => { const value = String(text).slice(0, 10000); if (${json(html)} !== '') root.textContent = value; send('text', value); },
        navigate: screenId => send('navigate', String(screenId)),
        setVar
      });
      send('error', '');
    } catch (error) { send('error', String(error && error.message || error).slice(0, 500)); }
    finally { busy = false; }
  }
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.channel !== 'fine-code') return;
    if (event.data.type === 'values') {
      const changed = JSON.stringify(values) !== JSON.stringify(event.data.value);
      values = event.data.value || {};
      root.querySelectorAll('[data-value]').forEach(node => { node.textContent = String(values[node.getAttribute('data-value')] ?? ''); });
      if (!loaded) { loaded = true; if (eventName === 'onLoad') void run({ type: 'onLoad' }); }
      else if (changed && eventName === 'onChange') void run({ type: 'onChange' });
    }
    if (event.data.type === 'event' && event.data.value?.type === eventName) void run(event.data.value);
    if (event.data.type === 'setVarResult') {
      const result = event.data.value || {};
      const call = variableCalls.get(result.id);
      if (!call) return;
      variableCalls.delete(result.id);
      if (result.error) call.reject(new Error(String(result.error))); else call.resolve();
    }
  });
  document.addEventListener('click', event => { if (event.target.closest('a')) event.preventDefault(); if (eventName === 'onClick') void run({ type: 'onClick', targetId: event.target.id || '' }); });
  document.addEventListener('submit', event => event.preventDefault());
  document.addEventListener('change', event => { if (eventName === 'onChange') void run({ type: 'onChange', value: event.target.value, checked: event.target.checked, targetId: event.target.id || '' }); });
  window.addEventListener('error', event => send('error', event.message));
  window.addEventListener('unhandledrejection', event => send('error', String(event.reason)));
  send('ready', true);
})();
</script></body></html>`
}
