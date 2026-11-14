// Add Product Screen POPUP of SC Set 1 and SC Set 4.
// Popup and PAGE have independent script hosts; shared variables carry the selected code back.
// A code added here is appended to the product select of that set and to its APPLY state. It is kept in the
// variable sETnAdded only; it is not saved to the product master (POST /api/sandcore/products) until the runtime
// has a REST API for it, so it is lost on reload.
const BUILT_IN_PRODUCTS = ['A2512110', 'A2002041'];
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,19}$/;
const PENDING_STYLE = { textColor: '#22c55e', borderColor: '#22c55e' };

const addedVar = set => `sET${set}Added`;
const appliedVar = set => `sET${set}Applied`;
const selectedVar = set => `sET${set}Selected`;

function parseList(raw) {
  try {
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list) ? list.filter(code => typeof code === 'string') : [];
  } catch (error) {
    return [];
  }
}

/** Built-in codes plus the sandcore products API list. The API failing only leaves the built-in codes. */
async function baseCodes(ctx) {
  let fromApi = [];
  try {
    const r = await ctx.api('sandcore_products');
    const rows = Array.isArray(r?.data) ? r.data : (Array.isArray(r) ? r : []);
    fromApi = rows.map(item => String(item?.product ?? '').trim().toUpperCase()).filter(Boolean);
  } catch (error) {
    console.log('sandcore_products failed: ' + (error?.message ?? error));
  }
  return [...new Set([...BUILT_IN_PRODUCTS, ...fromApi])];
}

async function showError(ctx, message) {
  ctx.widget('addProductPopupError').setText(message);
}

export async function resetAddProduct(ctx) {
  await ctx.widget('addProductPopupInput').set({ value: '' });
  await showError(ctx, '');
}

/** Validates the typed code, publishes shared state and closes this screen. */
async function confirmPopup(ctx, set) {
  const code = String((await ctx.widget('addProductPopupInput').value()) ?? '').trim().toUpperCase();
  if (!CODE_PATTERN.test(code)) {
    await showError(ctx, 'Enter 3-20 letters, digits or "-", starting with a letter or digit.');
    return;
  }
  const known = await baseCodes(ctx);
  const added = parseList(await ctx.getVar(addedVar(set)));
  if (known.includes(code) || added.includes(code)) {
    await showError(ctx, `${code} is already in the product list.`);
    return;
  }
  await ctx.setVar(addedVar(set), JSON.stringify([...added, code]));
  await ctx.setVar(selectedVar(set), code);
  ctx.closePopup();
}

/** Runs on the PAGE host; no popup script accesses parent widgets. */
async function watchAddedProducts(ctx, set) {
  const known = await baseCodes(ctx);
  let previous;
  const refresh = async () => {
    const raw = await ctx.getVar(addedVar(set));
    const selected = String((await ctx.getVar(selectedVar(set))) ?? '');
    const state = JSON.stringify([raw, selected]);
    if (state === previous) return;
    previous = state;
    const added = parseList(raw);
    if (!added.length) return;
    const options = [...new Set([...known, ...added])].map(value => ({ label: value, value }));
    ctx.widget(`sET${set}ProductCode`).set({ options, value: selected });
    const applied = String((await ctx.getVar(appliedVar(set))) ?? '').trim().toUpperCase();
    if (selected !== applied) ctx.widget('button').set(PENDING_STYLE);
  };
  await refresh();
  ctx.every(500, refresh);
}

export const watchAddedProducts1 = ctx => watchAddedProducts(ctx, 1);
export const watchAddedProducts4 = ctx => watchAddedProducts(ctx, 4);
export async function confirmAddProduct1(ctx) { await confirmPopup(ctx, 1); }
export async function confirmAddProduct4(ctx) { await confirmPopup(ctx, 4); }
