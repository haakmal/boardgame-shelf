import test from 'node:test';
import assert from 'node:assert/strict';
import {bootBoardgames, refreshStylesheet} from '../../fabric/themes/boardgames/boot.js';
import {boardgameDocument} from './boardgames-dom.js';

function fixture({page = '/boardgames/', href = 'fabric/themes/boardgames/style.css?v=boardgames-01.2'} = {}) {
  const {doc, hooks} = boardgameDocument();
  doc.baseURI = new URL(page, 'https://example.test/').href;
  const stylesheet = doc.createElement('link');
  stylesheet.setAttribute('id', 'theme-style'); stylesheet.setAttribute('href', href);
  doc.head.append(stylesheet);
  const moduleURL = 'https://example.test/boardgames/fabric/themes/boardgames/boot.js';
  return {doc, hooks, stylesheet, moduleURL};
}

const loadStyle = async (link, href) => link.setAttribute('href', href);

const response = version => ({ok: true, json: async () => ({name: 'boardgames', version})});

test('stable boot loads release-specific assets and applies appearance before its first request', async () => {
  const {doc, stylesheet, moduleURL} = fixture(), requests = [], imports = [], keys = [];
  const storage = {getItem(key) { keys.push(key); return 'light'; }};
  const result = await bootBoardgames({loadStyle, document: doc, moduleURL, storage, now: () => 123,
    fetcher: async (url, options) => {
      assert.equal(doc.documentElement.getAttribute('data-bg-mode'), 'light');
      requests.push({url, options}); return response('01.4');
    },
    loadModule: async url => imports.push(url)});
  assert.equal(result.ok, true);
  assert.deepEqual(keys, ['knott:boardgames:appearance:https://example.test/boardgames/']);
  assert.deepEqual(requests, [{url: 'https://example.test/boardgames/fabric/themes/boardgames/release.json?check=123', options: {cache: 'no-store'}}]);
  assert.deepEqual(imports, ['https://example.test/boardgames/fabric/themes/boardgames/app.js?v=boardgames-01.4']);
  assert.equal(stylesheet.getAttribute('href'), 'https://example.test/boardgames/fabric/themes/boardgames/style.css?v=boardgames-01.4');
});

test('a later release changes requested assets without changing the authored HTML entry point', async () => {
  const {doc, moduleURL} = fixture(), requested = [], loaded = [];
  for (const [version, time] of [['01.4', 10], ['01.5', 20]]) {
    await bootBoardgames({loadStyle, document: doc, moduleURL, now: () => time,
      fetcher: async (url, options) => { requested.push({url, options}); return response(version); },
      loadModule: async url => loaded.push(url)});
  }
  assert.notEqual(requested[0].url, requested[1].url);
  assert.ok(requested.every(request => request.options.cache === 'no-store'));
  assert.equal(new URL(loaded[0]).searchParams.get('v'), 'boardgames-01.4');
  assert.equal(new URL(loaded[1]).searchParams.get('v'), 'boardgames-01.5');
});

test('boot resolves nested previews and published clean URLs within each project prefix', async () => {
  for (const prefix of ['/', '/boardgames/', '/renamed-fork/']) {
    for (const page of ['fabric/themes/boardgames/', 'games/azul/']) {
      const site = new URL(prefix, 'https://example.test/');
      const stylesheetURL = new URL('fabric/themes/boardgames/style.css', site);
      const {doc} = fixture({page: `${prefix}${page}`, href: stylesheetURL.pathname});
      const moduleURL = new URL('fabric/themes/boardgames/boot.js', site).href;
      const result = await bootBoardgames({loadStyle, document: doc, moduleURL,
        fetcher: async url => { assert.equal(new URL(url).pathname, `${prefix}fabric/themes/boardgames/release.json`); return response('01.4'); },
        loadModule: async url => { assert.equal(new URL(url).pathname, `${prefix}fabric/themes/boardgames/app.js`); }});
      assert.equal(result.ok, true);
      assert.equal(new URL(result.styleURL).pathname, stylesheetURL.pathname);
    }
  }
});

test('boot keeps a custom stylesheet path and query while refreshing its release version', async () => {
  const {doc, stylesheet, moduleURL} = fixture({page: '/boardgames/games/azul/', href: '../../custom/shelf.css?palette=stone#theme'});
  await bootBoardgames({loadStyle, document: doc, moduleURL, fetcher: async () => response('01.4'), loadModule: async () => {}});
  assert.equal(stylesheet.getAttribute('href'), 'https://example.test/boardgames/custom/shelf.css?palette=stone&v=boardgames-01.4#theme');
});

