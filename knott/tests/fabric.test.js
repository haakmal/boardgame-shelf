import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKnott } from '../core/knott.js';
import { renderKnotDetails } from '../core/content.js';
import { displayValue, loadString, renderKnots, renderCollectionHTML, mountIndex } from '../../fabric/app.js';

const fetcher = async url => {
  try { const source = await readFile(url, 'utf8'); return { ok: true, status: 200, text: async () => source }; }
  catch { return { ok: false, status: 404, text: async () => '' }; }
};
const makeStore = () => createKnott({ base: new URL('./fixtures/project/', import.meta.url), fetcher, storage: null });
async function until(predicate) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('Fabric did not update');
}

class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; this.events = new Map(); this._text = ''; }
  set textContent(text) { this._text = String(text); this.children = []; }
  get textContent() { return this._text + this.children.map(n => n.textContent).join(''); }
  append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes) { this._text = ''; this.children = []; this.append(...nodes); }
  setAttribute(key, value) { this.attributes[key] = value; }
  getAttribute(key) { return this.attributes[key] ?? null; }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  closest(selector) { return selector === '[data-knot-index]' && Object.hasOwn(this.attributes, 'data-knot-index') ? this : this.parent?.closest(selector); }
  addEventListener(type, callback) { this.events.set(type, callback); }
  removeEventListener(type) { this.events.delete(type); }
  fire(type, event = {}) { this.events.get(type)?.(event); }
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
  focus() { this.focused = true; }
  find(tag) { return this.children.flatMap(n => [...(n.tag === tag ? [n] : []), ...n.find(tag)]); }
}
const doc = { createElement: tag => new Node(tag), title: '', body: new Node('body') };
function page(string = 'games', view = 'list') {
  const nodes = Object.fromEntries(['title','status','knots'].map(id => [id,new Node(id)]));
  const root = new Node('main');
  root.ownerDocument = doc; root.dataset = { string, view, base: '/' };
  root.querySelector = selector => nodes[selector.slice(1)]; root.append(...Object.values(nodes));
  return { nodes, root };
}

test('index reads the same schema and YAML as the workbench', async () => {
  const store = makeStore(), model = await loadString(store, 'games');
  assert.equal(model.title, 'Games');
  assert.deepEqual(model.columns.map(c => c.key), ['title','categories','min_players','max_players']);
  assert.equal(model.rows.length, (await store.get('games')).length);
  assert.deepEqual(model.rows[0], ['Azul','Abstract, Strategy','2','4']);
});
test('a different string and empty collection work without board-game code', async () => {
  const store = makeStore();
  await store.createString({ id:'studio',label:'Studio',fields:[{name:'heading',type:'text'}] });
  assert.deepEqual((await loadString(store,'studio')).rows, []);
  await store.add('studio',{heading:'A print'});
  assert.deepEqual((await loadString(store,'studio')).rows,[['A print']]);
  assert.equal((await loadString(store,'')).title,'Games');
  await assert.rejects(loadString(store,'unknown'), /String not found/);
});
test('empty, boolean, numeric and list values are represented without losing zero or false', () => {
  assert.deepEqual([null,undefined,'',[],0,false,true,['a','b']].map(displayValue),['—','—','—','—','0','No','Yes','a, b']);
});
test('primary field fallback and secondary de-duplication', async () => {
  const store = {config:async()=>({strings:{notes:{label:'Notes'}}}),schema:async()=>({fields:[{name:'name',label:'Name'}],presentation:{primary:'name',secondary:['name']}}),get:async()=>[{id:'a',name:''}]};
  const model = await loadString(store, 'notes');
  assert.equal(model.title, 'Notes');
  assert.deepEqual(model.columns, [{key:'name',label:'Name'}]);
  assert.deepEqual(model.rows, [['a']]);
  assert.deepEqual(model.links, [null]);
});
test('three presentations show identical records and render literal text safely', () => {
  const model = {title:'Notes',columns:[{label:'Name'},{label:'Type'}],rows:[['<img src=x onerror=alert(1)>','Text'],['B','Code']]};
  const list = renderKnots(doc,model,'list'), editorial=renderKnots(doc,model,'editorial'), table=renderKnots(doc,model,'table');
  assert.equal(list.find('li').length,2); assert.equal(editorial.find('li').length,2); assert.equal(table.find('tbody')[0].find('tr').length,2);
  assert.equal(list.find('li')[0].textContent,model.rows[0][0]);
  assert.equal(editorial.find('img').length,0); assert.equal(table.find('img').length,0);
  assert.equal(table.find('thead')[0].find('th')[0].scope,'col');
  assert.equal(table.find('tbody')[0].find('th')[0].scope,'row');
});
test('mounted fabric updates after a data edit and after schema presentation changes', async () => {
  const store=makeStore(), {root,nodes}=page();
  const mounted=mountIndex(root,store); await mounted.ready;
  assert.equal(nodes.status.hidden,true); assert.equal(nodes.title.textContent,'Games');
  await store.update('games','azul',{title:'Renamed'});
  await until(()=>nodes.knots.textContent.includes('Renamed'));
  assert.match(nodes.knots.textContent,/Renamed/);
  const schema=await store.schema('games'); schema.presentation.primary='id'; await store.setSchema('games',schema);
  await until(()=>nodes.knots.textContent.includes('azul')&&!nodes.knots.textContent.includes('Renamed'));
  assert.match(nodes.knots.textContent,/azul/); assert.doesNotMatch(nodes.knots.textContent,/Renamed/);
  mounted.dispose();
});
test('loading errors and empty data are explicit',async()=>{
  const store=makeStore(); await store.createString({id:'empty',label:'Empty',fields:[]});
  const empty=page('empty'), a=mountIndex(empty.root,store); await a.ready;
  assert.equal(empty.nodes.status.textContent,'No records.'); assert.equal(empty.nodes.status.hidden,false); a.dispose();
  const missing=page('missing'), b=mountIndex(missing.root,store); await b.ready;
  assert.match(missing.nodes.status.textContent,/Could not load data/); assert.equal(missing.nodes.knots.children.length,0); b.dispose();
});


