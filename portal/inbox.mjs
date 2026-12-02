import {signedText,signedHtml} from './mail-signature.mjs';
// Admin-only provider-backed inbox. No HTML execution or automatic sends.
const ADDRESSES=new Set(['inquiry','help','kevin'].map(a=>a+'@easternlightphoto.com'));
const normalize=v=>String(v||'').trim().toLowerCase();
const mailbox=v=>normalize(String(v||'').match(/<([^<>]+)>$/)?.[1]||v);
const valid=v=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)&&v.length<=254;
const uid=v=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const address=m=>Array.isArray(m.to)?m.to.map(mailbox).find(v=>ADDRESSES.has(v)):undefined;
const allowed=m=>!!address(m);
const summary=m=>({id:m.id,from:m.from,subject:m.subject||'(No subject)',created_at:m.created_at,address:address(m)});
const safeHeader=v=>typeof v==='string'&&v.length<=998&&!/[\r\n]/.test(v)?v:null;
export class InboxError extends Error{constructor(status,message){super(message);this.status=status}}
const stop=(status,msg)=>{throw new InboxError(status,msg)};
async function provider(env,path,opts={}){
 const key=env.RESEND_INBOX_API_KEY||env.RESEND_API_KEY;
 if(!key)stop(503,'Email inbox connection is not configured.');
 let r;try{r=await fetch('https://api.resend.com'+path,{...opts,signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',...opts.headers}})}catch{stop(502,'Email provider is unreachable.')}
 if(!r.ok)stop(r.status===401||r.status===403?503:r.status===429?429:502,r.status===401||r.status===403?'Resend inbox permission is required.':r.status===429?'Email provider rate limit reached.':'Email provider rejected the request.');
 return r.json();
}
async function get(env,id){if(!uid(id))stop(404,'Message not found.');const m=await provider(env,'/emails/receiving/'+id);if(!allowed(m))stop(404,'Message not found.');return m}
export async function inboxRoute(req,env,path){
 if(path.startsWith('/api/email/workspace'))return workspaceRoute(req,env,path);
 const url=new URL(req.url);
 if(path==='/api/email'&&req.method==='GET'){
  const after=url.searchParams.get('after');if(after&&!uid(after))stop(400,'Invalid pagination cursor.');
  const r=await provider(env,'/emails/receiving?limit=50'+(after?'&after='+encodeURIComponent(after):''));
  const rows=Array.isArray(r.data)?r.data:[];return {messages:rows.filter(allowed).map(summary),next:r.has_more&&rows.length?rows.at(-1).id:null};
 }
 const match=path.match(/^\/api\/email\/([a-f0-9-]{36})(\/reply)?$/i);if(!match)stop(404,'Message not found.');
 const m=await get(env,match[1]);
 if(!match[2]&&req.method==='GET')return {...summary(m),text:typeof m.text==='string'?m.text.slice(0,100000):'',has_html:!!m.html,attachments:Array.isArray(m.attachments)?m.attachments.map(a=>({name:a.filename||'Attachment',size:a.size})):[]};
 if(match[2]&&req.method==='POST'){
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))stop(415,'JSON required.');
  const raw=await req.text();if(raw.length>12000)stop(413,'Reply too large.');
  let data;try{data=JSON.parse(raw)}catch{stop(400,'Invalid reply.')}
  const body=typeof data.text==='string'?data.text.trim():'',recipient=mailbox(m.from);
  if(!body||body.length>8000||!valid(recipient)||ADDRESSES.has(recipient))stop(400,'Enter a reply to a valid external sender.');
  const subject=safeHeader(m.subject||'(No subject)');if(!subject)stop(400,'Invalid message subject.');
  const messageId=safeHeader(m.message_id);
  const text=signedText(body,address(m));
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]+'\n'+body))),v=>v.toString(16).padStart(2,'0')).join('');
  const sent=await provider(env,'/emails',{method:'POST',headers:{'Idempotency-Key':'studio-reply-'+digest},body:JSON.stringify({from:'Eastern Light Photography <'+address(m)+'>',to:[recipient],reply_to:address(m),subject:/^re:/i.test(subject)?subject:'Re: '+subject,text,html:signedHtml(body,address(m)),...(messageId?{headers:{'In-Reply-To':messageId,References:messageId}}:{})})});
  if(!sent.id)stop(502,'Email provider did not return a send reference.');
  return {id:sent.id,status:'accepted'};
 }
 stop(404,'Message not found.');
}

