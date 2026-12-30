import test from 'node:test';
import assert from 'node:assert/strict';
import { authoringLevels, defaultAuthoringLevel, capabilityLevels, experienceComparison, allowsAuthoring, createExperience } from '../workbench/experience.js';
import { weaveKinds } from '../workbench/authoring-choices.js';

const memory = () => {
  const entries = new Map();
  return {entries, getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value)};
};
test('experience defaults to Advanced and persists only a scoped browser preference', () => {
  const store = memory(), project = 'https://example.test/shelf/';
  const first = createExperience({project, storage: () => store});
  assert.equal(first.level, defaultAuthoringLevel);
  assert.equal(store.entries.size, 0);
  assert.equal(first.setLevel('basic'), true);
  assert.deepEqual([...store.entries], [[first.key, 'basic']]);
  assert.equal(createExperience({project, storage: () => store}).level, 'basic');
  assert.equal(createExperience({project:'https://example.test/recipes/', storage: () => store}).level, 'advanced');
  assert.equal(first.reset(), true);
  assert.equal(first.level, 'advanced');
  assert.equal(store.entries.get(first.key), 'advanced');
});
test('invalid stored preferences and blocked storage fail safely', () => {
  const store = memory();
  const project = 'test-project';
  store.setItem('knott:experience:test-project','unexpected');
  assert.equal(createExperience({project,storage:()=>store}).level,'advanced');
  const local = createExperience({project,storage:()=>{throw Error('denied');}});
  assert.equal(local.level,'advanced');
  assert.equal(local.setLevel('basic'),false);
  assert.equal(local.level,'basic');
  assert.equal(local.reset(),false);
  assert.equal(local.level,'advanced');
  assert.throws(()=>local.setLevel('other'), /Unknown authoring level/);
  assert.equal(local.level,'advanced');
  assert.throws(()=>createExperience({project:''}), /project scope/);
});
test('capability registry classifies every existing Weave kind and essential operations', () => {
  assert.deepEqual(authoringLevels,['basic','advanced']);
  for (const kind of Object.keys(weaveKinds)) {
    const id = `loom.weave.${kind}`;
    assert.equal(allowsAuthoring('basic', id), !['aggregate','reference-matcher'].includes(kind));
    assert.equal(allowsAuthoring('advanced', id), true);
  }
  for(const capability of Object.keys(capabilityLevels)) assert.equal(allowsAuthoring('advanced', capability), true);
  for(const capability of ['settings.experience','settings.accessibility','settings.drafts','settings.updates','settings.repository','settings.publishing','settings.backup','settings.storage','fabric.pages','fabric.navigation','workbench.references']) assert.equal(allowsAuthoring('basic', capability), true);
  for(const capability of ['workbench.relations','workbench.schema-source','workbench.bulk-edit','workbench.sequential-edit','loom.chains','loom.headless','loom.connections','fabric.threads','fabric.context','settings.configuration']) assert.equal(allowsAuthoring('basic', capability), false);
  assert.throws(()=>allowsAuthoring('basic','missing'),/Unregistered/);
  assert.throws(()=>allowsAuthoring('invalid','fabric.pages'),/Unknown authoring level/);
});

test('experience comparison derives visibility from registered capabilities',()=>{
  assert.equal(new Set(experienceComparison.map(row=>row[0])).size,experienceComparison.length);
  for(const [,capability] of experienceComparison){assert.ok(Object.hasOwn(capabilityLevels,capability));assert.equal(allowsAuthoring('advanced',capability),true);}
  assert.ok(experienceComparison.some(([,key])=>!allowsAuthoring('basic',key)));
});