test('invalid or unavailable appearance storage uses automatic mode without blocking loading', async () => {
  for (const storage of [{getItem() { return 'neon'; }}, {getItem() { throw new Error('Blocked'); }}]) {
    const {doc, moduleURL} = fixture();
    const result = await bootBoardgames({loadStyle, document: doc, moduleURL, storage, fetcher: async () => response('01.4'), loadModule: async () => {}});
    assert.equal(result.ok, true);
    assert.equal(doc.documentElement.getAttribute('data-bg-mode'), 'auto');
  }
});

test('failed metadata or module loading reports an error and retains published fallback content', async () => {
  for (const failure of ['network', 'http', 'json', 'version', 'module']) {
    const {doc, hooks, moduleURL} = fixture();
    const loading = doc.createElement('p'); loading.className = 'bg-note'; loading.textContent = 'Loading games…'; hooks.static.append(loading);
    hooks.static.hidden = true;
    let imports = 0;
    const result = await bootBoardgames({loadStyle, document: doc, moduleURL,
      fetcher: async () => {
        if (failure === 'network') throw new Error('Network unavailable.');
        if (failure === 'http') return {ok: false, status: 404};
        if (failure === 'json') return {ok: true, json: async () => { throw new Error('Invalid JSON.'); }};
        return response(failure === 'version' ? '../unsafe?url=elsewhere' : '01.4');
      },
      loadModule: async () => { imports++; if (failure === 'module') throw new Error('Module unavailable.'); }});
    assert.equal(result.ok, false, failure);
    assert.equal(imports, failure === 'module' ? 1 : 0, failure);
    assert.match(hooks.status.textContent, /Could not load the shelf\..*Reload to try again\./);
    assert.equal(hooks.status.getAttribute('role'), 'alert');
    assert.equal(hooks.static.hidden, false);
    assert.equal(hooks.static.textContent, 'Published fallback content');
  }
});

test('stylesheet replacement keeps the original active until load, and preserves it on error', async()=>{
 const {doc, stylesheet}=fixture();
 const makeReplacement=()=>{const link=doc.createElement('link');link.setAttribute('rel','stylesheet');return link;};
 stylesheet.cloneNode=makeReplacement;
 const nextURL='https://example.test/boardgames/fabric/themes/boardgames/style.css?v=boardgames-01.8';
 const pending=refreshStylesheet(stylesheet,nextURL,doc);
 const next=doc.head.children.at(-1);assert.notEqual(next,stylesheet);assert.equal(doc.head.children.includes(stylesheet),true);assert.equal(next.getAttribute('href'),nextURL);
 await next.fire('load');await pending;assert.equal(doc.head.children.includes(stylesheet),false);assert.equal(next.id,'theme-style');
 next.cloneNode=makeReplacement;const failed=refreshStylesheet(next,nextURL+'-bad',doc);const rejected=assert.rejects(failed,/could not be loaded/);
 const bad=doc.head.children.at(-1);await bad.fire('error');await rejected;assert.equal(doc.head.children.includes(next),true);assert.equal(doc.head.children.includes(bad),false);
});

test('stylesheet refresh and application import overlap; previous stylesheet remains until refresh completes', async () => {
  const {doc,stylesheet,moduleURL}=fixture();
  let releaseStyle, imported=false;
  const gate=new Promise(resolve=>{releaseStyle=resolve;});
  const pending=bootBoardgames({document:doc,moduleURL,fetcher:async()=>response('01.9'),
    loadStyle:async(link,href)=>{await gate;link.setAttribute('href',href);},loadModule:async()=>{imported=true;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(imported,true);assert.match(stylesheet.getAttribute('href'),/01\.2/);
  releaseStyle();assert.equal((await pending).ok,true);assert.match(stylesheet.getAttribute('href'),/01\.9/);
});

test('a failed stylesheet refresh keeps the existing stylesheet and does not suppress the imported app', async () => {
  const {doc,stylesheet,moduleURL,hooks}=fixture();let imported=0;
  const result=await bootBoardgames({document:doc,moduleURL,fetcher:async()=>response('01.9'),
    loadStyle:async()=>{throw new Error('Style unavailable');},loadModule:async()=>{imported++;}});
  assert.equal(result.ok,true);assert.equal(imported,1);assert.match(result.styleError.message,/Style unavailable/);
  assert.match(stylesheet.getAttribute('href'),/01\.2/);assert.equal(hooks.status.textContent,'');
});