test('records keep their identity and link to clean paths under a project base', async () => {
  const model = await loadString(makeStore(), 'games', {basePath:'/collection/'});
  assert.equal(model.records[0].id, 'azul');
  assert.equal(model.links[0], '/collection/games/azul/');
  for (const view of ['list', 'editorial', 'table']) {
    assert.match(renderCollectionHTML(model, view), /href="\/collection\/games\/azul\/"/);
    const rendered = renderKnots(doc, model, view);
    assert.equal(rendered.find('a')[0].attributes.href, '/collection/games/azul/');
  }
});

test('configured homepage string and resolved reference labels stay generic', async () => {
  const store = makeStore();
  const model = await loadString(store, 'plays');
  assert.equal(model.rows[0][0], 'Azul');
  assert.equal(model.references.games.azul.href, '/games/azul/');
  assert.ok(model.links.every(link => link === null));
  const config = await store.config();
  const custom = { ...store, config: async () => ({ ...config, fabric: { string:'plays' } }) };
  assert.equal((await loadString(custom)).string, 'plays');
});

test('reference fields targeting the same String keep their own display choices in lists and details', async () => {
  const config = { strings: {
    people: { label: 'People', publish: { enabled: true, path: 'people' } },
    articles: { label: 'Articles' }
  } };
  const schemas = {
    people: { presentation: { primary: 'name' }, fields: [
      { name: 'name', type: 'text' }, { name: 'handle', type: 'text' }
    ] },
    articles: { presentation: { primary: 'title', secondary: ['author', 'editor'], detail: ['author', 'editor'] }, fields: [
      { name: 'title', type: 'text' },
      { name: 'author', type: 'reference', string: 'people', display: 'name' },
      { name: 'editor', type: 'reference', string: 'people', display: 'handle' }
    ] }
  };
  const records = {
    people: [{ id: 'ada', name: 'Ada Example', handle: '@ada' }],
    articles: [{ id: 'post', title: 'Article', author: 'ada', editor: 'ada' }]
  };
  const reads = [];
  const store = { config: async () => config, schema: async name => schemas[name], get: async name => { reads.push(name); return records[name]; } };
  const model = await loadString(store, 'articles', { basePath: '/project/' });
  assert.deepEqual(model.rows, [['Article', 'Ada Example', '@ada']]);
  assert.deepEqual(reads, ['articles', 'people'], 'reference targets are loaded once');
  assert.equal(model.references.people, model.referenceFields.author, 'legacy map remains available');
  assert.equal(model.referenceFields.editor.ada.label, '@ada');
  assert.equal(model.referenceFields.editor.ada.href, '/project/people/ada/');
  const html = renderKnotDetails(model.schema, model.records[0], model);
  assert.match(html, /data-field="author"[^]*?>Ada Example<\/a>/);
  assert.match(html, /data-field="editor"[^]*?>@ada<\/a>/);
  assert.match(renderCollectionHTML(model, 'table'), /<td>@ada<\/td>/);
  assert.ok(renderKnots(doc, model, 'table').textContent.includes('@ada'));

  records.people[0].entryOnly = true;
  const inert = await loadString(store, 'articles');
  assert.equal(inert.referenceFields.editor.ada.href, null);
  assert.match(renderKnotDetails(inert.schema, inert.records[0], inert), /@ada/);
  assert.doesNotMatch(renderKnotDetails(inert.schema, inert.records[0], inert), /href=/);
});

