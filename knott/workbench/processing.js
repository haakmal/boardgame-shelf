// Reusable feedback for asynchronous Workbench operations. No artificial progress.
import {el,icon} from './dom.js';
const symbols={working:'loader-circle',success:'circle-check',error:'circle-x'};
export function processingStatus(initial){
  const node=el('div',null,'processing-status'),symbol=icon('loader-circle'),copy=el('div',null,'processing-copy');
  const title=el('p',null,'processing-title'),detail=el('p',null,'hint'),progress=el('progress'),count=el('p',null,'muted');
  progress.setAttribute('aria-label','Files checked');
  const message=el('div',null,'processing-message');message.append(title,detail);copy.append(message,progress,count);node.append(symbol,copy);
  function set({state='working',title:label,detail:message='',checked,total}){
    node.dataset.state=state;symbol.dataset.icon=symbols[state]||symbols.working;
    title.textContent=label;detail.textContent=message;detail.hidden=!message;
    const measured=Number.isInteger(total)&&total>0&&Number.isInteger(checked)&&checked>=0&&checked<=total;
    progress.hidden=count.hidden=!measured;
    if(measured){progress.setAttribute('max',String(total));progress.setAttribute('value',String(checked));count.textContent=`${checked} of ${total} files checked`;}
    else{progress.removeAttribute('value');progress.removeAttribute('max');count.textContent='';}
  }
  set(initial);return {node,set};
}
