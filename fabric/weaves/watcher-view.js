import {startWatcherSession,testWatcherChain} from './watcher.js?v=1.5.0-alpha.4';

/** Loom previews never arm the writer. Published placements require an explicit click. */
export function mountWatcherView({host,knott,chain,writer,presentation='preview',onClose,onBusy=()=>{},showBack=true,initialMode='stage'}){
  const preview=presentation==='preview',doc=host.ownerDocument||globalThis.document;
  const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(label,fn)=>{const b=el('button',label,'quiet');b.type='button';b.addEventListener('click',fn);return b;};
  const root=el('div',null,'loom-chain-run knott-chain-view'+(preview?'':' knott-chain-standard'));
  const head=el('div',null,'loom-chain-head');head.append(el('h2',chain.name));if(preview&&onClose&&showBack)head.append(button('Weave preview',onClose));
  const w=chain.stages[0].weave,notice=el('p','Preparing Watcher…','loom-muted');notice.setAttribute('role','status');
  const description=el('p',`${w.source} · Knot ${w.event}${w.changedField?' · '+w.changedField:''}`,'loom-muted');
  const actions=el('div',null,'loom-chain-head'),results=el('div',null,'loom-chain-run-stages');
  root.append(head,description);if(preview)root.append(el('p','Simulate a matching event using an existing Knot. No records are saved.','loom-muted'));root.append(actions,notice,results);host.replaceChildren(root);
  let alive=true,working=false,session=null,snapshot=null;
  function lock(value){working=value;onBusy(value);}
  function render(state){if(!alive)return;snapshot=state;
    notice.textContent=state.active?(state.busy?`Processing · ${state.pending} pending`:'Watching this session.'):state.reason||'Not watching.';
    if(toggle){toggle.textContent=state.active?'Stop Watcher':'Enable Watcher';toggle.disabled=!state.active&&(state.busy||working);}
    results.replaceChildren(el('p',`${state.total} event outcomes · session only${state.discarded?` · ${state.discarded} discarded`:``}`,'loom-muted'));
    for(const r of state.receipts){const row=el('section',null,'loom-chain-run-stage');row.append(el('strong',`${r.type} · ${r.status}`),el('p',`${r.recordId} · ${r.completedActions} Action${r.completedActions===1?'':'s'} completed`,'loom-muted'));if(r.error)row.append(el('p',r.error,'loom-chain-error'));results.append(row);}
  }
  const toggle=preview?null:button('Enable Watcher',async()=>{
    if(!alive||working)return;if(snapshot?.active){session.stop();return;}
    if(!writer||initialMode==='test')return;
    if(!globalThis.confirm('Enable this Watcher for the open application? Matching new record events can create additional Knots. No automatic publication or replay.'))return;
    lock(true);toggle.disabled=true;notice.textContent='Preparing Watcher…';
    try{const client=typeof writer==='function'?await writer():writer;
      if(!alive)return;const started=await startWatcherSession({knott:client,chain,onChange:render});if(!alive){started.stop();return;}session=started;render(session.snapshot());}
    catch(e){notice.textContent=e.message;}
    finally{lock(false);if(alive)toggle.disabled=!!snapshot?.busy&&!snapshot?.active;}
  });
  async function prepare(){
    try{if(preview){const rows=await knott.get(w.source);if(!alive)return;
        const label=el('label',null,'loom-field'),picker=el('select');picker.setAttribute('aria-label','Sample Knot');label.append(el('span','Sample Knot'),picker);const schema=await knott.schema(w.source);if(!alive)return;
        for(const r of rows){const o=el('option',String(r[schema.presentation?.primary||schema.fields[0]?.name]??r.id));o.value=r.id;picker.append(o);}if(rows.length)picker.value=rows[0].id;
        const test=button('Test event',async()=>{if(!alive||working||!picker.value)return;lock(true);test.disabled=picker.disabled=true;try{const result=await testWatcherChain({knott,chain,recordId:picker.value});if(alive){notice.textContent=result.status==='tested'?`Validated ${result.completedActions} Action${result.completedActions===1?'':'s'} · not saved.`:result.status==='skipped'?'Sample does not match the conditions.':`${result.status}: ${result.error||''}`;}}catch(e){if(alive)notice.textContent=e.message;}finally{lock(false);if(alive)test.disabled=picker.disabled=false;}});test.disabled=!rows.length;actions.append(label,test);notice.textContent=rows.length?'Choose a sample to test.':'Add an existing sample Knot to test.';
      }else{actions.append(toggle);toggle.disabled=!writer||initialMode==='test';notice.textContent=toggle.disabled?'Recording unavailable.':'Not watching. Enable to process new events on this client.';}
    }catch(e){if(alive)notice.textContent=e.message;}
  }
  const ready=prepare();return {ready,isBusy:()=>working,destroy(){if(!alive)return;alive=false;session?.stop();onBusy(false);host.replaceChildren();}};
}
