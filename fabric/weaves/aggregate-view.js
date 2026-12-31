/** Aggregate presentation, independent of storage and calculation. */
import { aggregateOperations, aggregateIntervals, validateAggregate } from '../../knott/core/aggregate.js?v=1.5.0-alpha.2';
export const aggregateCharts = Object.freeze(['value','table','bar','line','donut']);
export const operationLabels = Object.freeze({count:'Count records',distinct:'Distinct count',sum:'Sum',mean:'Mean',median:'Median',min:'Minimum',max:'Maximum'});
export const chartLabels = Object.freeze({value:'Value',table:'Table',bar:'Bar chart',line:'Line chart',donut:'Donut chart'});
export function aggregateConfig(config) {
  return {...config.aggregate,source:config.source,filters:config.filters,selectedIds:config.selectedIds};
}
export function validateAggregateWeave(config,schema) {
  const a=config.aggregate;
  if (!a || typeof a!=='object' || Array.isArray(a) || !aggregateOperations.includes(a.operation)) throw Error('Choose an aggregation operation.');
  for(const key of ['field','groupBy']) if(a[key]!==undefined&&(typeof a[key]!=='string'||!a[key])) throw Error('Choose a valid Aggregate Field.');
  if(a.operation==='count' ? a.field!==undefined : !a.field) throw Error(a.operation==='count'?'Count records does not use a measure Field.':'Choose a measure Field.');
  if(a.order!==undefined&&!['group-asc','group-desc','value-asc','value-desc'].includes(a.order)) throw Error('Choose a valid aggregate ordering.');
  const grouped=!!(a.groupBy||a.relation);
  if(a.relation!==undefined&&(typeof a.relation!=='string'||!a.relation||a.groupBy!==undefined||a.interval!==undefined||!['records','coverage'].includes(a.relationMode??'records')||(a.relationMode==='coverage'&&a.operation!=='count')))throw Error('Choose a valid relational calculation.');
  if(a.relation===undefined&&a.relationMode!==undefined)throw Error('Choose a Relation.');
  const chart=config.chart??(grouped?'bar':'value');
  if(!aggregateCharts.includes(chart)) throw Error('Choose a chart presentation.');
  if(chart==='value'&&grouped) throw Error('Value requires an ungrouped calculation.');
  if(!['value','table'].includes(chart)&&!grouped) throw Error('Charts require a grouping Field.');
  if(chart==='donut'&&!['count','sum'].includes(a.operation)) throw Error('Donut requires an additive count or sum.');
  if(chart==='line'&&a.relation)throw Error('Relational groups are not ordered numeric or date groups.');
  if(chart==='line'&&(a.order??'group-asc')!=='group-asc') throw Error('Line charts require ascending group order.');
  if(a.interval!==undefined&&(!a.groupBy||!aggregateIntervals.includes(a.interval)))throw Error('Choose a valid calendar interval.');
  if(schema){
    const {group}=validateAggregate(aggregateConfig(config),schema);
    if(chart==='line'&&!['date','number'].includes(group?.type)) throw Error('Line charts require a Number or Date grouping Field.');
    if(chart==='donut'&&group?.type==='list') throw Error('Donut cannot represent overlapping list groups.');
  }
  return chart;
}
const format=value=>value===null?'\u2014':new Intl.NumberFormat(undefined,{maximumSignificantDigits:7}).format(value);
const SVG='http://www.w3.org/2000/svg';
function svgNode(doc,tag,attrs={}){const node=doc.createElementNS(SVG,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));return node;}
function html(doc,tag,text,className){const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
function labels(rows){const counts=new Map();for(const r of rows)counts.set(r.label,(counts.get(r.label)||0)+1);return rows.map(r=>counts.get(r.label)>1?`${r.label} (${r.key})`:r.label);}
function table(doc,result,names){
  const wrap=html(doc,'div',undefined,'knott-aggregate-table-wrap'),t=html(doc,'table',undefined,'knott-aggregate-table');
  const head=html(doc,'thead'),tr=html(doc,'tr');
  for(const label of ['Group',operationLabels[result.operation],result.relationMode==='records'?'Related records':'Records','Valid','Missing']){const th=html(doc,'th',label);th.setAttribute('scope','col');tr.append(th);}head.append(tr);t.append(head);
  const body=html(doc,'tbody');result.rows.forEach((r,i)=>{const row=html(doc,'tr'),th=html(doc,'th',names[i]);th.setAttribute('scope','row');row.append(th);for(const v of [r.value,r.recordCount,r.validCount,r.missingCount])row.append(html(doc,'td',v===null?'\u2014':String(v)));body.append(row);});t.append(body);wrap.append(t);return wrap;
}
function svg(doc,viewBox){return svgNode(doc,'svg',{viewBox,role:'img','aria-hidden':'true',class:'knott-aggregate-svg'});}
function extent(values){let min=0,max=0;for(const v of values)if(v!==null){min=Math.min(min,v);max=Math.max(max,v);}const scale=Math.max(Math.abs(min),Math.abs(max),1e-300);return {min:min/scale,max:max/scale,scale};}
function bars(doc,result,names){const root=html(doc,'div',undefined,'knott-aggregate-bars');const {min,max,scale}=extent(result.rows.map(r=>r.value)),span=max-min||1,zero=-min/span*100;
  result.rows.forEach((r,i)=>{const row=html(doc,'div',undefined,'knott-aggregate-bar-row');row.append(html(doc,'span',names[i]),html(doc,'span',format(r.value),'knott-aggregate-number'));const track=svg(doc,'0 0 100 8');track.setAttribute('preserveAspectRatio','none');track.setAttribute('class','knott-aggregate-track');if(r.value!==null){const end=(r.value/scale-min)/span*100;track.append(svgNode(doc,'rect',{x:Math.min(zero,end),y:0,width:Math.abs(end-zero),height:8,fill:'var(--knott-chart-ink, currentColor)'}));}track.append(svgNode(doc,'line',{x1:zero,x2:zero,y1:0,y2:8,stroke:'currentColor','stroke-width':'.5','vector-effect':'non-scaling-stroke'}));row.append(track);root.append(row);});return root;}
function line(doc,result,names){const root=html(doc,'div',undefined,'knott-aggregate-line');const s=svg(doc,'0 0 320 170'),rs=result.rows;
  const keys=rs.map(r=>result.groupType==='date'?Date.parse(r.key+'T00:00:00Z'):r.key);let low=Infinity,high=-Infinity;for(const k of keys){low=Math.min(low,k);high=Math.max(high,k);}const xs=Math.max(Math.abs(low),Math.abs(high),1e-300),range=high/xs-low/xs;const x=i=>range?24+(keys[i]/xs-low/xs)/range*284:166;
  const {min,max,scale}=extent(rs.map(r=>r.value));const span=max-min||1,y=v=>140-(v/scale-min)/span*124;
  s.append(svgNode(doc,'line',{x1:24,x2:308,y1:y(0),y2:y(0),stroke:'currentColor',opacity:'.5','stroke-width':'1'}));
  let points=[];const flush=()=>{if(points.length>1)s.append(svgNode(doc,'polyline',{points:points.join(' '),stroke:'var(--knott-chart-ink, currentColor)','stroke-width':2,fill:'none'}));points=[];};
  rs.forEach((r,i)=>{if(r.value===null){flush();return;}points.push(`${x(i)},${y(r.value)}`);});flush();
  rs.forEach((r,i)=>{if(r.value!==null)s.append(svgNode(doc,'circle',{cx:x(i),cy:y(r.value),r:3,fill:'var(--knott-chart-ink, currentColor)'}));});root.append(s);
  const axis=html(doc,'div',undefined,'knott-aggregate-axis');axis.append(html(doc,'span',names[0]),html(doc,'span',names.at(-1)));root.append(axis);root.append(html(doc,'p',`Scale: ${format(min*scale)} to ${format(max*scale)}`,'knott-weave-note'));return root;}
const shades=['1','.75','.55','.38','.24','.14'];
function donut(doc,result,names){const root=html(doc,'div',undefined,'knott-aggregate-donut'),s=svg(doc,'0 0 144 144'),legend=html(doc,'ol',undefined,'knott-aggregate-legend');
  const scale=Math.max(...result.rows.map(r=>r.value)),total=result.rows.reduce((n,r)=>n+r.value/scale,0);let offset=0;
  result.rows.forEach((r,i)=>{const part=r.value/scale/total*100;s.append(svgNode(doc,'circle',{cx:72,cy:72,r:51,pathLength:100,fill:'none',stroke:`var(--knott-chart-series-${i%6+1}, currentColor)`,'stroke-opacity':shades[i%6],'stroke-width':24,'stroke-dasharray':`${part} ${100-part}`,'stroke-dashoffset':-offset,transform:'rotate(-90 72 72)'}));offset+=part;const li=html(doc,'li'),swatch=svgNode(doc,'svg',{viewBox:'0 0 12 12',width:12,height:12,'aria-hidden':'true',class:'knott-aggregate-swatch'});swatch.append(svgNode(doc,'rect',{width:12,height:12,fill:`var(--knott-chart-series-${i%6+1}, currentColor)`,opacity:shades[i%6]}));li.append(swatch,html(doc,'span',`${names[i]}: ${format(r.value)} (${format(part)}%)`));legend.append(li);});root.append(s,legend);return root;}
export function presentationFor(result,chart){
  if(!result.rows.length)return {kind:'empty'};
  if(chart==='donut'&&(result.overlappingGroups||!['count','sum'].includes(result.operation)||result.rows.some(r=>r.value===null||r.value<0)||!result.rows.some(r=>r.value>0)||result.rows.length>6))return {kind:'table',note:'Donut requires 1–6 non-negative, additive groups with a positive total.'};
  if(chart==='line'&&(!['number','date'].includes(result.groupType)||result.rows.length<2))return {kind:'table',note:'Line chart requires at least two ordered numeric or date groups.'};
  if(['bar','line','donut'].includes(chart)&&result.rows.length>200)return {kind:'table',note:'More than 200 groups; showing the full data table.'};
  return {kind:chart};
}
export function renderAggregate(root,result,chart){const doc=root.ownerDocument||globalThis.document,names=labels(result.rows),{kind,note}=presentationFor(result,chart);root.replaceChildren();
  if(kind==='empty'){root.append(html(doc,'p','No matching groups.'));}
  else if(kind==='value'){root.append(html(doc,'p',format(result.rows[0].value),'knott-weave-count'));}
  else if(kind==='table'){if(note)root.append(html(doc,'p',note,'knott-weave-note'));root.append(table(doc,result,names));}
  else{root.append(({bar:bars,line,donut})[kind](doc,result,names));}
  if(kind!=='table'&&kind!=='empty'){const details=html(doc,'details',undefined,'knott-aggregate-data');details.append(html(doc,'summary','Data table'),table(doc,result,names));root.append(details);}
  const notes=[];if(result.relation)notes.push(`${result.matchingCount} source Knots · ${result.relatedCount} related records`);if(result.excludedGroupCount)notes.push(`${result.excludedGroupCount} without a group`);if(result.missingMeasureCount)notes.push(`${result.missingMeasureCount} missing measure`);if(result.overlappingGroups)notes.push(result.relation?'Related records may participate in multiple groups':'List groups may overlap');if(result.groupType==='date'&&kind==='line')notes.push('Periods without records are not zero-filled');if(notes.length)root.append(html(doc,'p',notes.join(' · '),'knott-weave-note'));
}
