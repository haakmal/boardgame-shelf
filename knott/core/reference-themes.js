import {htmlTokens} from './fabric-bindings.js?v=1.5.0-alpha.2';
const themes=new Set(['index','editorial','table']);
const values={density:['compact','comfortable'],width:['default','wide'],metadata:[true,false],numbering:[true,false]};
export function referenceAttributes(config,id) {
  if(!themes.has(id))return {};
  const saved=config.fabric?.themeSettings?.[id]?.settings||{},attrs={};
  for(const [key,options] of Object.entries(values))if(options.includes(saved[key]))attrs[`data-knott-${key}`]=String(saved[key]);
  return Object.keys(attrs).length?{'data-knott-reference-theme':id,...attrs}:{};
}
const applied=new WeakMap();
export function applyReferenceSettings(doc,config,id) {
  const body=doc.body;if(!body)return;
  // Only remove attributes this renderer previously applied. Authored
  // attributes and unrelated custom themes remain untouched.
  for(const [key,value] of Object.entries(applied.get(body)||{}))if(body.getAttribute?.(key)===value)body.removeAttribute?.(key);
  const owned={};
  for(const [key,value] of Object.entries(referenceAttributes(config,id)))if(body.getAttribute?.(key)==null){body.setAttribute(key,value);owned[key]=value;}
  applied.set(body,owned);
}
export function renderReferenceSettings(html,config,id) {
  const attrs=referenceAttributes(config,id);if(!Object.keys(attrs).length)return html;
  const body=htmlTokens(html).find(t=>!t.close&&t.tag==='body');if(!body)return html;
  // Never emit duplicate attributes; authored explicit attributes win.
  const add=Object.entries(attrs).filter(([key])=>!body.attrs.has(key)).map(([key,value])=>` ${key}="${value}"`).join('');
  return html.slice(0,body.end-1)+add+html.slice(body.end-1);
}
