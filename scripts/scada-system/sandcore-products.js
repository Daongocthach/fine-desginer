// Product code of the SC Set 1/2/3/4 screens. Options come from the running products API.
// The default is the first code the API returns; when the API fails or returns nothing, the widget shows N/A.
const FALLBACK = 'N/A';
const SETS = [1, 2, 3, 4];

export async function loadProductCodes(ctx) {
  let codes = [];
  try {
    const r = await ctx.api('running_products');
    const rows = Array.isArray(r?.data) ? r.data : [];
    codes = [...new Set(rows.map(item => item?.product).filter(code => typeof code === 'string' && code.trim()))];
  } catch (error) {
    codes = [];
  }
  const options = codes.length
    ? codes.map(code => ({ label: code, value: code }))
    : [{ label: FALLBACK, value: FALLBACK }];
  const value = codes.length ? codes[0] : FALLBACK;

  for (const set of SETS) {
    ctx.widget(`sET${set}ProductCode`).set({ options, value });
  }
}
