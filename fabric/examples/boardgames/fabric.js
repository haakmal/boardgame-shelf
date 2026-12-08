import {knott} from '../../../knott/core/knott.js';
import {filterKnots, randomPick} from '../../weaves/runtime.js';

const $ = id => document.getElementById(id);
const element=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
let games=[], plays=[], chosen=null, recorded=false, loading=false, request=0;
const excluded=new Set();
function localDate(){const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;}
function daysSince(date){return Math.max(0,Math.floor((Date.parse(`${localDate()}T00:00:00Z`)-Date.parse(`${date}T00:00:00Z`))/86400000));}
function history(id){const records=plays.filter(play=>play.game_id===id);const dates=records.map(play=>play.date).filter(date=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)).sort();return {count:records.length,last:dates.at(-1)??null};}
function lastLabel(last){if(!last)return 'No plays recorded';const days=daysSince(last);return days===0?'Today':days===1?'Yesterday':`${days} days ago`;}
function pool(){
  const players=Number($('players').value),category=$('category').value;
  const filters=[{field:'min_players',operator:'lte',value:players},{field:'max_players',operator:'gte',value:players},{field:'available',operator:'neq',value:false}];
  if(category)filters.push({field:'categories',operator:'contains',value:category});
  return filterKnots(games,filters).filter(game=>!excluded.has(game.id));
}
function renderChoice(){
  const eligible=pool();$('eligible').textContent=`${eligible.length} eligible ${eligible.length===1?'game':'games'}`;
  $('pick').disabled=!eligible.length||loading;
  $('pick').firstElementChild.textContent=chosen?'Pick another game':'Pick a game';
  $('selection-actions').hidden=!chosen;
  $('exclusions').hidden=!excluded.size;$('excluded-count').textContent=`${excluded.size} skipped for tonight`;
  $('result-history').replaceChildren();$('result-history').hidden=!chosen;
  if(chosen){
    const record=history(chosen.id);$('result-eyebrow').textContent='Your next game';$('result-title').textContent=chosen.title??chosen.id;
    $('result-meta').textContent=`${chosen.min_players}–${chosen.max_players} players · ${(chosen.categories??[]).join(' / ')}`;
    const count=element('div'),last=element('div');count.append(element('strong',String(record.count)),document.createTextNode('recorded plays'));last.append(element('strong',record.last?lastLabel(record.last):'Not yet'),document.createTextNode('last recorded play'));$('result-history').append(count,last);
    $('record').disabled=recorded||loading;$('record').textContent=recorded?'Play recorded':'Record a play';
  }else{
    $('result-eyebrow').textContent='Tonight’s game';$('result-title').textContent=eligible.length?'An open invitation.':'A different combination.';
    $('result-meta').textContent=eligible.length?'A game you know. Or one you have almost forgotten.':'No games match. Try another group size, type, or reset your skips.';
  }
  renderCollection();
}
function renderCollection(){
  const query=$('search-games').value.trim().toLocaleLowerCase();
  const visible=games.filter(game=>`${game.title} ${(game.categories??[]).join(' ')}`.toLocaleLowerCase().includes(query)).sort((a,b)=>String(a.title).localeCompare(String(b.title)));
  const root=$('collection-list');root.replaceChildren();
  for(const game of visible){
    const record=history(game.id),row=element('div',undefined,'game-row'+(chosen?.id===game.id?' selected':'')),title=element('div');
    title.append(element('strong',game.title??game.id,'game-title'),element('span',`${(game.categories??[]).join(' / ')}${game.available===false?' · Not available':''}`,'game-tags'));
    row.append(title,element('span',`${game.min_players}–${game.max_players}`,'game-number'),element('span',String(record.count),'game-number'),element('span',lastLabel(record.last),'game-last'));root.append(row);
  }
  if(!visible.length)root.append(element('p','No games match this search.','empty-shelf'));
  $('collection-summary').textContent=`${visible.length} of ${games.length} games · counts reflect recorded plays only`;
  $('stat-games').textContent=String(games.length);$('stat-plays').textContent=String(plays.length);$('stat-unplayed').textContent=String(games.filter(game=>!history(game.id).count).length);
}
function draftStatus(){
  const state=knott.status?.(),count=state?.dirtyCount??0;
  if(state&&(!state.storageAvailable||state.storageWarning)){
    $('draft-status').textContent=`${state.storageWarning||'Browser storage is unavailable. Drafts last for this visit only.'} Open the workbench to export drafts or commit them before closing the page.`;
    return;
  }
  $('draft-status').textContent=count?`${count} project ${count===1?'file has':'files have'} local changes. Open Workbench to publish them.`:'No pending drafts.';
}
async function load(){
  const ticket=++request;
  try{
    const [newGames,newPlays]=await Promise.all([knott.get('games'),knott.get('plays')]);if(ticket!==request)return;
    games=newGames;plays=newPlays;
    const category=$('category').value;$('category').replaceChildren(new Option('All types',''));
    const categories=[...new Set(games.flatMap(game=>Array.isArray(game.categories)?game.categories:[]))].sort();for(const value of categories)$('category').append(new Option(value,value));
    $('category').value=categories.includes(category)?category:'';
    if(chosen){chosen=games.find(game=>game.id===chosen.id)??null;if(chosen&&!pool().some(game=>game.id===chosen.id))chosen=null;}
    renderChoice();draftStatus();
  }catch(error){$('picker-status').textContent=`Could not load the example: ${error.message}`;$('pick').disabled=true;$('result-title').textContent='A moment to reconnect.';$('result-meta').textContent='Serve this folder over HTTP, then check that the Games and Play history strings are available.';}
}
for(let players=1;players<=8;players++)$('players').append(new Option(String(players),String(players)));
$('players').value='4';
for(const id of ['players','category'])$(id).addEventListener('change',()=>{chosen=null;recorded=false;renderChoice();});
$('search-games').addEventListener('input',renderCollection);
$('neglected').addEventListener('change',()=>{$('picker-status').textContent=$('neglected').checked?'Games with less recent activity receive more weight.':'Every eligible game has an equal chance, with an immediate repeat avoided when possible.';});
$('pick').addEventListener('click',()=>{
  const eligible=pool(),alternatives=eligible.filter(game=>game.id!==chosen?.id),candidates=alternatives.length?alternatives:eligible;
  chosen=randomPick(candidates,{weight:game=>{
    if(!$('neglected').checked)return 1;
    const record=history(game.id);return record.last?1+Math.min(365,daysSince(record.last))/30:14;
  }});recorded=false;renderChoice();$('picker-status').textContent=chosen?'This is a suggestion. Record a play when you have played it.':'No matching games. Adjust your filters.';
});
$('skip').addEventListener('click',()=>{if(chosen)excluded.add(chosen.id);chosen=null;recorded=false;renderChoice();$('picker-status').textContent='Skipped for this visit. Your game data is unchanged.';});
$('reset-excluded').addEventListener('click',()=>{excluded.clear();renderChoice();});
$('record').addEventListener('click',async()=>{
  if(!chosen||loading||recorded)return;
  const id=chosen.id,title=chosen.title;loading=true;renderChoice();
  try{
    await knott.add('plays',{game_id:id,date:localDate(),players:Number($('players').value)});recorded=chosen?.id===id;await load();
    $('picker-status').textContent=knott.status?.().storageAvailable
      ? `Play recorded for ${title} as a local draft. Open the workbench to commit it to Git.`
      : `Play recorded for ${title} for this visit only. Open the workbench to export drafts or commit them before closing the page.`;
  }catch(error){$('picker-status').textContent=`Could not record this play: ${error.message}`;}
  finally{loading=false;renderChoice();draftStatus();}
});
knott.subscribe?.('*',load);
await load();
