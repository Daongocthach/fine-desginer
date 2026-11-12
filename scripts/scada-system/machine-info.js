// Project script "machine-info.js" (SCADA_SYSTEM). Run by a LOAD action on each casting machine heading.
// Reads the machine's installed mold from the REST API "device_info" (GET http://192.168.8.62:82/api/v1/devices/{{device}}/)
// and shows it in the given text widgets, then refreshes every minute while the screen is open.
// args: { device, productWidget?, moldWidget?, productWidgets?, moldWidgets? } (at least one widget).
//  - AC Set screens: { device, productWidget, moldWidget }
//  - Sandcore overview: { device, moldWidgets: [installed mold box, "Mold:" of the machine row] }
const API = 'device_info';
const EMPTY = '---';

/** "A2002041-CE1" -> "A2002041": the product code is the mold code without its cavity-set suffix. */
function productOf(moldCode) {
  const i = moldCode.lastIndexOf('-');
  return i > 0 ? moldCode.slice(0, i) : moldCode;
}

const namesOf = (one, many) => [...(one ? [one] : []), ...(Array.isArray(many) ? many : [])];

export async function loadMachineInfo(ctx) {
  const { device } = ctx.args;
  const products = namesOf(ctx.args.productWidget, ctx.args.productWidgets).map(name => ctx.widget(name));
  const molds = namesOf(ctx.args.moldWidget, ctx.args.moldWidgets).map(name => ctx.widget(name));
  if (!device || products.length + molds.length === 0) throw new Error('args device and a product/mold widget are required');

  function show(code) {
    for (const w of products) w.setText(code ? productOf(code) : EMPTY);
    for (const w of molds) w.setText(code || EMPTY);
  }

  async function refresh() {
    try {
      const body = await ctx.api(API, { device });
      const code = body && body.status && body.data && body.data.mold && body.data.mold.code;
      show(code ? String(code) : '');
    } catch (error) {
      // Keep the last shown codes; a first failure leaves "---" instead of stale mock text.
      ctx.log(device + ': device_info failed: ' + (error && error.message ? error.message : error));
      if (!refresh.loaded) show('');
      return;
    }
    refresh.loaded = true;
  }

  await refresh();
  ctx.every(60000, refresh);
}
