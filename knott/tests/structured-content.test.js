import test from 'node:test';
import assert from 'node:assert/strict';
import {assertSchema,assertRecords} from '../core/validation.js';
import {formatStructuredItem,resolveInternalReference,internalReferenceChoices} from '../core/structured-list.js';
import {renderMarkdown,renderKnotDetails} from '../core/content.js';
import {bindingData,renderBindingScope} from '../core/fabric-bindings.js';
import {createKnott} from '../core/knott.js';
import {stringify} from '../core/yaml.js';
const group={name:'ingredients',type:'structured-list',required:true,itemFormat:'{quantity} {unit} {ingredient}',fields:[{name:'ingredient',type:'reference',string:'pantry',required:true},{name:'quantity',type:'number',min:0,required:true},{name:'unit',type:'select',options:['cup','g']},{name:'optional',type:'boolean'}]};
const schema={fields:[{name:'title',type:'text'}, {name:'servings',type:'number'},group,{name:'method',type:'markdown',internalReferences:true}],presentation:{primary:'title'}};
const pantry=[{id:'flour',title:'plain flour'},{id:'milk',title:'milk'}],pantrySchema={fields:[{name:'title',type:'text'}],presentation:{primary:'title'}};
const recipe={id:'test',title:'Test',servings:4,ingredients:[{id:'plain_flour',ingredient:'flour',quantity:0.5,unit:'cup',optional:false},{id:'second',ingredient:'flour',quantity:0,unit:'g',optional:true}],method:'1. Mix [[ingredients.id=plain_flour]].\n2. Add [[ingredients.id=second.quantity]] g more. Serves [[servings]].'};
const refs={'ingredients.ingredient':{flour:'plain flour'}};
const clone=structuredClone;
const config={strings:{recipes:{publish:{enabled:true,path:'recipes'},data:'data/recipes.yaml',schema:'data/recipes-schema.yaml'},pantry:{data:'data/pantry.yaml',schema:'data/pantry-schema.yaml'}}};
const store={config:async()=>config,schema:async name=>name==='recipes'?schema:pantrySchema,get:async name=>name==='recipes'?[recipe]:pantry};
test('structured item validation rejects duplicates, malformed rows, nested fields, bad patterns, typed quantities and missing references',async()=>{
 assert.equal(assertSchema(schema),schema);await assertRecords([recipe],schema,async()=>pantry);
 for(const change of [r=>r.ingredients.push(clone(r.ingredients[0])),r=>r.ingredients[0].quantity='1',r=>r.ingredients[0].quantity=-1,r=>r.ingredients[0].unit='bad',r=>r.ingredients[0].id='a.b',r=>r.ingredients[0].extra='unknown',r=>r.ingredients[0].ingredient='missing',r=>r.ingredients=[],r=>r.ingredients='not a list']){const r=clone(recipe);change(r);await assert.rejects(assertRecords([r],schema,async()=>pantry));}
 for(const change of [s=>s.fields[2].fields.push({name:'nested',type:'structured-list',fields:[]}),s=>s.fields[2].itemFormat='{unknown}',s=>s.fields[2].itemFormat='{quantity + 1}',s=>s.fields[2].fields.push({name:'unit',type:'text'})]){const s=clone(schema);change(s);assert.throws(()=>assertSchema(s));}
});
test('stable ID reference semantics, typed zero/false and presentation pattern',()=>{
 assert.equal(formatStructuredItem(group,recipe.ingredients[0],refs),'0.5 cup plain flour');
 assert.equal(resolveInternalReference('ingredients.id=second.quantity',schema,recipe,refs).text,'0');
 assert.equal(resolveInternalReference('ingredients.id=plain_flour.optional',schema,recipe,refs).text,'No');
 const changed=clone(recipe);changed.ingredients.reverse();changed.ingredients[1].quantity=1;assert.equal(resolveInternalReference('ingredients.id=plain_flour',schema,changed,refs).text,'1 cup plain flour');
 for(const key of ['ingredients.id=missing','ingredients.ingredient=flour','ingredients.id=plain_flour.constructor','ingredients.id=plain_flour.quantity.x','method','unknown'])assert.equal(resolveInternalReference(key,schema,recipe,refs),null,key);
 assert.ok(internalReferenceChoices(schema,recipe,refs).some(x=>x.value==='ingredients.id=plain_flour.unit'));
});
test('Markdown references are opt-in, atomic in emphasis, escaped in HTML and literal in code',async()=>{
 const source='_[[ingredients.id=plain_flour]]_ `[[unknown]]` \\[[literal]]\n\n```\n[[unknown]]\n```';
 const opts={resolveReference:key=>resolveInternalReference(key,schema,recipe,refs)};
 const html=renderMarkdown(source,opts);assert.match(html,/<em><span class="knott-reference"[^>]*>0.5 cup plain flour<\/span><\/em>/);assert.match(html,/<code>\[\[unknown\]\]<\/code>/);assert.match(html,/\[\[literal\]\]/);assert.doesNotMatch(html,/knott-reference-missing/);
 assert.match(renderMarkdown('[[servings]]'),/\[\[servings\]\]/);
 assert.match(renderMarkdown('[[title]]',{resolveReference:key=>resolveInternalReference(key,schema,{...recipe,title:'<script>x</script>'},refs)}),/&lt;script&gt;/);
 const missing={...recipe,method:'[[ingredients.id=missing]]'};await assert.rejects(assertRecords([missing],schema,async()=>pantry),/unresolved internal reference/);
 const old=clone(schema);delete old.fields[3].internalReferences;await assertRecords([missing],old,async()=>pantry);
});
test('standard details and authored Fabric binding output agree on labels and markers',async()=>{
 const detail=renderKnotDetails(schema,recipe,{referenceFields:{'ingredients.ingredient':{flour:{label:'plain flour'}}}});
 const data=await bindingData(store,'recipes'),html=renderBindingScope('<article data-knott-knot="current"><section data-knott-field="ingredients"></section><section data-knott-field="method"></section></article>',{data,config,context:{stringId:'recipes',knotId:'test'}});
 for(const result of [detail,html]){assert.match(result,/data-knott-item="ingredients.id=plain_flour"/);assert.match(result,/data-knott-reference="ingredients.id=plain_flour"/);assert.match(result,/0.5 cup plain flour/);assert.doesNotMatch(result,/\[object Object\]/);}
});
test('client rejects deleting a pantry Knot or String used by a nested Reference and retains drafts',async()=>{
 const files={'knott.yaml':config,'data/recipes.yaml':[recipe],'data/recipes-schema.yaml':schema,'data/pantry.yaml':pantry,'data/pantry-schema.yaml':pantrySchema};
 const client=createKnott({base:'https://example.test/',storage:null,fetcher:async url=>{const key=new URL(url).pathname.slice(1);return Object.hasOwn(files,key)?{ok:true,text:async()=>stringify(files[key])}:{ok:false,status:404};}});
 await assert.rejects(client.remove('pantry','flour'),/referenced by recipes/);await assert.rejects(client.removeString('pantry'),/referenced by/);assert.deepEqual(client.changes(),[]);
 await assert.rejects(client.stageFile('data/recipes.yaml',stringify([{...recipe,ingredients:[recipe.ingredients[1]]}])),/unresolved internal reference/);assert.deepEqual(client.changes(),[]);
});