// Mailbox organization belongs to this private studio, not to the provider.
// Provider IDs and metadata are cached; message bodies are retrieved on demand.
const dbRun=(env,q,...p)=>env.DB.prepare(q).bind(...p).run();
const dbFirst=(env,q,...p)=>env.DB.prepare(q).bind(...p).first();
const dbAll=async(env,q,...p)=>(await env.DB.prepare(q).bind(...p).all()).results;
const addresses=Array.from(ADDRESSES);
const direction=v=>v==='in'||v==='out'?v:stop(400,'Invalid message direction.');
const account=v=>ADDRESSES.has(v)?v:stop(400,'Select a business email account.');
const validFolder=v=>['inbox','sent','archive','trash','spam','starred','unread','all','drafts'].includes(v);
const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';
const listAddr=v=>Array.isArray(v)?v.map(mailbox):typeof v==='string'?v.split(/[,;]/).map(mailbox).filter(Boolean):[];
const ownAccounts=(m,dir)=>dir==='out'?[mailbox(m.from)].filter(v=>ADDRESSES.has(v)):listAddr(m.to).filter(v=>ADDRESSES.has(v));
const endpoint=dir=>dir==='in'?'/emails/receiving':'/emails';
const meta=(m,dir,a)=>({id:m.id,direction:dir,account:a,from:str(m.from,300),to:listAddr(m.to),subject:str(m.subject,998)||'(No subject)',created_at:m.created_at||'',last_event:str(m.last_event,40),message_id:str(m.message_id,998)});
async function cache(env,m,dir,a){
 if(!uid(m.id)||!ownAccounts(m,dir).includes(a))return;
 const item=meta(m,dir,a);
 await dbRun(env,'INSERT INTO studio_mail(direction,id,account,summary,created_at,seen) VALUES(?,?,?,?,?,?) ON CONFLICT(direction,id,account) DO UPDATE SET summary=excluded.summary,created_at=excluded.created_at',dir,m.id,a,JSON.stringify(item),item.created_at,dir==='out'?1:0);
}
const rowView=r=>({...JSON.parse(r.summary),seen:!!r.seen,starred:!!r.starred,folder:r.folder,labels:JSON.parse(r.labels||'[]')});
async function workspaceList(req,env){
 const u=new URL(req.url),a=u.searchParams.get('account')||'all',folder=u.searchParams.get('folder')||'inbox',query=str(u.searchParams.get('q'),200).trim().toLowerCase(),after=u.searchParams.get('after'),offset=Number(u.searchParams.get('offset')||0);
 if(a!=='all')account(a);if(!validFolder(folder)||!Number.isSafeInteger(offset)||offset<0||offset>10000||after&&!uid(after))stop(400,'Invalid mailbox request.');
 if(folder==='drafts'){
  const rows=await dbAll(env,"SELECT id,account,payload,updated_at,state,provider_id FROM studio_mail_drafts WHERE state!='sent' AND account IN ('inquiry@easternlightphoto.com','help@easternlightphoto.com','kevin@easternlightphoto.com') AND (?='all' OR account=?) ORDER BY updated_at DESC LIMIT 100",a,a);
  return {accounts:addresses,messages:rows.map(r=>({id:r.id,account:r.account,direction:'draft',subject:JSON.parse(r.payload).subject||'(Draft)',to:JSON.parse(r.payload).to,created_at:new Date(r.updated_at).toISOString(),seen:true,state:r.state})).filter(m=>!query||JSON.stringify(m).toLowerCase().includes(query)),next:null};
 }
 const dir=folder==='sent'?'out':'in';let next=null;
 // Refresh only the selected provider stream. Local folders do not require provider calls.
 if(['inbox','sent','all','unread'].includes(folder)&&offset===0){
  const r=await provider(env,endpoint(dir)+'?limit=100'+(after?'&after='+encodeURIComponent(after):''));
  const items=Array.isArray(r.data)?r.data:[];
  const statements=[];
  for(const m of items)for(const acc of ownAccounts(m,dir))if(uid(m.id)){
   const item=meta(m,dir,acc);
   statements.push(env.DB.prepare('INSERT INTO studio_mail(direction,id,account,summary,created_at,seen) VALUES(?,?,?,?,?,?) ON CONFLICT(direction,id,account) DO UPDATE SET summary=excluded.summary,created_at=excluded.created_at').bind(dir,m.id,acc,JSON.stringify(item),item.created_at,dir==='out'?1:0));
  }
  for(let i=0;i<statements.length;i+=50)await env.DB.batch(statements.slice(i,i+50));
  next=r.has_more&&items.length?items.at(-1).id:null;
 }
 const condition={inbox:"direction='in' AND folder='inbox'",sent:"direction='out' AND folder NOT IN ('trash','spam')",all:"folder NOT IN ('trash','spam')",archive:"folder='archive'",trash:"folder='trash'",spam:"folder='spam'",starred:"starred=1 AND folder NOT IN ('trash','spam')",unread:"direction='in' AND seen=0 AND folder='inbox'"}[folder];
 const rows=await dbAll(env,"SELECT * FROM studio_mail WHERE "+condition+" AND account IN ('inquiry@easternlightphoto.com','help@easternlightphoto.com','kevin@easternlightphoto.com') AND (?='all' OR account=?) AND (?='' OR instr(lower(summary),?)>0 OR instr(lower(labels),?)>0) ORDER BY created_at DESC,id DESC LIMIT 101 OFFSET ?",a,a,query,query,query,offset);
 const counts=await dbAll(env,"SELECT account,count(*) AS unread FROM studio_mail WHERE direction='in' AND seen=0 AND folder='inbox' AND account IN ('inquiry@easternlightphoto.com','help@easternlightphoto.com','kevin@easternlightphoto.com') GROUP BY account");
 return {accounts:addresses,messages:rows.slice(0,100).map(rowView),next,more:rows.length>100,counts:Object.fromEntries(counts.map(r=>[r.account,r.unread]))};
}
async function message(env,dir,id,a){
 direction(dir);account(a);if(!uid(id))stop(404,'Message not found.');
 const m=await provider(env,endpoint(dir)+'/'+id);if(!ownAccounts(m,dir).includes(a))stop(404,'Message not found in this account.');
 await cache(env,m,dir,a);return m;
}
async function bodyJson(req,limit=6_000_000){
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))stop(415,'JSON required.');
 if(Number(req.headers.get('Content-Length')||0)>limit)stop(413,'Message too large.');
 const raw=await req.text();if(raw.length>limit)stop(413,'Message too large.');
 try{const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))stop(400,'Invalid request.');return parsed}catch{stop(400,'Invalid request.')}
}
const labelList=v=>Array.isArray(v)?Array.from(new Set(v.map(x=>str(x,40).trim()).filter(Boolean))).slice(0,12):[];
function payload(data,strict=false){
 const a=account(data.account),to=listAddr(data.to),cc=listAddr(data.cc),bcc=listAddr(data.bcc),subject=str(data.subject,998),text=str(data.text,100000);
 if(to.length+cc.length+bcc.length>50||[...to,...cc,...bcc].some(x=>!valid(x))||safeHeader(subject)===null)stop(400,'Invalid recipient or subject.');
 if(strict&&(!to.length||!subject.trim()||!text.trim()&&!data.attachments?.length))stop(400,'Enter a recipient, subject and message.');
 const attachments=Array.isArray(data.attachments)?data.attachments.map(x=>({filename:str(x?.filename,160),content:typeof x?.content==='string'?x.content:''})):[];
 if(attachments.length>10||attachments.reduce((n,x)=>n+x.content.length,0)>5_600_000||attachments.some(x=>!x.filename||!x.content||/[\r\n]/.test(x.filename)||!/^[A-Za-z0-9+/]*={0,2}$/.test(x.content)))stop(400,'Attachments must be valid files totaling at most 4 MB.');
 return {account:a,to,cc,bcc,subject,text,attachments,...(data.reply&&uid(data.reply.id)&&['in','out'].includes(data.reply.direction)?{reply:{id:data.reply.id,direction:data.reply.direction}}:{})};
}
async function saveDraft(env,id,p){
 if(!uid(id))stop(400,'Invalid draft ID.');
 const copy={...p,attachments:[]};
 const result=await dbRun(env,"INSERT INTO studio_mail_drafts(id,account,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET account=excluded.account,payload=excluded.payload,updated_at=excluded.updated_at WHERE state='draft'",id,p.account,JSON.stringify(copy),Date.now());
 if(!result.meta.changes)stop(409,'This draft is sending or already sent.');
}
async function sendDraft(env,id,p){
 const old=await dbFirst(env,'SELECT * FROM studio_mail_drafts WHERE id=?',id);
 if(old?.state==='sent')return {id:old.provider_id,status:'accepted'};
 if(old?.state==='sending'&&Date.now()-old.updated_at>23*3600000)stop(409,'Send outcome needs review in Resend before retrying.');
 if(old?.state!=='sending')await saveDraft(env,id,p);
 // An interrupted send retains the same ID; prevent changing its payload before retry.
 const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(p)))),x=>x.toString(16).padStart(2,'0')).join('');
 const previous=old?.state==='sending'?JSON.parse(old.payload):null;
 const signed=previous?previous.signed: {text:signedText(p.text,p.account),html:signedHtml(p.text,p.account)};
 const frozen=JSON.stringify({...p,attachments:[],fingerprint,...(signed?{signed}:{})});
 if(old?.state==='sending'&&JSON.parse(old.payload).fingerprint!==fingerprint)stop(409,'Retry the original unchanged message; check Resend before editing.');
 const claim=await dbRun(env,"UPDATE studio_mail_drafts SET state='sending',payload=?,updated_at=CASE WHEN state='draft' THEN ? ELSE updated_at END WHERE id=? AND (state='draft' OR (state='sending' AND payload=?))",frozen,Date.now(),id,frozen);
 if(!claim.meta.changes)stop(409,'Message already sent.');
 let headers={};
 if(p.reply){
  const m=await message(env,p.reply.direction,p.reply.id,p.account);
  const ref=safeHeader(m.message_id);if(ref)headers={'In-Reply-To':ref,References:ref};
 }
 const result=await provider(env,'/emails',{method:'POST',headers:{'Idempotency-Key':'studio-compose-'+id},body:JSON.stringify({from:'Eastern Light Photography <'+p.account+'>',to:p.to,cc:p.cc,bcc:p.bcc,reply_to:p.account,subject:p.subject,text:signed?.text??p.text,...(signed?{html:signed.html}:{}),...(p.attachments.length?{attachments:p.attachments}:{}),...(Object.keys(headers).length?{headers}:{})})});
 if(!result.id)stop(502,'Provider did not return a send reference.');
 await dbRun(env,"UPDATE studio_mail_drafts SET state='sent',provider_id=? WHERE id=?",result.id,id);
 return {id:result.id,status:'accepted'};
}
async function workspaceRoute(req,env,path){
 if(path==='/api/email/workspace'&&req.method==='GET')return workspaceList(req,env);
 const draft=path.match(/^\/api\/email\/workspace\/draft\/([a-f0-9-]{36})(\/send)?$/i);
 if(draft){
  const id=draft[1];if(!uid(id))stop(400,'Invalid draft ID.');
  if(req.method==='GET'&&!draft[2]){const r=await dbFirst(env,"SELECT * FROM studio_mail_drafts WHERE id=? AND state!='sent'",id);if(!r)stop(404,'Draft not found.');return {id,state:r.state,...JSON.parse(r.payload)}}
  if(req.method==='POST'){const p=payload(await bodyJson(req),!!draft[2]);if(draft[2])return sendDraft(env,id,p);await saveDraft(env,id,p);return {id,status:'saved'}}
  if(req.method==='DELETE'&&!draft[2]){await dbRun(env,"DELETE FROM studio_mail_drafts WHERE id=? AND state='draft'",id);return {ok:true}}
 }
 const match=path.match(/^\/api\/email\/workspace\/message\/(in|out)\/([a-f0-9-]{36})(\/state|\/attachment\/[a-f0-9-]{36})?$/i);
 if(match){
  const [,dir,id,action]=match,a=account(new URL(req.url).searchParams.get('account'));
  if(action==='/state'&&req.method==='POST'){
   const d=await bodyJson(req,10000),r=await dbFirst(env,'SELECT * FROM studio_mail WHERE direction=? AND id=? AND account=?',dir,id,a);if(!r)stop(404,'Message not found.');
   const folder=d.folder===undefined?r.folder:d.folder;if(!['inbox','archive','trash','spam'].includes(folder))stop(400,'Invalid folder.');
   await dbRun(env,'UPDATE studio_mail SET seen=?,starred=?,folder=?,labels=? WHERE direction=? AND id=? AND account=?',d.seen===undefined?r.seen:Number(d.seen===true),d.starred===undefined?r.starred:Number(d.starred===true),folder,JSON.stringify(d.labels===undefined?JSON.parse(r.labels):labelList(d.labels)),dir,id,a);
   return {ok:true};
  }
  const m=await message(env,dir,id,a);
  if(action?.startsWith('/attachment/')&&req.method==='GET'){
   const aid=action.split('/').at(-1);if(!uid(aid))stop(404,'Attachment not found.');
   const attachment=await provider(env,endpoint(dir)+'/'+id+'/attachments/'+aid);
   let url;try{url=new URL(attachment.download_url)}catch{stop(502,'Attachment unavailable.')}
   if(url.protocol!=='https:')stop(502,'Attachment unavailable.');
   return {url:url.href,filename:str(attachment.filename,160)};
  }
  if(!action&&req.method==='GET'){
   await dbRun(env,'UPDATE studio_mail SET seen=1 WHERE direction=? AND id=? AND account=?',dir,id,a);
   const header=(name)=>{const h=m.headers;if(Array.isArray(h))return h.find(x=>String(x.name).toLowerCase()===name)?.value;if(h&&typeof h==='object')return Object.entries(h).find(([k])=>k.toLowerCase()===name)?.[1]};
   const refs=new Set((String(header('in-reply-to')||'')+' '+String(header('references')||'')).match(/<[^<>\s]+>/g)||[]);
   if(m.message_id)refs.add(m.message_id);
   const related=(await dbAll(env,'SELECT * FROM studio_mail WHERE account=? ORDER BY created_at DESC LIMIT 500',a)).map(rowView).filter(x=>x.id!==id&&refs.has(x.message_id)).slice(0,20);
   return {...meta(m,dir,a),related,text:str(m.text,100000),has_html:!!m.html,reply_to:listAddr(m.reply_to),cc:listAddr(m.cc),bcc:listAddr(m.bcc),attachments:Array.isArray(m.attachments)?m.attachments.map(x=>({id:x.id,filename:str(x.filename,160)||'Attachment',size:x.size})):[]};
  }
 }
 stop(404,'Mailbox action not found.');
}
