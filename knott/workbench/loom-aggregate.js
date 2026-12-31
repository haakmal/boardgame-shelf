import {aggregateOperations,aggregateIntervals} from '../core/aggregate.js?v=1.5.0-alpha.2';
import {aggregateCharts,operationLabels,chartLabels} from '../../fabric/weaves/aggregate-view.js?v=1.5.0-alpha.2';
const scalar=new Set(['text','select','number','boolean','date','reference']);
export function renderAggregateEditor(root,{config,schema,relationSchemas=new Map(),el,field,option,changed}){
  const a=config.aggregate??={operation:'count'};
  const fields=[{name:'id',label:'ID',type:'text'},...schema.fields.filter(f=>f.name!=='id')];if(!fields.some(f=>f.name==='slug'))fields.push({name:'slug',label:'Slug',type:'text'});
  function draw(){root.replaceChildren();root.append(el('h3','Calculation'));
    function choose(name,label,choices,value,action){const s=el('select');s.name=name;for(const [key,text] of choices)s.append(option(key,text));if(value&&!choices.some(([k])=>k===value))s.append(option(value,`${value} — unavailable`));s.value=value||'';s.addEventListener('change',async()=>{action(s.value);draw();root.querySelectorAll('select').forEach(n=>{if(n.name===name)n.focus();});await changed();});root.append(field(label,s));}
    const relations=fields.filter(f=>f.type==='relation');
    if(relations.length||a.relation)choose('aggregateRelation','Calculate from',[['','Source records'],...relations.map(f=>[f.name,f.label||f.name])],a.relation,v=>{delete a.field;delete a.groupBy;delete a.interval;delete a.relationMode;a.operation='count';if(v)a.relation=v;else delete a.relation;config.chart=v?'bar':'value';});
    const relation=relations.find(f=>f.name===a.relation),related=relationSchemas.get(relation?.string);
    const measures=a.relation?(related?.fields||[]):fields;
    if(a.relation)choose('aggregateRelationMode','Group by',[['records','Each source Knot'],['coverage','With / without related records']],a.relationMode??'records',v=>{a.relationMode=v;if(v==='coverage'){a.operation='count';delete a.field;}config.chart=v==='coverage'?'donut':'bar';});
    const available=measures.filter(f=>a.operation==='distinct'?scalar.has(f.type):f.type==='number');
    choose('aggregateOperation','Operation',aggregateOperations.filter(v=>a.relationMode!=='coverage'||v==='count').map(v=>[v,operationLabels[v]]),a.operation,v=>{a.operation=v;if(v==='count')delete a.field;else if(!measures.some(f=>f.name===a.field&&(v==='distinct'?scalar.has(f.type):f.type==='number')))delete a.field;if(config.chart==='donut'&&!['count','sum'].includes(v))config.chart='bar';});
    if(a.operation!=='count')choose('aggregateField','Measure Field',[['','Choose a Field'],...available.map(f=>[f.name,f.label||f.name])],a.field,v=>{if(v)a.field=v;else delete a.field;});
    if(!a.relation)choose('aggregateGroup','Group by',[['','None'],...fields.filter(f=>scalar.has(f.type)||f.type==='list').map(f=>[f.name,f.label||f.name])],a.groupBy,v=>{if(v)a.groupBy=v;else delete a.groupBy;delete a.interval;config.chart=v?'bar':'value';});
    const group=a.relation?{type:'text'}:fields.find(f=>f.name===a.groupBy);
    if(group?.type==='date')choose('aggregateInterval','Interval',aggregateIntervals.map(v=>[v,({day:'Day',week:'Week (Monday)',month:'Month',quarter:'Quarter',year:'Year'})[v]]),a.interval??'day',v=>{a.interval=v;});
    if(group)choose('aggregateOrder','Order',[['group-asc','Group ascending'],['group-desc','Group descending'],['value-desc','Largest first'],['value-asc','Smallest first']].filter(([key])=>config.chart!=='line'||key==='group-asc'),a.order??'group-asc',v=>{a.order=v;});
    root.append(el('h3','Visualisation'));
    const charts=aggregateCharts.filter(c=>c==='table'||(c==='value'?!group:group&&(c!=='line'||['date','number'].includes(group.type))&&(c!=='donut'||(['count','sum'].includes(a.operation)&&group.type!=='list'))));
    choose('aggregateChart','Display',charts.map(v=>[v,chartLabels[v]]),config.chart??(group?'bar':'value'),v=>{config.chart=v;if(v==='line')a.order='group-asc';});
  }
  draw();
}
