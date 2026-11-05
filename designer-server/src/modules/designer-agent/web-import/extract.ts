import type { Page } from 'playwright-core';
import type { Extraction } from './types';

export async function extractPage(
  page: Page,
  selector: string,
): Promise<Extraction> {
  // A string keeps this browser-only code independent of the server's TS DOM libs.
  return page.evaluate(
    `((selector) => {
    const root = document.querySelector(selector);
    if (!root) throw new Error('Import root selector did not match');
    const box = r => ({x:r.x,y:r.y,width:r.width,height:r.height});
    const nodes = [root, ...root.querySelectorAll('*')];
    if (nodes.length > 1500) throw new Error('Web import exceeds 1500 elements');
    const elements = [], notes = new Set();
    const props = ['backgroundColor','backgroundImage','borderTopWidth','borderTopColor','borderTopStyle',
      'borderTopLeftRadius','boxShadow','color','fontFamily','fontSize','fontWeight','letterSpacing',
      'lineHeight','textAlign','textTransform','paddingLeft','objectFit','opacity','whiteSpace'];
    const transformed = (text,s) => s.textTransform === 'uppercase' ? text.toUpperCase()
      : s.textTransform === 'lowercase' ? text.toLowerCase()
      : s.textTransform === 'capitalize' ? text.replace(/\\b\\p{L}/gu,c=>c.toUpperCase()) : text;
    function walk(el) {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || +s.opacity === 0 || !r.width || !r.height) return;
      if (el.tagName.toLowerCase() === 'label' && ['checkbox','radio'].includes(el.control?.type) && el.contains(el.control)) { walk(el.control); return; }
      const style = Object.fromEntries(props.map(p=>[p,s[p]]));
      const index = nodes.indexOf(el), tag = el.tagName.toLowerCase();
      const iconEl = tag === 'svg' ? el : el.querySelector('svg');
      const icon = iconEl && [...iconEl.classList].find(c=>c.startsWith('lucide-'))?.slice(7);
      const name = el.id || el.getAttribute('aria-label') || el.getAttribute('class') || tag;
      const push = (role,rect,text='',extra={}) => elements.push({index,role,rect:box(rect),name,text:transformed(text,style),style,...extra});
      if (s.transform !== 'none' || s.filter !== 'none') notes.add('Transforms/filters are approximated by bounding boxes.');
      if (s.backgroundImage.includes('url(')) {
        push('image',r); notes.add('CSS background images rasterized with their contents.'); return;
      }
      if (['canvas','svg','img','video','iframe'].includes(tag)) {
        push(icon ? 'icon' : 'image',r,'',{icon}); return;
      }
      if (tag === 'button' || el.matches('a[role="button"],input[type="submit"],input[type="button"]')) {
        push('button',r,el.innerText || el.value || '',{icon}); return;
      }
      if (['input','textarea','select'].includes(tag)) {
        const type = el.type || 'text';
        if (tag === 'input' && !['text','password','email','number','checkbox','radio'].includes(type)) {
          push('image',r); notes.add('Unsupported input controls rasterized.'); return;
        }
        const role = tag === 'select' ? 'select' : ['checkbox','radio'].includes(type) ? type : 'input';
        const label = el.labels && [...el.labels].map(l=>l.innerText).join(' ').trim();
        const controlRect = ['checkbox','radio'].includes(type) && el.labels?.[0]?.contains(el) ? el.labels[0].getBoundingClientRect() : r;
        push(role,controlRect,['checkbox','radio'].includes(type) ? label || '' : '',{inputType:tag === 'textarea' ? 'textarea' : type,placeholder:el.placeholder || '',checked:el.checked,controlSize:Math.min(r.width,r.height),
          options:tag === 'select' ? [...el.options].map(o=>({label:o.text,value:o.value})) : undefined});
        return;
      }
      if ((s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || s.backgroundImage !== 'none' || parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none') push('box',r);
      for (const child of el.childNodes) {
        if (child.nodeType === Node.TEXT_NODE && child.textContent.trim() && !(tag === 'label' && ['checkbox','radio'].includes(el.control?.type))) {
          const range = document.createRange(); range.selectNodeContents(child);
          push('text',range.getBoundingClientRect(),child.textContent.replace(/\\s+/g,' ').trim());
        } else if (child.nodeType === Node.ELEMENT_NODE) walk(child);
      }
      for (const pseudo of ['::before','::after']) {
        const content = getComputedStyle(el,pseudo).content;
        if (content && !['none','normal','""'].includes(content)) notes.add('CSS pseudo-element content is not editable/imported.');
      }
    }
    walk(root);
    return {root:box(root.getBoundingClientRect()),elements,notes:[...notes]};
  })(${JSON.stringify(selector)})`,
  );
}
