import test from 'node:test';
import assert from 'node:assert/strict';
import {inlineSegments,atomicRange,inlineDeletion,replaceInlineSource,inlineHistory,mountInlineReferences} from '../workbench/inline-references.js';
import {mountMarkdownEditor} from '../workbench/markdown-editor.js';

const whole='[[ingredients.id=flour]]',part='[[ingredients.id=flour.quantity]]';
const source=`Add ${whole} to the bowl.\n\n## Preparation\n- Mix **gently**.\n\n\`${whole}\` \\${whole}\n\n\`\`\`\n${whole}\n\`\`\`\n`;
const applied=(s,change)=>replaceInlineSource(s,change).value;
test('inline projection retains every source character, including literal references and multiline Markdown',()=>{
  const segments=inlineSegments(source);
  assert.equal(segments.map(s=>s.text).join(''),source);
  assert.deepEqual(segments.filter(s=>s.token).map(s=>s.token),['ingredients.id=flour']);
  assert.equal(inlineSegments('').length,0);
  const adjacent=`${whole}${part}`;assert.equal(inlineSegments(adjacent).length,2);assert.equal(inlineSegments(adjacent).map(s=>s.text).join(''),adjacent);
});
test('inline selection and deletion operate on whole tokens without touching adjacent text',()=>{
  const s=`A${whole}B`,a=1,b=1+whole.length;
  assert.deepEqual(atomicRange(s,a+2,b-2),{start:a,end:b});
  assert.deepEqual(atomicRange(s,a+2),{start:b,end:b});
  assert.equal(applied(s,inlineDeletion(s,b,b,'deleteContentBackward')),'AB');
  assert.equal(applied(s,inlineDeletion(s,a,a,'deleteContentForward')),'AB');
  assert.equal(applied(s,inlineDeletion(s,b+1,b+1,'deleteContentBackward')),`A${whole}`);
  assert.equal(applied(s,{start:a,end:b,value:part}),`A${part}B`);
  assert.equal(applied(s,{start:b,end:b,value:'!'}),`A${whole}!B`);
  const emoji='A👩‍🍳B';assert.equal(applied(emoji,inlineDeletion(emoji,emoji.length-1,emoji.length-1,'deleteContentBackward')),'AB');
  assert.equal(applied('\ntext',inlineDeletion('\ntext',0,0,'deleteHardLineBackward')),'\ntext');
});
test('inline history restores source and ranges, discards redo after a new edit and clears on external changes',()=>{
  const history=inlineHistory(2),a={value:'a',start:1,end:1},b={value:'ab',start:2,end:2},c={value:'abc',start:3,end:3},d={value:'abcd',start:4,end:4};
  history.record(a);history.record(b);history.record(c);assert.deepEqual(history.back(d),c);assert.deepEqual(history.back(c),b);assert.equal(history.back(b),null);assert.deepEqual(history.forward(b),c);history.record(c);assert.equal(history.forward(d),null);history.clear();assert.equal(history.back(d),null);
});

