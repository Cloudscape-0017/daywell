(()=>{
  'use strict';
  const gate=document.querySelector('#access-gate'),frame=document.querySelector('#application'),form=document.querySelector('#access-form'),field=document.querySelector('#access-password'),button=document.querySelector('#unlock'),status=document.querySelector('#access-error'),loading=document.querySelector('#access-loading');
  const root=new URL('./',location.href),urls=[];
  let opening=false;
  const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  function blob(content,type){const url=URL.createObjectURL(new Blob([content],{type}));urls.push(url);return url;}
  function fetchWithTimeout(url,options,ms=5000){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),ms);
    return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));
  }
  async function remembered(mode,fn){
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('daywell-access',1);r.onupgradeneeded=()=>r.result.createObjectStore('keys');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    try{return await new Promise((resolve,reject)=>{const tx=db.transaction('keys',mode),r=fn(tx.objectStore('keys'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
  }
  async function loadRelease(){
    try{
      const response=await fetchWithTimeout(new URL('release.json',root),{cache:'no-store'},5000);
      if(!response.ok)throw new Error('Network');
      const config=await response.json();
      if(config.version!==1||config.file!=='application.bin'||config.iterations!==600000)throw new Error('Configuration');
      const pack=await fetchWithTimeout(new URL(config.file,root),{cache:'no-store'},8000);
      if(!pack.ok)throw new Error('Network');
      const ciphertext=await pack.arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',ciphertext);
      const revision=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
      if(revision!==config.revision)throw new Error('Release is still updating');
      return {config,ciphertext};
    }catch(error){
      const cached=await remembered('readonly',s=>s.get('offline-release')).catch(()=>null);
      if(cached)return {...cached,cached:true};
      throw error;
    }
  }
  async function open(key,release){
    const {config,ciphertext}=release;
    const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(config.iv),additionalData:new TextEncoder().encode('daywell-application-v1')},key,ciphertext);
    const app=JSON.parse(new TextDecoder().decode(plaintext));if(app.version!==1||typeof app.html!=='string'||typeof app.js!=='string')throw new Error('Payload');
    const doc=new DOMParser().parseFromString(app.html,'text/html');
    doc.querySelectorAll('script,link,meta[http-equiv="Content-Security-Policy"]').forEach(el=>el.remove());
    const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none';script-src blob:;style-src blob: 'unsafe-inline';img-src blob: data:;connect-src https://api.github.com;object-src 'none';base-uri 'none';form-action 'none'";doc.head.prepend(policy);
    const css=doc.createElement('link');css.rel='stylesheet';css.href=blob(app.css,'text/css');doc.head.append(css);
    const icon=doc.createElement('link');icon.rel='icon';icon.href=blob(app.icon,'image/svg+xml');doc.head.append(icon);
    const script=doc.createElement('script');script.src=blob(`(()=>{${app.js}\n})();`,'text/javascript');doc.body.append(script);
    if(!release.cached){
      try{await remembered('readwrite',s=>s.put({config,ciphertext},'offline-release'));}catch{/* Online use does not depend on writable offline storage. */}
    }
    frame.srcdoc='<!doctype html>\n'+doc.documentElement.outerHTML;frame.hidden=false;gate.hidden=true;field.value='';document.title='日常有序 · Daywell';
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(opening)return;
    opening=true;button.disabled=true;status.textContent='正在解锁…';
    try{
      const release=await loadRelease();
      const config=release.config;
      const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(field.value),'PBKDF2',false,['deriveKey']);
      const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(config.salt),iterations:config.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
      await open(key,release);
      if(document.querySelector('#remember').checked){try{await remembered('readwrite',s=>s.put({key},'application'));}catch{/* The unlocked app remains usable if remembering is unavailable. */}}
      else{try{await remembered('readwrite',s=>s.delete('application'));}catch{/* Ignore storage cleanup failure when unremembered. */}}
      status.textContent='';
    }catch(error){opening=false;status.textContent=error.name==='OperationError'?'网站访问密码不正确，请重新输入。':'暂时无法打开，请检查网络或浏览器存储权限。';field.focus();}
    finally{button.disabled=false;}
  });
  async function restore(){
    try{
      const entry=await remembered('readonly',s=>s.get('application'));
      if(!entry?.key)return;
      opening=true;
      form.hidden=true;
      if(loading)loading.hidden=false;
      await open(entry.key,await loadRelease());
    }catch{
      opening=false;
      form.hidden=false;
      if(loading)loading.hidden=true;
      status.textContent='请输入网站访问密码。';
      field.focus();
    }
  }
  if('serviceWorker'in navigator)navigator.serviceWorker.register(new URL('offline.js',root)).catch(()=>{});
  restore();
  addEventListener('pagehide',()=>urls.forEach(URL.revokeObjectURL));
})();
