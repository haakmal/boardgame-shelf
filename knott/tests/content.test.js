import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeHTML, resolveContentURL, renderMarkdown, renderFieldValue, renderKnotDetails } from '../core/content.js';

const schema = {
  presentation: {primary:'title'},
  fields: [
    {name:'title',label:'Title',type:'text'},
    {name:'notes',label:'Notes',type:'textarea'},
    {name:'plays',label:'Plays',type:'number'},
    {name:'available',label:'Available',type:'boolean'},
    {name:'categories',label:'Categories',type:'list'}
  ]
};

test('detail renders notes, zero and false with declared labels, not internal data', () => {
  const html = renderKnotDetails(schema, {id:'azul', title:'Azul', notes:'First line\nSecond line',plays:0,available:false,categories:['Abstract','Strategy'],internal:'secret'});
  assert.match(html, /<dt>Notes<\/dt>/);
  assert.match(html, /First line\nSecond line/);
  assert.match(html, />0<\/span>/);
  assert.match(html, /<dd>No<\/dd>/);
  assert.match(html, /<li>Abstract<\/li>/);
  assert.doesNotMatch(html, /secret|internal|data-field="id"|data-field="title"/);
});

test('detail field selection controls order and explicit technical id', () => {
  const selected = {...schema,presentation:{primary:'title',detail:['available','notes','id']}};
  const html = renderKnotDetails(selected,{id:'azul',title:'Azul',available:true,notes:'A note',plays:4});
  assert.ok(html.indexOf('data-field="available"') < html.indexOf('data-field="notes"'));
  assert.match(html, /data-field="id"/);
  assert.doesNotMatch(html, /data-field="plays"/);
});

test('content paths respect project prefixes and allow only safe schemes', () => {
  assert.equal(resolveContentURL('fabric/media/azul.jpg',{basePath:'/knott-demo/'}),'/knott-demo/fabric/media/azul.jpg');
  assert.equal(resolveContentURL('/fabric/media/azul.jpg',{basePath:'/knott-demo/'}),'/knott-demo/fabric/media/azul.jpg');
  assert.equal(resolveContentURL('https://example.com/game?q=1&ref=knott'), 'https://example.com/game?q=1&ref=knott');
  assert.equal(resolveContentURL('mailto:hello@example.com'), 'mailto:hello@example.com');
  assert.equal(resolveContentURL('mailto:hello@example.com',{image:true}),null);
  for (const unsafe of ['javascript:alert(1)','data:image/svg+xml,<svg/>','vbscript:msgbox(1)','//evil.example/a','../private','folder/../private','%2e%2e/private','folder/%252e%252e/private','folder%2f..%2fprivate','folder\\private','https://example.com/\nfile','%6aavascript:alert(1)']) {
    assert.equal(resolveContentURL(unsafe), null, unsafe);
  }
});

test('Markdown supports small formatting while escaping raw HTML and unsafe links', () => {
  const html = renderMarkdown('# Notes\n\n**Bold**, *soft*, `literal <tag>`\n\n- One\n- Two\n\n[Rules](https://example.com/rules)\n\n<script>alert(1)</script>\n\n[bad](javascript:alert(1))\n\n```js\n<img onerror=bad()>\n```');
  assert.match(html, /<h2>Notes<\/h2>/);
  assert.match(html, /<strong>Bold<\/strong>/);
  assert.match(html, /<em>soft<\/em>/);
  assert.match(html, /<ul><li>One<\/li><li>Two<\/li><\/ul>/);
  assert.match(html, /<a href="https:\/\/example.com\/rules">Rules<\/a>/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|<img onerror|href="javascript:/);
  assert.match(html, /<pre><code>&lt;img/);
});

test('image, URL and reference fields are safe and resolve useful labels', () => {
  const image = renderFieldValue({name:'cover',label:'Cover "image"',type:'image'},'fabric/media/a.jpg',{basePath:'/repo/'});
  assert.match(image, /src="\/repo\/fabric\/media\/a.jpg"/);
  assert.match(image, /alt="Cover &quot;image&quot;"/);
  const unsafe = renderFieldValue({type:'url'},'javascript:alert(1)');
  assert.doesNotMatch(unsafe, /<a/);
  const linked = renderFieldValue({type:'url'},'https://example.com/?x=1&y=2');
  assert.match(linked, /x=1&amp;y=2/);
  const reference = renderKnotDetails({fields:[{name:'title',type:'text'},{name:'game',label:'Game',type:'reference',string:'games'}]}, {title:'Played',game:'azul'}, {references:{games:{azul:{label:'Azul',href:'/repo/games/azul/'}}}});
  assert.match(reference, /href="\/repo\/games\/azul\/">Azul<\/a>/);
});

test('HTML escaping keeps quotes and brackets inert in all contexts', () => {
  assert.equal(escapeHTML('<&"\'>'), '&lt;&amp;&quot;&#39;&gt;');
  const html = renderKnotDetails({fields:[{name:'title',type:'text'},{name:'note',label:'<b>Note</b>',type:'textarea'}]}, {title:'X',note:'<img src=x onerror=bad()>'});
  assert.doesNotMatch(html, /<b>|<img/);
  assert.match(html,/&lt;img/);
});

test('detail reference fields override per-String maps while older caller maps remain supported', () => {
  const structure = { fields: [
    { name: 'title', type: 'text' },
    { name: 'author', type: 'reference', string: 'people' },
    { name: 'editor', type: 'reference', string: 'people' }
  ] };
  const record = { title: 'Article', author: 'ada', editor: 'ada' };
  const references = { people: { ada: { label: 'Ada', href: '/people/ada/' } } };
  const legacy = renderKnotDetails(structure, record, { references });
  assert.equal((legacy.match(/>Ada<\/a>/g) || []).length, 2);
  const perField = renderKnotDetails(structure, record, {
    references, referenceFields: { editor: { ada: { label: '@ada', href: null } } }
  });
  assert.match(perField, /data-field="author"[^]*?>Ada<\/a>/);
  assert.match(perField, /data-field="editor"><dt>editor<\/dt><dd>@ada<\/dd>/);
  const missing = renderKnotDetails(structure, record, { references, referenceFields: { editor: {} } });
  assert.match(missing, /data-field="editor"><dt>editor<\/dt><dd>ada<\/dd>/);
});
