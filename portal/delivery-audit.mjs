const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export async function signAudit(secret,payload){const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,enc.encode('delivery-audit:v1|'+payload)));}
export async function appendAudit(env,g,s,req,kind,requestId,extra={}){
 const id=crypto.randomUUID(),at=Date.now();
 const payload=JSON.stringify({version:1,id,kind,request_id:requestId,occurred_at:new Date(at).toISOString(),gallery_id:g.id,project_id:g.project_id,client_email:g.client_email,test:!!g.test,actor:s.email,role:s.role,session_fingerprint:await signAudit(env.PORTAL_AUTH_SECRET,'session|'+s.digest),ip:req.headers.get('CF-Connecting-IP')||null,user_agent:(req.headers.get('User-Agent')||'').slice(0,512),...extra});
 const signature=await signAudit(env.PORTAL_AUTH_SECRET,payload);
 await env.DB.prepare('INSERT INTO delivery_audit(id,gallery_id,project_id,client_email,kind,occurred_at,request_id,payload,signature) VALUES(?,?,?,?,?,?,?,?,?)').bind(id,g.id,g.project_id,g.client_email,kind,at,requestId,payload,signature).run();
 // Separate storage prefix, outside the gallery deletion scope. Failure is visible; D1 remains authoritative.
 try{await env.GALLERIES.put('audit/v1/'+g.id+'/'+id+'.json',JSON.stringify({payload,signature}),{httpMetadata:{contentType:'application/json'}})}catch{console.error('Delivery evidence backup failed: '+id)}
 return {id,signature};
}
export function trackedStream(source,expected,finish){
 const reader=source.getReader();let bytes=0,terminal=false;
 async function end(outcome){if(terminal)return;terminal=true;try{await finish(outcome,bytes)}catch{console.error('Delivery terminal audit failed');}}
 return new ReadableStream({async pull(c){try{const r=await reader.read();if(r.done){await end(bytes===expected?'stream_completed':'size_mismatch');reader.releaseLock();c.close();return}bytes+=r.value.byteLength;c.enqueue(r.value)}catch(e){await end('stream_error');try{reader.releaseLock()}catch{}c.error(e)}},async cancel(reason){try{await reader.cancel(reason)}finally{await end('interrupted');try{reader.releaseLock()}catch{}}}});
}
export async function auditedDownload(env,g,s,req,body,expected,manifest,ctx){
 const requestId=crypto.randomUUID();
 const start=await appendAudit(env,g,s,req,'download_started',requestId,{expected_bytes:expected,manifest,release_at:g.released_at||null,notification_at:g.notified_at||null,access_mode:g.access_override||'auto'});
 return trackedStream(body,expected,(outcome,bytes)=>{const work=appendAudit(env,g,s,req,'download_terminal',requestId,{outcome,bytes_streamed:bytes,expected_bytes:expected,start_signature:start.signature});if(ctx?.waitUntil)ctx.waitUntil(work.catch(()=>console.error('Delivery terminal audit failed: '+requestId)));return work;});
}
export async function auditRows(env,gid){return (await env.DB.prepare('SELECT payload,signature FROM delivery_audit WHERE gallery_id=? ORDER BY occurred_at,id').bind(gid).all()).results.map(r=>({event:JSON.parse(r.payload),signature:r.signature}));}
export function auditSummary(rows){const done=rows.filter(r=>r.event.kind==='download_terminal'&&r.event.outcome==='stream_completed'),ack=rows.find(r=>r.event.kind==='receipt_acknowledged');return {completed_transfers:done.length,first_download:done[0]?.event.occurred_at||null,last_download:done.at(-1)?.event.occurred_at||null,receipt_acknowledged:ack?.event.occurred_at||null};}
