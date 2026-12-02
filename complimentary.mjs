// Full-session waivers are a distinct booking route, never a refund or payment.
const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export const FAMILY_EVENT_ID=8104378;
const eventSlug='complimentary-session-7b41e3d95c';
const duration={headshots:30,'personal-branding':60,'residential-listing':60,'larger-residential':120,'event-coverage':120,'commercial-half-day':240};
const text=p=>p?.rich_text?.map(x=>x.plain_text??x.text?.content??'').join('').trim()||'';
const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const SALT='lipc-comp-v1:84aef20c6f74bbcf:';
const CODE_DIGEST='84940cfa803164487b1e58ce85264b5bd2560daef69dd64cd94281121f3b5002';
const matchCode=async code=>/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(code)&&hex(await crypto.subtle.digest('SHA-256',encoder.encode(SALT+code)))===CODE_DIGEST;
const b64=v=>btoa(v).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const unb64=v=>atob(v.replaceAll('-','+').replaceAll('_','/'));
const key=env=>crypto.subtle.importKey('raw',encoder.encode(env.CAL_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const signedData=v=>encoder.encode('lipc-complimentary-v1:'+v);
export async function issueComplimentary(request,env){
 if(request.method!=='POST')return json({ok:false},405);
 if(!env.CAL_WEBHOOK_SECRET||!env.CONFIRMATION_LIMIT||env.COMPLIMENTARY_BOOKINGS_ENABLED==='no')return json({ok:false},503);
 if(request.headers.get('origin')!==new URL(request.url).origin||Number(request.headers.get('content-length')||0)>2048)return json({ok:false},403);
 const limit=await env.CONFIRMATION_LIMIT.limit({key:'complimentary:'+ (request.headers.get('CF-Connecting-IP')||'unknown')});
 if(!limit.success)return json({ok:false,message:'Too many attempts. Please try again in a minute.'},429);
 try{
  const raw=await request.text();if(raw.length>2048)return json({ok:false},413);
  const d=JSON.parse(raw),code=String(d.code||'').trim().toUpperCase(),email=String(d.email||'').trim().toLowerCase(),service=d.session;
  if(!['headshots','personal-branding','commercial-half-day'].includes(service)||!Object.hasOwn(duration,service)||!validEmail(email)||!await matchCode(code))return json({ok:false,message:'That code is not available for this session. Check your code or contact the studio.'},400);
  const grant={code,service,email,issued:Date.now(),until:Date.now()+7*86400000,nonce:crypto.randomUUID()};
  if(env.COMPLIMENTARY_AUTHORIZATIONS){
   const saved=await ledger(env,email,duration[service],'issue',grant);
   if(!saved?.ok)return json({ok:false,message:'Unable to save the authorization. Please try again.'},503);
  }
  const claim=b64(JSON.stringify(grant));
  const signature=hex(await crypto.subtle.sign('HMAC',await key(env),signedData(claim)));
  const url=new URL('https://cal.com/longislandphotoco/'+eventSlug);
  url.searchParams.set('duration',duration[service]);url.searchParams.set('email',email);url.searchParams.set('booking-authorization',claim+'.'+signature);
  // Cal's webhook metadata is a second transport for the same signed claim.
  url.searchParams.set('metadata[bookingAuthorization]',claim+'.'+signature);
  return json({ok:true,url:url.href});
 }catch{return json({ok:false,message:'Unable to check the code. Please try again.'},400)}
}
export function complimentaryEvent(p){
 const id=p.eventTypeId??p.eventType?.id;
 if(id!=null)return String(id)===String(FAMILY_EVENT_ID);
 return [p.type,p.eventType?.slug,p.eventType?.title,p.title].some(v=>v===eventSlug||v==='Complimentary photography session');
}
export async function verifyComplimentary(p,env,now=Date.now()){
 if(!complimentaryEvent(p)||env.COMPLIMENTARY_BOOKINGS_ENABLED==='no')return null;
 const candidates=[p.responses?.['booking-authorization'],p.bookingFieldsResponses?.['booking-authorization'],p.customInputs?.['booking-authorization'],p.metadata?.bookingAuthorization];
 for(const response of candidates){
 const token=typeof response==='string'?response:response?.value;
 if(typeof token!=='string'||token.length>1500)continue;
 try{
  const [claim,sig,...rest]=token.split('.');
  if(rest.length||!/^[a-f0-9]{64}$/.test(sig)||!await crypto.subtle.verify('HMAC',await key(env),Uint8Array.from(sig.match(/../g),x=>parseInt(x,16)),signedData(claim)))continue;
  const d=JSON.parse(unb64(claim)),minutes=(Date.parse(p.endTime)-Date.parse(p.startTime))/60000;
  if(!validEmail(d.email)||d.email!==String(p.attendees?.[0]?.email||'').trim().toLowerCase()||!Object.hasOwn(duration,d.service)||minutes!==duration[d.service]||!Number.isFinite(d.until)||d.until<now||!await matchCode(d.code))continue;
  return d;
 }catch{/* Try the next transport; never accept an invalid claim. */}
 }
 return null;
}
export function isComplimentary(p){
 const uid=text(p['Booking UID']),gross=p['Price before discount']?.number;
 return !!(uid&&text(p['Complimentary booking authorization'])==='cal-comp-v1:'+uid&&Number.isFinite(Date.parse(p['Complimentary approved on']?.date?.start))&&p['Payment status']?.select?.name==='Not requested'&&p['Final project price']?.number===0&&p.Deposit?.number===0&&p['Total received']?.number===0&&Number.isFinite(gross)&&gross>0&&p['Discount amount']?.number===gross&&/^[A-Z0-9][A-Z0-9-]{2,31}$/.test(text(p['Discount code']))&&text(p['Discount status'])==='Applied'&&text(p['Discount terms'])==='100% off agreed project total'&&!text(p['Stripe invoice ID'])&&!p['Invoice link']?.url&&!text(p['Payment reference'])&&!p['Deposit paid on']?.date?.start);
}

/* Internal-only durable ledger. A validated code is recorded before a booking
   link is returned; a signed accepted booking can consume one matching grant. */
async function ledger(env,email,minutes,operation,body){
 if(!env.COMPLIMENTARY_AUTHORIZATIONS)return null;
 const name=hex(await crypto.subtle.sign('HMAC',await key(env),encoder.encode('lipc-authorization-ledger:'+email+':'+minutes)));
 const stub=env.COMPLIMENTARY_AUTHORIZATIONS.get(env.COMPLIMENTARY_AUTHORIZATIONS.idFromName(name));
 const res=await stub.fetch('https://ledger.internal/'+operation,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!res.ok)throw Error('Authorization ledger unavailable');
 return res.json();
}
export class ComplimentaryAuthorizations {
 constructor(state){this.storage=state.storage;}
 async fetch(request){
  const op=new URL(request.url).pathname,body=await request.json(),now=Date.now();
  const result=await this.storage.transaction(async tx=>{
   let grants=(await tx.get('grants')||[]).filter(g=>g.until>=now);
   if(op==='/issue'){
    // Repeated requests for the same service replace unused grants, rather than
    // creating multiple waivers. Bound grants remain for delivery retries.
    grants=grants.filter(g=>g.uid||g.service!==body.service);
    if(grants.length>=50)return {ok:false};
    grants.push({service:body.service,code:body.code,nonce:body.nonce,until:body.until});
    await tx.put('grants',grants);return {ok:true};
   }
   if(op!=='/consume')return {ok:false};
   const bound=grants.find(g=>g.uid===body.uid);
   if(bound)return {claim:bound};
   const available=grants.filter(g=>!g.uid);
   const chosen=body.nonce?available.find(g=>g.nonce===body.nonce):available.length===1?available[0]:null;
   if(!chosen)return {claim:null,ambiguous:available.length>1};
   chosen.uid=body.uid;
   await tx.put('grants',grants);return {claim:chosen};
  });
  // Expired grants are purged even if this email never returns.
  await this.storage.setAlarm(now+8*86400000);
  return json(result);
 }
 async alarm(){await this.storage.deleteAll();}
}
export async function resolveComplimentary(p,env,now=Date.now()){
 const direct=await verifyComplimentary(p,env,now);
 if(!env.COMPLIMENTARY_AUTHORIZATIONS)return direct;
 if(!complimentaryEvent(p)||env.COMPLIMENTARY_BOOKINGS_ENABLED==='no'||p.status!=='ACCEPTED')return null;
 const email=String(p.attendees?.[0]?.email||'').trim().toLowerCase(),minutes=(Date.parse(p.endTime)-Date.parse(p.startTime))/60000,uid=String(p.uid||'');
 if(!validEmail(email)||!Object.values(duration).includes(minutes)||!/^[a-zA-Z0-9_-]{1,200}$/.test(uid))return null;
 const result=await ledger(env,email,minutes,'consume',{uid,nonce:direct?.nonce||null});
 const grant=result?.claim;
 if(grant&&Object.hasOwn(duration,grant.service)&&duration[grant.service]===minutes&&grant.until>=now&&await matchCode(grant.code))return grant;
 // A valid pre-ledger signed token can still cover an already-issued link.
 if(!result?.ambiguous&&direct&&!direct.issued)return direct;
 return null;
}
