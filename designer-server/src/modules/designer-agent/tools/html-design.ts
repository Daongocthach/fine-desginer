/**
 * HTML widget authoring contract. Inspired by ThingsBoard's separation of
 * template, styles and host-managed data, using FINE's existing sandbox API.
 * https://thingsboard.io/docs/user-guide/contribution/widgets-development/
 */
export const HTML_DESIGN_GUIDE = [
  'HTML is an additional design option alongside native catalog widgets. Use the native widgets the user asks for; never restrict the screen to HTML only. When the user requests HTML/CSS, create a catalog HTML widget with config.htmlSource and config.htmlFileName.',
  'An HTML widget contains one coherent screen or section. Set explicit screen x/y/width/height. Use semantic HTML, embedded <style>, CSS grid/flex, system fonts, inline SVG and local assets. Do not depend on Tailwind compilation, external resources, frameworks or scripts. htmlSource is at most 100000 characters.',
  'Keep data and actions host-managed. Show labeled sample values and stable data-value slots until the user binds data in the property panel. Never invent tags, htmlTagRefs or control actions. Preserve existing bindings/actions, IDs and data slots during visual edits. Do not claim static charts or controls are connected.',
  'Edit an existing HTML widget on its current ID. Preserve unrelated native widgets and do not convert or remove them unless requested. Use the native catalog for specialized runtime behavior; use get_html_design_guide for an offline HTML starter when needed.',
].join('\n');

/** A small offline starter, adapted to the draft dimensions by the model. */
export const HTML_DESIGN_EXAMPLE = {
  type: 'HTML',
  name: 'Tổng quan vận hành',
  x: 0,
  y: 0,
  width: 800,
  height: 480,
  config: {
    htmlFileName: 'overview.html',
    htmlSource: `<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui;color:#0f172a;background:#f1f5f9}
main{padding:24px;display:grid;gap:20px}header{display:flex;justify-content:space-between;align-items:center;gap:16px}
h1{margin:0;font-size:24px}p{margin:4px 0;color:#64748b;font-size:13px}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:16px}
article{padding:20px;background:#fff;border:1px solid #e2e8f0;border-radius:12px}
h2{margin:0 0 12px;font-size:14px;font-weight:500;color:#475569}
strong{font-size:32px;font-variant-numeric:tabular-nums}small{font-size:14px;color:#64748b}
.sample{padding:6px 10px;border-radius:8px;background:#e2e8f0;font-size:12px}
</style>
<main><header><div><h1>Tổng quan vận hành</h1><p>Khu xử lý nước</p></div><span class="sample">Dữ liệu mẫu</span></header>
<section class="metrics" aria-label="Chỉ số vận hành">
<article><h2>Lưu lượng</h2><strong><span data-value="flow">125.0</span> <small>m³/h</small></strong></article>
<article><h2>Áp suất</h2><strong><span data-value="pressure">3.2</span> <small>bar</small></strong></article>
<article><h2>Mức bồn</h2><strong><span data-value="level">72</span> <small>%</small></strong></article>
</section></main>`,
  },
};
