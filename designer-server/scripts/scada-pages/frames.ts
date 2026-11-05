import type { Page } from 'playwright-core';
import type { Extraction } from '../../src/modules/designer-agent/web-import/types';
import type { ScreenDesignWidgetDto } from '../../src/modules/screens/dto/save-screen-design.dto';

export function expandSidebarButtons(source: string) {
  return source
    .replace(
      'parseFloat(s.borderTopWidth) > 0',
      "['Top','Right','Bottom','Left'].some(side => parseFloat(s['border'+side+'Width']) > 0)",
    )
    .replace(
      "push('button',r,el.innerText || el.value || '',{icon}); return;",
      "if (el.closest('.sidebar')) push('box',r); else { push('button',r,el.innerText || el.value || '',{icon}); return; }",
    );
}
export async function measureStyles(
  page: Page,
  selector: string,
  data: Extraction,
) {
  const styles = (await page.evaluate(`(({selector,indices}) => {
    const root=document.querySelector(selector), nodes=[root,...root.querySelectorAll('*')];
    return indices.map(index => {
      const el=nodes[index], s=getComputedStyle(el), result={};
      for(const side of ['Top','Right','Bottom','Left'])
        for(const prop of ['Width','Color','Style']) result['border'+side+prop]=s['border'+side+prop];
      for(const corner of ['TopLeft','TopRight','BottomRight','BottomLeft']) result['border'+corner+'Radius']=s['border'+corner+'Radius'];
      let opacity=1;
      for(let ancestor=el;ancestor;ancestor=ancestor.parentElement) opacity*=Number(getComputedStyle(ancestor).opacity);
      result.opacity=String(opacity);
      return result;
    });
  })(${JSON.stringify({ selector, indices: data.elements.map((e) => e.index) })})`)) as Record<
    string,
    string
  >[];
  data.elements.forEach((item, i) => Object.assign(item.style, styles[i]));
}
const number = (value: string) => Number.parseFloat(value) || 0;
export function correctFrames(
  data: Extraction,
  widgets: ScreenDesignWidgetDto[],
) {
  return widgets.flatMap((widget, index) => {
    const item = data.elements[index],
      s = item.style;
    if (item.role === 'image') return [widget];
    const config = widget.config as Record<string, unknown>;
    config.opacity = Number(s.opacity ?? 1);
    if (item.role === 'text') return [widget];
    const sides = ['Top', 'Right', 'Bottom', 'Left']
      .map((side) => ({
        side,
        width: number(s[`border${side}Width`]),
        color: s[`border${side}Color`],
        style: s[`border${side}Style`],
      }))
      .filter(
        (b) =>
          b.width > 0 &&
          !['none', 'hidden'].includes(b.style) &&
          b.color !== 'transparent' &&
          !/rgba\([^)]*,\s*0\s*\)/.test(b.color),
      );
    const radii = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(
      (c) => number(s[`border${c}Radius`]),
    );
    config.radius = radii.every((r) => r > 0) ? Math.max(...radii) : 0;
    const uniform =
      sides.length === 4 &&
      sides.every(
        (b) =>
          b.width === sides[0].width &&
          b.color === sides[0].color &&
          b.style === sides[0].style,
      );
    // Zero-blur inset shadows are edge accents, not outer shadow presets.
    const shadow = s.boxShadow ?? '';
    const color = shadow.match(/rgba?\([^)]*\)/)?.[0];
    const lengths = shadow
      .replace(/rgba?\([^)]*\)/g, '')
      .match(/-?[\d.]+px/g)
      ?.map(number);
    if (
      shadow.includes('inset') &&
      color &&
      lengths &&
      (lengths[2] ?? 0) === 0 &&
      (lengths[3] ?? 0) === 0 &&
      (lengths[0] === 0) !== (lengths[1] === 0)
    ) {
      const [x, y] = lengths;
      sides.push({
        side: x ? (x > 0 ? 'Left' : 'Right') : y > 0 ? 'Top' : 'Bottom',
        width: Math.abs(x || y),
        color,
        style: 'solid',
      });
      config.shadowSize = 'none';
    }
    config.borderWidth = uniform ? sides[0].width : 0;
    config.borderColor = uniform ? sides[0].color : 'transparent';
    config.stroke = 'transparent';
    if (uniform) return [widget];
    const r = { x: 0, y: 0, width: 1, height: 1, ...widget.position };
    return [
      widget,
      ...sides.map((b) => ({
        type: 'RECTANGLE',
        name: `${widget.name}Border${b.side}`,
        position: {
          x: (r.x ?? 0) + (b.side === 'Right' ? r.width - b.width : 0),
          y: (r.y ?? 0) + (b.side === 'Bottom' ? r.height - b.width : 0),
          width: ['Left', 'Right'].includes(b.side) ? b.width : r.width,
          height: ['Top', 'Bottom'].includes(b.side) ? b.width : r.height,
        },
        config: {
          fill: b.color,
          background: b.color,
          borderWidth: 0,
          stroke: 'transparent',
          radius: 0,
          opacity: config.opacity,
        },
        actions: [],
        bindings: [],
      })),
    ];
  });
}
