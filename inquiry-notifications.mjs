import {inquiryBudget} from './inquiry-intake.mjs';
// Notion is the studio inbox and stores durable client acknowledgment receipts.
const FROM='inquiry@easternlightphoto.com';
const SOURCE='426985ec-6c41-8158-b8de-000b4a4df599';
const START='2026-12-02T16:19:00.000Z';
const ACK='Acknowledgment ID', ATTEMPT='Inquiry email attempt', ERROR='Inquiry email error';
const SKIP='Automatic email stopped: ';
const RETRY_DELAYS=[5,30,120].map(minutes=>minutes*60_000);
const MAX_PER_RUN=8;
const plain=p=>(p?.rich_text||p?.title||[]).map(t=>t.plain_text??t.text?.content??'').join('');
const rich=s=>({rich_text:s?[{text:{content:String(s).slice(0,1800)}}]:[]});
const valid=e=>typeof e==='string'&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const safeService=s=>['Portraits & Headshots','Commercial Photography','Film & Creative Production','Other','Events','Architecture & Real Estate'].includes(s)?s:'Other';
async function notion(env,path,method,body){
 const r=await fetch('https://api.notion.com/v1/'+path,{method,headers:{Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Notion HTTP '+r.status);
 return r.json();
}
async function deliver(env,id,kind,payload){
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'inquiry-v1/'+id+'/'+kind},body:JSON.stringify({from:'Eastern Light Photography <'+FROM+'>',...payload}),signal:AbortSignal.timeout(12000)});
 if(!r.ok){
  const retryAfter=r.headers.get('Retry-After');
  const delay=retryAfter && /^\d+$/.test(retryAfter)?Number(retryAfter)*1000:Date.parse(retryAfter)-Date.now();
  throw Object.assign(new Error('Resend HTTP '+r.status),{status:r.status,delay:Number.isFinite(delay)?Math.max(0,delay):0});
 }
 const result=await r.json();if(typeof result.id!=='string'||!result.id)throw Error('Resend missing receipt');
 return result.id;
}
export async function notifyInquiry(env,row,confirmation,disposition,now=Date.now()){
 const p=row.properties||{},id=row.id;
 if(!/^[0-9a-f-]{36}$/i.test(id||'')||row.archived||row.in_trash||p.Solicitation?.checkbox||p.Status?.select?.name==='Closed')return;
 const message=plain(p.Message),email=p.Email?.email?.trim(),name=plain(p.Name),service=safeService(p.Service?.select?.name);
 const patch=properties=>notion(env,'pages/'+id,'PATCH',{properties});
 if(disposition(message)==='solicitation'){await patch({Solicitation:{checkbox:true},Status:{select:{name:'Closed'}}});return;}
 const error=plain(p[ERROR]);
 if(plain(p[ACK])||error.startsWith(SKIP))return;
 if(disposition(message)!=='qualified'||!valid(email)||!name){
  await patch({[ERROR]:rich(SKIP+'Review inquiry in Notion')});
  return;
 }
 const attempt=p[ATTEMPT]?.date?.start;
 const state=/^Retry (\d+) from (\d+):/.exec(error);
 const count=state?Number(state[1]):0;
 const first=state?Number(state[2]):attempt?Date.parse(attempt):now;
 if(count>=RETRY_DELAYS.length||now-first>=23*3600000){
  await patch({[ERROR]:rich(SKIP+'Retry window expired; reconcile provider before resending')});
  return;
 }
 if(state&&Date.parse(attempt)>now)return;
 if(!env.CONFIRMATION_LIMIT)throw Error('Recipient rate limit unavailable');
 if(!(await env.CONFIRMATION_LIMIT.limit({key:'recipient:'+email.toLowerCase()})).success)return;
 if(env.INQUIRY_INTAKE){
  const budget=await inquiryBudget(env.INQUIRY_INTAKE);
  if(budget.status===429)return 'throttled';
  if(!budget.ok)throw Error('Inquiry send budget unavailable');
 }
 const retry=now+RETRY_DELAYS[count];
 const marker='Retry '+(count+1)+' from '+first+': ';
 const retryAt=time=>({date:{start:new Date(time).toISOString()}});
 // Record the next eligible time before the request so a timeout cannot cause a tight retry loop.
 await patch({[ATTEMPT]:retryAt(retry),[ERROR]:rich(marker+'Awaiting provider receipt')});
 let receipt;
 try{
  receipt=await deliver(env,id,'client',{to:[email],reply_to:FROM,subject:'Your inquiry has been received | Eastern Light Photography',...confirmation(service)});
 }catch(e){
  if(e.status===429&&env.INQUIRY_INTAKE){
   await inquiryBudget(env.INQUIRY_INTAKE,Math.max(RETRY_DELAYS[0],e.delay||0));
  }
  const retryable=!e.status||e.status===408||e.status===429||e.status>=500;
  await patch({
   [ATTEMPT]:retryAt(Math.max(retry,now+(e.delay||0))),
   [ERROR]:rich((retryable?marker:SKIP)+e.message)
  });
  return e.status===429?'throttled':'attempted';
 }
 await patch({[ACK]:rich(receipt),[ATTEMPT]:retryAt(now),[ERROR]:rich('')});
 return 'attempted';
}
export async function pollInquiryNotifications(env,confirmation,disposition,now=Date.now()){
 if(!env.NOTION_TOKEN||!env.RESEND_API_KEY){console.warn('Inquiry email configuration missing');return;}
 let cursor, attempts=0;
 do{
  const rows=await notion(env,'data_sources/'+SOURCE+'/query','POST',{filter:{and:[
   {timestamp:'created_time',created_time:{on_or_after:START}},
   {property:'Solicitation',checkbox:{equals:false}},
   {property:'Status',select:{does_not_equal:'Closed'}},
   {property:ACK,rich_text:{is_empty:true}},
   {or:[{property:ERROR,rich_text:{is_empty:true}},{property:ERROR,rich_text:{does_not_contain:SKIP}}]},
   {or:[{property:ATTEMPT,date:{is_empty:true}},{property:ATTEMPT,date:{on_or_before:new Date(now).toISOString()}}]}
  ]},sorts:[{timestamp:'created_time',direction:'descending'}],page_size:20,...(cursor?{start_cursor:cursor}:{})});
  for(const row of rows.results){
   try{
    const result=await notifyInquiry(env,row,confirmation,disposition,now);
    if(result==='throttled'||(result==='attempted'&&++attempts>=MAX_PER_RUN))return;
   }catch(e){
    console.error('Inquiry notification reconciliation failed',row.id,e.message);
    // A send may have succeeded before a receipt write failed.
    return;
   }
  }
  cursor=rows.has_more?rows.next_cursor:null;
 }while(cursor);
}
