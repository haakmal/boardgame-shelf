import test from 'node:test';
import assert from 'node:assert/strict';
import {bindingScopes,bindingSpec,bindingData,renderBindingScope,renderPageBindings,bindingOutput} from '../core/fabric-bindings.js';
import {createThreadRegistry} from '../core/threads.js';
import {mountBindings} from '../../fabric/bindings.js';
import {assertThemeContract,themeLayout} from '../core/theme-contract.js';
import {expandPartials} from '../publish.mjs';
const schema={presentation:{primary:'title'},fields:[{name:'title',type:'text'},{name:'cover',type:'image'},{name:'players',type:'number'},{name:'available',type:'boolean'},{name:'notes',type:'markdown'},{name:'categories',type:'list'}]};
const records=[{id:'a',title:'A <script> & {{title}}',cover:'fabric/media/a.jpg',players:0,available:false,notes:'**Hello** <script>bad</script>',categories:['One','Two']},{id:'b',title:'B',cover:'javascript:alert(1)',players:3,available:true,entryOnly:true}];
const config={strings:{games:{publish:{enabled:true,path:'games'}}}};
const store={config:async()=>config,schema:async()=>schema,get:async()=>records,subscribe:()=>()=>{},readFile:async()=>null};
const single='<article data-knott-string="games" data-knott-knot="a"><h2 data-knott-field="title"></h2><img data-knott-field="cover" data-knott-alt="title" src="old.jpg"><span data-knott-field="players"></span><span data-knott-field="available"></span><section data-knott-field="notes"></section><p data-knott-field="categories"></p></article>';
const repeat='<section data-knott-string="games" data-knott-thread="shelf"><template data-knott-repeat><article><a data-knott-link data-knott-field="title"></a><img data-knott-field="cover" alt=""></article></template><div data-knott-results>Loading</div></section>';
test('specific and current bindings escape values, retain zero and false, use safe URLs and Markdown',async()=>{
 const data=await bindingData(store,'games');const result=renderBindingScope(single,{data,config,basePath:'/fork/'});
 assert.match(result,/A &lt;script&gt; &amp; \{\{title\}\}/);assert.match(result,/src="\/fork\/fabric\/media\/a.jpg"/);assert.match(result,/alt="A &lt;script&gt;/);assert.match(result,/>0<\/span>/);assert.match(result,/>false<\/span>/);assert.match(result,/<strong>Hello<\/strong> &lt;script&gt;/);assert.match(result,/One, Two/);
 const current='<article data-knott-knot="current"><img src="old.jpg" data-knott-field="cover"><a data-knott-link data-knott-field="title"></a></article>';
 const b=renderBindingScope(current,{data,config,context:{knotId:'b',stringId:'games'}});assert.doesNotMatch(b,/src=|href=|javascript:/);assert.match(b,/>B<\/a>/);
 assert.throws(()=>bindingSpec(current),/source String|current Knot/);
});
test('repeat preserves authored template, uses eligible Knots and never repeats IDs',async()=>{
 const data=await bindingData(store,'games');const html=renderBindingScope(repeat,{data,config,records:[records[0]],basePath:'/fork/'});
 assert.ok(html.includes('<template data-knott-repeat>'));assert.match(bindingOutput(html),/href="\/fork\/games\/a\/"/);assert.doesNotMatch(bindingOutput(html),/>B</);
 assert.match(bindingOutput(renderBindingScope(repeat,{data,config,records:[]})),/No matching Knots/);
 assert.throws(()=>renderBindingScope(repeat.replace('<article>','<article id="duplicate">'),{data,config}),/repeated HTML IDs/);
 assert.throws(()=>renderBindingScope(single.replace('data-knott-field="title"','data-knott-field="missing"'),{data,config}),/unknown Field/);
 assert.throws(()=>bindingScopes(single.replace('<h2','<script').replace('</h2>','</script>')),/interactive|executable/);
 assert.equal(bindingScopes('<script>const example = '+JSON.stringify(single)+'</script><!-- '+single+' -->').length,0);
});
test('static Thread initial state includes saved fixed Filter rules, matching runtime',async()=>{
 const weave={id:'filters',type:'filter-controls',source:'games',thread:'shelf',controls:[],filters:[{field:'available',operator:'eq',value:true}]};
 // Filter requires at least one control in valid saved configuration.
 weave.controls=[{id:'search',kind:'search',label:'Search',field:'title'}];
 const html=await renderPageBindings('<section data-knott-weave="filters"></section>'+repeat,{store,savedWeaves:[weave]});
 const [scope]=bindingScopes(html);const result=bindingOutput(scope.html);assert.match(result,/>B<\/a>/);assert.doesNotMatch(result,/A &lt;script/);
 const registry=createThreadRegistry({knott:store}),thread=registry.open('shelf','games');thread.setFilters('fixed',weave.filters);await thread.ready();assert.deepEqual(thread.snapshot().records.map(r=>r.id),['b']);registry.dispose();
});
test('binding runtime reuses shared Thread source on filter changes, disposes cleanly',async()=>{
 let reads=0;const client={...store,get:async()=>{reads++;return records;},schema:async()=>{reads++;return schema;}};
 const threads=createThreadRegistry({knott:client});const root={outerHTML:repeat,querySelector:()=>output,ownerDocument:{createElement:()=>({setAttribute(){}})}};const output={innerHTML:'',replaceChildren(){}};
 const doc={querySelectorAll:()=>[root]};const dispose=await mountBindings(doc,{knott:client,threads});assert.match(output.innerHTML,/A &lt;script/);assert.match(output.innerHTML,/>B<\/a>/);assert.equal(reads,2);
 const thread=threads.open('shelf','games');thread.setFilters('filter',[{field:'available',operator:'eq',value:true}]);await new Promise(r=>setImmediate(r));assert.doesNotMatch(output.innerHTML,/A &lt;script/);assert.equal(reads,2);
 dispose();thread.clearFilters('filter');await new Promise(r=>setImmediate(r));assert.doesNotMatch(output.innerHTML,/A &lt;script/);threads.dispose();
});
test('named layouts are theme-scoped and partials reject recursion and traversal',async()=>{
 const contract=assertThemeContract({format:1,name:'Theme',layouts:{knot:[{id:'detail',label:'Detail',template:'layouts/detail.html'}]}});
 const schema={presentation:{layouts:{custom:{knot:'detail'}}}};assert.equal(themeLayout(contract,schema,'custom','knot'),'layouts/detail.html');assert.equal(themeLayout(null,schema,'index','knot'),'knot.html');assert.throws(()=>themeLayout(null,schema,'custom','knot'),/unknown/);
 const files={head:'<header><!--knott:include nested--></header>',nested:'Hello',cycle:'<!--knott:include cycle-->'};assert.equal(await expandPartials('<!--knott:include head--><main></main>',name=>files[name]),'<header>Hello</header><main></main>');await assert.rejects(expandPartials('<!--knott:include cycle-->',name=>files[name]),/Recursive/);await assert.rejects(expandPartials('<!--knott:include ../secret-->',name=>files[name]),/Unsafe/);
});
