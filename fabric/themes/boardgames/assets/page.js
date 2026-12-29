// Authored Pages need only the shared appearance controls. Knott mounts
// their saved Weaves and Chains through its own Page embed loader.
import {mountStatistics} from './statistics.js?v=boardgames-01.17';
import {mountAppearance} from './appearance.js?v=boardgames-01.13';
export function mountAuthoredPage({document: doc=globalThis.document, base=new URL('../../../../',import.meta.url), storage}={}) {
  if(!doc?.querySelector('.bg-authored-page')) return () => {};
  const appearance=mountAppearance({document:doc,base,storage});
  const statistics=mountStatistics({document:doc});
  return () => { statistics(); appearance(); };
}
if(typeof document!=='undefined') mountAuthoredPage();