// A small DOM/Range fixture exercises the mounted editor and source buffer.
// It deliberately does not pretend to be a real layout, selection or IME engine.
function installDOM(t){
  const previous=globalThis.document;
  let currentRange=null;
  const selection={get rangeCount(){return currentRange?1:0;},getRangeAt(){return currentRange;},removeAllRanges(){currentRange=null;},addRange(range){currentRange=range;}};
  const doc={activeElement:null,getSelection:()=>selection,createRange:()=>({setStart(node,offset){this.startContainer=node;this.startOffset=offset;},setEnd(node,offset){this.endContainer=node;this.endOffset=offset;}})};
  class Node{
    constructor(name,type=1,text=''){this.nodeName=name;this.tagName=name;this.nodeType=type;this.data=text;this._text='';this._value='';this.childNodes=[];this.parentElement=null;this.ownerDocument=doc;this.dataset={};this.attributes={};this.events={};this.style={};this.hidden=false;this.disabled=false;this.required=false;this.className='';this.classList={toggle:(name,on)=>{const set=new Set(this.className.split(/\s+/).filter(Boolean));on?set.add(name):set.delete(name);this.className=[...set].join(' ');}};}
    get children(){return this.childNodes.filter(n=>n.nodeType===1);}
    get firstChild(){return this.childNodes[0]||null;}
    get isConnected(){return true;}
    get offsetWidth(){return 200;}
    get textContent(){return this.nodeType===3?this.data:this._text+this.childNodes.map(n=>n.textContent).join('');}
    set textContent(value){if(this.nodeType===3){this.data=String(value);return;}this.replaceChildren();this._text=String(value??'');}
    get value(){return this._value;}
    set value(value){this._value=String(value);this.selectionStart=this.selectionEnd=this._value.length;}
    setSelectionRange(start,end){this.selectionStart=Math.min(this.value.length,start);this.selectionEnd=Math.min(this.value.length,end);}
    setRangeText(value,start,end){this.value=this.value.slice(0,start)+value+this.value.slice(end);this.setSelectionRange(start+value.length,start+value.length);}
    detach(){if(this.parentElement){this.parentElement.childNodes=this.parentElement.childNodes.filter(n=>n!==this);this.parentElement=null;}}
    append(...nodes){for(const node of nodes){if(node.nodeType===11){this.append(...node.childNodes.slice());continue;}node.detach();this.childNodes.push(node);node.parentElement=this;}}
    prepend(...nodes){for(const node of nodes.reverse()){node.detach();this.childNodes.unshift(node);node.parentElement=this;}}
    replaceChildren(...nodes){for(const child of this.childNodes)child.parentElement=null;this.childNodes=[];this._text='';this.append(...nodes);}
    replaceWith(node){const parent=this.parentElement,index=parent.childNodes.indexOf(this);node.detach();parent.childNodes[index]=node;node.parentElement=parent;this.parentElement=null;}
    contains(node){return node===this||this.childNodes.some(n=>n.contains(node));}
    setAttribute(key,value){this.attributes[key]=String(value);}
    getAttribute(key){return this.attributes[key]??null;}
    addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
    fire(name,props={}){const e={target:this,cancelable:true,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...props};for(const fn of this.events[name]||[])fn(e);return e;}
    focus(){doc.activeElement=this;this.fire('focus');}
    getBoundingClientRect(){return {left:0,top:0,bottom:20,width:320};}
    querySelectorAll(query){const match=node=>query[0]==='.'?node.className.split(/\s+/).includes(query.slice(1)):query.includes('[')?node.nodeName==='BUTTON'&&node.getAttribute('aria-pressed')==='true':node.nodeName===query.toUpperCase();return this.childNodes.flatMap(node=>[...(match(node)?[node]:[]),...node.querySelectorAll(query)]);}
    querySelector(query){return this.querySelectorAll(query)[0]||null;}
  }
  doc.createElement=tag=>new Node(tag.toUpperCase());doc.createTextNode=text=>new Node('#text',3,text);doc.createDocumentFragment=()=>new Node('#document-fragment',11);
  globalThis.document=doc;t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});return doc;
}
function fixture(doc){
  const input=doc.createElement('textarea');input.name='method';input.value=source;input.setSelectionRange(0,0);let quantity=2,commits=0;
  const refs={choices:()=>[{kind:'item',value:'ingredients.id=flour',label:`${quantity} kg flour`,part:'Whole item',source:'Ingredients',itemId:'flour'},{kind:'subfield',value:'ingredients.id=flour.quantity',label:`${quantity} kg flour`,part:'Quantity',source:'Ingredients',itemId:'flour'},{kind:'subfield',value:'ingredients.id=flour.unit',label:`${quantity} kg flour`,part:'Unit',source:'Ingredients',itemId:'flour'},{kind:'field',value:'servings',label:'Servings',part:'Field'}],resolveReference:token=>({'ingredients.id=flour':{text:`${quantity} kg flour`},'ingredients.id=flour.quantity':{text:String(quantity)},'ingredients.id=flour.unit':{text:'kg'},servings:{text:'4'}}[token]||null)};
  return {input,refs,quantity:n=>quantity=n,commit:()=>commits++,commits:()=>commits};
}
test('mounted inline editor changes a part, resolves live values, copies source, undoes and switches without committing view changes',t=>{
  const doc=installDOM(t),f=fixture(doc);let picked;
  const editor=mountInlineReferences(f.input,f.refs,{commit:f.commit,onPicker:span=>picked=span});editor.enable();
  assert.equal(f.input.value,source);assert.equal(f.commits(),0);const chip=()=>editor.surface.querySelector('.inline-reference-token');assert.equal(chip().firstChild.textContent,'2 kg flour');
  f.quantity(3);editor.sync();assert.equal(chip().firstChild.textContent,'3 kg flour');assert.equal(f.input.value,source);assert.equal(f.commits(),0);
  chip().fire('click');const menu=editor.host.querySelector('.inline-reference-menu');assert.equal(menu.hidden,false);assert.equal(chip().getAttribute('aria-expanded'),'true');
  const choices=menu.querySelectorAll('button');assert.equal(choices.length,4);choices[1].fire('click');assert.equal(f.input.value,source.replace(whole,part));assert.equal(chip().firstChild.textContent,'3');assert.equal(f.commits(),1);assert.equal(menu.hidden,true);
  editor.surface.fire('keydown',{key:'z',ctrlKey:true});assert.equal(f.input.value,source);editor.surface.fire('keydown',{key:'z',ctrlKey:true,shiftKey:true});assert.equal(f.input.value,source.replace(whole,part));
  const start=f.input.value.indexOf(part),end=start+part.length;editor.select(start,end);let copied='';editor.surface.fire('copy',{clipboardData:{setData:(type,value)=>{assert.equal(type,'text/plain');copied=value;}}});assert.equal(copied,part);
  editor.surface.fire('beforeinput',{inputType:'deleteContentBackward'});assert.equal(f.input.value,source.replace(whole,''));assert.equal(editor.surface.querySelectorAll('.inline-reference-token').length,0);
  editor.surface.fire('paste',{clipboardData:{getData:()=>copied}});assert.equal(f.input.value,source.replace(whole,part));assert.equal(chip().firstChild.textContent,'3');
  chip().fire('click');menu.querySelectorAll('button').at(-1).fire('click');assert.equal(picked.token,'ingredients.id=flour.quantity');
  const before=f.input.value,n=f.commits();editor.disable();editor.enable();editor.disable();assert.equal(f.input.value,before);assert.equal(f.commits(),n);
});
test('Markdown toolbar remains available in inline mode, source and Preview round-trip without changing the buffer',t=>{
  const doc=installDOM(t),f=fixture(doc),wrapper=doc.createElement('div');wrapper.append(f.input);const refresh=mountMarkdownEditor(wrapper,f.input,f.commit,f.refs);
  const button=label=>wrapper.querySelectorAll('button').find(n=>n.textContent===label);
  assert.equal(f.input.hidden,false);assert.equal(wrapper.querySelector('.inline-reference-host'),null);
  button('Inline references').fire('click');assert.equal(f.input.hidden,true);assert.equal(f.input.value,source);const host=wrapper.querySelector('.inline-reference-host'),surface=host.querySelector('.inline-reference-editor');
  surface.querySelector('.inline-reference-token').fire('click');host.querySelector('.inline-reference-menu').querySelectorAll('button').at(-1).fire('click');assert.equal(wrapper.querySelector('.reference-picker').hidden,false);
  const pick=wrapper.querySelector('.reference-result');assert.ok(pick);const select=wrapper.querySelector('.reference-result-part-select');select.value='ingredients.id=flour.quantity';select.fire('change');pick.fire('click');assert.equal(f.input.value,source.replace(whole,part));
  const previous=f.input.value,n=f.commits();button('Preview').onclick();assert.equal(host.hidden,true);assert.match(wrapper.querySelector('.markdown-preview').innerHTML,/Add .*2/);button('Edit').onclick();assert.equal(host.hidden,false);button('Source').fire('click');assert.equal(f.input.hidden,false);assert.equal(f.input.value,previous);assert.equal(f.commits(),n);
  f.input.value=source;refresh(true);button('Inline references').fire('click');assert.equal(surface.querySelector('.inline-reference-token').firstChild.textContent,'2 kg flour');assert.equal(f.input.value,source);
});
test('native composition reconciliation preserves active tokens and persists only the resulting source',t=>{
  const doc=installDOM(t),f=fixture(doc),editor=mountInlineReferences(f.input,f.refs,{commit:f.commit});editor.enable();editor.select(3,3);editor.surface.fire('compositionstart');
  editor.surface.firstChild.data='Add 茶 ';editor.surface.fire('input',{isComposing:true});assert.equal(f.input.value,source);assert.equal(f.commits(),0);
  editor.surface.fire('compositionend');assert.equal(f.input.value,source.replace('Add ','Add 茶 '));assert.equal(f.commits(),1);assert.equal(editor.surface.querySelector('.inline-reference-token').firstChild.textContent,'2 kg flour');
  editor.surface.fire('keydown',{key:'z',ctrlKey:true});assert.equal(f.input.value,source);
});

