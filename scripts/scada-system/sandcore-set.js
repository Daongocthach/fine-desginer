// Project script "sandcore-set.js" (SCADA_SYSTEM, screens "SC Set 1..4"). Run on LOAD of the set number with
// args { setno }. Same rules as the Sandcore overview (sandcore-overview.js):
//  - sandcore_realtime every 2 s: connection badge CONNECTED / PARTIAL / DISCONNECTED (connect of the set's machines;
//    "-L" / "-R" when the running product has left and right points) and machine badge RUNNING / STOPPED / ALARM
//    (status_mc), with their colours; the wifi-off icon only shows while DISCONNECTED.
//  - sandcore_running_products + sandcore_temperature_configs every 30 s: which machines belong to the set.
//  - device_info every 60 s: installed mold code -> session variable sETnMold, shown by the INSTALLED MOLD text of
//    the "SC Set N – 1/2 khối" layouts (text template).
const EMPTY = '---';
const REALTIME_MS = 2000;
const PRODUCTS_MS = 30000;
const MOLD_MS = 60000;

const STYLE = {
  CONNECTED: { text: 'rgb(94, 234, 170)', edge: 'rgb(45, 190, 175)' },
  PARTIAL: { text: 'rgb(255, 196, 108)', edge: 'rgb(230, 160, 60)' },
  DISCONNECTED: { text: 'rgb(239, 116, 125)', edge: 'rgb(183, 79, 88)' },
  RUNNING: { text: 'rgb(94, 234, 170)', fill: 'rgb(16, 48, 40)', border: 'rgb(36, 120, 90)' },
  STOPPED: { text: 'rgb(255, 196, 108)', fill: 'rgb(58, 41, 20)', border: 'rgb(119, 82, 35)' },
  ALARM: { text: 'rgb(255, 133, 133)', fill: 'rgb(58, 29, 32)', border: 'rgb(120, 50, 58)' },
};

const key = name => String(name ?? '').trim().toUpperCase();
const rowsOf = body => (Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : []);
const errorOf = error => (error && error.message ? error.message : String(error));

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

export async function loadSandcoreSet(ctx) {
  const setno = Number(ctx.args.setno);
  if (![1, 2, 3, 4].includes(setno)) throw new Error('args.setno must be 1..4');
  const machine = `S-MC${setno}-AL`;
  let both = false; // the running product has left and right points

  async function loadProduct() {
    try {
      const [running, temps] = await Promise.all([ctx.api('sandcore_running_products'), ctx.api('sandcore_temperature_configs')]);
      const product = key(rowsOf(running).find(item => Number(item?.setno) === setno)?.product);
      const config = rowsOf(temps).find(c => key(c?.product) === product);
      both = Boolean(config && Number(config.left) > 0 && Number(config.right) > 0);
    } catch (error) {
      ctx.log('sandcore products/configs failed: ' + errorOf(error));
    }
  }

  async function loadRealtime() {
    let rows;
    try {
      rows = rowsOf(await ctx.api('sandcore_realtime'));
    } catch (error) {
      ctx.log('sandcore_realtime failed: ' + errorOf(error));
      return; // keep the last state
    }
    const byMachine = new Map(rows.map(r => [key(r?.machine), r]));
    const records = both ? [byMachine.get(`${machine}-L`), byMachine.get(`${machine}-R`)] : [byMachine.get(machine)];
    const connection = connectionOf(records);
    const status = machineStatusOf(records);
    const c = STYLE[connection], s = STYLE[status];
    ctx.widget('scConnText').set({ text: connection, color: c.text });
    ctx.widget('scConnIcon').set({ visible: connection === 'DISCONNECTED' });
    ctx.widget('scSetEdge').set({ fill: c.edge, background: c.edge });
    ctx.widget('scMcStatusText').set({ text: status, color: s.text });
    ctx.widget('scMcStatus').set({ fill: s.fill, background: s.fill, borderColor: s.border });
  }

  async function loadMold() {
    try {
      const body = await ctx.api('device_info', { device: machine });
      const code = body && body.status && body.data && body.data.mold && body.data.mold.code;
      await ctx.setVar(`sET${setno}Mold`, code ? String(code) : EMPTY);
    } catch (error) {
      ctx.log(machine + ': device_info failed: ' + errorOf(error));
    }
  }

  await loadProduct();
  await Promise.all([loadRealtime(), loadMold()]);
  ctx.every(REALTIME_MS, loadRealtime);
  ctx.every(PRODUCTS_MS, loadProduct);
  ctx.every(MOLD_MS, loadMold);
}
