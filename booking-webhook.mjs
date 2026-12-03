import {complimentaryEvent,resolveComplimentary,isComplimentary} from './complimentary.mjs';
import {discountTerms} from './discount-terms.mjs';
import {agreementPDF,AGREEMENT_VERSION,PHOTOGRAPHER_CONTACT_EMAIL} from './agreement.mjs';
const DS='426985ec-6c41-81a6-906a-000b5934bc6c';
const types={headshots:['Individual headshots','Portraits & Headshots'],'personal-branding':['Personal branding','Portraits & Headshots'],'residential-listing':['Residential listing photography','Architecture & Real Estate'],'larger-residential':['Larger residential properties','Architecture & Real Estate'],'event-coverage':['Event coverage','Events'],'commercial-half-day':['Half-day production','Commercial Photography'],consultation:['Project consultation','Other'],'internal-contract-test':['INTERNAL CONTRACT TEST — Headshots','Portraits & Headshots'],'internal-payment-test-8f29':['INTERNAL PAYMENT TEST — not a real session','Other']};
const prices={headshots:[200,50],'personal-branding':[350,100],'residential-listing':[200,50],'larger-residential':[300,75],'event-coverage':[450,100],'commercial-half-day':[950,250],consultation:[0,0],'internal-contract-test':[200,50],'internal-payment-test-8f29':[2,1]};
// Draft only: published starting packages; never infer a client's location, usage scope, or deadline.
const STANDARD_DRAFTS={
 headshots:{scope:'Up to 30 minutes of individual headshot photography; one look.',deliverables:'Two professionally retouched digital portraits (full-resolution JPEGs).',usage:'Professional and personal promotional use; review for any additional use.',restrictions:'No resale or transfer of rights without written permission.'},
 'personal-branding':{scope:'Up to 60 minutes of personal branding photography; up to two looks.',deliverables:'Eight edited digital images (full-resolution JPEGs).'},
 'residential-listing':{scope:'Up to one hour of residential listing photography; home up to 1,500 interior sq. ft.',deliverables:'Up to 25 edited listing images (full-resolution JPEGs).'},
 'larger-residential':{scope:'Up to two hours of residential property photography; home up to 3,000 interior sq. ft.',deliverables:'Up to 40 edited listing images (full-resolution JPEGs).'},
 'event-coverage':{scope:'Up to two hours of event photography by one photographer.',deliverables:'Edited digital event images (full-resolution JPEGs); confirm coverage and quantity.'},
 'commercial-half-day':{scope:'Up to four hours of photography; confirm pre-production, editing, licensing and expenses.'}
};
export function standardContractDraft(key,payload,complimentary=false){
 const draft=STANDARD_DRAFTS[key];if(!draft)return {};
 const props={'Scope of work':rt(draft.scope),'Special agreements':rt('None')};
 if(draft.deliverables)props.Deliverables=rt(draft.deliverables);
 if(draft.usage)props['Usage license']=rt(draft.usage);
 if(draft.restrictions)props['Licensing restrictions']=rt(draft.restrictions);
 if(!complimentary&&prices[key])props['Final project price']={number:prices[key][0]};
 const location=payload?.responses?.location?.value??payload?.responses?.address?.value;
 if(typeof location==='string'&&location.trim()&&location.length<=1500&&!/^https?:|^integrations:/i.test(location.trim()))props.Location=rt(location.trim());
 return props;
}
const rt=v=>({rich_text:[{text:{content:String(v).slice(0,1500)}}]});
const sel=name=>({select:{name}});
const date=start=>({date:{start}});
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const safe=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const getText=p=>p?.rich_text?.map(t=>t.plain_text??t.text?.content??'').join('')||'';
export function bookingPhone(payload){
 const attendee=payload?.attendees?.[0]||{},responses=payload?.responses||{};
 // Cal's native phone question is attendeePhoneNumber; webhook versions
 // may also include the phone directly on the primary attendee.
 const candidates=[responses.attendeePhoneNumber,responses.phoneNumber,responses.phone,attendee.phoneNumber,attendee.phone,attendee.attendeePhoneNumber];
 for(let candidate of candidates){
  if(candidate&&typeof candidate==='object')candidate=candidate.value;
  if(typeof candidate!=='string')continue;
  const phone=candidate.trim(),digits=phone.replace(/\D/g,'');
  if(phone.length<=40&&/^[+\d().\s-]+$/.test(phone)&&digits.length>=7&&digits.length<=15)return phone;
 }
 return null;
}
async function notion(env,path,method,body){
 const res=await fetch('https://api.notion.com/v1/'+path,{method,headers:{Authorization:'Bearer '+env.NOTION_TOKEN,'Notion-Version':'2025-09-03','Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Notion status '+res.status);
 return res.json();
}
async function find(env,uid){
 const r=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{property:'Booking UID',rich_text:{equals:uid}},page_size:2});
 if(r.results.length>1)throw Error('Duplicate booking UID');
 return r.results[0];
}
const CLIENTS_DS='426985ec-6c41-8123-a0da-000b606f3c2f';
const INQUIRIES_DS='426985ec-6c41-8158-b8de-000b4a4df599';
export async function upsertClient(env,{email,name,phone,relationship='Prospect'}){
 email=String(email||'').trim();name=String(name||'').trim();
 if(!validEmail(email)||!name||name==='Client')return null;
 const normalized=email.toLowerCase(),filter={property:'Email',email:{equals:normalized}};
 const found=await notion(env,'data_sources/'+CLIENTS_DS+'/query','POST',{filter:email===normalized?filter:{or:[filter,{property:'Email',email:{equals:email}}]},page_size:2});
 if(found.has_more||found.results.length>1)throw Error('Duplicate CRM email; manual review required');
 let client=found.results[0];
 if(!client){
  client=await notion(env,'pages','POST',{parent:{type:'data_source_id',data_source_id:CLIENTS_DS},properties:{Client:{title:rt(name).rich_text},Email:{email:normalized},Relationship:sel(relationship),...(phone?{Phone:{phone_number:phone}}:{})}});
 }else{
  const p=client.properties||{},props={};
  if(phone&&!p.Phone?.phone_number)props.Phone={phone_number:phone};
  const previous=p.Relationship?.select?.name;
  if(!previous||(relationship==='Active'&&previous==='Prospect'))props.Relationship=sel(relationship);
  if(Object.keys(props).length)await notion(env,'pages/'+client.id,'PATCH',{properties:props});
 }
 if(!uuid(client?.id))throw Error('Invalid CRM record');
 return client;
}
async function syncClient(env,row){
 const p=row?.properties||{},email=p['Client email']?.email?.trim(),name=getText(p['Client name']).trim(),phone=p['Client phone']?.phone_number;
 if(!uuid(row?.id)||row.archived||row.in_trash||!validEmail(email)||!name||name==='Client'||getText(p['Session type']).startsWith('INTERNAL')||getText(p['Booking UID']).startsWith('internal-'))return;
 const linked=p.Client?.relation||[];
 if(linked.length){
  if(linked.length===1&&phone&&uuid(linked[0].id)){
   const contact=await notion(env,'pages/'+linked[0].id,'GET');
   if(String(contact.properties?.Email?.email||'').trim().toLowerCase()===email.toLowerCase()&&!contact.properties?.Phone?.phone_number)await notion(env,'pages/'+contact.id,'PATCH',{properties:{Phone:{phone_number:phone}}});
  }
  return;
 }
 const relationship=p.Stage?.select?.name==='Delivered'?'Past client':p['Booking status']?.select?.name==='Canceled'?'Prospect':'Active';
 const client=await upsertClient(env,{email,name,phone,relationship});
 if(client)await notion(env,'pages/'+row.id,'PATCH',{properties:{Client:{relation:[{id:client.id}]}}});
}
async function trySyncClient(env,row){
 try{await syncClient(env,row)}catch(e){console.warn('Client CRM sync pending',e?.message?.startsWith('Notion status')?e.message:'CRM record requires retry or review')}
}
// Screen messages, never the sender's name or selected service alone.
export function inquiryDisposition(message){
 const m=String(message||'').toLowerCase().replace(/\s+/g,' ');
 const salesOffer=/\b(?:we (?:specialize in|offer|provide|help|can help)|our (?:seo|services|packages|strategies)|i (?:offer|provide|can help)|i(?:'|’)ll send a (?:full )?proposal)\b/.test(m);
 const marketing=/\b(?:seo|search engine optimization|search index|google rankings|backlinks?|website traffic|online visibility|voice-based searches|target keywords|search engine registration)\b/.test(m);
 const unsolicitedIndex=/\b(?:add|list|register|submit)\b.{0,100}\b(?:google(?:'|’)s search index|search index|indexregister\.live)\b/.test(m)||/\bindexregister\.live\b/.test(m);
 const request=/\b(?:i|we|our company|my company)\s+(?:am |are )?(?:looking for|need|want|would like|interested in|hoping to|planning to|trying to|would love)\b.{0,100}\b(?:photograph(?:y|er|s)?|headshots?|portraits?|photos?|photo shoot|photoshoot|video(?:graphy)?|filming|creative production|event coverage)\b/.test(m)||/\b(?:book|schedule|hire|quote|pricing|availability|cost|rate|rates)\b.{0,90}\b(?:headshots?|photograph(?:y|er|s)?|portraits?|photos?|photo shoot|photoshoot|video(?:graphy)?|session|event coverage)\b/.test(m)||/\b(?:headshots?|photography|portraits?|photo shoot|photoshoot|video(?:graphy)?|session)\b.{0,60}\b(?:quote|pricing|availability|cost|rates)\b/.test(m);
 if((salesOffer&&marketing||unsolicitedIndex)&&!request)return 'solicitation';
 return request?'qualified':'review';
}
export async function syncInquiryClient(env,row){
 const p=row?.properties||{},name=p.Name?.title?.map(t=>t.plain_text??t.text?.content??'').join('').trim();
 if(!uuid(row?.id)||row.archived||row.in_trash||p['Solicitation']?.checkbox||p.Status?.select?.name==='Closed'||p['CRM synced']?.checkbox||!validEmail(p.Email?.email?.trim())||!name)return;
 const disposition=inquiryDisposition(getText(p.Message));
 if(disposition==='solicitation'){await notion(env,'pages/'+row.id,'PATCH',{properties:{Solicitation:{checkbox:true},Status:sel('Closed')}});return;}
 if(disposition!=='qualified'&&!['Contacted','Quoted','Booked'].includes(p.Status?.select?.name))return;
 const client=await upsertClient(env,{email:p.Email.email,name,phone:p.Phone?.phone_number,relationship:'Prospect'});
 if(client)await notion(env,'pages/'+row.id,'PATCH',{properties:{'CRM synced':{checkbox:true}}});
}
export async function trySyncInquiryClient(env,row){
 try{await syncInquiryClient(env,row)}catch(e){console.warn('Inquiry CRM sync pending',e?.message?.startsWith('Notion status')?e.message:'CRM record requires retry or review')}
}
export async function syncInquiryClients(env){
 if(!env.NOTION_TOKEN)return;
 let cursor;
 do{
  const rows=await notion(env,'data_sources/'+INQUIRIES_DS+'/query','POST',{filter:{and:[{property:'CRM synced',checkbox:{equals:false}},{property:'Solicitation',checkbox:{equals:false}},{property:'Status',select:{does_not_equal:'Closed'}},{property:'Email',email:{is_not_empty:true}}]},page_size:20,...(cursor?{start_cursor:cursor}:{})});
  for(const row of rows.results)await trySyncInquiryClient(env,row);
  cursor=rows.has_more?rows.next_cursor:null;
 }while(cursor);
}
export async function syncProjectClients(env){
 if(!env.NOTION_TOKEN)return;
 let cursor;
 do{
  const rows=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{and:[{property:'Client',relation:{is_empty:true}},{property:'Client email',email:{is_not_empty:true}},{property:'Client name',rich_text:{is_not_empty:true}}]},page_size:20,...(cursor?{start_cursor:cursor}:{})});
  for(const row of rows.results)await trySyncClient(env,row);
  cursor=rows.has_more?rows.next_cursor:null;
 }while(cursor);
}
// Partial discounts use the same studio ledger as the portal; the Cal deposit is unchanged.
const promoKey=env=>crypto.subtle.importKey('raw',new TextEncoder().encode(env.CAL_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const promoData=claim=>new TextEncoder().encode('lipc-partial-discount-v1:'+claim);
const promoDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export async function issueBookingDiscount(req,env){
 if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)return json({ok:false},403);
 if(!env.DISCOUNT_DB||!env.CAL_WEBHOOK_SECRET||!env.CONFIRMATION_LIMIT)return json({ok:false,message:'Partial discount entry is temporarily unavailable.'},503);
 if(!(await env.CONFIRMATION_LIMIT.limit({key:'partial-discount:'+(req.headers.get('CF-Connecting-IP')||'unknown')})).success)return json({ok:false,message:'Please wait before trying another code.'},429);
 try{
  const raw=await req.text();if(raw.length>2048)return json({ok:false},413);
  const d=JSON.parse(raw),code=String(d.code||'').trim().toUpperCase(),email=String(d.email||'').trim().toLowerCase(),key=d.session;
  if(!['headshots','personal-branding','commercial-half-day'].includes(key)||!Object.hasOwn(STANDARD_DRAFTS,key)||!validEmail(email)||!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code))return json({ok:false,message:'Invalid discount request.'},400);
  const record=await env.DISCOUNT_DB.prepare("SELECT c.* FROM discount_codes c WHERE code=? AND active=1 AND (service IS NULL OR service=?) AND (expires_on IS NULL OR expires_on>=?) AND (max_uses=0 OR (SELECT COUNT(*) FROM discount_redemptions r WHERE r.code=c.code AND r.state!='void')<c.max_uses) AND NOT EXISTS(SELECT 1 FROM discount_redemptions r WHERE r.code=c.code AND r.client_email=? AND r.state!='void')").bind(code,types[key][1],promoDay(),email).first();
  if(!record||record.kind==='percent'&&record.value>=10000)return json({ok:false,message:'That code is not available for this session.'},400);
  const claim=btoa(JSON.stringify({code,email,key,until:Date.now()+7*86400000}));
  const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',await promoKey(env),promoData(claim))),x=>x.toString(16).padStart(2,'0')).join('');
  const url=new URL('https://cal.com/easternlightphoto/'+key);url.searchParams.set('email',email);url.searchParams.set('metadata[discountAuthorization]',claim+'.'+sig);
  return json({ok:true,url:url.href,partial:true,message:'Code validated. Your booking deposit remains unchanged; the studio confirms the discount against your agreed total.'});
 }catch{return json({ok:false,message:'Unable to validate the discount right now.'},502)}
}
async function readBookingDiscount(p,key,stamp,env){
 const token=p.metadata?.discountAuthorization;
 if(typeof token!=='string'||token.length>1500||!env.DISCOUNT_DB)return null;
 try{
  const [claim,sig,...rest]=token.split('.');
  if(rest.length||!/^[a-f0-9]{64}$/.test(sig)||!await crypto.subtle.verify('HMAC',await promoKey(env),Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),promoData(claim)))return null;
  const d=JSON.parse(atob(claim));if(d.key!==key||d.email!==String(p.attendees?.[0]?.email||'').trim().toLowerCase()||!Number.isFinite(d.until)||d.until<stamp.getTime()||!/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(d.code))return null;
  return d;
 }catch{return null}
}
async function reserveBookingDiscount(env,row,d,key){
 if(!row?.id||!d)return;
 const p=row.properties||{},service=types[key][1],db=env.DISCOUNT_DB;
 try{
  await db.prepare(`INSERT OR IGNORE INTO discount_redemptions(id,project_id,client_email,client_name,project_title,code,kind,value,service,created_at)
   SELECT ?,?,?,?,?,c.code,c.kind,c.value,?,? FROM discount_codes c WHERE c.code=? AND c.active=1 AND (c.service IS NULL OR c.service=?) AND (c.expires_on IS NULL OR c.expires_on>=?) AND NOT(c.kind='percent' AND c.value>=10000) AND (c.max_uses=0 OR (SELECT COUNT(*) FROM discount_redemptions r WHERE r.code=c.code AND r.state!='void')<c.max_uses)`).bind(crypto.randomUUID(),row.id,d.email,getText(p['Client name'])||'Client',types[key][0]+' — '+getText(p['Client name']),service,Date.now(),d.code,service,promoDay()).run();
  const r=await db.prepare("SELECT * FROM discount_redemptions WHERE project_id=? AND state!='void'").bind(row.id).first();
  if(!r||r.code!==d.code||r.client_email!==d.email)throw Error('Discount unavailable');
  if(r.state==='pending'){
   const terms=r.kind==='percent'?(r.value/100)+'% off agreed project total':'$'+(r.value/100).toFixed(2)+' off agreed project total';
   await notion(env,'pages/'+row.id,'PATCH',{properties:{'Discount code':rt(r.code),'Discount status':rt('Pending'),'Discount terms':rt(terms)}});
   await db.prepare("UPDATE discount_redemptions SET synced_at=? WHERE id=? AND state='pending'").bind(Date.now(),r.id).run();
  }
 }catch{console.warn('Prebooking discount sync pending; review required')}
}
async function signed(request,env,raw){
 const sig=request.headers.get('X-Cal-Signature-256')||'';
 if(!/^[a-f0-9]{64}$/i.test(sig))return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.CAL_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),new TextEncoder().encode(raw));
}
export async function bookingWebhook(request,env){
 if(request.method==='GET')return json({ready:Boolean(env.CAL_WEBHOOK_SECRET&&env.NOTION_TOKEN)});
 if(request.method!=='POST')return json({ok:false},405);
 if(!env.CAL_WEBHOOK_SECRET||!env.NOTION_TOKEN)return json({ok:false,code:'CONFIGURATION_REQUIRED'},503);
 if(Number(request.headers.get('content-length')||0)>100000)return json({ok:false},413);
 try{
 const raw=await request.text();if(raw.length>100000)return json({ok:false},413);
 if(!await signed(request,env,raw))return json({ok:false,code:'INVALID_SIGNATURE'},401);
 const event=JSON.parse(raw),p=event.payload||{},kind=event.triggerEvent;
 if(!['BOOKING_CREATED','BOOKING_RESCHEDULED','BOOKING_CANCELLED','BOOKING_CONFIRMED','BOOKING_PAID'].includes(kind))return json({ok:true,ignored:true});
 const uid=String(p.uid||'');if(!/^[a-zA-Z0-9_-]{1,200}$/.test(uid))return json({ok:false,code:'INVALID_UID'},400);
 const old=String(p.rescheduleUid||p.rescheduledFromUid||p.rescheduleFromUid||'');
 let current=await find(env,uid);
 if(!current&&kind==='BOOKING_RESCHEDULED'&&old&&old!==uid)current=await find(env,old);
 const stamp=new Date(event.createdAt||Date.now());if(!Number.isFinite(stamp.getTime()))return json({ok:false,code:'INVALID_DATE'},400);
 const prev=current?.properties?.['Booking updated']?.date?.start;
 const paid=kind==='BOOKING_PAID';
 const pendingComp=Boolean(current&&getText(current.properties['Discount status'])==='Pending'&&getText(current.properties['Session type'])==='Complimentary photography session'&&!getText(current.properties['Complimentary booking authorization'])&&!getText(current.properties['Contract document ID']));
 if(paid&&p.status!=='ACCEPTED')return json({ok:true,ignored:true});
 if(!paid&&prev&&(new Date(prev)>stamp||(new Date(prev).getTime()===stamp.getTime()&&(!pendingComp||kind==='BOOKING_CANCELLED'))))return json({ok:true,ignored:true});
 const canceled=kind==='BOOKING_CANCELLED',a=p.attendees?.[0]||{},slug=String(p.type||p.eventType?.slug||'');
 let key=types[slug]?slug:Object.keys(types).find(k=>types[k][0].toLowerCase()===slug.toLowerCase());
 const comp=complimentaryEvent(p)||Boolean(current&&isComplimentary(current.properties));
 let claim=null;
 if(comp){
  if(paid)return json({ok:true,ignored:true});
  if(current&&!isComplimentary(current.properties)&&!pendingComp)return json({ok:false,code:'BOOKING_IDENTITY_MISMATCH'},409);
  if(!canceled&&p.status!=='ACCEPTED')return json({ok:true,ignored:true});
  if(!canceled&&(!current||pendingComp)){
   if(pendingComp&&(String(a.email||'').toLowerCase()!==String(current.properties['Client email']?.email||'').toLowerCase()||Date.parse(p.endTime)-Date.parse(p.startTime)!==Date.parse(current.properties['Shoot date']?.date?.end)-Date.parse(current.properties['Shoot date']?.date?.start)))return json({ok:false,code:'BOOKING_IDENTITY_MISMATCH'},409);
   claim=await resolveComplimentary(p,env);
   if(!claim){
    console.warn('Complimentary booking requires valid authorization',JSON.stringify({ledgerConfigured:Boolean(env.COMPLIMENTARY_AUTHORIZATIONS),hasResponses:Boolean(p.responses),hasMetadata:Boolean(p.metadata)}));
    const start=new Date(p.startTime),end=new Date(p.endTime);
    if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||!validEmail(a.email))return json({ok:false,code:'INVALID_BOOKING'},400);
    if(!current){
     const props={Project:{title:rt('Complimentary photography session — '+(a.name||'Client')).rich_text},'Booking UID':rt(uid),'Booking status':sel('Confirmed'),'Booking updated':date(stamp.toISOString()),'Shoot date':{date:{start:start.toISOString(),end:end.toISOString()}},'Client email':{email:a.email},'Client name':rt(a.name||'Client'),'Session type':rt('Complimentary photography session'),Stage:sel('Booked'),'Contract status':sel('Not sent'),'Approved for contract distribution':{checkbox:false},'Payment status':sel('Not requested'),'Total received':{number:0},'Discount status':rt('Pending'),'Contract automation note':rt('APPROVAL: Confirmed complimentary booking; authorization could not be validated. Review waiver and contract terms before approval.')};
     const phone=bookingPhone(p);if(phone)props['Client phone']={phone_number:phone};
     await notion(env,'pages','POST',{parent:{type:'data_source_id',data_source_id:DS},properties:props});
    }else if(!prev||stamp>new Date(prev)){await notion(env,'pages/'+current.id,'PATCH',{properties:{'Booking updated':date(stamp.toISOString()),'Booking status':sel(kind==='BOOKING_RESCHEDULED'?'Rescheduled':'Confirmed'),'Shoot date':{date:{start:start.toISOString(),end:end.toISOString()}}}});}
    return json({ok:true,reviewRequired:true,code:'COMPLIMENTARY_AUTHORIZATION_REQUIRED'});
   }
   key=claim.service;
  }else if(current&&!canceled){
   key=Object.keys(types).find(k=>types[k][0]===getText(current.properties['Session type']));
   const original=current.properties['Shoot date']?.date;
   if(!key||String(a.email||'').toLowerCase()!==String(current.properties['Client email']?.email||'').toLowerCase()||Date.parse(p.endTime)-Date.parse(p.startTime)!==Date.parse(original?.end)-Date.parse(original?.start))return json({ok:false,code:'BOOKING_IDENTITY_MISMATCH'},409);
  }
  if(canceled&&!current)return json({ok:true,ignored:true});
 }
 if(key==='internal-payment-test-8f29'||(key==='internal-contract-test'&&(env.SIGNWELL_MODE!=='test'||a.email!==env.SIGNWELL_TEST_EMAIL)))return json({ok:true,ignored:true});
 const [label,category]=types[key]||[String(p.title||'Photography session').slice(0,150),'Other'];
 const props={'Booking UID':rt(uid),'Booking status':sel(canceled?'Canceled':kind==='BOOKING_RESCHEDULED'?'Rescheduled':'Confirmed'),'Booking updated':date(stamp.toISOString())};
 const phone=bookingPhone(p);
 const rate=prices[key],existingPayment=current?.properties?.['Payment status']?.select?.name;
 if(paid){
  // A signed accepted booking-paid notification is the payment confirmation.
  // The configured fixed Cal.com deposit is used; never count a booking-created event as payment.
  if(!rate||!rate[1]||!p.paymentId)return json({ok:false,code:'PAYMENT_DETAILS_REQUIRED'},400);
  const reference=String(p.metadata?.externalId||'cal-payment-'+p.paymentId);
  if(existingPayment==='Refunded'||existingPayment==='Paid in full'||existingPayment==='Deposit paid')return json({ok:true,ignored:true});
  Object.assign(props,{'Deposit':{number:rate[1]},'Total received':{number:rate[1]},'Payment status':sel('Deposit paid'),'Payment reference':rt(reference),'Deposit paid on':date(stamp.toISOString())});
  // A late payment event must not reopen a canceled booking or overwrite rescheduled details.
  if(current){
   delete props['Booking UID'];delete props['Booking status'];delete props['Booking updated'];
   if(phone&&!current.properties?.['Client phone']?.phone_number&&validEmail(a.email)&&a.email.toLowerCase()===String(current.properties['Client email']?.email||'').toLowerCase())props['Client phone']={phone_number:phone};
   const saved=await notion(env,'pages/'+current.id,'PATCH',{properties:props});
   await trySyncClient(env,saved);
   return json({ok:true});
  }
 }
 if(!canceled){
 const start=new Date(p.startTime),end=new Date(p.endTime);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||!validEmail(a.email))return json({ok:false,code:'INVALID_BOOKING'},400);
 Object.assign(props,{'Shoot date':{date:{start:start.toISOString(),end:end.toISOString()}},'Client email':{email:a.email},'Client name':rt(a.name||'Client'),'Session type':rt(label),Service:sel(category)});
 if(phone)props['Client phone']={phone_number:phone};
 if(!current||current.properties?.['Shoot date']?.date?.start!==start.toISOString())Object.assign(props,{'24h reminder sent':{date:null},'2h reminder sent':{date:null}});
 if(!current){Object.assign(props,standardContractDraft(key,p,comp));props.Project={title:rt(label+' — '+(a.name||'Client')).rich_text};props.Stage=sel('Booked');props['Contract status']=sel('Not sent');if(rate){props.Quote={number:rate[0]};props.Deposit={number:rate[1]};if(!paid){props['Payment status']=sel(rate[1]?'Deposit pending':'Not requested');props['Total received']={number:0};}}}
 if(comp){
 if(!current||pendingComp){if(pendingComp){props.Project={title:rt(label+' — '+(a.name||'Client')).rich_text};props.Quote={number:rate[0]};}Object.assign(props,{'Price before discount':{number:rate[0]},'Discount amount':{number:rate[0]},'Discount code':rt(claim.code),'Discount status':rt('Applied'),'Discount terms':rt('100% off agreed project total'),'Final project price':{number:0},Deposit:{number:0},'Total received':{number:0},'Payment status':sel('Not requested'),'Complimentary approved on':date(stamp.toISOString())});}
 props['Complimentary booking authorization']=rt('cal-comp-v1:'+uid);
 }
 }else{
 if(!current)return json({ok:true,ignored:true});
 if(['Planning','Booked'].includes(current.properties?.Stage?.select?.name))props.Stage=sel('Closed');
 }
 const promo=!canceled&&!comp&&!current?await readBookingDiscount(p,key,stamp,env):null;
 if(promo)Object.assign(props,{'Discount code':rt(promo.code),'Discount status':rt('Pending'),'Discount terms':rt('Awaiting booking discount validation')});
 let saved;
 if(current){if(!canceled&&current.properties?.Stage?.select?.name==='Closed'&&kind==='BOOKING_RESCHEDULED')props.Stage=sel('Booked');saved=await notion(env,'pages/'+current.id,'PATCH',{properties:props});}
 else saved=await notion(env,'pages','POST',{parent:{type:'data_source_id',data_source_id:DS},properties:props});
 if(promo)await reserveBookingDiscount(env,saved,promo,key);
 if(!canceled)await trySyncClient(env,saved);
 return json({ok:true});
 }catch(e){console.error('Booking synchronization failed',e?.message?.startsWith('Notion status')?e.message:e?.name);return json({ok:false,code:'SYNC_FAILED'},502);}
}
function reminderMessage(label,start,hours,location='',signed=false,alreadyPrepared=false){
 const when=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'full',timeStyle:'short'}).format(new Date(start))+' ET';
 const prep=signed&&!alreadyPrepared&&hours===24?(/headshot/i.test(label)?'Bring two or three pressed outfit options in solid colors, usual eyewear and styling items. Arrive ready to shoot.':/branding/i.test(label)?'Bring coordinated outfits, props, and visual references for your brand.':/residential|real estate/i.test(label)?'Clean and declutter the property, arrange access and turn on working lights.':/event/i.test(label)?'Confirm the venue schedule, key moments, and day-of contact.':/commercial|production/i.test(label)?'Prepare the agreed brief, products, talent, and priority shot list.':'Bring your project details and any questions.'):'';
 const instructions=(signed&&location?'Location: '+location+'\n':'')+(prep?'Before your session: '+prep+'\n':'');
 const subject='Session reminder | Eastern Light Photography';
 const text='Eastern Light Photography\n\nYour '+label+' is coming up in approximately '+hours+' hours.\n'+when+'\n\n'+instructions+'\nPlease refer to your booking confirmation for location and rescheduling details. Reply to this email with any questions.\n\nKevin Catizone-Casciano\nEastern Light Photography';
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Session reminder | Eastern Light Photography</title></head><body style="margin:0;padding:0;background:#eae3d7;color:#262a30;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eae3d7"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#f7f3eb"><tr><td align="center" style="background:#262a30;color:#f7f3eb;border-bottom:3px solid #b89a65;padding:34px 20px"><p style="margin:0 0 12px;color:#d9bd8a;font-size:11px;letter-spacing:2px">EST. 2026 · LONG ISLAND, NY</p><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:32px;line-height:1.12;margin:0 0 12px">EASTERN LIGHT PHOTOGRAPHY</h1><p style="margin:0;font-size:10px;letter-spacing:1.2px;color:#ddd5c7">PHOTOGRAPHY · FILM · CREATIVE PRODUCTION</p></td></tr><tr><td style="padding:36px 28px"><p style="font-size:11px;letter-spacing:2px;color:#515b62;margin:0 0 14px">SESSION REMINDER</p><h2 style="font-family:Georgia,serif;font-weight:normal;font-size:35px;line-height:1.12;margin:0 0 24px">See you soon.</h2><p style="font-size:16px;line-height:1.65;margin:0 0 20px">Your photography session is coming up in approximately ${safe(String(hours))} hours.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eae3d7"><tr><td style="padding:20px"><p style="font-size:11px;letter-spacing:1.5px;color:#515b62;margin:0 0 8px">YOUR SESSION</p><p style="font-size:18px;margin:0 0 6px;font-weight:bold">${safe(label)}</p><p style="font-size:14px;color:#515b62;margin:0">${safe(when)}</p></td></tr></table>${instructions?'<p style="font-size:16px;line-height:1.65;margin:24px 0">'+safe(instructions).replace(/\n/g,'<br>')+'</p>':''}<p style="font-size:16px;line-height:1.65;margin:24px 0">Please refer to your booking confirmation for location and rescheduling details.</p><p style="font-size:16px;line-height:1.65;margin:0 0 24px">If you have any questions, simply reply to this email.</p><p style="font-size:16px;margin:0 0 24px"><strong>Kevin Catizone-Casciano</strong><br><span style="color:#515b62">Eastern Light Photography</span></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#262a30"><a href="https://easternlightphoto.com/" style="display:block;padding:16px 20px;color:#f7f3eb;font-weight:bold;text-decoration:none">Visit our website</a></td></tr></table></td></tr><tr><td align="center" style="background:#262a30;padding:26px 16px;color:#ddd5c7;font-size:13px;line-height:1.6"><strong>EASTERN LIGHT PHOTOGRAPHY</strong><br>Smithtown, NY · Serving Long Island<br><a style="color:#f7f3eb" href="mailto:inquiry@easternlightphoto.com">inquiry@easternlightphoto.com</a><br><a style="color:#f7f3eb" href="tel:+16316721217">(631) 672-1217</a><br><span style="font-size:11px;color:#b8bdc1">© 2026 Eastern Light Photography</span></td></tr></table></td></tr></table></body></html>`;
 return {subject,text,html};
}
async function sendSessionReminders(env,now=Date.now()){
 if(!env.NOTION_TOKEN||!env.RESEND_API_KEY||!env.CAL_WEBHOOK_SECRET)return;
 for(const hours of env.SESSION_TWO_HOUR_REMINDER==='yes'?[24,2]:[24]){
 const field=hours+'h reminder sent',upper=new Date(now+hours*3600000).toISOString(),lower=new Date(now+(hours-1)*3600000).toISOString();
 let cursor;
 do{
 const r=await notion(env,'data_sources/'+DS+'/query','POST',{filter:{and:[{or:[{property:'Booking status',select:{equals:'Confirmed'}},{property:'Booking status',select:{equals:'Rescheduled'}}]},{property:'Shoot date',date:{on_or_before:upper}},{property:'Shoot date',date:{after:lower}},{property:field,date:{is_empty:true}}]},page_size:50,...(cursor?{start_cursor:cursor}:{})});
 for(const row of r.results){
 try{
 const p=row.properties,start=p['Shoot date']?.date?.start,email=p['Client email']?.email,uid=getText(p['Booking UID']),label=getText(p['Session type']);
 if(!uid||!start||!validEmail(email)||!label||label.startsWith('INTERNAL')||new Date(start)<=now)continue;
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'booking-'+uid+'-'+new Date(start).getTime()+'-'+hours},body:JSON.stringify({from:'Eastern Light Photography <inquiry@easternlightphoto.com>',to:[email],reply_to:'inquiry@easternlightphoto.com',...reminderMessage(label,start,hours,getText(p.Location),p['Contract status']?.select?.name==='Signed',Boolean(p['Preparation sent']?.date?.start))}),signal:AbortSignal.timeout(10000)});
 if(res.ok)await notion(env,'pages/'+row.id,'PATCH',{properties:{[field]:date(new Date(now).toISOString())}});
 else console.error('Reminder email rejected',res.status);
 }catch(e){console.error('Reminder failed',e?.name);}
 }
 cursor=r.has_more?r.next_cursor:null;
 }while(cursor);
 }
}