test('ordinary text edits commit through recordFields and updating a different field refreshes only the resolved value',async t=>{
  const doc=installDOM(t),{recordFields}=await import('../workbench/fields.js');
  const data={id:'recipe',servings:4,method:'Serve [[servings]].'},changes=[];
  const schema={fields:[{name:'servings',type:'number',label:'Servings'},{name:'method',type:'markdown',internalReferences:true,label:'Method'}]};
  const form=await recordFields(schema,data,{get:async()=>[],schema:async()=>({fields:[]})},key=>changes.push(key),{source:'recipes'});
  const raw=form.querySelector('textarea'),toggle=form.querySelector('.inline-reference-toggle');raw.setSelectionRange(raw.value.length,raw.value.length);toggle.fire('click');
  const surface=form.querySelector('.inline-reference-editor');assert.equal(surface.querySelector('.inline-reference-value').textContent,'4');assert.deepEqual(changes,[]);
  surface.fire('beforeinput',{inputType:'insertText',data:' Enjoy!'});assert.equal(data.method,'Serve [[servings]]. Enjoy!');assert.deepEqual(changes,['method']);
  surface.fire('beforeinput',{inputType:'insertParagraph'});surface.fire('beforeinput',{inputType:'insertText',data:'**Done**'});assert.equal(data.method,'Serve [[servings]]. Enjoy!\n**Done**');
  const input=form.querySelector('input');input.value='8';input.fire('input');assert.equal(data.servings,8);assert.equal(surface.querySelector('.inline-reference-value').textContent,'8');assert.equal(data.method,'Serve [[servings]]. Enjoy!\n**Done**');
  form.querySelector('.markdown-source-toggle').fire('click');assert.equal(raw.value,data.method);assert.equal(raw.hidden,false);
});


