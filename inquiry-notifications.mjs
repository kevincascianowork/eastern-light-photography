// Durable inquiry delivery receipts; the scheduled runner is the sole sender.
const FROM='inquiry@easternlightphoto.com';
const SOURCE='426985ec-6c41-8158-b8de-000b4a4df599';
const START='2026-12-02T16:19:00.000Z';
const ACK='Acknowledgment ID', ALERT='Studio notification ID', ATTEMPT='Inquiry email attempt', ERROR='Inquiry email error';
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
 if(!r.ok)throw Error('Resend HTTP '+r.status);
 const result=await r.json();if(typeof result.id!=='string'||!result.id)throw Error('Resend missing receipt');
 return result.id;
}
export async function notifyInquiry(env,row,confirmation,disposition,now=Date.now()){
 const p=row.properties||{},id=row.id;
 if(!/^[0-9a-f-]{36}$/i.test(id||'')||row.archived||row.in_trash||p.Solicitation?.checkbox||p.Status?.select?.name==='Closed')return;
 const message=plain(p.Message),email=p.Email?.email?.trim(),name=plain(p.Name),service=safeService(p.Service?.select?.name);
 const patch=properties=>notion(env,'pages/'+id,'PATCH',{properties});
 if(disposition(message)==='solicitation'){await patch({Solicitation:{checkbox:true},Status:{select:{name:'Closed'}}});return;}
 if(plain(p[ACK])&&plain(p[ALERT]))return;
 if(!valid(email)||!name||!message){await patch({[ERROR]:rich('Missing or invalid inquiry details; manual review required')});return;}
 const attempt=p[ATTEMPT]?.date?.start;
 if(attempt&&(!(now-Date.parse(attempt)<23*3600000))){if(plain(p[ERROR])!=='Retry window expired; reconcile provider before resending')await patch({[ERROR]:rich('Retry window expired; reconcile provider before resending')});return;}
 if(!attempt)await patch({[ATTEMPT]:{date:{start:new Date(now).toISOString()}}});
 const errors=[];
 // The owner notification is independent of recipient throttling.
 if(!plain(p[ALERT]))try{
  const details=['New website inquiry','Name: '+name,'Email: '+email,'Phone: '+(p.Phone?.phone_number||'Not provided'),'Service: '+service,'Message:',message,'','Open in Notion: https://www.notion.so/'+id.replaceAll('-','')].join('\n');
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const html='<html><body style="margin:0;background:#eae3d7;color:#262a30;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#f7f3eb"><tr><td align="center" style="background:#262a30;color:#f7f3eb;border-bottom:3px solid #b89a65;padding:28px 16px"><p style="color:#d9bd8a;font-size:11px;letter-spacing:2px">STUDIO NOTIFICATION</p><h1 style="font:normal 26px Georgia,serif">EASTERN LIGHT PHOTOGRAPHY</h1></td></tr><tr><td style="padding:28px"><h2 style="font:normal 30px Georgia,serif">New website inquiry.</h2><p style="line-height:1.7;overflow-wrap:anywhere">'+escape(details).replace(/\n/g,'<br>')+'</p></td></tr></table></td></tr></table></body></html>';
  const receipt=await deliver(env,id,'studio',{to:[FROM],reply_to:email,subject:'New website inquiry | Eastern Light Photography',text:details,html});
  await patch({[ALERT]:rich(receipt)});
 }catch(e){errors.push('Studio: '+e.message);}
 if(!plain(p[ACK]))try{
  if(!env.CONFIRMATION_LIMIT)throw Error('Recipient rate limit unavailable');
  if(!(await env.CONFIRMATION_LIMIT.limit({key:'recipient:'+email.toLowerCase()})).success)throw Error('Recipient rate limited');
  const receipt=await deliver(env,id,'client',{to:[email],reply_to:FROM,subject:'Your inquiry has been received | Eastern Light Photography',...confirmation(service)});
  await patch({[ACK]:rich(receipt)});
 }catch(e){errors.push('Client: '+e.message);}
 if(errors.length||plain(p[ERROR]))await patch({[ERROR]:rich(errors.join('; '))});
 if(errors.length)console.warn('Inquiry delivery pending',id,errors.join('; '));
}
export async function pollInquiryNotifications(env,confirmation,disposition,now=Date.now()){
 if(!env.NOTION_TOKEN||!env.RESEND_API_KEY){console.warn('Inquiry email configuration missing');return;}
 let cursor;
 do{
  const rows=await notion(env,'data_sources/'+SOURCE+'/query','POST',{filter:{and:[{timestamp:'created_time',created_time:{on_or_after:START}},{property:'Solicitation',checkbox:{equals:false}},{property:'Status',select:{does_not_equal:'Closed'}},{or:[{property:ACK,rich_text:{is_empty:true}},{property:ALERT,rich_text:{is_empty:true}}]}]},page_size:20,...(cursor?{start_cursor:cursor}:{})});
  for(const row of rows.results)try{await notifyInquiry(env,row,confirmation,disposition,now);}catch(e){console.error('Inquiry notification reconciliation failed',row.id,e.message);}
  cursor=rows.has_more?rows.next_cursor:null;
 }while(cursor);
}
