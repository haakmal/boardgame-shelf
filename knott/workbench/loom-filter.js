/** The Filter Weave editor uses existing Loom field and button primitives. */
import {filterKinds, filterFields, initialFilterControl} from '../core/filter-controls.js?v=0.6.0-rc.5&patch=04.12.1';
import {el, button, helpHint} from './dom.js';

export function renderFilterEditor(section, {config, schema, field, option, textControl, changed}) {
  section.replaceChildren();
  const thread=textControl('thread',config.thread||'',value=>{config.thread=value;});thread.placeholder='e.g. shelf';
  section.append(field('Thread',thread,'Choose a name for this page-local view. Filters using the same Thread and String can share their conditions. No data is saved when someone filters.'));
  const head=el('div',null,'field-head loom-section-head');head.append(el('h3','Controls'),helpHint('Each control adds a restriction to the Thread. Multiple controls match together. Multiple values within one selection match any selected value. Clear removes visitor restrictions, not saved conditions.','Help: Filter controls'));section.append(head);
  const rows=el('div',null,'loom-rules');section.append(rows);
  const available=Object.keys(filterKinds).filter(kind=>filterFields(schema,kind).length >= (kind==='range-contains'?2:1));
  function choice(name, value, options, change) {
    const select=el('select');select.name=name;
    if(!options.some(([key])=>key===value))select.append(option(value||'',value?`${value} — unavailable`:'Choose…'));
    for(const [key,label] of options)select.append(option(key,label));select.value=value||'';
    select.addEventListener('change',async()=>{change(select.value);await changed();});return select;
  }
  function draw() {
    rows.replaceChildren();
    if(!config.controls?.length)rows.append(el('p','Add a control to begin.','loom-muted'));
    (config.controls||[]).forEach((control,i)=>{
      const row=el('div',null,'loom-rule');
      const key=`filter-control-${i}`;
      row.append(field('Control',choice(`${key}-kind`,control.kind,available.map(kind=>[kind,filterKinds[kind].label]),kind=>{
        const next=initialFilterControl(schema,kind,control.id);config.controls[i]=next;draw();
        [...rows.querySelectorAll('select')].find(node=>node.name===`${key}-kind`)?.focus();
      })));
      row.append(field('Label',textControl(`${key}-label`,control.label,value=>{control.label=value;})));
      const fields=filterFields(schema,control.kind).map(f=>[f.name,f.label||f.name]);
      const chooseField=(label,property)=>row.append(field(label,choice(`${key}-${property}`,control[property],fields,value=>{
        const previous=fields.find(([key])=>key===control[property]);control[property]=value;
        if(property==='field'&&control.label===(previous?.[1]||previous?.[0])){control.label=fields.find(([key])=>key===value)?.[1]||value;draw();}
      }))); 
      if(control.kind==='range-contains'){chooseField('Minimum field','minField');chooseField('Maximum field','maxField');}
      else chooseField('Field','field');
      if(control.kind==='toggle')row.append(field('Match',choice(`${key}-match`,String(control.match??true),[['true','Yes'],['false','No']],value=>{control.match=value==='true';})));
      const actions=el('div',null,'loom-selection-actions');
      const move=(offset)=>{const other=i+offset;[config.controls[i],config.controls[other]]=[config.controls[other],config.controls[i]];draw();return changed();};
      const up=button('Move up',()=>move(-1),'quiet');up.dataset.unavailable=String(i===0);
      const down=button('Move down',()=>move(1),'quiet');down.dataset.unavailable=String(i===config.controls.length-1);
      const remove=button('Remove control',async()=>{config.controls.splice(i,1);draw();await changed();add.focus();},'quiet','xmark');
      actions.append(up,down,remove);row.append(actions);rows.append(row);
    });
  }
  const add=button('Add control',async()=>{
    if(!available.length)return;config.controls??=[];let n=1;while(config.controls.some(c=>c.id===`control-${n}`))n++;
    config.controls.push(initialFilterControl(schema,available[0],`control-${n}`));draw();await changed();
    [...rows.querySelectorAll('select')].find(node=>node.name===`filter-control-${config.controls.length-1}-kind`)?.focus();
  },'quiet','plus');add.dataset.unavailable=String(!available.length);section.append(add);draw();
}
