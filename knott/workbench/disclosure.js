import {el} from './dom.js';

/** Native, keyboard-operable section. Menus and help popovers use their own patterns. */
export function disclosure(label,{open=false,className='',onToggle}={}) {
  const root=el('details',null,`disclosure-section${className?' '+className:''}`);
  const summary=el('summary',label);
  const body=el('div',null,'disclosure-body');
  root.open=open;
  root.append(summary,body);
  if(onToggle)root.addEventListener('toggle',()=>onToggle(root.open));
  return {root,summary,body};
}
