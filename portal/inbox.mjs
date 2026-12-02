// Admin-only provider-backed inbox. No HTML execution or automatic sends.
const ADDRESSES=new Set(['inquiry','help','kevin','scheduling'].map(a=>a+'@easternlightphoto.com'));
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
  const text=body+'\n\nKevin Catizone-Casciano\nEastern Light Photography\n(631) 672-1217\nhttps://easternlightphoto.com';
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]+'\n'+body))),v=>v.toString(16).padStart(2,'0')).join('');
  const sent=await provider(env,'/emails',{method:'POST',headers:{'Idempotency-Key':'studio-reply-'+digest},body:JSON.stringify({from:'Eastern Light Photography <'+address(m)+'>',to:[recipient],reply_to:address(m),subject:/^re:/i.test(subject)?subject:'Re: '+subject,text,...(messageId?{headers:{'In-Reply-To':messageId,References:messageId}}:{})})});
  if(!sent.id)stop(502,'Email provider did not return a send reference.');
  return {id:sent.id,status:'accepted'};
 }
 stop(404,'Message not found.');
}