/* SignWell contract automation. Disabled unless explicitly configured.
   Single scheduled writer; drafts are recorded before sending; ambiguous creation
   is parked for manual reconciliation instead of creating another document. */
const SW='https://www.signwell.com/api/v1/';
const agreementInvitation={custom_requester_name:'Eastern Light Photography',custom_requester_email:PHOTOGRAPHER_CONTACT_EMAIL,subject:'Your photography agreement | Eastern Light Photography',message:'Thank you for booking. Please review and sign your photography agreement before your session.\n\nKevin Catizone-Casciano\nEastern Light Photography\n'+PHOTOGRAPHER_CONTACT_EMAIL};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
async function signwell(env,path,method='GET',body){
 const response=await fetch(SW+path,{method,headers:{'X-Api-Key':env.SIGNWELL_API_KEY,Accept:'application/json','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 if(!response.ok){
  const detail=(await response.text().catch(()=>'' )).toLowerCase();
  const hints=[['placeholder','recipient placeholder'],['recipient','recipient validation'],['template_fields','template field validation'],['api_id','field identifier'],['template','template validation'],['email','email validation']].filter(([key])=>detail.includes(key)).map(([,label])=>label);
  throw Error('SignWell status '+response.status+(hints.length?' ('+hints.join(', ')+')':''));
 }
 return response.json();
}
const swText=(p,k)=>getText(p[k]);
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const contractDate=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'full',timeStyle:'short'}).format(new Date(t))+' ET';
const REAL_SIGNING_UID='internal-real-signing-20261128-01';
const isRealSigningTest=p=>swText(p,'Booking UID')===REAL_SIGNING_UID&&p['Client email']?.email==='kevincatizone@gmail.com'&&swText(p,'Session type')==='INTERNAL REAL SIGNING TEST';
const contractPaymentReady=p=>isComplimentary(p)|| (isRealSigningTest(p)?p['Payment status']?.select?.name==='Not requested'&&p['Final project price']?.number===0&&p.Deposit?.number===0&&p['Total received']?.number===0:['Deposit paid','Paid in full'].includes(p['Payment status']?.select?.name));
function contractData(p,quoteOverride){
 const start=p['Shoot date']?.date?.start,end=p['Shoot date']?.date?.end;
 const quote=quoteOverride??(isComplimentary(p)?0:p.Quote?.number),deposit=p.Deposit?.number,received=p['Total received']?.number;
 const name=swText(p,'Client name'),service=swText(p,'Session type'),email=p['Client email']?.email,uid=swText(p,'Booking UID');
 if(!uid||!name||!service||!validEmail(email)||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||Date.parse(end)<=Date.parse(start)||![quote,deposit,received].every(Number.isFinite)||((isRealSigningTest(p)||isComplimentary(p))?quote!==0||deposit!==0||received!==0:quote<=0||deposit<=0||received<deposit||received>quote))return null;
 return {uid,name,service,email,start,end,quote,deposit,received};
}
function fingerprint(d){return JSON.stringify([d.name,d.email,d.service,d.start,d.end,d.quote,d.deposit,d.received]);}

