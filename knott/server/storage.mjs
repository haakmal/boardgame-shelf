#!/usr/bin/env node
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,randomBytes,timingSafeEqual,createHash,createHmac} from 'node:crypto';
import {readFile,stat,mkdir,realpath,lstat} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateCompleteDeviceSnapshot} from '../core/device-record-adapter.js?v=1.5.0-alpha.4';
import {sameData} from '../core/layout.js';
import {syncLimit} from '../core/device-sync.js?v=1.5.0-alpha.4';
const root=new URL('../../',import.meta.url),demoScope=new URL('knott/tests/device-server/',root);
async function demoAssets(){
 const {assets}=await import('../tests/device-offline/shell-assets.js');
 const allowed=new Map(assets.map(a=>{const u=new URL(a,new URL('knott/tests/device-offline/',root));return ['/'+u.pathname.slice(root.pathname.length),u];}).filter(([p])=>p.startsWith('/knott/core/')||p.startsWith('/knott/vendor/')||p.startsWith('/knott/workbench/icons/')||p.startsWith('/fabric/weaves/')));
 for(const a of ['index.html','app.js','fixture.js','style.css','../../core/device-sync.js','../../core/device-record-adapter.js']){const u=new URL(a,demoScope);allowed.set('/'+u.pathname.slice(root.pathname.length),u);}
 allowed.set('/knott/tests/device-server/',new URL('index.html',demoScope));return allowed;
}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const hash=v=>createHash('sha256').update(v).digest();
const tokenOK=t=>typeof t==='string'&&t.length>=32&&t.length<=256&&/^[\x21-\x7e]+$/.test(t);
function json(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(body)});res.end(body);}
async function input(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw Object.assign(Error(),{status:415});
 if(Number(req.headers['content-length'])>syncLimit)throw Object.assign(Error(),{status:413});
 let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>syncLimit)throw Object.assign(Error(),{status:413});chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Object.assign(Error(),{status:400});}
}
/** One explicit installation/project. No account system, CORS, public bind,
 * automatic migration, generic file access, request-data logging or cloud. */
