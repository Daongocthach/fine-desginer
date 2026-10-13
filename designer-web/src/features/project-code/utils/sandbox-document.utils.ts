import { CODE_FRAME_CSP } from './script-host-document.utils'

/** postMessage channel of HTML widget frames. */
export const HTML_FRAME_CHANNEL = 'fine-code'

/**
 * Frame of an HTML widget (opaque origin). It only renders the HTML: scripts
 * of the widget run in the screen's script host. The frame fills
 * `[data-value]` elements from the bound values, shows `ctx.setText` texts,
 * and reports clicks (`click {targetId}`) and input changes
 * (`input {value, checked, targetId}`) to the page.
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
  scripts.forEach(oldScript => {
    const newScript = document.createElement('script');
    Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
    if (!oldScript.hasAttribute('async')) newScript.async = false;
    newScript.text = oldScript.innerHTML;
    document.body.appendChild(newScript);
  });
  const send = (type, value) => parent.postMessage({ channel: CHANNEL, type, value }, '*');
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.channel !== CHANNEL) return;
    if (event.data.type === 'values') {
      const values = event.data.value || {};
      root.querySelectorAll('[data-value]').forEach(node => { node.textContent = String(values[node.getAttribute('data-value')] ?? ''); });
    }
    if (event.data.type === 'text' && typeof event.data.value === 'string') root.textContent = event.data.value;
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