const TERMS_FIELDS={'Location':'location','Scope of work':'scope','Deliverables':'deliverables','Usage license':'usage_license','Licensing restrictions':'license_restrictions','Delivery timeframe':'delivery_timeframe','Special agreements':'special_agreements'};
const APPROVED='Approved for contract distribution',APPROVAL_HASH='Contract approval fingerprint',APPROVAL_DATE='Contract approval date';
function finalContractData(p){
 const price=p['Final project price']?.number,d=contractData(p,price),offer=discountTerms(p);
 if(!offer.valid)return null;
 if(!d||!Number.isFinite(price)||((isRealSigningTest(p)||isComplimentary(p))?price!==0:price<=0)||price<d.received||Math.round(price*100)!==price*100&&Math.abs(Math.round(price*100)-price*100)>1e-7)return null;
 const terms={};for(const [property,key] of Object.entries(TERMS_FIELDS)){const v=swText(p,property).trim();if(!v||v.length>1500)return null;terms[key]=v;}
 return {...d,quote:price,terms,...(offer.discount?{discount:offer.discount}:{})};
}
async function finalFingerprint(d){
 const data=JSON.stringify([AGREEMENT_VERSION,d.uid,d.name,d.email,d.service,new Date(d.start).toISOString(),new Date(d.end).toISOString(),d.quote,d.deposit,d.received,d.terms,...(d.discount?[d.discount]:[])]);
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data));
 return 'v3:'+Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
