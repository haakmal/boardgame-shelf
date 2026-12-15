// Project-wide convenience gate. The published verifier is public, not a security boundary.
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const unhex=value=>Uint8Array.from(value.match(/../g),v=>parseInt(v,16));
export const iterations=600000;
export function projectAuthentication(manifest){
  const value=manifest?.workbench?.authentication;
  if(value===undefined)return null;
  if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.enabled!=='boolean')throw new Error('Invalid Workbench login configuration.');
  if(!value.enabled)return null;
  if(typeof value.username!=='string'||!value.username.trim()||value.username!==value.username.trim()||!(/^[a-f0-9]{32}$/.test(value.salt||''))||!(/^[a-f0-9]{64}$/.test(value.passwordHash||''))||value.iterations!==iterations)throw new Error('Invalid Workbench login verifier.');
  return value;
}
async function digest(password,salt,crypto){
  if(!crypto?.subtle)throw new Error('Sign in requires HTTPS or localhost.');
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unhex(salt),iterations,hash:'SHA-256'},key,256));
}
export async function makeAuthentication(username,password,crypto=globalThis.crypto){
  username=String(username).trim();
  if(!username)throw new Error('Enter a username.');
  if(typeof password!=='string'||password.length<12)throw new Error('Use a unique password of at least twelve characters.');
  if(!crypto?.subtle)throw new Error('Login setup requires HTTPS or localhost.');
  const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
  return {enabled:true,username,salt,passwordHash:await digest(password,salt,crypto),iterations};
}
export function createProjectAccess({project,authentication,session,device,crypto=globalThis.crypto}){
  const key=`knott:project-access:${project}`;
  const fingerprint=authentication?JSON.stringify([authentication.username,authentication.salt,authentication.passwordHash,authentication.iterations]):null;
  let admitted=false, blocked=false, warning='';
  function read(storage){try{return storage?.getItem(key)??null;}catch{return null;}}
  function write(storage,value){try{if(!storage)return false;storage.setItem(key,value);return read(storage)===value;}catch{return false;}}
  function erase(storage){if(!storage)return true;try{storage.removeItem(key);return storage.getItem(key)===null;}catch{return false;}}
  // Never revive an older device grant when the current tab explicitly signed out.
  function signedIn(){
    if(!authentication)return true;
    if(blocked)return false;
    if(admitted)return true;
    const tab=read(session);
    return tab===fingerprint||(tab===null&&read(device)===fingerprint);
  }
  async function signIn(username,password,{remember=false}={}){
    if(!authentication||username!==authentication.username||await digest(password,authentication.salt,crypto)!==authentication.passwordHash)return false;
    admitted=true;blocked=false;warning='';
    const tabCleared=erase(session),deviceCleared=erase(device);
    if(!deviceCleared||!tabCleared){
      write(session,'signed-out');warning='The previous login could not be cleared. Clear this site’s browser storage to forget it.';return true;
    }
    if(remember&&write(device,fingerprint))return true;
    const stored=write(session,fingerprint);
    if(!stored)warning='Browser storage is unavailable. You are signed in for this page only.';
    else if(remember)warning='This browser could not remember your login. You are signed in for this tab only.';
    return true;
  }
  function signOut(){
    admitted=false;blocked=true;warning='';
    const tabCleared=erase(session),deviceCleared=erase(device);
    if(!tabCleared||!deviceCleared){write(session,'signed-out');warning='The saved login could not be fully cleared. Clear this site’s browser storage before leaving.';}
    return {warning};
  }
  return {enabled:!!authentication,signedIn,signIn,signOut,get warning(){return warning;}};
}
