// Theme-specific bindings for the headless Chain API. Stable IDs are resolved
// from authored connections, never display names or assumed generated IDs.
import {openSavedChainSession} from '../../../weaves/chain-session.js?v=04.20.7';
const only=(items,message)=>{if(items.length!==1)throw Error(message);return items[0];};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
function inputFor(chain,connection,type,source){
  const stage=chain.stages.find(s=>s.id===connection?.stage),port=stage?.outputs?.[connection?.port];
  if(stage?.kind!=='input'||Object.keys(stage.outputs).length!==1||port?.type!==type||port.source!==source)throw Error(`Connect an independent ${type} Input${source?' for '+source:''}.`);
  return {id:stage.id,port:connection.port};
}
const supply=(session,input,value)=>session.setInput(input.id,{[input.port]:value});
export function directPlan(chain,{games,plays,fields}){
  const action=only(chain.stages.filter(s=>s.kind==='action'),'Choose a direct play Chain with exactly one Action.');
  if(action.weave.source!==plays||chain.stages.some(s=>!['input','action'].includes(s.kind)))throw Error('Direct play needs Game, Players and Date inputs, not a Randomiser or Selection. Connect the longer Chain to Game picker instead.');
  const values=action.weave.values||{}, binding=(field,type,source)=>inputFor(chain,action.connections?.[values[field]?.context],type,source);
  const game=binding(fields.plays.game,'reference',games),players=binding(fields.plays.players,'number');
  const day=values[fields.plays.date]?.preset==='today'?null:binding(fields.plays.date,'date');
  const ids=[game.id,players.id,...(day?[day.id]:[])];
  if(new Set(ids).size!==ids.length||chain.stages.length!==ids.length+1||Object.keys(action.connections||{}).length!==ids.length)throw Error('Direct play accepts only the Game, Players and Date inputs. Supply other Action values as fixed values.');
  return {action:action.id,game,players,day};
}
export async function openDirectPlay({knott,writer,id,options,fields}){
  let plan;
  const session=await openSavedChainSession({knott,writer,id,mode:'stage',validate:chain=>{plan=directPlan(chain,{...options,fields});}});
  return {async record(game,count){supply(session,plan.game,game);supply(session,plan.players,count);if(plan.day)supply(session,plan.day,today());return session.execute(plan.action);},dispose:()=>session.dispose()};
}
export function pickerPlan(chain,{games,thread,fields}){
  const draw=only(chain.stages.filter(s=>s.kind==='read'&&s.weave.type==='randomiser'),'Choose a Chain with one Randomiser.');
  const choice=only(chain.stages.filter(s=>s.kind==='selection'),'Choose a Chain with one Selection.');
  if(choice.weave.source!==games||draw.weave.source!==games||choice.connections?.collection?.stage!==draw.id||choice.connections.collection.port!=='records')throw Error('Connect Selection to the Randomiser records in Games.');
  const collection=draw.connections?.collection;
  const filter=collection?chain.stages.find(s=>s.id===collection.stage):null;
  if(collection&&(!filter||filter.kind!=='read'||filter.weave.type!=='filter'||filter.weave.source!==games||collection.port!=='records'||filter.connections?.collection))throw Error('Connect the Randomiser to a Games Filtered list, or leave its collection unconnected.');
  const stages=filter?[filter,draw]:[draw];
  if(chain.stages.filter(s=>s.kind==='read').length!==stages.length)throw Error('The picker supports one optional Filtered list, one Randomiser and one Selection.');
  const bindings=new Map();let quantity=null;
  for(const stage of stages){
    if(stage.weave.fromThread&&stage.weave.fromThread!==thread)throw Error(`Use the catalogue Thread (${thread}) or leave Thread blank.`);
    for(const [key,c] of Object.entries(stage.connections||{})){
      if(key==='collection')continue;
      if(key==='quantity'&&stage===draw){quantity=inputFor(chain,c,'number');continue;}
      const rules=(stage.weave.filters||[]).filter(r=>r.context===key);
      if(!rules.length||rules.some(r=>![fields.games.minPlayers,fields.games.maxPlayers].includes(r.field)))throw Error('Picker page values must map to minimum or maximum players. Use fixed values for other conditions.');
      const input=inputFor(chain,c,'number');bindings.set(input.id,input);
    }
  }
  if(quantity&&bindings.has(quantity.id))throw Error('Draw quantity and player count need independent Inputs.');
  return {draw:draw.id,choice:choice.id,filter:filter?.id,players:[...bindings.values()],quantity,count:draw.weave.resultCount||1,label:draw.weave.buttonLabel||'Pick a game'};
}
// The catalogue supplies an explicit read snapshot, including its search and
// Thread filters. The authored rules further restrict that snapshot. No writer
// is provided and an Action in the saved Chain is never run by the picker.
export async function openPicker({knott,id,options,fields,thread,records}){
  let plan;
  const scoped={...knott,async get(name,key){if(name!==options.games)return knott.get(name,key);return key===undefined?structuredClone(records):structuredClone(records.find(r=>r.id===key));}};
  const threads={open(name,source){if(name!==thread||source!==options.games)throw Error('Use the catalogue Thread.');return {async ready(){return {status:'ready',records:structuredClone(records)};}};}};
  const session=await openSavedChainSession({knott:scoped,id,threads,validate:chain=>{plan=pickerPlan(chain,{...options,thread,fields});}});
  return {plan,async draw(players,quantity){for(const input of plan.players)supply(session,input,players);if(plan.quantity)supply(session,plan.quantity,quantity);if(plan.filter)await session.run(plan.filter);return (await session.run(plan.draw))?.records||[];},choose:gameId=>session.choose(plan.choice,gameId),dispose:()=>session.dispose()};
}