const approvalNote=n=>'APPROVAL: '+n;
async function approvalGate(env,row,d,now){
 // Read the current checkbox and terms together, not a stale query result.
 const fresh=await notion(env,'pages/'+row.id,'GET');
 if(fresh.in_trash||fresh.archived)return false;
 const p=fresh.properties,note=swText(p,'Contract automation note'),approved=p[APPROVED]?.checkbox===true;
 const current=finalContractData(p),snapshot=current?await finalFingerprint(current):'';
 const existing=swText(p,APPROVAL_HASH),bound=Boolean(p[APPROVAL_DATE]?.date);
 if(swText(p,'Contract document ID')||p['Contract status']?.select?.name!=='Not sent'||!['Confirmed','Rescheduled'].includes(p['Booking status']?.select?.name)||!contractPaymentReady(p)||(note&&!note.startsWith('APPROVAL:')))return false;
 if(!current){
  const msg=approvalNote(!discountTerms(p).valid?'A discount is pending or its price breakdown is inconsistent. Resolve it in the studio discount-code manager before approving.':'Complete final price, location, scope, deliverables, usage license, restrictions, delivery timeframe and special agreements (enter None if applicable).');
  if(note!==msg||approved||existing)await patchContract(env,fresh,{'Contract automation note':rt(msg),...(approved?{[APPROVED]:{checkbox:false}}:{}),[APPROVAL_HASH]:{rich_text:[]},[APPROVAL_DATE]:{date:null}});
  return false;
 }
 if(!approved){
  const msg=approvalNote('Final terms staged. Review them and check Approved for contract distribution.');
  if(snapshot!==existing||note!==msg||bound)await patchContract(env,fresh,{'Contract automation note':rt(msg),[APPROVAL_HASH]:rt(snapshot),[APPROVAL_DATE]:{date:null}});
  return false;
 }
 if(bound&&snapshot!==existing){
  await patchContract(env,fresh,{'Contract automation note':rt(approvalNote('Approved terms changed. Review the updated terms and check the approval box again.')),[APPROVED]:{checkbox:false},[APPROVAL_HASH]:rt(snapshot),[APPROVAL_DATE]:{date:null}});
  return false;
 }
 // The first observed explicit approval authorizes the complete current terms.
 // Staging may lag edits by one polling interval; do not erase that approval.
 if(!bound||snapshot!==existing)await patchContract(env,fresh,{'Contract automation note':rt(approvalNote('Approved; dispatch queued.')),[APPROVAL_HASH]:rt(snapshot),[APPROVAL_DATE]:date(new Date(now).toISOString())});
 return current;
}

