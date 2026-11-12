// Product code of the SC Set 1/2/3/4 screens.
// Options: the product list of the sandcore products API (sandcore_products), merged with the built-in codes of the
// reference app (A2512110, A2002041). Each set's default is the code it is running (sandcore_running_products); when that is
// missing or not in the list, the first option is used. When the APIs fail, N/A.
//
// Each set has three values: sETnSelected (the code chosen in the list, bound to the select), sETnApplied (the code
// whose layout is shown) and sETnLayout (the layout: "2" two blocks, "1" one block, "" other codes).
// The APPLY button saves the selected code as the product of that set (POST /api/sandcore/product-settings through the
// REST API sandcore_product_settings, body { setno, product }) and then shows its layout. As in the reference app, a
// code without a temperature configuration (sandcore_temperature_configs) is refused and nothing is sent; the button
// shows APPLIED / NO CONFIG / FAILED for 3 s. While the selected code differs from the applied one, the APPLY button
// is outlined and its text is green.
const FALLBACK = 'N/A';
const SETS = [1, 2, 3, 4];
const BUILT_IN_PRODUCTS = ['A2512110', 'A2002041'];
const LAYOUT_BY_PRODUCT = { A2512110: '2', A2002041: '1' };
const PENDING_STYLE = { textColor: '#22c55e', borderColor: '#22c55e' };
const RESULT_STYLE = {
  APPLIED: { textColor: '#22c55e', borderColor: '#22c55e' },
  'NO CONFIG': { textColor: '#f59e0b', borderColor: '#f59e0b' },
  FAILED: { textColor: '#ef4444', borderColor: '#ef4444' },
};
/** Product codes go into the raw JSON body of sandcore_product_settings, so only these characters are allowed. */
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,19}$/;

const layoutOf = code => LAYOUT_BY_PRODUCT[code] ?? '';
const normalize = code => (typeof code === 'string' ? code.trim().toUpperCase() : '');
const selectedVar = set => `sET${set}Selected`;
const appliedVar = set => `sET${set}Applied`;

async function productCodes(ctx) {
  try {
    const r = await ctx.api('sandcore_products');
    const rows = Array.isArray(r?.data) ? r.data : (Array.isArray(r) ? r : []);
    return rows.map(item => normalize(item?.product)).filter(code => CODE_PATTERN.test(code));
  } catch (error) {
    console.log('sandcore_products failed: ' + (error?.message ?? error));
    return [];
  }
}

async function runningCodes(ctx) {
  try {
    const r = await ctx.api('sandcore_running_products');
    const rows = Array.isArray(r?.data) ? r.data : [];
    return Object.fromEntries(rows.map(item => [item?.setno, normalize(item?.product)]).filter(([, code]) => code));
  } catch (error) {
    return {};
  }
}

/** Shows the layout of `code` in set `set` and makes it the applied code. */
async function applyChoice(ctx, set, code) {
  await ctx.setVar(appliedVar(set), code);
  await ctx.setVar(`sET${set}Layout`, layoutOf(code));
  ctx.widget('button').reset();
}

/** Outlines APPLY in green while the selected code is not the applied one. */
async function markPending(ctx, set) {
  const selected = normalize(await ctx.getVar(selectedVar(set)));
  const applied = normalize(await ctx.getVar(appliedVar(set)));
  if (selected && selected !== applied) ctx.widget('button').set(PENDING_STYLE);
  else ctx.widget('button').reset();
}

export async function loadProductCodes(ctx) {
  const codes = [...new Set([...BUILT_IN_PRODUCTS, ...(await productCodes(ctx))])];
  const running = await runningCodes(ctx);
  const options = codes.length ? codes.map(code => ({ label: code, value: code })) : [{ label: FALLBACK, value: FALLBACK }];

  for (const set of SETS) {
    const current = codes.includes(running[set]) ? running[set] : (codes[0] ?? FALLBACK);
    ctx.widget(`sET${set}ProductCode`).set({ options, value: current });
    await ctx.setVar(selectedVar(set), current);
    await applyChoice(ctx, set, current);
  }
}

/** VALUE_CHANGE of the product code select of set N. */
export const markApply1 = ctx => markPending(ctx, 1);
export const markApply2 = ctx => markPending(ctx, 2);
export const markApply3 = ctx => markPending(ctx, 3);
export const markApply4 = ctx => markPending(ctx, 4);

/** Shows APPLIED / NO CONFIG / FAILED on the APPLY button for 3 s. */
function flash(ctx, result) {
  const button = ctx.widget('button');
  button.set({ text: result, ...RESULT_STYLE[result] });
  ctx.after(3000, () => button.reset());
}

async function hasTemperatureConfig(ctx, code) {
  const r = await ctx.api('sandcore_temperature_configs');
  const rows = Array.isArray(r?.data) ? r.data : [];
  return rows.some(item => normalize(item?.product) === code);
}

/** APPLY of SC Set N: saves the selected code as the product of set N, then shows its layout. */
async function applyToSet(ctx, set) {
  const code = normalize(await ctx.getVar(selectedVar(set)));
  if (!code || code === FALLBACK) return;
  try {
    if (!CODE_PATTERN.test(code) || !(await hasTemperatureConfig(ctx, code))) {
      console.log(`${code} has no temperature configuration`);
      flash(ctx, 'NO CONFIG');
      return;
    }
    await ctx.api('sandcore_product_settings', { setno: set, product: code });
  } catch (error) {
    console.log(`apply ${code} to set ${set} failed: ` + (error?.message ?? error));
    flash(ctx, 'FAILED');
    return;
  }
  await applyChoice(ctx, set, code);
  flash(ctx, 'APPLIED');
}

export const setLayout = ctx => applyToSet(ctx, 1);
export const setLayout2 = ctx => applyToSet(ctx, 2);
export const setLayout3 = ctx => applyToSet(ctx, 3);
export const setLayout4 = ctx => applyToSet(ctx, 4);
