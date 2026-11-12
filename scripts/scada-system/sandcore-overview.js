// Project script "sandcore-overview.js" (SCADA_SYSTEM, screen "Sandcore"). Run on LOAD of the page title.
// Same rules as the Sandcore page of the reference app:
//  - sandcore_realtime (GET /api/sandcore/realtime, every 2 s): Connected sets = sets whose machines all have
//    connect = true; Running = status_mc run/running; Active alarms = status_mc alarm/fault/error;
//    set badge CONNECTED / PARTIAL / DISCONNECTED from connect, machine badge RUNNING / STOPPED / ALARM from status_mc.
//  - sandcore_running_products (GET /api/sandcore/running-products): product code of each set (by setno).
//  - sandcore_temperature_configs (GET /api/sandcore/product-temperature-configs): left/right points of the product.
//    A product with left and right reads the machines "<name>-L" / "<name>-R"; A2512110 shows at most 9 per side.
// Temperature sets stays 4 (number of sets). The installed mold is written by machine-info.js.
const EMPTY = '---';
const SETS = [1, 2, 3, 4].map(n => ({ setno: n, machine: `S-MC${n}-AL` }));
const REALTIME_MS = 2000;
const PRODUCTS_MS = 30000;

const STYLE = {
  CONNECTED: { text: 'rgb(94, 234, 170)', fill: 'rgb(16, 48, 40)', border: 'rgb(36, 120, 90)', edge: 'rgb(45, 190, 175)' },
  PARTIAL: { text: 'rgb(255, 196, 108)', fill: 'rgb(58, 41, 20)', border: 'rgb(119, 82, 35)', edge: 'rgb(230, 160, 60)' },
  DISCONNECTED: { text: 'rgb(255, 133, 133)', fill: 'rgb(58, 29, 32)', border: 'rgb(120, 50, 58)', edge: 'rgb(183, 79, 88)' },
  RUNNING: { text: 'rgb(94, 234, 170)', fill: 'rgb(16, 48, 40)', border: 'rgb(36, 120, 90)' },
  STOPPED: { text: 'rgb(255, 196, 108)', fill: 'rgb(58, 41, 20)', border: 'rgb(119, 82, 35)' },
  ALARM: { text: 'rgb(255, 133, 133)', fill: 'rgb(58, 29, 32)', border: 'rgb(120, 50, 58)' },
};

const key = name => String(name ?? '').trim().toUpperCase();
const rowsOf = body => (Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : []);

/** Records of a set: "-L" and "-R" when the product has both sides, otherwise the machine itself. */
function recordsOf(set, config, byMachine) {
  const both = config && config.left > 0 && config.right > 0;
  if (both) return [byMachine.get(key(`${set.machine}-L`)), byMachine.get(key(`${set.machine}-R`))];
  return [byMachine.get(key(set.machine))];
}

function connectionOf(records) {
  const connected = records.filter(r => r?.connect === true).length;
  if (records.length && connected === records.length) return 'CONNECTED';
  return connected > 0 ? 'PARTIAL' : 'DISCONNECTED';
}

function machineStatusOf(records) {
  const values = records.map(r => String(r?.status_mc ?? '').trim().toLowerCase());
  if (values.some(v => v === 'alarm' || v === 'fault' || v === 'error')) return 'ALARM';
  if (values.some(v => v === 'run' || v === 'running')) return 'RUNNING';
  return 'STOPPED';
}

function pointCountOf(product, config) {
  if (!config) return null;
  const both = config.left > 0 && config.right > 0;
  if (!both) return config.right > 0 ? config.right : config.left;
  const cap = product === 'A2512110' ? 9 : Infinity;
  return Math.min(config.left, cap) + Math.min(config.right, cap);
}

const w = set => ({
  badge: `scSet${set}Badge`, badgeText: `scSet${set}BadgeText`, edge: `scSet${set}Edge`, product: `scSet${set}Product`,
  status: `scMc${set}Status`, statusText: `scMc${set}StatusText`, machineProduct: `scMc${set}Product`, points: `scMc${set}TempPoints`,
});

export async function loadSandcoreOverview(ctx) {
  const products = {};
  const configs = new Map();

  async function loadProducts() {
    try {
      const [running, temps] = await Promise.all([ctx.api('sandcore_running_products'), ctx.api('sandcore_temperature_configs')]);
      for (const item of rowsOf(running)) if (key(item?.product)) products[item.setno] = key(item.product);
      configs.clear();
      for (const c of rowsOf(temps)) configs.set(key(c?.product), { left: Number(c.left) || 0, right: Number(c.right) || 0 });
    } catch (error) {
      ctx.log('sandcore products/configs failed: ' + (error?.message ?? error));
    }
    for (const set of SETS) {
      const product = products[set.setno];
      const count = pointCountOf(product, configs.get(product));
      ctx.widget(w(set.setno).product).setText(product || EMPTY);
      ctx.widget(w(set.setno).machineProduct).setText(product || EMPTY);
      ctx.widget(w(set.setno).points).setText(count == null ? EMPTY : String(count));
    }
  }

  async function loadRealtime() {
    let rows;
    try {
      rows = rowsOf(await ctx.api('sandcore_realtime'));
    } catch (error) {
      ctx.log('sandcore_realtime failed: ' + (error?.message ?? error));
      return; // keep the last state
    }
    const byMachine = new Map(rows.map(r => [key(r?.machine), r]));
    let connected = 0, running = 0, alarms = 0;
    for (const set of SETS) {
      const records = recordsOf(set, configs.get(products[set.setno]), byMachine);
      const connection = connectionOf(records);
      const status = machineStatusOf(records);
      if (connection === 'CONNECTED') connected++;
      if (status === 'RUNNING') running++;
      if (status === 'ALARM') alarms++;
      const n = w(set.setno), c = STYLE[connection], s = STYLE[status];
      ctx.widget(n.badgeText).set({ text: connection, color: c.text });
      ctx.widget(n.badge).set({ fill: c.fill, background: c.fill, borderColor: c.border });
      ctx.widget(n.edge).set({ fill: c.edge, background: c.edge });
      ctx.widget(n.statusText).set({ text: status, color: s.text });
      ctx.widget(n.status).set({ fill: s.fill, background: s.fill, borderColor: s.border });
    }
    ctx.widget('scConnectedCount').setText(String(connected));
    ctx.widget('scRunningCount').setText(String(running));
    ctx.widget('scAlarmCount').setText(String(alarms));
  }

  await loadProducts();
  await loadRealtime();
  ctx.every(REALTIME_MS, loadRealtime);
  ctx.every(PRODUCTS_MS, loadProducts);
}