test('self references retain field-specific labels, zero and false without reloading their String', async () => {
  const schema = { presentation: { primary: 'title', secondary: ['parent', 'related'] }, fields: [
    { name: 'title', type: 'text' }, { name: 'count', type: 'number' }, { name: 'active', type: 'boolean' },
    { name: 'parent', type: 'reference', string: 'notes', display: 'count' },
    { name: 'related', type: 'reference', string: 'notes', display: 'active' }
  ] };
  const records = [{ id: 'one', title: 'One', count: 0, active: false, parent: 'one', related: 'one' }];
  let reads = 0;
  const store = { config: async () => ({ strings: { notes: {} } }), schema: async () => schema, get: async () => { reads++; return records; } };
  const model = await loadString(store, 'notes');
  assert.deepEqual(model.rows, [['One', '0', 'No']]);
  assert.equal(reads, 1);
  assert.equal(model.referenceFields.parent.one.href, null);
  assert.equal(model.referenceFields.related.one.label, 'No');
});

test('HTML output treats values and labels as text while retaining URL links', () => {
  const model = { title:'<script>alert(1)</script>', columns:[{label:'<b>Title</b>'}], rows:[['<img src=x onerror=alert(1)>']], links:['/games/azul/'] };
  for (const view of ['list','editorial','table']) {
    const html = renderCollectionHTML(model,view);
    assert.doesNotMatch(html, /<img|<script|<b>/);
    assert.match(html, /&lt;img/);
    assert.match(html, /href="\/games\/azul\/"/);
  }
});

test('entry-only records remain visible as inert text in every HTML and source presentation', async () => {
  const store = makeStore();
  await store.update('games','azul',{entryOnly:true});
  await store.update('games','carcassonne',{entryOnly:false});
  const model = await loadString(store,'games',{basePath:'/collection/'});
  assert.equal(model.records.length,(await store.get('games')).length);
  assert.equal(model.rows[0][0],'Azul'); assert.equal(model.links[0],null);
  assert.equal(model.links[1],'/collection/games/carcassonne/');
  // Even a stale link in a hand-built model must not reactivate an entry-only label.
  const stale = {...model,links:['/collection/games/azul/',...model.links.slice(1)]};
  for (const view of ['list','editorial','table']) {
    const html = renderCollectionHTML(stale,view);
    assert.match(html,/<span>Azul<\/span>/);
    assert.doesNotMatch(html,/href="\/collection\/games\/azul\/"|data-knot-index="0"/);
    assert.match(html,/href="\/collection\/games\/carcassonne\/"/);
    const rendered = renderKnots(doc,stale,view,{preview:true});
    const label = rendered.find('span').find(node => node.textContent === 'Azul');
    assert.ok(label); assert.equal(label.className,undefined);
    assert.equal(label.getAttribute('href'),null); assert.equal(label.getAttribute('data-knot-index'),null);
    assert.equal(rendered.find('button').length,0);
    assert.equal(rendered.find('a').length,model.rows.length-1);
  }
});

test('strings without pages use inert source labels and references to entry-only records stay plain', async () => {
  const store = makeStore(); await store.update('games','azul',{entryOnly:true});
  const model = await loadString(store,'plays');
  assert.equal(model.references.games.azul.label,'Azul');
  assert.equal(model.references.games.azul.href,null);
  assert.equal(model.references.games.carcassonne.href,'/games/carcassonne/');
  for (const view of ['list','editorial','table']) {
    const rendered = renderKnots(doc,model,view,{preview:true});
    assert.equal(rendered.find('a').length,0); assert.equal(rendered.find('button').length,0);
    assert.ok(rendered.textContent.includes('Azul'));
    assert.doesNotMatch(renderCollectionHTML(model,view),/data-knot-index|href=/);
  }
  const schema = {...model.schema,presentation:{...model.schema.presentation,detail:['game_id']}};
  const details = renderKnotDetails(schema,model.records[0],{references:model.references});
  assert.match(details,/Azul/); assert.doesNotMatch(details,/href=/);
});