async function patchContract(env,row,properties){await notion(env,'pages/'+row.id,'PATCH',{properties});}
function requiredSigners(doc,clientEmail,senderEmail){
 if(!validEmail(clientEmail)||!validEmail(senderEmail))return false;
 const recipients=doc.recipients||[],fields=(doc.fields||[]).flat(Infinity);
 return recipients.length===2&&['1','2'].every((id,i)=>recipients.some(r=>String(r.id)===id&&r.email?.toLowerCase()===[clientEmail,senderEmail][i]?.toLowerCase())&&fields.some(f=>String(f.recipient_id)===id&&String(f.type).toLowerCase()==='signature'&&f.required===true));
}
function brandedTestInvite(role,url){
 const text='EASTERN LIGHT PHOTOGRAPHY\n\nYour photography agreement is ready for review and signature. This is a non-binding internal test. Sign only as the '+role.toLowerCase()+'.\n\nReview and sign agreement: '+url+'\n\nQuestions? Reply to this email.\nKevin Catizone-Casciano | Eastern Light Photography';
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Photography agreement | Eastern Light Photography</title></head><body style="margin:0;padding:0;background:#eae3d7;color:#262a30;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eae3d7"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#f7f3eb"><tr><td align="center" style="background:#262a30;color:#f7f3eb;border-bottom:3px solid #b89a65;padding:34px 20px"><p style="margin:0 0 12px;color:#d9bd8a;font-size:11px;letter-spacing:2px">EST. 2026 · LONG ISLAND, NY</p><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:32px;line-height:1.12;margin:0 0 12px">EASTERN LIGHT PHOTOGRAPHY</h1><p style="margin:0;font-size:10px;letter-spacing:1.2px;color:#ddd5c7">PHOTOGRAPHY · FILM · CREATIVE PRODUCTION</p></td></tr><tr><td style="padding:36px 28px"><p style="font-size:11px;letter-spacing:2px;color:#515b62;margin:0 0 14px">02 / AGREEMENT READY — TEST ONLY</p><h2 style="font-family:Georgia,serif;font-weight:normal;font-size:35px;line-height:1.12;margin:0 0 24px">Let's make it official.</h2><p style="font-size:16px;line-height:1.65;margin:0 0 20px">Your photography agreement is ready for review and signature. This is a non-binding internal test.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eae3d7"><tr><td style="padding:20px"><p style="font-size:11px;letter-spacing:1.5px;color:#515b62;margin:0 0 8px">YOUR AGREEMENT</p><p style="font-size:18px;margin:0 0 6px;font-weight:bold">${safe(role)} signature required</p><p style="font-size:14px;color:#515b62;margin:0">Sign only as the ${safe(role.toLowerCase())} using your individual link.</p></td></tr></table><p style="font-size:16px;line-height:1.65;margin:24px 0">Please review the agreement and sign using the secure link below.</p><p style="font-size:16px;line-height:1.65;margin:0 0 24px">If you have any questions, simply reply to this email.</p><p style="font-size:16px;margin:0 0 24px"><strong>Kevin Catizone-Casciano</strong><br><span style="color:#515b62">Eastern Light Photography</span></p><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#262a30"><a href="${safe(url)}" style="display:block;padding:16px 20px;color:#f7f3eb;font-weight:bold;text-decoration:none">Review and sign agreement</a></td></tr></table></td></tr><tr><td align="center" style="background:#262a30;padding:26px 16px;color:#ddd5c7;font-size:13px;line-height:1.6"><strong>EASTERN LIGHT PHOTOGRAPHY</strong><br>Smithtown, NY · Serving Long Island<br><a style="color:#f7f3eb" href="mailto:kevin@easternlightphoto.com">kevin@easternlightphoto.com</a><br><a style="color:#f7f3eb" href="tel:+16316721217">(631) 672-1217</a><br><span style="font-size:11px;color:#b8bdc1">© 2026 Eastern Light Photography</span></td></tr></table></td></tr></table></body></html>`;
 return {text,html};
}
async function sendTestInvites(env,doc,clientEmail){
 if(env.SIGNWELL_MODE!=='test'||doc.test_mode!==true||clientEmail!==env.SIGNWELL_TEST_EMAIL||!env.RESEND_API_KEY)throw Error('Test invitation configuration missing');
 if(!requiredSigners(doc,clientEmail,env.SIGNWELL_SENDER_EMAIL))throw Error('Test signatures not verified');
 const invite=doc.recipients.map(r=>{let url;try{url=new URL(r.signing_url);}catch{throw Error('Missing test signing URL');}if(url.protocol!=='https:'||!['signwell.com','www.signwell.com'].includes(url.hostname)||url.username||url.password)throw Error('Invalid signing URL');return {id:String(r.id),email:r.email,url:url.href};});
 if(invite[0].url===invite[1].url)throw Error('Signing links must differ');
 for(const r of invite){const role=r.id==='1'?'Client':'Photographer';const reply=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'test-signwell-'+doc.id+'-'+r.id},body:JSON.stringify({from:'Eastern Light Photography <'+PHOTOGRAPHER_CONTACT_EMAIL+'>',to:[r.email],reply_to:PHOTOGRAPHER_CONTACT_EMAIL,subject:'TEST ONLY | Photography agreement — '+role+' signature required',...brandedTestInvite(role,r.url)}),signal:AbortSignal.timeout(10000)});if(!reply.ok)throw Error('Test invitation rejected '+reply.status);}
}
const sendAttempt=note=>{const m=/^Sending: attempt ([12]) at (\d+)$/.exec(note);return m?{attempt:Number(m[1]),at:Number(m[2])}:null;};
const sendBlocked=(note,now)=>{const s=sendAttempt(note);return note==='Sending: review if this remains unchanged.'||note.startsWith('REVIEW REQUIRED')||Boolean(s&&(s.at>now-120000||s.attempt>=2));};
const APPROVAL_REVIEW='REVIEW REQUIRED: draft predates approval or approval was withdrawn. Inspect and reconcile the draft before sending.';
// A renewed explicit approval may release only this specific hold, never an ambiguous send or identity/signature hold.
function draftApprovalValid(p,doc,finalHash,stored,mode,realTest){
 return Boolean(finalHash&&stored.startsWith('v3:')&&stored===finalHash&&doc.metadata?.agreement_version===AGREEMENT_VERSION&&doc.metadata?.booking_uid===swText(p,'Booking UID')&&p[APPROVED]?.checkbox===true&&p[APPROVAL_DATE]?.date?.start&&swText(p,APPROVAL_HASH)===finalHash&&doc.test_mode===(mode==='test'&&!realTest));
}
const draftSendBlocked=(note,now,valid)=>sendBlocked(note,now)&&!(note===APPROVAL_REVIEW&&valid);
async function syncContract(env,row,now,mode){
 if(row.in_trash||row.archived)return;
 const senderEmail=env.SIGNWELL_SENDER_EMAIL;
 let p=row.properties,d=contractData(p),final=finalContractData(p),id=swText(p,'Contract document ID'),note=swText(p,'Contract automation note'),state=p['Contract status']?.select?.name;
 const realTest=isRealSigningTest(p)&&mode==='test'&&env.SIGNWELL_TEST_EMAIL==='kevincatizone@gmail.com';
 const active=['Confirmed','Rescheduled'].includes(p['Booking status']?.select?.name)&&contractPaymentReady(p);
 const test=swText(p,'Session type').startsWith('INTERNAL CONTRACT TEST');
 if(mode==='test'&&(!realTest&&(!test||p['Client email']?.email!==env.SIGNWELL_TEST_EMAIL)))return;
 if(mode==='live'&&(test||swText(p,'Session type').startsWith('INTERNAL')))return;
 if(id){
  if(!uuid(id))throw Error('Invalid stored contract ID');
  const doc=await signwell(env,'documents/'+id);
  const isolated=mode==='test'&&test&&d?.uid==='internal-contract-test-20261128-02'&&id==='454b637e-ef88-49b2-b3af-94dad650e7cc'&&doc.metadata?.test_run===d.uid;
  if(doc.id!==id||(!isolated&&doc.metadata?.notion_page_id!==row.id))throw Error('Contract identity mismatch');
  if(isolated&&active&&d&&!swText(p,'Contract booking fingerprint')&&String(doc.status).toLowerCase()==='draft'){
   await patchContract(env,row,{'Contract booking fingerprint':rt(fingerprint(d))});
   p['Contract booking fingerprint']=rt(fingerprint(d));
  }
  if(realTest&&doc.test_mode!==false)throw Error('Real signing test requires a live SignWell document');
  const status=String(doc.status||'').toLowerCase();
  const stored=swText(p,'Contract booking fingerprint'),finalHash=final?await finalFingerprint(final):'';
  const termsMatch=stored.startsWith('v3:')?Boolean(finalHash&&stored===finalHash):Boolean(d&&stored===fingerprint(d));
  if(status==='completed'){
    // Provider completion means every required recipient signed. Revalidate the intended pair, not just the document ID.
    // Only completed documents can reconcile against the photographer's former addresses.
    const clientEmail=p['Client email']?.email;
    const previousSigner=mode==='test'?'longislandphotoco+photographer@gmail.com':'longislandphotoco@gmail.com';
    const expectedSigners=requiredSigners(doc,clientEmail,senderEmail)||requiredSigners(doc,clientEmail,previousSigner);
    if(state!=='Signed'&&(!expectedSigners||(mode==='live'&&doc.test_mode!==false))){await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: completed document has unexpected recipients, required fields or test mode; signature not reconciled.')});return;}
    if(state!=='Signed')await patchContract(env,row,{'Contract status':sel('Signed'),'Contract signed':date(new Date(doc.completed_at||now).toISOString()),'Contract automation note':rt('Completed in SignWell; signed PDF and audit trail retained under document ID.'),'Contract reviewed on':date(new Date(now).toISOString())});
    const base=p['Invoice base received']?.number,paidBalanceMatches=final&&p['Payment status']?.select?.name==='Paid in full'&&swText(p,'Stripe invoice ID')&&Number.isFinite(base)&&base>=final.deposit&&base<=final.received&&stored===await finalFingerprint({...final,received:base});
    if(!active||!(termsMatch||paidBalanceMatches))await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: signed agreement retained; booking/payment terms changed. Review amendment or cancellation in SignWell.')});
    return;
  }
  if(!active||!termsMatch){
    if(!note.startsWith('REVIEW REQUIRED'))await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: booking/payment terms changed. Do not reuse this agreement; cancel or amend it in SignWell.')});
    return;
  }
  if(['declined','canceled','cancelled','expired','error'].includes(status)){await patchContract(env,row,{'Contract status':sel(status==='declined'?'Declined':state||'Not sent'),'Contract automation note':rt('REVIEW REQUIRED: SignWell document '+status+'.')});return;}
  if(['draft','created'].includes(status)){
    // Never retry an ambiguous send automatically. Owner can inspect the stored draft.
    const previousSend=sendAttempt(note);
    if(previousSend?.attempt===2&&previousSend.at<=Date.now()-120000){await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: SignWell still reports draft after two send attempts; inspect existing document before retrying.')});return;}
    const approvalValid=draftApprovalValid(p,doc,finalHash,stored,mode,realTest);
    if(note===APPROVAL_REVIEW&&!approvalValid)console.warn('Draft approval hold',JSON.stringify({approved:p[APPROVED]?.checkbox===true,approvalBound:Boolean(p[APPROVAL_DATE]?.date?.start),fingerprintMatches:Boolean(finalHash&&stored===finalHash&&swText(p,APPROVAL_HASH)===finalHash),versionMatches:doc.metadata?.agreement_version===AGREEMENT_VERSION,bookingMatches:doc.metadata?.booking_uid===swText(p,'Booking UID'),modeMatches:doc.test_mode===(mode==='test'&&!realTest)}));
    if(draftSendBlocked(note,Date.now(),approvalValid))return;
    if(mode==='live'&&(env.SIGNWELL_AGREEMENT_APPROVED!=='yes'||!String(env.SIGNWELL_PHOTOGRAPHER_NAME||'').trim()))return;
    if(!approvalValid){await patchContract(env,row,{'Contract automation note':rt(APPROVAL_REVIEW),[APPROVED]:{checkbox:false}});return;}
    if(!requiredSigners(doc,final.email,senderEmail)){await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: missing required signature field or incorrect recipient; no agreement sent.')});return;}
    const fresh=await notion(env,'pages/'+row.id,'GET');const freshFinal=finalContractData(fresh.properties);
    if(fresh.in_trash||fresh.archived||!freshFinal||fresh.properties[APPROVED]?.checkbox!==true||await finalFingerprint(freshFinal)!==finalHash||swText(fresh.properties,APPROVAL_HASH)!==finalHash||swText(fresh.properties,'Contract document ID')!==id||!['Confirmed','Rescheduled'].includes(fresh.properties['Booking status']?.select?.name)||!contractPaymentReady(fresh.properties)||!draftApprovalValid(fresh.properties,doc,finalHash,stored,mode,realTest)||draftSendBlocked(swText(fresh.properties,'Contract automation note'),Date.now(),true))return;
    const attempt=(sendAttempt(swText(fresh.properties,'Contract automation note'))?.attempt||0)+1;
    await patchContract(env,row,{'Contract automation note':rt('Sending: attempt '+attempt+' at '+Date.now())});
    await signwell(env,'documents/'+id+'/send','POST',{...agreementInvitation,test_mode:mode==='test'&&!realTest,reminders:mode==='live',allow_reassign:false});
    if(mode==='test'&&!realTest){const sent=await signwell(env,'documents/'+id);if(['completed','canceled','cancelled','declined'].includes(String(sent.status).toLowerCase()))throw Error('Unexpected test contract status');await sendTestInvites(env,sent,final.email);}
    await patchContract(env,row,{'Contract status':sel('Sent'),'Contract sent on':date(new Date(now).toISOString()),'Contract automation note':rt('Awaiting signature in SignWell.')});
  }else if(['sent','pending','viewed','in_progress'].includes(status)&&state==='Not sent'){
    await patchContract(env,row,{'Contract status':sel('Sent'),'Contract sent on':date(new Date(now).toISOString()),'Contract automation note':rt('Awaiting signature in SignWell.')});
  }
  return;
 }
 if(note==='Creating: review if this remains unchanged.'){
  await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: previous draft creation outcome unknown; inspect SignWell before retrying.')});return;
 }
 if(!active||state!=='Not sent'||(note&&!note.startsWith('APPROVAL:'))||Date.parse(p['Shoot date']?.date?.start)<=now)return;
 d=await approvalGate(env,row,final,now);if(!d)return;
 const paymentOrCompDate=p[isComplimentary(p)?'Complimentary approved on':'Deposit paid on']?.date?.start;
 if(mode==='live'&&(!Number.isFinite(Date.parse(env.SIGNWELL_LIVE_FROM))||Date.parse(paymentOrCompDate)<Date.parse(env.SIGNWELL_LIVE_FROM)||!Number.isFinite(Date.parse(paymentOrCompDate))))return;
 if(!validEmail(senderEmail)||senderEmail.toLowerCase()===d.email.toLowerCase())return;
 const photographerName=String(env.SIGNWELL_PHOTOGRAPHER_NAME||'').trim();
 if(!photographerName)return;
 if(mode==='live'&&(env.SIGNWELL_AGREEMENT_APPROVED!=='yes'||!photographerName)){const msg=approvalNote('Live agreement requires owner approval and legal photographer name.');if(note!==msg)await patchContract(env,row,{'Contract automation note':rt(msg)});return;}
 let pdfBase64,fields;
 try{({pdfBase64,fields}=await agreementPDF(d,{photographer:photographerName,testMode:mode==='test'&&!realTest,withFields:true}));}catch{const msg=approvalNote('PDF rendering failed; verify text characters. No contract created.');if(note!==msg)await patchContract(env,row,{'Contract automation note':rt(msg)});return;}
 const approvedHash=await finalFingerprint(d);
 const fresh=await notion(env,'pages/'+row.id,'GET');const freshFinal=finalContractData(fresh.properties);
 if(fresh.in_trash||fresh.archived||!freshFinal||fresh.properties[APPROVED]?.checkbox!==true||swText(fresh.properties,APPROVAL_HASH)!==approvedHash||await finalFingerprint(freshFinal)!==approvedHash||swText(fresh.properties,'Contract document ID')||(swText(fresh.properties,'Contract automation note')&&!swText(fresh.properties,'Contract automation note').startsWith('APPROVAL:'))||fresh.properties['Contract status']?.select?.name!=='Not sent'||!['Confirmed','Rescheduled'].includes(fresh.properties['Booking status']?.select?.name)||!contractPaymentReady(fresh.properties))return;
 await patchContract(env,row,{'Contract automation note':rt('Creating: review if this remains unchanged.'),[APPROVAL_DATE]:date(new Date(now).toISOString())});
 const doc=await signwell(env,'documents','POST',{api_application_id:'b87c4cf8-42d1-49a3-8b23-1853ca40f2af',test_mode:mode==='test'&&!realTest,draft:true,name:realTest?'Eastern Light Photography | Photography agreement':'Eastern Light Photography | '+d.service+' | '+d.name,...agreementInvitation,recipients:[{id:'1',name:d.name,email:d.email},{id:'2',name:photographerName,email:senderEmail}],files:[{name:'Photography Services Agreement.pdf',file_base64:pdfBase64}],fields,metadata:{notion_page_id:row.id,booking_uid:d.uid,agreement_version:AGREEMENT_VERSION},allow_reassign:false,reminders:mode==='live'});
 if(!uuid(doc.id))throw Error('Missing document ID');
 await patchContract(env,row,{'Contract document ID':rt(doc.id),'Contract booking fingerprint':rt(approvedHash),'Contract automation note':rt('Draft created; validating for immediate send.')});
 // Re-read the persisted draft and run the existing guarded send branch now.
 const saved=await notion(env,'pages/'+row.id,'GET');
 if(swText(saved.properties,'Contract document ID')===doc.id)return syncContract(env,saved,Date.now(),mode);
}
async function syncContractsDirect(env,now=Date.now(),dispatchOnly=false){
 const mode=env.SIGNWELL_MODE;
 console.info('Contract scheduler configuration',JSON.stringify({modeTest:mode==='test',modeLive:mode==='live',signwellKeyPresent:Boolean(env.SIGNWELL_API_KEY),notionTokenPresent:Boolean(env.NOTION_TOKEN),testRecipientMatches:env.SIGNWELL_TEST_EMAIL==='kevincatizone@gmail.com',photographerNamePresent:Boolean(String(env.SIGNWELL_PHOTOGRAPHER_NAME||'').trim())}));
 if(!['test','live'].includes(mode)||!env.SIGNWELL_API_KEY||!env.NOTION_TOKEN)return;
 let cursor;
 do{
 const eligible={or:[{property:'Contract document ID',rich_text:{is_not_empty:true}},{property:'Payment status',select:{equals:'Deposit paid'}},{property:'Payment status',select:{equals:'Paid in full'}},{property:'Booking UID',rich_text:{equals:REAL_SIGNING_UID}},{property:'Complimentary booking authorization',rich_text:{is_not_empty:true}}]};
 const filter=dispatchOnly?{and:[{or:[{property:'Contract status',select:{equals:'Not sent'}},{property:'Contract status',select:{equals:'Sent'}}]},eligible]}:eligible;
 const result=await notion(env,'data_sources/'+DS+'/query','POST',{filter,page_size:20,...(cursor?{start_cursor:cursor}:{})});
 for(const row of result.results){try{if(swText(row.properties,'Booking UID')===REAL_SIGNING_UID){const p=row.properties,f=finalContractData(p);console.info('Real signing eligibility',JSON.stringify({identityMatches:isRealSigningTest(p),paymentReady:contractPaymentReady(p),bookingReady:['Confirmed','Rescheduled'].includes(p['Booking status']?.select?.name),approved:p[APPROVED]?.checkbox===true,termsComplete:Boolean(f),fingerprintMatches:Boolean(f&&swText(p,APPROVAL_HASH)===await finalFingerprint(f)),documentExists:Boolean(swText(p,'Contract document ID')),statusNotSent:p['Contract status']?.select?.name==='Not sent',future:Date.parse(p['Shoot date']?.date?.start)>now,blockedByNote:Boolean(swText(p,'Contract automation note')&&!swText(p,'Contract automation note').startsWith('APPROVAL:'))}));}await syncContract(env,row,now,mode);}catch(e){const safe=e.message?.startsWith('SignWell status')?e.message:'network or processing error';console.error('Contract sync failed',safe);
 if(mode==='test'&&(isRealSigningTest(row.properties)||swText(row.properties,'Session type').startsWith('INTERNAL CONTRACT TEST'))&&row.properties['Client email']?.email===env.SIGNWELL_TEST_EMAIL){try{await patchContract(env,row,{'Contract automation note':rt('REVIEW REQUIRED: '+safe+'. Check SignWell before retrying; automatic retry blocked.')});}catch{console.error('Could not persist contract diagnostic');}}}}
 cursor=result.has_more?result.next_cursor:null;
 }while(cursor);
}

export async function sendDueReminders(env,now=Date.now()){
 const results=await Promise.allSettled([sendSessionReminders(env,now),syncContracts(env,now),(async()=>{await syncProjectClients(env);await syncInquiryClients(env)})()]);
 for(const result of results)if(result.status==='rejected')console.error('Scheduled job failed',result.reason?.name);
}

export {finalContractData,finalFingerprint,approvalGate,sendBlocked};

/* One serialized writer for both the Notion webhook and minute-level fallback.
   Read current Notion state on every run; never use webhook properties as approval evidence. */
export class ContractDispatchCoordinator {
 constructor(state,env){this.env=env;this.tail=Promise.resolve();}
 async fetch(request){
  if(request.method!=='POST')return json({ok:false},405);
  const {dispatchOnly}=await request.json();
  const run=this.tail.then(()=>syncContractsDirect(this.env,Date.now(),dispatchOnly===true));
  this.tail=run.catch(()=>{});
  try{await run;return json({ok:true});}catch(e){console.error('Contract coordinator failed',e?.name);return json({ok:false},503);}
 }
}
export async function syncContracts(env,now=Date.now(),dispatchOnly=false){
 if(!env.CONTRACT_DISPATCH)return syncContractsDirect(env,now,dispatchOnly);
 const id=env.CONTRACT_DISPATCH.idFromName('contract-writer-v1');
 const r=await env.CONTRACT_DISPATCH.get(id).fetch('https://contract-dispatch.internal/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dispatchOnly})});
 if(!r.ok)throw Error('Contract coordinator unavailable');
}
const APPROVAL_WEBHOOK_HASH='046f8b2714d8bcf199507a7f714c57e48e2a615890e2e6841a281d5c0b5de097';
export async function contractApprovalWebhook(request,env,ctx){
 if(request.method!=='POST')return json({ok:false},405);
 const provided=request.headers.get('X-Eastern-Approval')||'';
 if(!/^[a-f0-9]{64}$/.test(provided))return json({ok:false},401);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(provided)));
 const expected=Uint8Array.from(APPROVAL_WEBHOOK_HASH.match(/../g),x=>parseInt(x,16));
 let diff=0;for(let i=0;i<32;i++)diff|=digest[i]^expected[i];
 if(diff!==0)return json({ok:false},401);
 if(!env.CONTRACT_DISPATCH||!env.NOTION_TOKEN||!env.SIGNWELL_API_KEY)return json({ok:false},503);
 // Ignore body: Notion is authoritative; no client data required in webhook.
 ctx.waitUntil(syncContracts(env,Date.now(),true).catch(e=>console.error('Approval webhook dispatch failed',e?.name)));
 return json({ok:true,queued:true},202);
}
