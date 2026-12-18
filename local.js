const dbp=new Promise((res,rej)=>{const r=indexedDB.open('chad-move',1);r.onupgradeneeded=()=>r.result.createObjectStore('e',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(m,f)=>{const d=await dbp;return new Promise((res,rej)=>{const t=d.transaction('e',m),q=f(t.objectStore('e'));t.oncomplete=()=>res(q.result);t.onerror=t.onabort=()=>rej(t.error||q.error)})};
export const put=e=>tx('readwrite',s=>s.put(e)),all=()=>tx('readonly',s=>s.getAll()),del=id=>tx('readwrite',s=>s.delete(id));