test('mounted lists keep records while entry-only status removes and restores their page link', async () => {
  const store = makeStore(), {root,nodes} = page();
  const mounted = mountIndex(root,store); await mounted.ready;
  const count = nodes.knots.find('li').length;
  assert.ok(nodes.knots.find('a').some(node=>node.textContent==='Azul'));
  await store.update('games','azul',{entryOnly:true});
  await until(()=>!nodes.knots.find('a').some(node=>node.textContent==='Azul'));
  assert.ok(nodes.knots.textContent.includes('Azul')); assert.equal(nodes.knots.find('li').length,count);
  await store.update('games','azul',{entryOnly:false});
  await until(()=>nodes.knots.find('a').some(node=>node.textContent==='Azul'));
  assert.equal(nodes.knots.find('a').find(node=>node.textContent==='Azul').attributes.href,'/games/azul/');
  assert.equal(nodes.knots.find('li').length,count); mounted.dispose();
});

test('source preview ignores forged entry-only or invalid triggers while normal page previews work', async () => {
  const store = makeStore(); await store.update('games','azul',{entryOnly:true});
  const {root,nodes} = page(); doc.body.replaceChildren();
  const mounted = mountIndex(root,store); await mounted.ready;
  const dispatch = trigger => {
    let prevented = false;
    root.fire('click',{target:trigger,button:0,preventDefault(){prevented=true;}});
    return prevented;
  };
  for (const index of ['0','-1','1.5','999','invalid']) {
    const forged = new Node('button'); forged.setAttribute('data-knot-index',index); nodes.knots.append(forged);
    assert.equal(dispatch(forged),false); assert.equal(doc.body.find('dialog').length,0);
    forged.remove();
  }
  const linked = nodes.knots.find('a')[0];
  assert.equal(dispatch(linked),true); assert.equal(doc.body.find('dialog').length,1);
  const dialog = doc.body.find('dialog')[0]; assert.equal(dialog.open,true);
  dialog.find('button')[0].fire('click');
  assert.equal(doc.body.find('dialog').length,0); assert.equal(linked.focused,true);
  await store.setStringPublishing('games',{enabled:false});
  await until(()=>nodes.knots.find('a').length===0);
  const forged = new Node('button'); forged.setAttribute('data-knot-index','1'); nodes.knots.append(forged);
  assert.equal(dispatch(forged),false); assert.equal(doc.body.find('dialog').length,0);
  mounted.dispose();
});

test('connected Fabric consumes the shared Thread, retains unchanged rows and does not refetch its String on filters',async()=>{
  const {createThreadRegistry}=await import('../core/threads.js');const store=makeStore();let gets=0,schemas=0;
  const client={...store,get(...args){gets++;return store.get(...args);},schema(...args){schemas++;return store.schema(...args);}};
  const threads=createThreadRegistry({knott:client}),thread=threads.open('shelf','games');const {root,nodes}=page('games','table');
  const mounted=mountIndex(root,client,{thread,published:true});await mounted.ready;
  assert.equal(nodes.knots.find('tbody')[0].find('tr').length,6);const counts=[gets,schemas];const table=nodes.knots.children[0];
  thread.setFilters('all',[{field:'min_players',operator:'gte',value:1}]);await new Promise(r=>setTimeout(r,5));assert.equal(nodes.knots.children[0],table);
  thread.setFilters('players',[{field:'min_players',operator:'eq',value:1}]);await until(()=>nodes.knots.find('tbody')[0]?.find('tr').length===2);
  assert.deepEqual([gets,schemas],counts);assert.equal(root.events.has('click'),false);
  thread.setFilters('players',[{field:'min_players',operator:'eq',value:99}]);await until(()=>nodes.status.textContent==='No records.');assert.equal(nodes.knots.children.length,0);
  thread.clearFilters('players');await until(()=>nodes.knots.find('tbody')[0]?.find('tr').length===6);
  mounted.dispose();threads.dispose();
});

test('declarative connected collection resolves its published route and honors a shared registry',async()=>{
  const {createThreadRegistry}=await import('../core/threads.js');const {mountConnectedCollections}=await import('../../fabric/app.js');const store=makeStore();
  const client={...store,async config(){const config=await store.config();return {...config,fabric:{...config.fabric,string:'plays'}};}};
  const threads=createThreadRegistry({knott:client});const thread=threads.open('shelf','games');thread.setFilters('players',[{field:'min_players',operator:'eq',value:1}]);
  const {root,nodes}=page('','list');root.dataset.knottThread='shelf';const scope={querySelectorAll:()=>[root]};
  const dispose=await mountConnectedCollections(scope,{knott:client,threads,basePath:'/collection/',pathname:'/collection/games/index.html',published:true});
  assert.equal(nodes.knots.find('li').length,2);assert.equal(nodes.title.textContent,'Games');assert.equal(root.events.has('click'),false);
  const list=nodes.knots.children[0];const redundant=await mountConnectedCollections(scope,{knott:client,threads,basePath:'/collection/',pathname:'/collection/games/',published:true});assert.equal(nodes.knots.children[0],list);redundant();
  dispose();threads.dispose();
});
