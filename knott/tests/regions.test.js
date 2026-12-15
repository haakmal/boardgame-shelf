import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {regionMarkup,renderRegions} from '../core/fabric-regions.js';
import {mountRegions} from '../../fabric/regions.js';
import {referenceAttributes,applyReferenceSettings,renderReferenceSettings} from '../core/reference-themes.js';
import {assertThemeContract} from '../core/theme-contract.js';
import {parse,stringify} from '../core/yaml.js';
import {bindingScopes} from '../core/fabric-bindings.js';
const contract={format:1,name:'Example',regions:[{id:'toolbar',label:'Toolbar'},{id:'aside',label:'Aside'}]};
const placements={toolbar:['filter','count'],aside:['read']};
const slot='<div data-knott-region="toolbar"></div>';
const config={fabric:{theme:'example',themeSettings:{example:{regions:placements}}}};
function fakeDOM(){
 const doc={createElement:tag=>node(tag)};
 function node(tag='div',attrs={}){return{tagName:tag.toUpperCase(),attrs:{...attrs},ownerDocument:doc,children:[],innerHTML:'',getAttribute(k){return this.attrs[k]??null;},setAttribute(k,v){this.attrs[k]=String(v);},removeAttribute(k){delete this.attrs[k];},append(...items){this.children.push(...items);},closest(){return null;}};}
 return {node,doc};
}
test('Regions expand only authored empty slots, preserving order and unrelated HTML',()=>{
 const authored=`<script>const example=${JSON.stringify(slot)}</script><!-- ${slot} --><template>${slot}</template><h2>Keep</h2>${slot}<div data-knott-region="unknown">Keep me</div>`;
 const html=renderRegions(authored,contract,placements);assert.ok(html.includes('<h2>Keep</h2><div data-knott-region="toolbar" data-knott-region-built="">'+regionMarkup(contract,placements,'toolbar')+'</div>'));assert.ok(html.includes(`<template>${slot}</template>`));assert.ok(html.includes('<div data-knott-region="unknown">Keep me</div>'));
 assert.equal(renderRegions(authored,null,placements),authored);
 assert.throws(()=>renderRegions(slot+slot,contract,placements),/more than once/);
 assert.throws(()=>renderRegions('<div data-knott-region="toolbar"><p>Author content</p></div>',contract,placements),/empty div/);
 assert.throws(()=>regionMarkup(contract,{toolbar:['bad" onload']},'toolbar'),/Invalid Region/);
 assert.throws(()=>regionMarkup(contract,{toolbar:false},'toolbar'),/Invalid Region/);
 assert.throws(()=>bindingScopes('<section data-knott-string="games" data-knott-knot="a">'+slot+'</section>'),/outside binding scopes/);
});
test('Region runtime preserves built and authored children; invalid slots fail before mutation',async()=>{
 const {node}=fakeDOM();let reads=0;const store={config:async()=>{reads++;return config;},readFile:async()=>{reads++;return stringify(contract);}};
 const first=node('div',{'data-knott-region':'toolbar'}),second=node('div',{'data-knott-region':'aside','data-knott-region-built':''}),existing=node('section',{'data-knott-weave':'read'});second.append(existing);
 const doc={querySelectorAll:()=>[first,second]};await mountRegions(doc,{knott:store});assert.deepEqual(first.children.map(n=>n.getAttribute('data-knott-weave')),['filter','count']);assert.equal(second.children[0],existing);assert.equal(reads,2);
 const mounted=first.children[0];await mountRegions(doc,{knott:store});assert.equal(first.children[0],mounted);assert.equal(reads,2);
 const empty=node('div',{'data-knott-region':'toolbar'}),invalid=node('div',{'data-knott-region':'aside'});invalid.append(node('h2'));
 await assert.rejects(mountRegions({querySelectorAll:()=>[empty,invalid]},{knott:store}),/empty div/);assert.equal(empty.children.length,0);assert.equal(invalid.children.length,1);
});
test('Reference theme controls have safe CSS attributes and matching browser/static application',async()=>{
 const {node,doc}=fakeDOM();doc.body=node('body',{'class':'authored'});
 const settings={fabric:{themeSettings:{editorial:{settings:{density:'compact',width:'wide',metadata:false,numbering:false}}}}};
 const attrs=referenceAttributes(settings,'editorial');assert.deepEqual(attrs,{'data-knott-reference-theme':'editorial','data-knott-density':'compact','data-knott-width':'wide','data-knott-metadata':'false','data-knott-numbering':'false'});
 applyReferenceSettings(doc,settings,'editorial');for(const [key,val] of Object.entries(attrs))assert.equal(doc.body.getAttribute(key),val);
 const built=renderReferenceSettings('<html><body class="authored"><p>Keep</p></body></html>',settings,'editorial');for(const [key,val] of Object.entries(attrs))assert.ok(built.includes(`${key}="${val}"`));
 assert.match(built,/class="authored"/);assert.match(built,/<p>Keep<\/p>/);
 doc.body.setAttribute('data-knott-width','author-choice');applyReferenceSettings(doc,{},'editorial');assert.equal(doc.body.getAttribute('data-knott-width'),'author-choice');assert.equal(doc.body.getAttribute('data-knott-density'),null);assert.equal(doc.body.getAttribute('class'),'authored');
 assert.deepEqual(referenceAttributes(settings,'custom'),{});assert.equal(renderReferenceSettings('<body></body>',{},'index'),'<body></body>');
 for(const name of ['index','editorial','table']){
  const theme=assertThemeContract(parse(await readFile(new URL(`../../fabric/themes/${name}/theme.yaml`,import.meta.url),'utf8')));const css=await readFile(new URL(`../../fabric/themes/${name}/style.css`,import.meta.url),'utf8');
  assert.ok(theme.settings.every(s=>s.group==='appearance'));assert.match(css,/data-knott-density="compact"/);assert.match(css,/data-knott-width="wide"/);assert.equal(theme.regions.length,2);
 }
});
