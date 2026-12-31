// Separate fictional dataset; never migrate the alpha.1 study implicitly.
import {config,schemas as previous,records,definitions as previousDefinitions} from './contextual-vitals-fixture.js?v=1.5.0-alpha.1';
import {parse,stringify} from '../core/yaml.js';
export {config,records};
export const schemas=structuredClone(previous);
schemas.contexts.fields.push({name:'observations',type:'relation',string:'observations',reference:'contexts_used.context'});
export const definitions={'fabric/weaves/saved.yaml':stringify([...parse(previousDefinitions['fabric/weaves/saved.yaml']),{id:'context-counts',name:'Observations by context',type:'aggregate',source:'contexts',aggregate:{relation:'observations',operation:'count'},chart:'bar'}])};
