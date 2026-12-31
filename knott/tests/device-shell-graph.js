import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse} from '../vendor/acorn.mjs';
const root=new URL('../../',import.meta.url);
const scope=new URL('knott/tests/device-offline/',root);
const roots=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','style.css','app.js?v=1.5.0-alpha.3','../../../fabric/weaves/style.css?v=1.2.0','../../../fabric/weaves/chain.css?v=04.20.7'];
export async function deviceShellAssets(){
 const seen=new Set();
 async function visit(url){
  if(seen.has(url.href))return;
  if(!url.href.startsWith(root.href))throw Error('Shell import outside project: '+url.href);
  seen.add(url.href);
  if(url.href===scope.href)return;
  const file=new URL(url);file.search='';const text=await readFile(file);
  if(/\.(?:m?js)$/.test(url.pathname)){
   const ast=parse(text.toString(),{ecmaVersion:'latest',sourceType:'module'});
   function imports(node){if(!node||typeof node!=='object')return [];const result=[];if(['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration'].includes(node.type)&&node.source)result.push(node.source.value);if(node.type==='ImportExpression'){if(node.source.type!=='Literal'||typeof node.source.value!=='string')throw Error('Nonliteral dynamic import in '+url.href);result.push(node.source.value);}for(const value of Object.values(node))if(typeof value==='object')for(const child of Array.isArray(value)?value:[value])result.push(...imports(child));return result;}
   for(const src of imports(ast))await visit(new URL(src,url));
  }else if(url.pathname.endsWith('.css'))for(const m of text.toString().matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g))if(!m[1].startsWith('data:'))await visit(new URL(m[1],url));
 }
 for(const name of roots)await visit(new URL(name,scope));
 return [...seen].map(h=>{if(h===scope.href)return './';const u=new URL(h);return path.relative(fileURLToPath(scope),fileURLToPath(u)).split(path.sep).join('/')+u.search;}).sort();
}
