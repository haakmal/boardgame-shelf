import test from 'node:test';
import assert from 'node:assert/strict';
import {siteNavigation,resolveNavigation,externalNavigationURL} from '../core/navigation.js';
import {authoredPages,assertAuthoredPages} from '../core/pages.js';
import {assertThemeContract} from '../core/theme-contract.js';
const config=()=>({strings:{games:{publish:{enabled:true,path:'shelf'}},plays:{}},fabric:{pages:[{id:'history',title:'History',path:'history',type:'collection',source:{string:'plays'}}]}});
const links=()=>[{label:'Home',target:{kind:'home'}},{label:'History',target:{kind:'page',id:'history'}},{label:'Games',target:{kind:'string',id:'games'}},{label:'Elsewhere',target:{kind:'external',url:'https://example.org/?a=1&b=2'}}];
test('Navigation is opt-in, ordered, prefix-aware and resolves stable internal IDs',()=>{
  const c=config();assert.equal(siteNavigation(c),null);assert.equal(resolveNavigation(c),null);
  c.fabric.navigation=links();assert.deepEqual(resolveNavigation(c,{basePath:'/fork/',relative:'history/'}).map(v=>[v.href,v.current]),[['/fork/',false],['/fork/history/',true],['/fork/shelf/',false],['https://example.org/?a=1&b=2',false]]);
  c.fabric.pages[0].path='recent/plays';c.strings.games.publish.path='games';assert.deepEqual(resolveNavigation(c,{basePath:'/fork/'}).map(v=>v.href),['/fork/','/fork/recent/plays/','/fork/games/','https://example.org/?a=1&b=2']);
  c.fabric.navigation=[];assert.deepEqual(resolveNavigation(c),[]);
});
test('Navigation rejects dangling destinations and unpublished Strings, including projects without Pages',async()=>{
  const c=config();c.fabric.navigation=links();c.fabric.pages=[];assert.throws(()=>authoredPages(c),/missing Page/);
  c.fabric.navigation=[links()[2]];c.strings.games.publish.enabled=false;await assert.rejects(assertAuthoredPages(c,async()=>[]),/published String/);
  c.fabric.navigation=[{label:'Unknown',target:{kind:'constructor'}}];assert.throws(()=>siteNavigation(c),/valid navigation destination/);
  c.fabric.navigation=[{label:' ',target:{kind:'home'}}];assert.throws(()=>siteNavigation(c),/label and destination/);
});
test('Only absolute HTTP(S) external navigation URLs without credentials are supported',()=>{
  for(const url of ['javascript:alert(1)','data:text/html,hi','//example.org','/local','https://user:pass@example.org','https://example.org/\n','https://exa mple.org','https://example.org\\bad'])assert.throws(()=>externalNavigationURL(url),/URL|credentials/);
  assert.equal(externalNavigationURL('https://example.org'),'https://example.org/');
});
test('Theme navigation contract is an optional boolean',()=>{
  assert.equal(assertThemeContract({format:1,name:'Test',navigation:true}).navigation,true);
  assert.throws(()=>assertThemeContract({format:1,name:'Test',navigation:'yes'}),/navigation must be/);
});
