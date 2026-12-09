// A convenience interface lock, not authentication or access control.
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const unhex=value=>Uint8Array.from(value.match(/../g),v=>parseInt(v,16));
async function digest(password,salt,crypto){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:unhex(salt),iterations:250000,hash:'SHA-256'},key,256));
}
export function createLocalLock({project,local,session,crypto=globalThis.crypto}={}){
  const key=`knott:interface-lock:${project}`, unlockKey=`${key}:unlocked`;
  const read=()=>{try {const v=JSON.parse(local?.getItem(key)||'null');return v&&/^[a-f0-9]{32}$/.test(v.salt)&&/^[a-f0-9]{64}$/.test(v.hash)?v:null;}catch{return null;}};
  function enabled(){return !!read();}
  function locked(){const v=read();if(!v)return false;try{return session?.getItem(unlockKey)!==v.salt;}catch{return true;}}
  async function verify(password){const v=read();return !!v&&await digest(password,v.salt,crypto)===v.hash;}
  async function unlock(password){if(!await verify(password))return false;session.setItem(unlockKey,read().salt);return true;}
  async function enable(password){if(enabled())throw new Error('Disable the existing interface lock first.');if(typeof password!=='string'||password.length<8)throw new Error('Use at least eight characters.');if(!crypto?.subtle||!local||!session)throw new Error('The interface lock requires browser storage and a secure context (HTTPS or localhost).');const salt=hex(crypto.getRandomValues(new Uint8Array(16)));const hash=await digest(password,salt,crypto);local.setItem(key,JSON.stringify({salt,hash}));session.setItem(unlockKey,salt);}
  async function disable(password){if(!await verify(password))return false;local.removeItem(key);session.removeItem(unlockKey);return true;}
  function lock(){session?.removeItem(unlockKey);}
  return {enabled,locked,enable,unlock,disable,lock};
}
