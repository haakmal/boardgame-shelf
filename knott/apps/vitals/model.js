// Vitals definitions are application-owned; no medical rules or private data.
import {aggregateKnots} from './knott/core/aggregate.js?v=1.5.0-alpha.2';
import {stringify} from './knott/core/yaml.js';
export const version='01.0';
export const coreVersion='1.5.0';
export const types={
 pressure:{label:'Blood pressure',unit:'mmHg',measures:[{name:'systolic',label:'Systolic',step:'1'},{name:'diastolic',label:'Diastolic',step:'1'}]},
 pulse:{label:'Heart rate',unit:'bpm',measures:[{name:'bpm',label:'Heart rate',step:'1'}]},
 weight:{label:'Weight',unit:'kg',measures:[{name:'kg',label:'Weight',step:'any'}]},
 notes:{label:'Observation',unit:'',measures:[]}
};
const common=[{name:'date',label:'Date',type:'date',required:true},{name:'time',label:'Local time',type:'text',required:true},{name:'notes',label:'Notes',type:'textarea'}];
export const config={strings:Object.fromEntries(Object.entries(types).map(([key,t])=>[key,{label:t.label,schema:`${key}.schema.yaml`,data:`${key}.yaml`}]))};
export const schemas=Object.fromEntries(Object.entries(types).map(([key,t])=>[key,{fields:[...common.map(f=>({...f,...(f.name==='notes'&&key==='notes'?{required:true}:{})})),...t.measures.map(m=>({name:m.name,label:m.label,type:'number',min:0,required:true}))]}]));
export const definitions={'fabric/weaves/saved.yaml':stringify(Object.entries(types).map(([key,t])=>({id:`count-${key}`,name:t.label,type:'aggregate',source:key,aggregate:{operation:'count'},chart:'value'})))};
export const emptyRecords=()=>Object.fromEntries(Object.keys(types).map(k=>[k,[]]));
export function localDate(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
export function localTime(d=new Date()){return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}
export function isDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;}
export function isTime(v){return typeof v==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);}
export function formRecord(type,raw){if(!Object.hasOwn(types,type))throw Error('Choose an observation type.');if(!isDate(raw.date)||!isTime(raw.time))throw Error('Enter a valid date and local time.');const notes=String(raw.notes??'').trim();if(type==='notes'&&!notes)throw Error('Enter an observation.');const result={date:raw.date,time:raw.time,notes};for(const m of types[type].measures){const v=raw[m.name];if(v===undefined||v===null||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<=0||(m.step==='1'&&!Number.isInteger(Number(v))))throw Error(`${m.label}: enter a positive ${m.step==='1'?'whole number':'number'}.`);result[m.name]=Number(v);}return result;}
export function assertRange(from,to){if((from&&!isDate(from))||(to&&!isDate(to))||(from&&to&&from>to))throw Error('Choose a valid date range.');}
export function rowsInRange(records,{from='',to='',type='all'}={}){assertRange(from,to);if(type!=='all'&&!Object.hasOwn(types,type))throw Error('Choose a measurement type.');return Object.keys(types).filter(k=>type==='all'||k===type).flatMap(k=>(records[k]??[]).filter(r=>(!from||r.date>=from)&&(!to||r.date<=to)).map(r=>({...r,type:k}))).sort((a,b)=>(b.date+'T'+b.time).localeCompare(a.date+'T'+a.time)||a.type.localeCompare(b.type)||a.id.localeCompare(b.id));}
export function summary(rows,type){const data=rows.filter(r=>r.type===type);return {count:data.length,measures:types[type].measures.map(m=>({name:m.name,label:m.label,unit:types[type].unit,mean:aggregateKnots({operation:'mean',field:m.name},data,{schema:schemas[type]}).rows[0].value,min:aggregateKnots({operation:'min',field:m.name},data,{schema:schemas[type]}).rows[0].value,max:aggregateKnots({operation:'max',field:m.name},data,{schema:schemas[type]}).rows[0].value}))};}
export function sampleRecords(){const r=emptyRecords();for(let i=0;i<7;i++){const date=`2026-12-${String(10+i).padStart(2,'0')}`;r.pressure.push({id:`bp-${i}`,date,time:'08:15',systolic:115+i*2,diastolic:72+i%3,notes:i===2?'Fictional example note':''});r.pulse.push({id:`pulse-${i}`,date,time:'08:20',bpm:65+i,notes:''});if(i%2===0)r.weight.push({id:`weight-${i}`,date,time:'07:45',kg:70+i/10,notes:''});}r.notes.push({id:'note-1',date:'2026-12-13',time:'12:00',notes:'Fictional observation for testing the report.'});return r;}
export function displayValue(row){const t=types[row.type];return t.measures.length?`${t.measures.map(m=>row[m.name]).join(' / ')} ${t.unit}`:'—';}
export function projectKey(mode){if(!/^(?:empty|demo|recovery-[a-z0-9-]{1,40})$/.test(mode))throw Error('Invalid test dataset.');return `vitals-alpha5-${mode}-v1`;}
