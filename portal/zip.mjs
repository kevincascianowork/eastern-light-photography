// ZIP32, STORE compression, precomputed CRCs from the original byte streams.
// Each R2 object is streamed sequentially; never load a gallery into Worker memory.
const enc=new TextEncoder();
const u16=(v,o,n)=>v.setUint16(o,n,true),u32=(v,o,n)=>v.setUint32(o,n,true);
const header=n=>{const arr=new Uint8Array(n);return [arr,new DataView(arr.buffer)]};
export function zipEntries(photos,kind){
 return photos.map((p,i)=>({name:String(i+1).padStart(3,'0')+'-'+p.filename.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,120),
  key:p[kind+'_key'],size:p[kind+'_size'],crc:p[kind+'_crc']}));
}
export function makeZip(entries,bucket){
 let offset=0;const parts=[];
 for(const e of entries){
  const name=enc.encode(e.name),[local,l]=header(30+name.length),[central,c]=header(46+name.length);
  if(!Number.isSafeInteger(e.size)||e.size<0||e.size>0xffffffff||offset+local.length+e.size>0xffffffff)throw Error('ZIP too large');
  u32(l,0,0x04034b50);u16(l,4,20);u16(l,6,0x800);u16(l,12,33);u32(l,14,e.crc);u32(l,18,e.size);u32(l,22,e.size);u16(l,26,name.length);local.set(name,30);
  u32(c,0,0x02014b50);u16(c,4,20);u16(c,6,20);u16(c,8,0x800);u16(c,14,33);u32(c,16,e.crc);u32(c,20,e.size);u32(c,24,e.size);u16(c,28,name.length);u32(c,42,offset);central.set(name,46);
  parts.push({local,central,e});offset+=local.length+e.size;
 }
 const centralSize=parts.reduce((n,p)=>n+p.central.length,0),[end,v]=header(22);
 u32(v,0,0x06054b50);u16(v,8,parts.length);u16(v,10,parts.length);u32(v,12,centralSize);u32(v,16,offset);
 async function* stream(){
  for(const p of parts){const obj=await bucket.get(p.e.key);if(!obj?.body||obj.size!==p.e.size)throw Error('Gallery file unavailable');
   yield p.local;const reader=obj.body.getReader();try{while(true){const {done,value}=await reader.read();if(done)break;yield value;}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}}
  for(const p of parts)yield p.central;yield end;
 }
 const it=stream();return {size:offset+centralSize+end.length,body:new ReadableStream({async pull(c){try{const r=await it.next();if(r.done)c.close();else c.enqueue(r.value);}catch(e){c.error(e);}},async cancel(){await it.return?.();}})};
}
