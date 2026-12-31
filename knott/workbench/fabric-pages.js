import {allowsAuthoring} from './experience.js?v=1.5.0-alpha.1';
import {savedThreads,pageThread,connectableWeave,filterSavedThread} from '../core/saved-threads.js?v=1.5.0-alpha.2';
import {operators} from '../core/conditions.js?v=04.14.1';
import {el, button, display, icon} from './dom.js';
import {groupedOptions, weaveKind, threadOptions} from './authoring-choices.js?v=1.2.1';
import {parse,stringify} from '../core/yaml.js';
import {authoredPages,pageLayouts,pageTypes,pageRegions,hasPageSource,pageCatalogues} from '../core/pages.js?v=1.5.0-alpha.4';
import {siteNavigation,resolveNavigation} from '../core/navigation.js?v=1.5.0-alpha.2';
import {slugify,stringPath} from '../core/routes.js';
import {loadThemeContract} from '../core/theme-contract.js?v=1.5.0-alpha.2';

// Author Pages through declared layouts and ordered components, not arbitrary HTML.
export function mountFabricPages({host,knott,notify,onDirty=()=>{},getAuthoringLevel=()=> 'advanced'}) {
  let source,config,pages=[],selected=null,form=null,dirty=false,busy=false,loaded=false,preview=false,contract=null,catalogues={weaves:[],chains:[]};
  let mode='pages',nav=null,threadDraft=[],threadSelected=null;
  let level=getAuthoringLevel();
  const allows=capability=>allowsAuthoring(level,capability);
  // A dirty session keeps its original controls until saved or discarded.
  function applyLevel(){
    if(dirty||busy)return false;
    const next=getAuthoringLevel();if(next===level)return false;
    level=next;if(!allows('fabric.threads')&&mode==='threads')mode='pages';
    return true;
  }
  const clone=v=>structuredClone(v);
  const sidebar=el('aside',null,'fabric-page-list'), detail=el('section',null,'fabric-page-detail');
  const toolbar=el('div',null,'fabric-toolbar');
  host.replaceChildren(toolbar,sidebar,detail);
  function mark(value){dirty=value;for(const control of toolbar.querySelectorAll('button'))if(control.dataset.fabricDirty==='true')control.disabled=!dirty;onDirty();}
  function canLeave(){return !busy&&(!dirty||confirm('Discard the unsaved Fabric changes?'));}
  function open(id){threadDraft=clone(savedThreads(config));if(!threadDraft.some(t=>t.id===threadSelected))threadSelected=threadDraft[0]?.id||null;nav=clone(siteNavigation(config,pages));preview=false;selected=id;form=id?clone(pages.find(p=>p.id===id)):null;mark(false);render();}
  async function refresh(){
    if(busy)return;
    if(dirty){catalogues=await pageCatalogues(config,(path,options)=>knott.readFile(path,{...options,fresh:true}));render();return;}
    source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);
    [contract,catalogues]=await Promise.all([loadThemeContract(knott,config.fabric?.theme||'index',{fresh:true}),pageCatalogues(config,(path,options)=>knott.readFile(path,{...options,fresh:true}))]);loaded=true;
    open(pages.some(p=>p.id===selected)?selected:pages[0]?.id||null);
  }
  function add(){if(!canLeave())return;let id='page',n=2;while(pages.some(p=>p.id===id))id=`page-${n++}`;
    const name=Object.keys(config.strings)[0];if(!name){notify('Create a String in Workbench first.','error');return;}
    preview=false;selected=null;form={id,title:'',path:'',type:'collection',source:{string:name},layout:'list'};mark(true);render();
  }
  function field(label,control){const row=el('label',null,'fabric-field');row.append(el('span',label),control);detail.append(row);return control;}
  function text(label,key,placeholder=''){const input=el('input');input.type='text';input.name=`page-${key}`;input.value=form[key]||'';input.placeholder=placeholder;input.addEventListener('input',()=>{form[key]=input.value;mark(true);});return field(label,input);}
  function select(label,items,value,change){const input=el('select');input.name=`page-${label.toLowerCase().replaceAll(' ','-')}`;groupedOptions(input,items.map(([value,label,group])=>({value,label,group})));input.value=value||'';input.addEventListener('change',()=>{if(change(input.value)!==false)mark(true);render();});return field(label,input);}
  async function saveNavigation(){
    if(busy||!dirty)return;
    busy=true;detail.inert=true;sidebar.inert=true;toolbar.inert=true;
    try{
      const next=clone(config);next.fabric={...next.fabric};
      if(nav===null)delete next.fabric.navigation;else next.fabric.navigation=clone(nav);
      siteNavigation(next,pages);
      await knott.stageConfiguration('knott.yaml',stringify(next),source);
      source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);nav=clone(siteNavigation(config,pages));mark(false);render();notify('Navigation staged. Publish to update the site.');
    }catch(error){notify(error.message,'error');}finally{busy=false;detail.inert=false;sidebar.inert=false;toolbar.inert=false;if(applyLevel())render();}
  }
  async function persist(remove=false){
    if(mode==='navigation')return saveNavigation();
    if(mode==='threads')return saveThreads();
    if(busy||!form||(!dirty&&!remove))return;
    if(remove&&!confirm('Remove this Page? Its source data will be retained.'))return;
    busy=true;detail.inert=true;sidebar.inert=true;toolbar.inert=true;try{
      const next=clone(config),list=clone(pages);let savedId=selected;
      if(remove){if(selected)list.splice(list.findIndex(p=>p.id===selected),1);}
      else {
        const item=clone(form);item.title=item.title.trim();item.path=item.path.trim().replace(/^\/+|\/+$/g,'');
        if(!selected){let id=slugify(item.title)||item.id;if(!/^[a-z]/.test(id))id=`page-${id}`;let n=2,base=id;while(list.some(p=>p.id===id))id=`${base}-${n++}`;item.id=id;list.push(item);}else list[list.findIndex(p=>p.id===selected)]=item;
        savedId=item.id;
      }
      next.fabric={...next.fabric,pages:list};
      await knott.stageConfiguration('knott.yaml',stringify(next),source);
      mark(false);source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);
      open(remove?pages[0]?.id||null:savedId);notify(remove?'Page removal staged.':'Page staged. Publish to build its URL.');
    }catch(error){notify(error.message,'error');}finally{busy=false;detail.inert=false;sidebar.inert=false;toolbar.inert=false;if(applyLevel())render();}
  }
  const titleCase=v=>v[0].toUpperCase()+v.slice(1);
  const componentKind=c=>c.kind==='chain'?{label:'Chain',icon:'waypoints'}:weaveKind(catalogues.weaves.find(w=>w.id===c.id)?.type);
  const kindLabel=c=>componentKind(c).label;
  const componentName=c=>catalogues[c.kind==='weave'?'weaves':'chains'].find(item=>item.id===c.id)?.name||c.id;
  const theme=()=>config.fabric?.theme||'index';
  function placements(region){return (form.components||[]).filter(c=>c.region===region);}
  function editComponents(region){
    const section=el('section',null,'fabric-component-group');
    section.append(el('h3',region==='before'?'Before content':region==='after'?'After content':'Main content'));
    const items=placements(region);
    for(const [i,c] of items.entries()){
      const entry=el('div',null,'fabric-placement');const row=el('div',null,'fabric-component-row');
      const label=el('span',null,'fabric-component-label');label.append(icon(componentKind(c).icon),el('span',componentName(c)),el('small',kindLabel(c),'muted'));row.append(label);
      function move(delta){if(i+delta<0||i+delta>=items.length)return;const a=form.components.indexOf(c),b=form.components.indexOf(items[i+delta]);[form.components[a],form.components[b]]=[form.components[b],form.components[a]];mark(true);render();}
      const action=(label,fn,glyph)=>{const b=button('',fn,'icon-button',glyph);b.title=label;b.setAttribute('aria-label',label);return b;};
      const up=action('Move component up',()=>move(-1),'arrow-up'),down=action('Move component down',()=>move(1),'arrow-down');up.disabled=i===0;down.disabled=i===items.length-1;
      row.append(up,down,action('Remove component',()=>{form.components=form.components.filter(item=>item!==c);mark(true);render();},'trash'));
      entry.append(row);section.append(entry);
      const thread=savedThreads(config).find(t=>t.id===form.thread),item=catalogues.weaves.find(w=>w.id===c.id);
      if(c.kind==='weave'&&thread&&connectableWeave(item)&&item.source===thread.source&&(allows('fabric.context')||c.thread===true)){
        const label=el('label',null,'checkbox-label fabric-thread-check'),input=el('input');input.type='checkbox';input.checked=c.thread===true;input.disabled=!allows('fabric.context');input.setAttribute('aria-label',`Connect ${componentName(c)} to Page Thread`);
        input.addEventListener('change',()=>{if(!allows('fabric.context')){input.checked=c.thread===true;return;}if(input.checked)c.thread=true;else delete c.thread;mark(true);});label.append(input,el('span','Use Page Thread'));entry.append(label);
      }
    }
    if(form.type==='interaction'&&items.length){detail.append(section);return;}
    const choices=[];
    for(const kind of ['weave','chain'])for(const item of catalogues[kind==='weave'?'weaves':'chains'])if(!(form.components||[]).some(c=>c.kind===kind&&c.id===item.id))choices.push({kind,id:item.id,name:item.name||item.id,type:item.type});
    const row=el('div',null,'fabric-component-row fabric-component-add'), picker=el('select');picker.name=`page-add-${region}`;picker.setAttribute('aria-label',`Add ${region} component`);
    groupedOptions(picker,[{value:'',label:'Choose component…'},...choices.map((c,i)=>({value:String(i),label:c.name,group:c.kind==='chain'?'Chains':weaveKind(c.type).label})).sort((a,b)=>a.group.localeCompare(b.group)||a.label.localeCompare(b.label))]);picker.value='';picker.disabled=!choices.length;
    const add=button('Add',()=>{if(picker.value==='')return;const c=choices[Number(picker.value)];if(!c)return;(form.components??=[]).push({kind:c.kind,id:c.id,region});mark(true);render();},'','plus');add.disabled=true;picker.addEventListener('change',()=>{add.disabled=picker.value==='';});row.append(picker,add);section.append(row);detail.append(section);
  }
  async function renderPreview(ticket){
    detail.append(el('p','Content and placement preview. Theme styling and live interactions are available after publication.','hint'));
    const panel=el('section',null,'fabric-page-preview');panel.append(el('h2',form.title||'Untitled Page'),el('p',`/${form.path||'page'}/`,'muted'));
    const layout=contract?.layouts?.page?.find(l=>l.id===form.themeLayout?.id&&form.themeLayout?.theme===theme());
    if(layout)panel.append(el('p',`Layout: ${layout.label}`,'muted'));
    const region=(name)=>{for(const c of placements(name)){const box=el('div',null,'fabric-preview-component');const label=el('span',null,'fabric-component-label');label.append(icon(componentKind(c).icon),el('strong',componentName(c)));box.append(label,el('span',kindLabel(c),'muted'));panel.append(box);}};
    region('before');const body=el('div',null,'fabric-preview-content');panel.append(body);region('main');region('after');detail.append(panel);
    if(!hasPageSource(form))return;
    try{
      const [all,schema]=await Promise.all([knott.get(form.source.string),knott.schema(form.source.string)]);
      const records=filterSavedThread(pageThread(config,form),all,schema);
      const primary=schema.presentation?.primary||schema.fields.find(f=>f.type!=='relation')?.name||'id';
      const keys=[...new Set([primary,...(schema.presentation?.secondary||[])])];
      const model={records,schema,columns:keys.map(key=>({label:schema.fields.find(f=>f.name===key)?.label||key})),rows:records.map(r=>keys.map((key,i)=>display(r[key]??(i===0?r.id:null))))};
      if(ticket!==draw)return;
      if(form.type==='content'){
        const record=model.records.find(r=>r.id===form.source.knot);
        if(!record){body.append(el('p','Choose a source Knot.','hint'));return;}
        for(const f of model.schema.fields)if(Object.hasOwn(record,f.name)){const row=el('div',null,'fabric-preview-field');row.append(el('strong',f.label||f.name),el('p',display(record[f.name])));body.append(row);}
      }else{
        if(!model.rows.length){body.append(el('p','No records.','hint'));return;}
        const table=el(form.layout==='table'?'table':form.layout==='editorial'?'ol':'ul');
        if(form.layout==='table'){const head=el('thead'),tr=el('tr');for(const col of model.columns)tr.append(el('th',col.label));head.append(tr);table.append(head);const tbody=el('tbody');for(const r of model.rows.slice(0,20)){const tr=el('tr');for(const v of r)tr.append(el('td',v));tbody.append(tr);}table.append(tbody);}
        else for(const r of model.rows.slice(0,20))table.append(el('li',form.layout==='editorial'?r.join(' · '):r[0]));
        body.append(table);if(model.rows.length>20)body.append(el('p',`Showing 20 of ${model.rows.length} records.`,'hint'));
      }
    }catch(error){if(ticket===draw)body.append(el('p',error.message,'hint'));}
  }
  function renderNavigation(){
    detail.append(el('h2','Site navigation'));
    const previewPanel=el('section',null,'fabric-navigation-sticky');
    const previewBox=el('div',null,'fabric-navigation-preview');
    if(nav!==null){previewPanel.append(el('h3','Menu preview'),previewBox);detail.append(previewPanel);drawNavigationPreview();}
    if(contract?.navigation!==true)detail.append(el('p','This theme has not opted into managed navigation. Neutral Pages use this menu; existing theme menus are unchanged.','hint'));
    if(nav===null){
      detail.append(el('p','Using the theme’s default navigation.','hint'));
    }else{
      const choices=[{label:'Home',target:{kind:'home'}},...pages.map(p=>({label:p.title,target:{kind:'page',id:p.id}})),...Object.entries(config.strings).filter(([id])=>stringPath(config,id)!==null).map(([id,d])=>({label:d.label||id,target:{kind:'string',id}})),{label:'External URL',target:{kind:'external',url:''}}];
      const key=t=>t.kind+(t.id?':'+t.id:'');
      for(const [i,item] of nav.entries()){
        const group=el('section',null,'fabric-component-group'),heading=el('div',null,'fabric-component-row');
        heading.append(el('strong',`Link ${i+1}`));
        function action(label,fn,glyph){const b=button('',fn,'icon-button',glyph);b.title=label;b.setAttribute('aria-label',label);return b;}
        function move(d){[nav[i],nav[i+d]]=[nav[i+d],nav[i]];mark(true);render();}
        const up=action('Move link up',()=>move(-1),'arrow-up'),down=action('Move link down',()=>move(1),'arrow-down');up.disabled=i===0;down.disabled=i===nav.length-1;
        heading.append(up,down,action('Remove link',()=>{nav.splice(i,1);mark(true);render();},'trash'));group.append(heading);
        const input=el('input');input.type='text';input.name=`navigation-label-${i}`;input.value=item.label;input.addEventListener('input',()=>{item.label=input.value;mark(true);drawNavigationPreview();});
        const picker=el('select');picker.name=`navigation-target-${i}`;
        groupedOptions(picker,choices.map(c=>({value:key(c.target),label:c.label,group:c.target.kind==='page'?'Pages':c.target.kind==='string'?'Strings':undefined})));picker.value=key(item.target);
        picker.addEventListener('change',()=>{const c=choices.find(c=>key(c.target)===picker.value);if(!c)return;item.target=clone(c.target);mark(true);render();});
        const label=(text,control)=>{const row=el('label',null,'fabric-field');row.append(el('span',text),control);group.append(row);};
        label('Label',input);label('Destination',picker);
        if(item.target.kind==='external'){const url=el('input');url.type='url';url.name=`navigation-url-${i}`;url.value=item.target.url;url.placeholder='https://example.com/';url.addEventListener('input',()=>{item.target.url=url.value;mark(true);drawNavigationPreview();});label('URL',url);}
        detail.append(group);
      }
      if(!nav.length)detail.append(el('p','No links. The managed menu will be empty.','hint'));
    }
    function drawNavigationPreview(){previewBox.replaceChildren();if(nav===null)return;try{const items=resolveNavigation({...config,fabric:{...config.fabric,navigation:nav}});for(const item of items){const label=el('span',item.label);label.title=item.href;previewBox.append(label);}if(!items.length)previewBox.append(el('span','No links','muted'));}catch(error){previewBox.append(el('p',error.message,'hint'));}}
  }
  function canChangeContext(){
    if(allows('fabric.context')||(!form.thread&&!(form.components||[]).some(c=>c.thread===true)))return true;
    notify('Switch to Advanced to change a Page type or source with an existing Thread connection.','error');return false;
  }
  function clearPageThread(){delete form.thread;for(const c of form.components||[])delete c.thread;}
  async function saveThreads(){
    if(busy||!dirty)return;busy=true;detail.inert=true;sidebar.inert=true;toolbar.inert=true;
    try{
      const next=clone(config);next.fabric={...next.fabric,threads:clone(threadDraft)};
      // New IDs derive from the name; saved identities remain stable.
      const used=new Set(savedThreads(config).map(t=>t.id));let nextSelected=threadSelected;
      for(const t of next.fabric.threads){if(used.has(t.id))continue;let base=slugify(t.name)||'thread';if(!/^[a-z]/.test(base)||['id','constructor','prototype','__proto__'].includes(base))base=`thread-${base}`;let id=base,n=2;while(used.has(id)||next.fabric.threads.some(other=>other!==t&&other.id===id))id=`${base}-${n++}`;if(threadSelected===t.id)nextSelected=id;t.id=id;used.add(id);}
      await knott.stageConfiguration('knott.yaml',stringify(next),source);
      source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);threadSelected=nextSelected;open(selected);notify('Threads staged.');
    }catch(error){notify(error.message,'error');}finally{busy=false;detail.inert=false;sidebar.inert=false;toolbar.inert=false;if(applyLevel())render();}
  }
  function addThread(){
      const source=Object.keys(config.strings)[0];if(!source){notify('Create a String first.','error');return;}
      let id='thread',n=2;while(threadDraft.some(t=>t.id===id)||savedThreads(config).some(t=>t.id===id))id=`thread-${n++}`;
      threadDraft.push({id,name:'',source,filters:[]});threadSelected=id;mark(true);render();
  }
  async function renderThreads(ticket){
    for(const t of threadDraft){const b=button('',()=>{threadSelected=t.id;render();},'fabric-page-row');b.append(el('span',t.name||'New Thread','fabric-row-title'),el('span',config.strings[t.source]?.label||t.source,'muted'));b.setAttribute('aria-pressed',String(t.id===threadSelected));sidebar.append(b);}
    const t=threadDraft.find(t=>t.id===threadSelected);
    detail.append(el('h2',t?'Edit Thread':'Saved Threads'));
    if(t){
      const name=el('input');name.name='thread-name';name.value=t.name;name.addEventListener('input',()=>{t.name=name.value;mark(true);});field('Name',name);
      detail.append(el('p',`ID: ${t.id}`,'hint'));
      select('Thread String',Object.entries(config.strings).map(([id,d])=>[id,d.label||id]),t.source,v=>{if(t.filters.length&&!confirm('Changing the String clears conditions. Continue?'))return false;t.source=v;t.filters=[];});
      detail.append(el('h2','Conditions'));
      try{
        const schema=await knott.schema(t.source);if(ticket!==draw)return;
        const fields=[{name:'id',type:'text',label:'ID'},...schema.fields.filter(f=>f.type!=='relation'&&f.name!=='id')];
        const ops=f=>Object.keys(operators).filter(op=>['empty','filled'].includes(op)|| (f.type==='structured-list'?false:f.type==='list'?op==='contains':f.type==='boolean'?['eq','neq'].includes(op):f.type==='number'?op!=='contains':f.type==='date'?op!=='contains':['eq','neq','contains'].includes(op)));
        const initial=(f,operator)=>({field:f.name,operator:operator||ops(f)[0],...(['empty','filled'].includes(operator||ops(f)[0])?{}:{value:f.type==='number'?0:f.type==='boolean'?false:f.type==='date'?'2000-01-01':''})});
        for(const [i,r] of t.filters.entries()){
          const group=el('section',null,'fabric-component-group'),head=el('div',null,'fabric-component-row');const remove=button('',()=>{t.filters.splice(i,1);mark(true);render();},'icon-button','trash');remove.setAttribute('aria-label','Remove condition');remove.title='Remove condition';head.append(el('strong',`Condition ${i+1}`),remove);group.append(head);
          const f=fields.find(f=>f.name===r.field)||{name:r.field,type:'text',label:`${r.field} (missing)`};
          function localSelect(label,choices,value,change){const input=el('select');for(const [id,title] of choices){const o=el('option',title);o.value=id;input.append(o);}input.value=value;input.addEventListener('change',()=>{change(input.value);mark(true);render();});const row=el('label',null,'fabric-field');row.append(el('span',label),input);group.append(row);}
          localSelect('Field',fields.some(x=>x.name===f.name)?fields.map(x=>[x.name,x.label||x.name]):[[f.name,f.label],...fields.map(x=>[x.name,x.label||x.name])],r.field,v=>{t.filters[i]=initial(fields.find(x=>x.name===v));});
          const allowed=ops(f);localSelect('Comparison',[...new Set([...allowed,r.operator])].map(op=>[op,operators[op]||op]),r.operator,v=>{t.filters[i]=initial(f,v);});
          if(!['empty','filled'].includes(r.operator)){
            if(f.type==='boolean')localSelect('Value',[['true','Yes'],['false','No']],String(r.value),v=>r.value=v==='true');
            else {const input=el('input');input.name=`thread-value-${i}`;input.type=f.type==='number'?'number':f.type==='date'?'date':'text';input.value=r.value??'';if(f.type==='number')input.step='any';input.addEventListener('input',()=>{r.value=f.type==='number'?(input.value===''?null:Number(input.value)):input.value;mark(true);});const row=el('label',null,'fabric-field');row.append(el('span','Value'),input);group.append(row);}
          }
          detail.append(group);
        }
        if(!t.filters.length)detail.append(el('p','No conditions. All records are included.','hint'));
        detail.append(button('Add condition',()=>{t.filters.push(initial(fields.find(f=>f.name!=='id')||fields[0]));mark(true);render();},'','plus'));
      }catch(e){if(ticket===draw)detail.append(el('p',e.message,'hint'));}
      if(ticket!==draw)return;
    }else detail.append(el('p','Create a reusable filtered collection.','hint'));
    if(ticket!==draw)return;
  }
  let draw=0;
  function render(){
    applyLevel();const ticket=++draw;toolbar.replaceChildren();sidebar.replaceChildren();detail.replaceChildren();
    host.dataset.mode=mode;sidebar.hidden=mode==='navigation';
    const modes=el('div',null,'ui-view-switch fabric-mode-switch');modes.setAttribute('role','group');modes.setAttribute('aria-label','Fabric sections');
    for(const [label,value,glyph] of [['Pages','pages','files'],['Navigation','navigation','menu'],['Threads','threads','spool']].filter(([,value])=>value!=='threads'||allows('fabric.threads'))){const b=button(label,()=>{if(mode===value||!canLeave())return;mode=value;open(selected);},'',glyph);b.replaceChildren(icon(glyph),el('span',label,'fabric-mode-label'));b.setAttribute('aria-label',label);b.title=label;b.setAttribute('aria-pressed',String(mode===value));modes.append(b);}toolbar.append(modes);
    if(mode!=='navigation'){
      const isPage=mode==='pages',picker=el('select');picker.name=isPage?'fabric-page-picker':'fabric-thread-picker';picker.setAttribute('aria-label',isPage?'Select Page':'Select Thread');picker.className='fabric-mobile-picker';
      const entries=isPage?pages.map(p=>({value:p.id,label:p.title,group:titleCase(p.type)})):threadOptions(threadDraft,config.strings);
      const value=isPage?selected||'':threadSelected||'';
      groupedOptions(picker,[{value:'',label:isPage?(form&&!selected?'New Page':'Choose a Page'):'Choose a Thread'},...entries]);picker.value=value;
      picker.addEventListener('change',()=>{if(!picker.value||(isPage&&!canLeave())){picker.value=value;return;}if(isPage)open(picker.value);else{threadSelected=picker.value;render();}toolbar.querySelector('select')?.focus({preventScroll:true});});
      const pickerRow=el('div',null,'fabric-picker-row');const create=button(isPage?'New Page':'New Thread',isPage?add:addThread,'primary','plus');create.className+=' fabric-create';pickerRow.append(picker,create);toolbar.append(pickerRow);
    }else{
      const pickerRow=el('div',null,'fabric-picker-row');const create=button(nav===null?'Create navigation':'Add link',()=>{if(nav===null)nav=[{label:'Home',target:{kind:'home'}}];else nav.push({label:'New link',target:{kind:'home'}});mark(true);render();},nav===null?'primary':'quiet','plus');create.className+=' fabric-create';pickerRow.append(create);toolbar.append(pickerRow);
    }
    const actions=el('div',null,'fabric-toolbar-actions');
    function action(label,fn,style,glyph,dirtyOnly=false){const b=button(label,fn,style,glyph);b.replaceChildren(icon(glyph),el('span',label,'fabric-action-label'));b.setAttribute('aria-label',label);b.title=label;if(dirtyOnly){b.dataset.fabricDirty='true';b.disabled=!dirty;}actions.append(b);return b;}
    if(mode!=='pages'||form){action(mode==='pages'?'Save Page':mode==='threads'?'Save Threads':'Save Navigation',()=>persist(),'primary','floppy-disk',true);action('Discard',()=>{mark(false);void refresh().catch(e=>notify(e.message,'error'));},'quiet','xmark',true);}
    if(mode==='pages'&&selected)action('Remove Page',()=>persist(true),'destructive','trash');
    if(mode==='threads'&&threadDraft.some(t=>t.id===threadSelected))action('Remove Thread',()=>{if(!confirm('Remove this Thread definition?'))return;threadDraft=threadDraft.filter(x=>x.id!==threadSelected);threadSelected=threadDraft[0]?.id||null;mark(true);render();},'destructive','trash');
    if(mode==='navigation'&&nav!==null)action('Use theme default',()=>{if(!confirm('Restore the theme’s default menu?'))return;nav=null;mark(true);render();},'quiet','undo');
    toolbar.append(actions);
    if(mode==='navigation'){renderNavigation();return;}
    if(mode==='threads'){void renderThreads(ticket);return;}
    for(const p of pages){const item=button('',()=>{if(canLeave())open(p.id);},'fabric-page-row');item.append(el('span',p.title,'fabric-row-title'),el('span',`/${p.path}/`,'muted'));item.setAttribute('aria-pressed',String(selected===p.id));sidebar.append(item);}
    if(!pages.length)sidebar.append(el('p','No authored Pages.','hint'));
    const header=el('div',null,'fabric-pane-heading');header.append(el('h2',form?(selected?'Edit Page':'New Page'):'Fabric'));
    if(form){const toggle=el('div',null,'ui-view-switch');for(const [label,value] of [['Edit',false],['Preview',true]]){const b=button(label,()=>{preview=value;render();},'',value?'eye':'pencil');b.setAttribute('aria-pressed',String(preview===value));toggle.append(b);}header.append(toggle);}detail.append(header);
    if(!form){detail.append(el('p','Create a Page from existing content or interactions.','hint'));return;}
    if(preview){void renderPreview(ticket);return;}
    text('Page title','title');text('URL path','path','about');
    detail.append(el('p','Use a unique path, such as about or collection/history.','hint'));
    select('Page type',pageTypes.map(v=>[v,titleCase(v)]),form.type,v=>{
      if(v===form.type||!canChangeContext())return false;
      const source=hasPageSource(form),nextSource=['collection','content'].includes(v);
      const placements=form.components||[];
      if(placements.length&&((source!==nextSource)||v==='interaction')&&!confirm('Changing Page type clears component placements. Continue?'))return false;
      if((source!==nextSource)||v==='interaction')form.components=[];
      form.type=v;delete form.themeLayout;clearPageThread();
      if(nextSource){form.source={string:form.source.string||Object.keys(config.strings)[0]};}else form.source={};
    });
    if(hasPageSource(form)){
      select('Source String',Object.entries(config.strings).map(([k,d])=>[k,d.label||k]),form.source.string,v=>{if(v===form.source.string||!canChangeContext())return false;form.source.string=v;delete form.source.knot;clearPageThread();});
      if(form.type==='collection')select('Layout',pageLayouts.map(v=>[v,titleCase(v)]),form.layout||'list',v=>form.layout=v);
      else {
        const input=el('select');input.name='page-knot';input.disabled=true;field('Source Knot',input);
        const string=form.source.string;
        Promise.all([knott.get(string),knott.schema(string)]).then(([records,schema])=>{
          if(ticket!==draw)return;
          const primary=schema.presentation?.primary||'id';
          for(const [id,label] of [['','Choose a Knot'],...records.map(r=>[r.id,String(r[primary]||r.id)])]){const o=el('option',label);o.value=id;input.append(o);}
          input.value=form.source.knot||'';input.disabled=false;
          input.addEventListener('change',()=>{form.source.knot=input.value;mark(true);});
        }).catch(error=>notify(error.message,'error'));
      }
    }
    if(form.type!=='content'&&allows('fabric.context')){
      const eligible=savedThreads(config).filter(t=>form.type!=='collection'||t.source===form.source.string);
      select('Page Thread',[['','None'],...threadOptions(eligible,config.strings).map(t=>[t.value,t.label,t.group])],form.thread||'',v=>{clearPageThread();if(v)form.thread=v;});
      if(form.thread)detail.append(el('p','Connect compatible Weaves below. Chains use their existing named Thread mappings.','hint'));
    }
    if(!allows('fabric.context')&&form.thread){
      const input=el('input');input.value=savedThreads(config).find(t=>t.id===form.thread)?.name||form.thread;input.readOnly=true;input.name='page-page-thread';field('Page Thread',input);
      detail.append(el('p','Switch to Advanced in Settings > Experience to change Thread connections.','hint'));
    }
    const layouts=contract?.layouts?.page?.filter(l=>l.types.includes(form.type))||[];
    const assigned=form.themeLayout?.theme===theme()?form.themeLayout.id:'';
    select('Theme layout',[['','Neutral'],...layouts.map(l=>[l.id,l.label]),...(assigned&&!layouts.some(l=>l.id===assigned)?[[assigned,`${assigned} (unavailable)`]]:[])],assigned,v=>{if(v)form.themeLayout={theme:theme(),id:v};else delete form.themeLayout;});
    if(!layouts.length)detail.append(el('p','This theme has no declared Page layouts. Neutral layout is available.','hint'));
    detail.append(el('h2','Components'));
    for(const region of (form.type==='interaction'?['main']:hasPageSource(form)?['before','after']:pageRegions))editComponents(region);
  }
  return {refresh,applyExperience:()=>{if(loaded&&applyLevel())render();},save:()=>persist(),isDirty:()=>dirty,focus:()=>host.focus(),get loaded(){return loaded;}};
}