export async function openStorageService({dbPath,seed,token,demo=false,origin,staticAssets,validateSnapshot}={}){
 if(!tokenOK(token))throw Error('Set KNOTT_STORAGE_TOKEN to a random token of at least 32 characters.');
 if(typeof dbPath!=='string'||!dbPath||dbPath===':memory:')throw Error('Supply an explicit database file outside the published site.');
 let gateway=null;if(origin!==undefined){const u=new URL(origin);if(demo||u.protocol!=='https:'||u.origin!==origin||u.username||u.password)throw Error('Specify an exact HTTPS origin for a protected reverse proxy (not demo mode).');gateway=u;}
 const file=resolve(dbPath);if(file.startsWith(fileURLToPath(root)))throw Error('Keep the database outside the project repository.');
 if(demo&&staticAssets)throw Error('Choose demo or application hosting.');
 const allowed=demo?await demoAssets():staticAssets??new Map();
 const validate=async snapshot=>{await validateCompleteDeviceSnapshot(snapshot);await validateSnapshot?.(snapshot);};
 if(seed!==undefined)await validate(seed);
 await mkdir(dirname(file),{recursive:true,mode:0o700});
 if((await realpath(dirname(file))+'/').startsWith(await realpath(fileURLToPath(root))+'/'))throw Error('Keep the database outside the project repository.');
 try{if(!(await lstat(file)).isFile())throw Error('Database must be an ordinary file, not a symlink.');}catch(e){if(e.code!=='ENOENT')throw e;}
 const oldMask=process.umask(0o077);let db;try{db=new DatabaseSync(file);}finally{process.umask(oldMask);}
 try{
  if((await stat(file)).mode&0o077)throw Error('Database permissions must be private (chmod 600).');
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), server_id TEXT NOT NULL, revision INTEGER NOT NULL, snapshot TEXT NOT NULL)');
  const read=db.prepare('SELECT server_id, revision, snapshot FROM state WHERE id=1');
  let row=read.get();if(!row){if(!seed)throw Error('An explicit seed snapshot is required for a new database.');const text=JSON.stringify(seed);if(Buffer.byteLength(text)>syncLimit-1024)throw Error('Seed exceeds storage limit.');db.prepare('INSERT INTO state VALUES (1,?,0,?)').run(randomUUID(),text);row=read.get();}
  const original=JSON.parse(row.snapshot);await validate(original);
  if(seed&&(seed.projectKey!==original.projectKey||!sameData(seed.config,original.config)||!sameData(seed.schemas,original.schemas)))throw Error('Existing database project definitions differ. No records replaced.');
  const envelope=r=>({version:1,serverId:r.server_id,revision:r.revision,snapshot:JSON.parse(r.snapshot)});
  const secret=hash(`Bearer ${token}`);
  // Additive table; old snapshot schema, server identity and revisions remain intact.
  db.exec('CREATE TABLE IF NOT EXISTS device_credentials (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  const ttl=30*24*60*60, cookieName='__Host-knott_device_'+row.server_id.replace(/-/g,'');
  const credentialDigest=value=>createHmac('sha256',token).update(value).digest('hex');
  const readCookie=req=>{const matches=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='));if(matches.length!==1)return null;const value=matches[0].slice(cookieName.length+1);return /^[a-f0-9]{64}$/.test(value)?credentialDigest(value):null;};
  const validCookie=d=>!!d&&!!db.prepare('SELECT 1 FROM device_credentials WHERE digest=? AND expires>?').get(d,Math.floor(Date.now()/1000));
  const setCookie=(res,value,age)=>res.setHeader('Set-Cookie',`${cookieName}=${value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`);

  const server=createServer(async(req,res)=>{
   res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
   try{
    const localHost=/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(req.headers.host||'');
    const viaGateway=gateway&&req.headers.host===gateway.host;
    if(!localHost&&!viaGateway){json(res,403,{error:'Host rejected'});return;}
    if(req.headers.origin&&req.headers.origin!==(viaGateway?gateway.origin:`http://${req.headers.host}`)){json(res,403,{error:'Origin rejected'});return;}
    const url=new URL(req.url,'http://127.0.0.1');
    const bearer=timingSafeEqual(hash(req.headers.authorization||''),secret),cookie=viaGateway?readCookie(req):null;
    if(url.pathname==='/api/device'&&!url.search){
      // Browser enrollment/revocation require the exact private HTTPS origin.
      if(!viaGateway||(req.method!=='GET'&&req.headers.origin!==gateway.origin)){json(res,403,{error:'Origin rejected'});return;}
      if(req.method==='GET'){json(res,200,{authorised:validCookie(cookie)});return;}
      if(req.method==='POST'){
        if(!bearer){json(res,401,{error:'Access denied'});return;}
        const now=Math.floor(Date.now()/1000),value=randomBytes(32).toString('hex');
        db.exec('BEGIN IMMEDIATE');try{db.prepare('DELETE FROM device_credentials WHERE expires<=?').run(now);if(cookie)db.prepare('DELETE FROM device_credentials WHERE digest=?').run(cookie);if(db.prepare('SELECT COUNT(*) AS n FROM device_credentials').get().n>=64){db.exec('ROLLBACK');json(res,429,{error:'Device limit'});return;}db.prepare('INSERT INTO device_credentials VALUES (?,?)').run(credentialDigest(value),now+ttl);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}
        setCookie(res,value,ttl);json(res,200,{authorised:true});return;
      }
      if(req.method==='DELETE'){if(cookie)db.prepare('DELETE FROM device_credentials WHERE digest=?').run(cookie);setCookie(res,'',0);json(res,200,{authorised:false});return;}
      res.setHeader('Allow','GET, POST, DELETE');json(res,405,{error:'Method not allowed'});return;
    }
    if(url.pathname!=='/api/snapshot'||url.search){
      if(req.method==='GET'&&allowed.has(url.pathname)){const asset=new URL(allowed.get(url.pathname));asset.search='';const bytes=await readFile(asset);res.writeHead(200,{'Content-Type':mime[extname(asset.pathname)]||'application/octet-stream','Content-Length':bytes.length});res.end(bytes);return;}
      json(res,404,{error:'Not found'});return;
    }
    if(!bearer&&!validCookie(cookie)){json(res,401,{error:'Access denied'});return;}
    if(!bearer&&req.method!=='GET'&&req.headers.origin!==gateway.origin){json(res,403,{error:'Origin rejected'});return;}
    if(req.method==='GET'){json(res,200,envelope(read.get()));return;}
    if(req.method!=='PUT'){res.setHeader('Allow','GET, PUT');json(res,405,{error:'Method not allowed'});return;}
    const payload=await input(req);if(!payload||Object.keys(payload).length!==4||payload.version!==1||!Number.isSafeInteger(payload.revision)||payload.revision<0||typeof payload.serverId!=='string'){json(res,400,{error:'Invalid request'});return;}
    try{await validate(payload.snapshot);}catch{json(res,422,{error:'Invalid snapshot'});return;}
    if(payload.snapshot.projectKey!==original.projectKey||!sameData(payload.snapshot.config,original.config)||!sameData(payload.snapshot.schemas,original.schemas)){json(res,422,{error:'Project definitions differ'});return;}
    const text=JSON.stringify(payload.snapshot);if(Buffer.byteLength(text)>syncLimit-1024){json(res,413,{error:'Snapshot too large'});return;}
    if(payload.revision===Number.MAX_SAFE_INTEGER){json(res,409,{error:'Revision limit'});return;}
    // Atomic compare-and-swap even across two service processes. No partial writes.
    const result=db.prepare('UPDATE state SET revision=revision+1,snapshot=? WHERE id=1 AND server_id=? AND revision=?').run(text,payload.serverId,payload.revision);
    if(result.changes!==1){json(res,409,{error:'Revision conflict'});return;}
    json(res,200,{version:1,serverId:payload.serverId,revision:payload.revision+1,snapshot:payload.snapshot});
   }catch(e){if(!res.headersSent&&!res.destroyed)json(res,e.status||500,{error:e.status?'Invalid request':'Storage operation failed'});else res.destroy();}
  });
  server.requestTimeout=20000;server.headersTimeout=10000;server.maxHeadersCount=40;
  return {server,async listen(port=8787){await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',()=>{server.off('error',no);ok();});});return `http://127.0.0.1:${server.address().port}`;},async close(){if(server.listening)await new Promise((ok,no)=>server.close(e=>e?no(e):ok()));db.close();}};
 }catch(e){db.close();throw e;}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{const args=process.argv.slice(2),options={};for(let i=0;i<args.length;i++){const k=args[i];if(k==='--demo'){options.demo=true;continue;}if(!['--db','--seed','--port','--origin'].includes(k)||!args[i+1])throw Error('Usage: node knott/server/storage.mjs --db /private/path.sqlite [--seed snapshot.json | --demo] [--port 8787]');options[k.slice(2)]=args[++i];}
  if(options.demo&&options.seed)throw Error('Choose demo or seed, not both.');let seed=options.demo?(await import('../tests/device-server/fixture.js')).demoSeed:undefined;if(options.seed){if((await stat(options.seed)).size>syncLimit)throw Error('Seed exceeds 16 MiB.');const data=JSON.parse(await readFile(options.seed,'utf8'));seed=data.format==='knott-device-backup'?data.snapshot:data;}
  const port=Number(options.port??8787);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port.');const service=await openStorageService({dbPath:options.db,seed,token:process.env.KNOTT_STORAGE_TOKEN,demo:options.demo,origin:options.origin});const url=await service.listen(port);console.log(`Knott storage listening on ${url} (loopback only).`);if(options.demo)console.log(`${url}/knott/tests/device-server/ — fictional data only.`);for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await service.close();process.exit(0);});
 }catch(e){console.error(e.message);process.exitCode=1;}
}
