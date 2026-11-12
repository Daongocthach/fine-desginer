// Add Product popup of SC Set 1 and SC Set 4 (screens "SC Set 1" and "SC Set 4").
// The popup widgets (names addProductPopup*) stay hidden until openAddProductN runs.
// A code added here is appended to the product select of that set and to its APPLY state. It is kept in the
// variable sETnAdded only; it is not saved to the product master (POST /api/sandcore/products) until the runtime
// has a REST API for it, so it is lost on reload.
const BUILT_IN_PRODUCTS = ['A2512110', 'A2002041'];
const PARTS = ['Backdrop', 'Panel', 'Eyebrow', 'Title', 'Hint', 'Label', 'Input', 'Error', 'Cancel', 'Confirm'];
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

async function setPopup(ctx, visible) {
  for (const part of PARTS) {
    const widget = ctx.widget(`addProductPopup${part}`);
    if (visible) widget.show();
    else widget.hide();
  }
}

async function showError(ctx, message) {
  ctx.widget('addProductPopupError').setText(message);
}

async function openPopup(ctx) {
  await ctx.widget('addProductPopupInput').set({ value: '' });
  await showError(ctx, '');
  await setPopup(ctx, true);
}

/** Validates the typed code, adds it to the select of set N and closes the popup. */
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
  const options = [...known, ...added, code].map(value => ({ label: value, value }));
  await ctx.setVar(addedVar(set), JSON.stringify([...added, code]));
  ctx.widget(`sET${set}ProductCode`).set({ options, value: code });
  await ctx.setVar(selectedVar(set), code);
  const applied = String((await ctx.getVar(appliedVar(set))) ?? '').trim().toUpperCase();
  if (code !== applied) ctx.widget('button').set(PENDING_STYLE);
  await setPopup(ctx, false);
}

export async function openAddProduct1(ctx) { await openPopup(ctx); }
export async function openAddProduct4(ctx) { await openPopup(ctx); }
export async function closeAddProduct(ctx) { await setPopup(ctx, false); }
export async function confirmAddProduct1(ctx) { await confirmPopup(ctx, 1); }
export async function confirmAddProduct4(ctx) { await confirmPopup(ctx, 4); }
