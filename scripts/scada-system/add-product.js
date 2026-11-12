// Project script "add-product.js" (SCADA_SYSTEM), popup "Thêm mã hàng" opened by the Add Product buttons of the
// Sandcore overview and the SC Set screens (CLICK -> OPEN_POPUP + loadProducts).
//  - loadProducts: list of sandcore_products (GET /api/sandcore/products) with the sets running each code
//    (sandcore_running_products, GET /api/sandcore/running-products).
//  - addProduct (Apply): POST /api/sandcore/products { product } through sandcore_add_product, then closes the popup.
//    The code goes into a raw JSON body, so it is checked first; an error stays in the popup (countLabel).
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,19}$/;
const ROWS = 6;

const rowsOf = body => (Array.isArray(body?.data) ? body.data : []);
const normalize = code => String(code ?? '').trim().toUpperCase();

function showError(ctx, message) {
  ctx.widget('countLabel').set({ text: message, color: '#ef4444' });
}

export async function addProduct(ctx) {
  const product = normalize(await ctx.widget('productInput').value());
  if (!CODE_PATTERN.test(product)) {
    showError(ctx, 'Mã không hợp lệ');
    return;
  }
  try {
    const existing = rowsOf(await ctx.api('sandcore_products')).map(item => normalize(item?.product));
    if (existing.includes(product)) {
      showError(ctx, 'Mã đã có');
      return;
    }
    await ctx.api('sandcore_add_product', { product });
  } catch (error) {
    showError(ctx, 'Lỗi: ' + String(error?.message ?? error));
    return;
  }
  await ctx.widget('productInput').set({ value: '' });
  await loadProducts(ctx);
  ctx.closePopup();
}

export async function loadProducts(ctx) {
  ctx.widget('countLabel').reset();
  try {
    const products = await ctx.api('sandcore_products');
    const running = await ctx.api('sandcore_running_products');
    const codes = [...new Set(rowsOf(products).map(item => normalize(item?.product)).filter(code => CODE_PATTERN.test(code)))];
    const setsByCode = {};
    for (const item of rowsOf(running)) (setsByCode[normalize(item?.product)] ??= new Set()).add(item.setno);
    for (let i = 0; i < ROWS; i++) {
      const code = codes[i] ?? '';
      const count = setsByCode[code]?.size ?? 0;
      ctx.widget('row' + i + 'No').set({ text: code ? String(i + 1) : '' });
      ctx.widget('row' + i + 'Code').set({ text: code });
      ctx.widget('row' + i + 'Sets').set({ text: !code ? '' : count === 0 ? 'Not in use' : count === 1 ? '1 set' : count + ' sets' });
    }
    ctx.widget('countLabel').set({ text: codes.length + ' products' });
  } catch (error) {
    showError(ctx, 'Lỗi: ' + String(error?.message ?? error));
  }
}
