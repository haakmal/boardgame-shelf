/** Read-only Filter Weave. All matching is delegated to the Thread registry. */
import {createThreadRegistry} from '../../knott/core/threads.js?v=0.6.0-rc.5&patch=04.12.1';
import {compileFilterControls, filterOptions, validateFilterControls, resolveFixedFilters} from '../../knott/core/filter-controls.js?v=0.6.0-rc.5&patch=04.12.1';
let sequence = 0;
export function mountFilterWeave(root, {knott, config, context = {}, preview = false, threads, onResult = () => {}, isCurrent = () => true}) {
  validateFilterControls(config);
  const fixed = resolveFixedFilters(config,undefined,context);
  const registry = threads || createThreadRegistry({knott});
  let thread;
  try { thread = registry.open(config.thread,config.source); }
  catch(error){if(!threads)registry.dispose();throw error;}
  const contributor = `filter-${++sequence}`, values = Object.create(null);
  const doc = root.ownerDocument || document;
  const make = (tag,text,cls) => { const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node; };
  const title=make('h3',config.name||'Filter','knott-weave-title'), fields=make('div',undefined,'knott-filter-fields knott-weave-form');
  const reset=make('button','Clear filters','knott-weave-action');reset.type='button';reset.disabled=true;
  const status=make('p','Loading…','knott-weave-status');status.setAttribute('role','status');
  const feedback=make('p','','knott-weave-status');feedback.setAttribute('role','status');
  const results=make('div',undefined,'knott-weave-output');results.hidden=!preview;
  root.replaceChildren(title,fields,reset,feedback,status,results);
  let alive=true, schema, sourceRecords, unsubscribe, invalid='', controlError='', activeControls=[];
  const current=()=>alive&&isCurrent();
  const active=()=>Object.values(values).some(v=>v!==''&&v!==false&&v!==undefined&&v!==null&&(!Array.isArray(v)||v.length)&& (typeof v!=='object'||Array.isArray(v)||Object.values(v).some(x=>x!==''&&x!==null&&x!==undefined)));
  function apply() {
    if(!current()||!schema)return;
    try {if(invalid)throw new Error(invalid);const rules=compileFilterControls(config,schema,values,context);controlError='';feedback.textContent='';thread.setFilters(contributor,rules);}
    catch(error){controlError=error.message;feedback.textContent=`${controlError} Previous filters retained.`;}
    reset.disabled=!active();
  }
  function bind(node,event,update){node.addEventListener(event,()=>{if(!current())return;update();apply();});return node;}
  function build(data) {
    schema=data.schema;sourceRecords=data.records;
    validateFilterControls(config,schema);
    const focus=doc.activeElement, previouslyFocused=activeControls.includes(focus);
    const nodes=[];activeControls=[];
    for(const c of config.controls){
      const block=make('fieldset',undefined,'knott-filter-control');block.append(make('legend',c.label));
      const input=(type,suffix,value,update)=>{const node=make('input');node.type=type;node.name=`filter-${c.id}${suffix}`;node.setAttribute('aria-label',`${c.label}${suffix==='-min'?' from':suffix==='-max'?' to':''}`);if(type==='number')node.step='any';node.value=value??'';activeControls.push(node);bind(node,'input',()=>update(node.validity?.badInput?NaN:node.value===''?'':type==='number'?Number(node.value):node.value));return node;};
      const existing=values[c.id];
      if(c.kind==='select'||c.kind==='multiselect'){
        const options=filterOptions(c,schema,sourceRecords);
        const chosen=c.kind==='select'?(existing?[existing]:[]):existing||[];
        for(const v of chosen)if(!options.some(o=>o.value===v))options.push({value:v,label:`${v} (no longer present)`});
        if(c.kind==='select'){
          const node=make('select');node.name=`filter-${c.id}`;node.setAttribute('aria-label',c.label);const any=make('option','Any');any.value='';node.append(any);
          for(const o of options){const opt=make('option',o.label);opt.value=o.value;node.append(opt);}node.value=existing||'';activeControls.push(node);bind(node,'change',()=>{values[c.id]=node.value;});block.append(node);
        }else{
          const list=make('div',undefined,'knott-filter-options');
          for(const o of options){const label=make('label',undefined,'knott-weave-checkbox');const node=make('input');node.type='checkbox';node.name=`filter-${c.id}`;node.value=o.value;node.checked=chosen.includes(o.value);activeControls.push(node);bind(node,'change',()=>{const next=new Set(values[c.id]||[]);if(node.checked)next.add(o.value);else next.delete(o.value);values[c.id]=[...next];});label.append(node,make('span',o.label));list.append(label);}if(!options.length)list.append(make('p','No values available.','knott-weave-note'));block.append(list);
        }
      }else if(c.kind==='toggle'){
        const label=make('label',undefined,'knott-weave-checkbox');const node=make('input');node.type='checkbox';node.name=`filter-${c.id}`;node.checked=existing===true;activeControls.push(node);bind(node,'change',()=>{values[c.id]=node.checked;});label.append(node,make('span',c.match===false?'No only':'Yes only'));block.append(label);
      }else if(c.kind==='number-range'||c.kind==='date-range'){
        const pair=make('div',undefined,'knott-filter-range');for(const bound of ['min','max']){const label=make('label',bound==='min'?'From':'To');label.append(input(c.kind==='date-range'?'date':'number',`-${bound}`,existing?.[bound],v=>{values[c.id]={...values[c.id],[bound]:v};}));pair.append(label);}block.append(pair);
      }else{const node=input(c.kind==='search'?'search':'number','',existing,v=>{values[c.id]=v;});node.placeholder=c.kind==='search'?'Search…':'Any';block.append(node);}
      nodes.push(block);
    }
    fields.replaceChildren(...nodes);reset.disabled=!active();
    if(previouslyFocused)activeControls.find(node=>node.name===focus.name&&(node.type!=='checkbox'||node.value===focus.value))?.focus?.();
  }
  function render(snapshot){
    if(!current())return;
    const data=thread.sourceSnapshot();
    if(data&&(data.records!==sourceRecords||data.schema!==schema)){
      try{invalid='';build(data);}catch(error){invalid=error.message;fields.replaceChildren();activeControls=[];reset.disabled=true;}
    }
    for(const node of activeControls)node.disabled=!data||!!invalid;
    if(!data||invalid)reset.disabled=true;
    status.textContent=invalid|| (snapshot.status==='error'?snapshot.error:snapshot.status==='loading'?'Loading…':`${snapshot.matchingCount} matching ${snapshot.matchingCount===1?'knot':'knots'} of ${snapshot.totalCount}`);
    if(preview){results.replaceChildren();if(snapshot.status==='ready'&&!invalid){const primary=schema?.presentation?.primary||schema?.fields?.find(f=>f.type!=='relation')?.name||'id';const list=make('ul',undefined,'knott-weave-list');for(const knot of snapshot.records.slice(0,20))list.append(make('li',String(knot[primary]??knot.id)));if(snapshot.matchingCount>20)list.append(make('li',`… and ${snapshot.matchingCount-20} more`));if(!snapshot.matchingCount)results.append(make('p','No matching knots.'));else results.append(list);}}
    if(snapshot.status==='ready'&&!invalid&&!controlError)onResult({inputCount:snapshot.totalCount,matchingCount:snapshot.matchingCount,matches:snapshot.records,result:snapshot.records});
  }
  const clear=()=>{if(!current()||!schema||invalid)return;for(const key of Object.keys(values))delete values[key];build(thread.sourceSnapshot());apply();};
  reset.addEventListener('click',clear);
  try{thread.setFilters(contributor,fixed);unsubscribe=thread.subscribe(render);}catch(error){try{thread.clearFilters(contributor);}finally{if(!threads)registry.dispose();}throw error;}
  return ()=>{if(!alive)return;alive=false;unsubscribe?.();reset.removeEventListener?.('click',clear);if(!threads)registry.dispose();else {try{thread.clearFilters(contributor);}catch{/* owner may have disposed */}}};
}
