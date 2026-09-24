/** The frame has an opaque origin. Only this bootstrap and local modules may run. */
export function sandboxDocument(html: string, source: string, functionName: string, eventName: string) {
  const nonce = crypto.randomUUID().replaceAll('-', '')
  const json = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c')
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' blob:; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><style>html,body,#root{margin:0;min-height:100%;box-sizing:border-box}body{font-family:system-ui}</style></head><body><div id="root"></div><script nonce="${nonce}">
(() => {
  const root = document.getElementById('root');
  const parsed = new DOMParser().parseFromString(${json(html)}, 'text/html');
  parsed.querySelectorAll('script,iframe,object,embed,base,meta,link').forEach(node => node.remove());
  root.append(...parsed.head.querySelectorAll('style'), ...parsed.body.childNodes);
  const send = (type, value) => parent.postMessage({ channel: 'fine-code', type, value }, '*');
  const source = ${json(source)};
  const functionName = ${json(functionName)};
  const eventName = ${json(eventName)};
  let values = {}, loaded = false, busy = false;
  let modulePromise;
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
      if (typeof exports[functionName] !== 'function') throw new Error('Không tìm thấy hàm export: ' + functionName);
      await exports[functionName]({ values: structuredClone(values), event,
        setText: text => { const value = String(text).slice(0, 10000); if (${json(html)} !== '') root.textContent = value; send('text', value); },
        navigate: screenId => send('navigate', String(screenId))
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