test('source reference backgrounds retain native editing and distinguish only active tokens',t=>{
  const doc=installDOM(t),f=fixture(doc),wrapper=doc.createElement('div');wrapper.append(f.input);const refresh=mountMarkdownEditor(wrapper,f.input,f.commit,f.refs);
  const sourceMode=wrapper.querySelector('.markdown-source-toggle'),inlineMode=wrapper.querySelector('.inline-reference-toggle'),host=wrapper.querySelector('.markdown-source-host'),mirror=wrapper.querySelector('.markdown-source-highlight');
  assert.equal(sourceMode.getAttribute('aria-label'),'Source');assert.equal(inlineMode.getAttribute('aria-label'),'Inline references');assert.equal(sourceMode.querySelector('.icon').dataset.icon,'code');assert.equal(inlineMode.querySelector('.icon').dataset.icon,'link');assert.equal(inlineMode.querySelector('.markdown-reference-label').textContent,'Inline references');
  assert.equal(sourceMode.getAttribute('aria-pressed'),'true');assert.equal(inlineMode.getAttribute('aria-pressed'),'false');assert.equal(mirror.getAttribute('aria-hidden'),'true');assert.equal(host.hidden,false);
  assert.deepEqual(mirror.querySelectorAll('mark').map(node=>node.textContent),[whole]);assert.equal(mirror.textContent,source+'\u200b');assert.equal(f.input.value,source);
  f.input.value=source.replace(whole,part);f.input.setSelectionRange(2,4);f.input.fire('input');assert.deepEqual(mirror.querySelectorAll('mark').map(node=>node.textContent),[part]);assert.equal(f.input.selectionStart,2);assert.equal(f.input.selectionEnd,4);
  f.input.scrollTop=25;f.input.scrollLeft=3;f.input.fire('scroll');assert.equal(mirror.scrollTop,25);assert.equal(mirror.scrollLeft,3);
  const value=f.input.value,n=f.commits();inlineMode.fire('click');assert.equal(host.hidden,true);assert.equal(sourceMode.getAttribute('aria-pressed'),'false');assert.equal(inlineMode.getAttribute('aria-pressed'),'true');sourceMode.fire('click');assert.equal(host.hidden,false);assert.equal(f.input.value,value);assert.equal(f.commits(),n);
  f.input.value='[[servings]]';refresh(true);assert.deepEqual(mirror.querySelectorAll('mark').map(node=>node.textContent),['[[servings]]']);
  f.input.disabled=true;refresh();assert.equal(sourceMode.disabled,true);assert.equal(inlineMode.disabled,true);
});
