import test from 'node:test';
import assert from 'node:assert/strict';
import {renderThemeChromeSettings,applyThemeChromeSettings} from '../core/theme-chrome.js';
import {assertThemeSettingsShape,mergeThemeSettings} from '../core/theme-contract.js';

function node(tag,attrs={},text=''){
  const value={tagName:tag.toUpperCase(),attrs:{...attrs},children:[],textContent:text,
    getAttribute(key){return this.attrs[key]??null;},setAttribute(key,next){this.attrs[key]=String(next);},removeAttribute(key){delete this.attrs[key];},hasAttribute(key){return Object.hasOwn(this.attrs,key);},
    append(...children){this.children.push(...children);},querySelector(selector){return this.querySelectorAll(selector)[0]||null;},
    querySelectorAll(selector){const match=child=>selector==='[data-knott-chrome]'?Object.hasOwn(child.attrs,'data-knott-chrome'):selector==='[data-knott-chrome-label]'?Object.hasOwn(child.attrs,'data-knott-chrome-label'):selector.startsWith('[data-knott-chrome-label=')?child.attrs['data-knott-chrome-label']===selector.slice(29,-2):false;return this.children.flatMap(child=>[...(match(child)?[child]:[]),...child.querySelectorAll(selector)]);}};
  return value;
}

test('theme chrome statically hides marked links and safely replaces visible labels',()=>{
  const html='<header><a data-knott-chrome="site-name"><span data-knott-chrome-label="site-name">Recipe Book</span></a><a data-knott-chrome="workbench"><span data-knott-chrome-label="workbench">Workbench</span></a><a data-knott-chrome="handbook">Guide</a></header>';
  const config={fabric:{themeSettings:{recipe:{chrome:{'site-name':{label:'The kitchen' },workbench:{visible:false,label:'Workspace'},handbook:{label:'Help'}}}}}};
  const result=renderThemeChromeSettings(html,config,'recipe');
  assert.match(result,/data-knott-chrome-label="site-name">The kitchen<\/span>/);
  assert.match(result,/<a data-knott-chrome="workbench" hidden="" aria-hidden="true">/);
  assert.match(result,/data-knott-chrome-label="workbench">Workspace<\/span>/);
  assert.match(result,/<a data-knott-chrome="handbook" aria-label="Help" title="Help">Help<\/a>/);
  assert.equal(renderThemeChromeSettings(html,{},'recipe'),html);
});

test('theme chrome recognises unmarked core links by their local project paths',()=>{
  const html='<footer><a href="../../../fabric/themes/">Themes</a><a href="../../../knott/">Workbench <span aria-hidden="true">↗</span></a></footer>';
  const config={fabric:{themeSettings:{index:{chrome:{workbench:{visible:false,label:'Workspace'},themes:{label:'Designs'}}}}}};
  const result=renderThemeChromeSettings(html,config,'index');
  assert.match(result,/<a href="\.\.\/\.\.\/\.\.\/fabric\/themes\/" aria-label="Designs" title="Designs">Designs<\/a>/);
  assert.match(result,/<a href="\.\.\/\.\.\/\.\.\/knott\/" hidden="" aria-hidden="true" aria-label="Workspace" title="Workspace">Workspace <span/);
});

test('theme chrome runtime applies and restores visibility, labels and icon-only link labels',()=>{
  const brandText=node('span',{'data-knott-chrome-label':'site-name'},'Recipe Book');
  const brand=node('a',{'data-knott-chrome':'site-name'});brand.append(brandText);
  const workbenchText=node('span',{'data-knott-chrome-label':'workbench'},'Workbench');
  const workbench=node('a',{'data-knott-chrome':'workbench'});workbench.append(workbenchText);
  const handbook=node('a',{'data-knott-chrome':'handbook','aria-label':'Knott guide','title':'Knott guide'});
  const doc={querySelectorAll(selector){return selector==='[data-knott-chrome]'?[brand,workbench,handbook]:selector==='[data-knott-chrome-label]'?[brandText,workbenchText]:[];}};
  const config={fabric:{themeSettings:{recipe:{chrome:{'site-name':{label:'The kitchen'},workbench:{visible:false,label:'Workspace'},handbook:{label:'Help'}}}}}};
  applyThemeChromeSettings(doc,config,'recipe');
  assert.equal(brandText.textContent,'The kitchen');assert.equal(workbench.hasAttribute('hidden'),true);assert.equal(workbenchText.textContent,'Workspace');
  assert.equal(handbook.getAttribute('aria-label'),'Help');assert.equal(handbook.getAttribute('title'),'Help');
  applyThemeChromeSettings(doc,{},'recipe');
  assert.equal(brandText.textContent,'Recipe Book');assert.equal(workbench.hasAttribute('hidden'),false);assert.equal(workbenchText.textContent,'Workbench');
  assert.equal(handbook.getAttribute('aria-label'),'Knott guide');assert.equal(handbook.getAttribute('title'),'Knott guide');
});

test('theme chrome settings merge per element and validate visibility and labels',()=>{
  const current={recipe:{chrome:{workbench:{visible:false,label:'Workspace'},handbook:{visible:false}}}};
  const merged=mergeThemeSettings(current,{recipe:{chrome:{workbench:{visible:null,label:'Editor'},handbook:{visible:true}}}});
  assert.deepEqual(merged.recipe.chrome,{workbench:{label:'Editor'},handbook:{visible:true}});
  assertThemeSettingsShape(merged);
  assert.throws(()=>assertThemeSettingsShape({recipe:{chrome:{workbench:{visible:'no'}}}}),/visible/);
  assert.throws(()=>assertThemeSettingsShape({recipe:{chrome:{workbench:{label:''}}}}),/label/);
});
