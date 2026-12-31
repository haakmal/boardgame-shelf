/** Authoring presentation only. Never use this registry for data validation,
 * runtime execution, publication, or access control. */
export const authoringLevels = Object.freeze(['basic', 'advanced']);
export const defaultAuthoringLevel = 'advanced';

// Capabilities are deliberately independent of storage and project schemas.
// Register new authoring features here before exposing their creation controls.
export const capabilityLevels = Object.freeze({
  'workbench.strings': 'basic',
  'workbench.knots': 'basic',
  'workbench.fields': 'basic',
  'workbench.references': 'basic',
  'workbench.structured-lists': 'basic',
  'workbench.markdown': 'basic',
  'workbench.relations': 'advanced',
  'workbench.schema-source': 'advanced',
  'workbench.bulk-edit': 'advanced',
  'workbench.sequential-edit': 'advanced',
  'loom.weave.counter': 'basic',
  'loom.weave.filter': 'basic',
  'loom.weave.randomiser': 'basic',
  'loom.weave.form': 'basic',
  'loom.weave.filter-controls': 'basic',
  'loom.weave.reference-matcher': 'advanced',
  'loom.weave.aggregate': 'advanced',
  'loom.chains': 'advanced',
  'loom.connections': 'advanced',
  'loom.page-values': 'advanced',
  'loom.contextual-inputs': 'advanced',
  'loom.embed-source': 'advanced',
  'loom.headless': 'advanced',
  'fabric.pages': 'basic',
  'fabric.navigation': 'basic',
  'fabric.placements': 'basic',
  'fabric.threads': 'advanced',
  'fabric.context': 'advanced',
  'settings.experience': 'basic',
  'settings.preferences': 'basic',
  'settings.accessibility': 'basic',
  'settings.access': 'basic',
  'settings.repository': 'basic',
  'settings.publishing': 'basic',
  'settings.drafts': 'basic',
  'settings.updates': 'basic',
  'settings.website': 'basic',
  'settings.advanced': 'advanced',
  'settings.configuration': 'advanced',
  'settings.storage': 'basic',
  'settings.backup': 'basic'
});

// Representative capabilities for the Settings comparison. Visibility derives
// from capabilityLevels, just as workspace authoring controls do.
export const experienceComparison = Object.freeze([
  ['Strings, Fields and Knots', 'workbench.knots'],
  ['References, lists and Markdown', 'workbench.references'],
  ['Common Weaves and previews', 'loom.weave.counter'],
  ['Pages, navigation and placements', 'fabric.pages'],
  ['Appearance, accessibility and updates', 'settings.accessibility'],
  ['Relations and schema Source', 'workbench.relations'],
  ['Bulk and sequential editing', 'workbench.bulk-edit'],
  ['Aggregates and visualisations', 'loom.weave.aggregate'],
  ['Reference matcher and Chains', 'loom.chains'],
  ['Thread and contextual editing', 'fabric.threads'],
  ['Specialised project configuration', 'settings.configuration']
].map(row=>Object.freeze(row)));

export function allowsAuthoring(level, capability) {
  if (!authoringLevels.includes(level)) throw new TypeError('Unknown authoring level.');
  if (!Object.hasOwn(capabilityLevels, capability)) throw new TypeError(`Unregistered authoring capability: ${capability}`);
  return level === 'advanced' || capabilityLevels[capability] === 'basic';
}

/** Project-scoped browser preference. Never creates or stages a project file.
 * A missing or unreadable preference preserves the full existing experience. */
export function createExperience({project, storage = () => globalThis.localStorage}) {
  if (typeof project !== 'string' || !project.trim()) throw new TypeError('A project scope is required.');
  const key = `knott:experience:${project}`;
  let level = defaultAuthoringLevel;
  try {
    const saved = storage().getItem(key);
    if (authoringLevels.includes(saved)) level = saved;
  } catch { /* Local storage may be unavailable. */ }
  function setLevel(value) {
    if (!authoringLevels.includes(value)) throw new TypeError('Unknown authoring level.');
    level = value;
    try { storage().setItem(key, value); return true; }
    catch { return false; }
  }
  return Object.freeze({
    key,
    get level() { return level; },
    allows(capability) { return allowsAuthoring(level, capability); },
    setLevel,
    reset() { return setLevel(defaultAuthoringLevel); }
  });
}
