// Product code of the SC Set 1/2/3/4 screens.
// Options: the product list of the sandcore products API (sandcore_products), merged with the built-in codes of the
// reference app (A2512110, A2002041). Each set's default is the code it is running (running_products); when that is
// missing or not in the list, the first option is used. When the APIs fail, N/A.
//
// Each set has three values: sETnSelected (the code chosen in the list, bound to the select), sETnApplied (the code
// whose layout is shown) and sETnLayout (the layout: "2" two blocks, "1" one block, "" other codes).
// The APPLY button shows the layout of the selected code. While the selected code differs from the applied one,
// the APPLY button is outlined and its text is green.
const FALLBACK = 'N/A';
const SETS = [1, 2, 3, 4];
const BUILT_IN_PRODUCTS = ['A2512110', 'A2002041'];
const LAYOUT_BY_PRODUCT = { A2512110: '2', A2002041: '1' };
const PENDING_STYLE = { textColor: '#22c55e', borderColor: '#22c55e' };

const layoutOf = code => LAYOUT_BY_PRODUCT[code] ?? '';
const normalize = code => (typeof code === 'string' ? code.trim().toUpperCase() : '');
const selectedVar = set => `sET${set}Selected`;
const appliedVar = set => `sET${set}Applied`;

async function productCodes(ctx) {
  try {
    const r = await ctx.api('sandcore_products');
    const rows = Array.isArray(r?.data) ? r.data : (Array.isArray(r) ? r : []);
    return rows.map(item => normalize(item?.product)).filter(Boolean);
  } catch (error) {
    console.log('sandcore_products failed: ' + (error?.message ?? error));
    return [];
  }
}

async function runningCodes(ctx) {
  try {
    const r = await ctx.api('running_products');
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

/** APPLY of SC Set N: shows the layout of the code selected in that set. */
export async function setLayout(ctx) {
  await applyChoice(ctx, 1, normalize(await ctx.getVar(selectedVar(1))));
}
export async function setLayout2(ctx) {
  await applyChoice(ctx, 2, normalize(await ctx.getVar(selectedVar(2))));
}
export async function setLayout3(ctx) {
  await applyChoice(ctx, 3, normalize(await ctx.getVar(selectedVar(3))));
}
export async function setLayout4(ctx) {
  await applyChoice(ctx, 4, normalize(await ctx.getVar(selectedVar(4))));
}
