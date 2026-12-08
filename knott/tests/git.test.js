import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubRepository, GitConflictError } from '../core/github.js';

// Browser fetch checks its receiver; arrow-function mocks cannot reproduce it.
function browserFetchFixture() {
  const calls = [], original = 'title: Café\n';
  const initialHead = 'a'.repeat(40), committedHead = 'b'.repeat(40);
  let head = initialHead;
  function respond(url, options) {
    const parsed = new URL(url), path = parsed.pathname.replace('/repos/owner/knott/', '');
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, method: options.method, url });
    const result = value => ({ ok: true, status: 200, json: async () => value });
    if (path === 'git/ref/heads/main') return result({ object: { sha: head } });
    if (path === 'contents/data/strings/games.yaml') return result({ type: 'file', encoding: 'base64', content: Buffer.from(original, 'utf8').toString('base64'), sha: 'blob-one' });
    if (path === `git/commits/${initialHead}`) return result({ tree: { sha: 'tree-one' } });
    if (path === 'git/trees') return result({ sha: 'tree-two' });
    if (path === 'git/commits') return result({ sha: committedHead });
    if (path === 'git/refs/heads/main') { head = body.sha; return result({ object: { sha: head } }); }
    if (path === 'actions/workflows/knott-publish.yml/runs') return result({ workflow_runs: [{ id: 23, run_number: 1, run_attempt: 1, head_sha: committedHead, head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success' }] });
    if (path === 'actions/runs/23/jobs') return result({ jobs: [{ name: 'deploy', status: 'completed', conclusion: 'success' }] });
    throw new Error(`Unexpected receiver-regression request: ${path}`);
  }
  return { calls, original, initialHead, committedHead, respond };
}

test('default browser fetch keeps the Window receiver for connect, reads, commits and publication', async () => {
  const previousFetch = globalThis.fetch, f = browserFetchFixture(), receivers = [];
  globalThis.fetch = async function browserFetch(url, options) {
    const validReceiver = this === globalThis;
    receivers.push(validReceiver);
    if (!validReceiver) throw new TypeError("'fetch' called on an object that does not implement interface Window.");
    return f.respond(url, options);
  };
  try {
    const git = new GitHubRepository({ owner: 'owner', repo: 'knott', token: 'test-only-token' });
    assert.equal((await git.connect()).head, f.initialHead);
    assert.equal((await git.readFile('data/strings/games.yaml')).source, f.original);
    const receipt = await git.commit([{ path: 'data/strings/games.yaml', base: f.original, source: 'title: Changed\n' }]);
    assert.equal(receipt.sha, f.committedHead);
    assert.equal((await git.publication(receipt.sha)).state, 'published');
    assert.equal(receivers.length, 10);
    assert.ok(receivers.every(Boolean));
    assert.deepEqual([...new Set(f.calls.map(call => call.method))].sort(), ['GET', 'PATCH', 'POST']);
    assert.equal(f.calls.at(-1).path, 'actions/runs/23/jobs');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('an injected fetcher keeps its own binding and does not fall back to native fetch', async () => {
  const previousFetch = globalThis.fetch, f = browserFetchFixture(), receiver = { reads: 0 };
  globalThis.fetch = function unexpectedNativeFetch() { throw new Error('The injected adapter must not call native fetch.'); };
  async function customFetch(url, options) {
    assert.equal(this, receiver);
    this.reads += 1;
    return f.respond(url, options);
  }
  try {
    const git = new GitHubRepository({ owner: 'owner', repo: 'knott', token: 'test-only-token', fetcher: customFetch.bind(receiver) });
    assert.equal((await git.connect()).head, f.initialHead);
    assert.equal((await git.readFile('data/strings/games.yaml')).source, f.original);
    assert.equal(receiver.reads, 2);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

function fixture({ race = false, timeoutAfterWrite = false } = {}) {
  const calls = [], files = new Map([['strings/a.yaml', 'title: Café\n'], ['knott.yaml', 'project: Knott\n']]);
  let head = 'head-one';
  const result = (status, value) => ({ ok: status >= 200 && status < 300, status, json: async () => value });
  const fetcher = async (url, options) => {
    const path = new URL(url).pathname.replace('/repos/owner/knott/', ''), body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, method: options.method, body, headers: options.headers, url });
    if (path === 'git/ref/heads/main') return result(200, { object: { sha: head } });
    if (path.startsWith('contents/')) {
      const filePath = decodeURIComponent(path.slice(9));
      if (!files.has(filePath)) return result(404, { message: 'Not Found' });
      return result(200, { type: 'file', encoding: 'base64', content: Buffer.from(files.get(filePath), 'utf8').toString('base64'), sha: 'blob-one' });
    }
    if (path === 'git/commits/head-one') return result(200, { tree: { sha: 'tree-one' } });
    if (path === 'git/trees') return result(201, { sha: 'tree-two' });
    if (path === 'git/commits') return result(201, { sha: 'commit-two', html_url: 'https://github.com/owner/knott/commit/commit-two' });
    if (path === 'git/refs/heads/main') {
      if (race) return result(422, { message: 'Not a fast forward' });
      head = body.sha;
      if (timeoutAfterWrite) throw new Error('Network timeout');
      return result(200, { object: { sha: head } });
    }
    throw new Error(`Unexpected mock request: ${path}`);
  };
  return { calls, files, git: new GitHubRepository({ owner: 'owner', repo: 'knott', branch: 'main', token: 'test-only-token', fetcher }) };
}
test('GitHub file reads decode UTF-8 and use immutable refs', async () => {
  const f = fixture(); await f.git.connect();
  assert.equal((await f.git.readFile('strings/a.yaml')).source, 'title: Café\n');
  assert.match(f.calls.at(-1).url, /ref=head-one/);
  assert.equal(JSON.stringify(f.git).includes('test-only-token'), false);
});
test('multiple changed files produce one tree, one commit and a non-forced ref update', async () => {
  const f = fixture();
  const changes = [{ path: 'strings/a.yaml', source: 'title: Two\n', base: f.files.get('strings/a.yaml') }, { path: 'strings/new.yaml', source: '[]\n', base: null }];
  const receipt = await f.git.commit(changes, 'Update two files');
  assert.equal(receipt.sha, 'commit-two'); assert.equal(receipt.files, 2);
  const trees = f.calls.filter(call => call.path === 'git/trees'); assert.equal(trees.length, 1);
  assert.equal(trees[0].body.base_tree, 'tree-one'); assert.equal(trees[0].body.tree.length, 2);
  const commit = f.calls.find(call => call.path === 'git/commits'); assert.deepEqual(commit.body.parents, ['head-one']);
  assert.deepEqual(f.calls.at(-1).body, { sha: 'commit-two', force: false });
});
test('changed remote content prevents any Git mutation', async () => {
  const f = fixture();
  await assert.rejects(f.git.commit([{ path: 'strings/a.yaml', source: 'New', base: 'Stale' }]), GitConflictError);
  assert.equal(f.calls.filter(call => call.method !== 'GET').length, 0);
});
test('review reads every file at one immutable head and file conflicts retain the complete review', async () => {
  const f = fixture();
  const changes = [
    { path: 'strings/new.yaml', source: '[]\n', base: null },
    { path: 'knott.yaml', source: f.files.get('knott.yaml'), base: 'An older manifest' },
    { path: 'strings/a.yaml', source: 'title: My draft\n', base: 'An older source' }
  ];
  const original = structuredClone(changes), review = await f.git.review(changes);
  assert.equal(review.head, 'head-one');
  assert.deepEqual(review.files.map(file => file.status), ['ready', 'already-applied', 'conflict']);
  assert.deepEqual(review.files.map(file => file.remoteSource), [null, f.files.get('knott.yaml'), f.files.get('strings/a.yaml')]);
  assert.ok(f.calls.filter(call => call.path.startsWith('contents/')).every(call => new URL(call.url).searchParams.get('ref') === review.head));
  await assert.rejects(f.git.commit(changes), error => {
    assert.equal(error.code, 'CONFLICT'); assert.deepEqual(error.review, review); return true;
  });
  assert.ok(f.calls.every(call => call.method === 'GET')); assert.deepEqual(changes, original);
});
test('already-applied retries return the existing head without creating a commit or pushing a ref', async () => {
  const f = fixture();
  const receipt = await f.git.commit([
    { path: 'strings/a.yaml', source: f.files.get('strings/a.yaml'), base: 'Earlier source' },
    { path: 'knott.yaml', source: f.files.get('knott.yaml'), base: null }
  ]);
  assert.deepEqual(receipt, { sha: 'head-one', url: 'https://github.com/owner/knott/commit/head-one', files: 0, alreadyApplied: 2 });
  assert.ok(f.calls.every(call => call.method === 'GET'));
});
test('a mixed retry writes only ready files in one atomic commit', async () => {
  const f = fixture();
  const receipt = await f.git.commit([
    { path: 'strings/a.yaml', source: 'title: Changed\n', base: f.files.get('strings/a.yaml') },
    { path: 'knott.yaml', source: f.files.get('knott.yaml'), base: 'Earlier manifest' }
  ]);
  assert.equal(receipt.files, 1); assert.equal(receipt.alreadyApplied, 1);
  const tree = f.calls.find(call => call.path === 'git/trees');
  assert.deepEqual(tree.body.tree, [{ path: 'strings/a.yaml', mode: '100644', type: 'blob', content: 'title: Changed\n' }]);
  assert.equal(f.calls.filter(call => call.path === 'git/commits').length, 1);
  assert.deepEqual(f.calls.at(-1).body, { sha: 'commit-two', force: false });
});
test('formatting-only differences still require an explicit resolution', async () => {
  const f = fixture(), base = f.files.get('strings/a.yaml');
  f.files.set('strings/a.yaml', 'title: "Café"\n');
  const changes = [{ path: 'strings/a.yaml', source: 'title: Edited\n', base }];
  assert.equal((await f.git.review(changes)).files[0].status, 'conflict');
  await assert.rejects(f.git.commit(changes), GitConflictError);
  assert.ok(f.calls.every(call => call.method === 'GET'));
});
test('a newly created local file cannot replace an existing remote file', async () => {
  const f = fixture();
  await assert.rejects(f.git.commit([{ path: 'strings/a.yaml', source: 'New', base: null }]), /changed in GitHub/);
  assert.equal(f.calls.filter(call => call.method !== 'GET').length, 0);
});
test('a branch race rejects without forcing or modifying the draft array', async () => {
  const f = fixture({ race: true }), changes = [{ path: 'strings/a.yaml', source: 'New', base: f.files.get('strings/a.yaml') }];
  const original = structuredClone(changes);
  await assert.rejects(f.git.commit(changes), /branch moved/);
  assert.deepEqual(changes, original); assert.equal(f.calls.filter(call => call.method === 'PATCH').length, 1);
});
test('a timed-out accepted ref update is verified, not resent', async () => {
  const f = fixture({ timeoutAfterWrite: true });
  const receipt = await f.git.commit([{ path: 'strings/a.yaml', source: 'New', base: f.files.get('strings/a.yaml') }]);
  assert.equal(receipt.sha, 'commit-two');
  assert.equal(f.calls.filter(call => call.method === 'PATCH').length, 1);
});
test('invalid repository paths and duplicate writes are rejected before requests', async () => {
  const f = fixture();
  await assert.rejects(f.git.commit([{ path: '../outside.yaml', source: '', base: null }]), /relative/);
  await assert.rejects(f.git.commit([{ path: '%2e%2e/outside.yaml', source: '', base: null }]), /relative/);
  await assert.rejects(f.git.commit([{ path: 'a.yaml', source: '', base: null }, { path: 'a.yaml', source: '', base: null }]), /Repeated/);
  assert.equal(f.calls.length, 0);
});

function publicationFixture({ runs = [], jobs = [], status = 200 } = {}) {
  const calls=[];
  const git=new GitHubRepository({owner:'owner',repo:'knott',token:'private-test-token',fetcher:async(url,options)=>{
    calls.push({url,options});
    return {ok:status===200,status,json:async()=>status!==200?{message:'Forbidden'}:url.includes('/jobs?')?{jobs}:{workflow_runs:runs}};
  }});
  return {git,calls};
}
const sha='a'.repeat(40);
const run=(patch={})=>({id:12,run_number:3,run_attempt:1,head_sha:sha,head_branch:'main',event:'push',status:'completed',conclusion:'success',...patch});
test('publication lookup filters exact commit, branch and push and waits for its own run',async()=>{
  const {git,calls}=publicationFixture({runs:[run({head_sha:'b'.repeat(40)}),run({head_branch:'different'}),run({event:'workflow_dispatch'})]});
  const status=await git.publication(sha);
  assert.equal(status.state,'waiting');
  const url=new URL(calls[0].url);
  assert.equal(url.searchParams.get('head_sha'),sha);assert.equal(url.searchParams.get('branch'),'main');assert.equal(url.searchParams.get('event'),'push');
  assert.equal(calls.length,1);assert.equal(calls[0].options.method,'GET');
});
test('publication is reported only after the deployment job completed successfully',async()=>{
  for(const [jobs,state] of [[[{name:'build',status:'completed',conclusion:'success'}],'complete'],[[{name:'deploy',status:'completed',conclusion:'skipped'}],'complete'],[[{name:'deploy',status:'completed',conclusion:'success'}],'published']]) {
    const {git,calls}=publicationFixture({runs:[run()],jobs});
    const status=await git.publication(sha);
    assert.equal(status.state,state);assert.match(status.url,/actions\/runs\/12$/);
    assert.ok(calls.every(call=>call.options.method==='GET'));
  }
});
test('publication uses the newest attempt and exposes failure without writes',async()=>{
  const {git,calls}=publicationFixture({runs:[run(),run({run_attempt:2,status:'in_progress',conclusion:null})]});
  assert.equal((await git.publication(sha)).state,'publishing');assert.equal(calls.length,1);
  const failed=publicationFixture({runs:[run({conclusion:'failure'})]});
  assert.equal((await failed.git.publication(sha)).state,'failed');assert.equal(failed.calls.length,1);
});
test('publication invalid input and unavailable status never mutate the repository',async()=>{
  const {git,calls}=publicationFixture({status:403});
  await assert.rejects(git.publication('not-a-sha'),/complete commit SHA/);
  await assert.rejects(git.publication(sha,{workflow:'../other.yml'}),/workflow filename/);
  assert.equal(calls.length,0);
  await assert.rejects(git.publication(sha),error=>error.status===403);
  assert.equal(calls.length,1);assert.equal(calls[0].options.method,'GET');
  assert.equal(JSON.stringify(git).includes('private-test-token'),false);
});
