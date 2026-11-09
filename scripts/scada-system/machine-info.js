// Project script "machine-info.js" (SCADA_SYSTEM). Run by a LOAD action on each casting machine heading
// with args { device, productWidget, moldWidget }. Reads the machine's installed mold from the device API
// and shows it in the Product code / Mold ID boxes, then refreshes every minute while the screen is open.
const API = 'http://192.168.8.62:82/api/v1/devices/';
const EMPTY = '---';

/** "A2002041-CE1" -> "A2002041": the product code is the mold code without its cavity-set suffix. */
function productOf(moldCode) {
  const i = moldCode.lastIndexOf('-');
  return i > 0 ? moldCode.slice(0, i) : moldCode;
}

export async function loadMachineInfo(ctx) {
  const { device, productWidget, moldWidget } = ctx.args;
  if (!device || !productWidget || !moldWidget) throw new Error('args device, productWidget, moldWidget are required');
  const product = ctx.widget(productWidget);
  const mold = ctx.widget(moldWidget);

  async function refresh() {
    try {
      const res = await fetch(API + encodeURIComponent(device) + '/', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const body = await res.json();
      const code = body && body.status && body.data && body.data.mold && body.data.mold.code;
      product.setText(code ? productOf(String(code)) : EMPTY);
      mold.setText(code ? String(code) : EMPTY);
    } catch (error) {
      // Keep the last shown codes; a first failure leaves "---" instead of stale mock text.
      ctx.log(device + ': device API failed: ' + (error && error.message ? error.message : error));
      if (!refresh.loaded) { product.setText(EMPTY); mold.setText(EMPTY); }
      return;
    }
    refresh.loaded = true;
  }

  await refresh();
  ctx.every(60000, refresh);
}
